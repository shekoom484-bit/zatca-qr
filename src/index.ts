import { decodeTlv, encodeTlv, TAGS, type DecodedRecord, type TagName, type TlvRecord } from './tlv.js';
import { collectIssues, formatAmount, isValidTimestamp, isValidVatNumber, type Issue } from './validate.js';

export { TAGS, decodeTlv, encodeTlv, formatAmount, isValidTimestamp, isValidVatNumber, collectIssues };
export type { DecodedRecord, Issue, TagName, TlvRecord };

/** The five fields every ZATCA QR carries (Phase 1). */
export type Phase1Fields = {
  sellerName: string;
  vatNumber: string;
  timestamp: string;
  total: string | number;
  vatTotal: string | number;
};

/** Phase 2 fields, produced by a ZATCA-onboarded signing solution. */
export type Phase2Fields = {
  invoiceHash?: string;
  signature?: string;
  publicKey?: string;
  stampSignature?: string;
};

export type QrFields = Phase1Fields & Phase2Fields;

export class ZatcaQrError extends Error {
  constructor(
    public code: 'validation' | 'encoding' | 'decoding',
    message: string,
    public issues: Issue[] = []
  ) {
    super(message);
    this.name = 'ZatcaQrError';
  }
}

const BASE64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Portable base64: works in Node and in the browser without a Buffer polyfill. */
export function toBase64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i]!;
    const b1 = bytes[i + 1];
    const b2 = bytes[i + 2];
    out += BASE64_ALPHABET[b0 >> 2];
    out += BASE64_ALPHABET[((b0 & 3) << 4) | ((b1 ?? 0) >> 4)];
    out += b1 === undefined ? '=' : BASE64_ALPHABET[((b1 & 15) << 2) | ((b2 ?? 0) >> 6)];
    out += b2 === undefined ? '=' : BASE64_ALPHABET[b2 & 63];
  }
  return out;
}

export function fromBase64(text: string): Uint8Array {
  const clean = text.trim().replace(/\s+/g, '');
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(clean)) throw new ZatcaQrError('decoding', 'النص ليس Base64 صالحاً');
  const padded = clean.padEnd(Math.ceil(clean.length / 4) * 4, '=');
  const bytes: number[] = [];
  for (let i = 0; i < padded.length; i += 4) {
    const chunk = padded.slice(i, i + 4);
    const values = [...chunk].map((character) => (character === '=' ? -1 : BASE64_ALPHABET.indexOf(character)));
    const [a, b, c, d] = values as [number, number, number, number];
    if (a < 0 || b < 0) throw new ZatcaQrError('decoding', 'النص ليس Base64 صالحاً');
    bytes.push((a << 2) | (b >> 4));
    if (c >= 0) bytes.push(((b & 15) << 4) | (c >> 2));
    if (d >= 0) bytes.push(((c & 3) << 6) | d);
  }
  return Uint8Array.from(bytes);
}

/** Builds the TLV byte array, in tag order, after validating the five required fields. */
export function toTlvBytes(fields: QrFields): Uint8Array {
  const issues = collectIssues({
    sellerName: fields.sellerName,
    vatNumber: fields.vatNumber,
    timestamp: fields.timestamp,
    total: String(fields.total),
    vatTotal: String(fields.vatTotal),
  });
  if (issues.length > 0) throw new ZatcaQrError('validation', 'بيانات الفاتورة ناقصة أو غير صحيحة', issues);

  const records: TlvRecord[] = [
    { tag: 1, value: fields.sellerName.trim() },
    { tag: 2, value: fields.vatNumber.trim() },
    { tag: 3, value: fields.timestamp.trim() },
    { tag: 4, value: formatAmount(fields.total) },
    { tag: 5, value: formatAmount(fields.vatTotal) },
  ];

  for (const [tag, value] of [
    [6, fields.invoiceHash],
    [7, fields.signature],
    [8, fields.publicKey],
    [9, fields.stampSignature],
  ] as const) {
    if (value) records.push({ tag, value });
  }

  try {
    return encodeTlv(records);
  } catch (error) {
    throw new ZatcaQrError('encoding', error instanceof Error ? error.message : 'تعذر ترميز الحقول');
  }
}

/** The string that goes inside the QR code. */
export function encodeQr(fields: QrFields): string {
  return toBase64(toTlvBytes(fields));
}

export type DecodedQr = {
  records: DecodedRecord[];
  fields: Partial<Record<TagName, string>>;
  missing: string[];
  bytes: number;
  characters: number;
  overLimit: boolean;
};

const REQUIRED = ['sellerName', 'vatNumber', 'timestamp', 'total', 'vatTotal'] as const;

/** Reads a ZATCA QR string back into named fields, and says what is missing. */
export function decodeQr(text: string): DecodedQr {
  const bytes = fromBase64(text);
  let records: DecodedRecord[];
  try {
    records = decodeTlv(bytes);
  } catch (error) {
    throw new ZatcaQrError('decoding', error instanceof Error ? error.message : 'تعذر قراءة TLV');
  }

  const fields: Partial<Record<TagName, string>> = {};
  for (const record of records) {
    if (record.name !== 'unknown') fields[record.name as TagName] = record.value;
  }
  const missing = REQUIRED.filter((key) => !fields[key]);
  const characters = text.trim().length;

  return { records, fields, missing, bytes: bytes.length, characters, overLimit: characters > 700 };
}
