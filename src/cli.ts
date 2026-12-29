#!/usr/bin/env node
import { decodeQr, encodeQr, ZatcaQrError } from './index.js';

function usage(): never {
  console.log(`zatca-qr — ZATCA (Fatoora) e-invoice QR

  zatca-qr --seller "شركة النور" --vat 310122393500003 --total 115.00 --vat-total 15.00 [--time ISO] [--qr]
  zatca-qr --decode "<base64 from the invoice>"

Options:
  --seller      Seller name (tag 1)
  --vat         Seller VAT number, 15 digits starting and ending with 3 (tag 2)
  --total       Invoice total including VAT (tag 4)
  --vat-total   VAT total (tag 5)
  --time        Timestamp, ISO 8601 (default: now, UTC)
  --qr          Also print the QR as ASCII art
  --decode      Decode a QR payload instead of building one
  --json        Print JSON
`);
  process.exit(1);
}

const args = process.argv.slice(2);
const options = new Map<string, string>();
let flagQr = false;
let asJson = false;

for (let i = 0; i < args.length; i += 1) {
  const arg = args[i]!;
  if (arg === '--qr') flagQr = true;
  else if (arg === '--json') asJson = true;
  else if (arg === '--help' || arg === '-h') usage();
  else if (arg.startsWith('--')) {
    const value = args[i + 1];
    if (value === undefined) usage();
    options.set(arg.slice(2), value);
    i += 1;
  } else usage();
}

try {
  if (options.has('decode')) {
    const decoded = decodeQr(options.get('decode')!);
    if (asJson) {
      console.log(JSON.stringify(decoded, null, 2));
    } else {
      for (const record of decoded.records) {
        console.log(`${record.tag}  ${record.name.padEnd(15)} ${record.value}`);
      }
      console.log(`\n${decoded.bytes} bytes, ${decoded.characters} characters`);
      if (decoded.missing.length) console.log(`missing: ${decoded.missing.join(', ')}`);
      if (decoded.overLimit) console.log('warning: longer than the 700 characters ZATCA allows');
    }
    process.exit(0);
  }

  const fields = {
    sellerName: options.get('seller') ?? '',
    vatNumber: options.get('vat') ?? '',
    timestamp: options.get('time') ?? new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
    total: options.get('total') ?? '',
    vatTotal: options.get('vat-total') ?? '',
  };

  const payload = encodeQr(fields);
  if (asJson) {
    console.log(JSON.stringify({ payload, characters: payload.length, fields }, null, 2));
    process.exit(0);
  }

  console.log(payload);
  console.error(`${payload.length} characters (limit 700)`);

  if (flagQr) {
    const { default: qrcode } = await import('qrcode-generator');
    const qr = qrcode(0, 'M');
    qr.addData(payload);
    qr.make();
    console.log(qr.createASCII(1));
  }
} catch (error) {
  if (error instanceof ZatcaQrError) {
    console.error(`error (${error.code}): ${error.message}`);
    for (const issue of error.issues) console.error(`  - ${issue.field}: ${issue.message}`);
  } else {
    console.error(error instanceof Error ? error.message : String(error));
  }
  process.exit(1);
}
