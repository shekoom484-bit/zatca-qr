import { describe, expect, it } from 'vitest';
import {
  ZatcaQrError,
  decodeQr,
  decodeTlv,
  encodeQr,
  encodeTlv,
  formatAmount,
  fromBase64,
  isValidVatNumber,
  toBase64,
  toTlvBytes,
} from '../src/index.js';

// ZATCA's own worked example from the QR creation guide.
const OFFICIAL_BASE64 = 'AQxCb2JzIFJlY29yZHMCDzMxMDEyMjM5MzUwMDAwMwMUMjAyMi0wNC0yNVQxNTozMDowMFoEBzEwMDAuMDAFBjE1MC4wMA==';

const official = {
  sellerName: 'Bobs Records',
  vatNumber: '310122393500003',
  timestamp: '2022-04-25T15:30:00Z',
  total: '1000.00',
  vatTotal: '150.00',
};

describe('encodeQr', () => {
  it('reproduces ZATCA’s official example byte for byte', () => {
    expect(encodeQr(official)).toBe(OFFICIAL_BASE64);
  });

  it('counts the length in UTF-8 bytes, not characters', () => {
    const name = 'شركة النور'; // 10 characters, 19 bytes
    const bytes = toTlvBytes({ ...official, sellerName: name });
    expect(bytes[0]).toBe(1);
    expect(bytes[1]).toBe(19);
  });

  it('formats a number amount to two decimals', () => {
    expect(encodeQr({ ...official, total: 115, vatTotal: 15 })).toBe(
      encodeQr({ ...official, total: '115.00', vatTotal: '15.00' })
    );
  });

  it('refuses a seller name longer than one length byte allows', () => {
    expect(() => encodeQr({ ...official, sellerName: 'ا'.repeat(200) })).toThrow(ZatcaQrError);
    try {
      encodeQr({ ...official, sellerName: 'ا'.repeat(200) });
    } catch (error) {
      expect((error as ZatcaQrError).code).toBe('encoding');
    }
  });

  it('refuses a VAT number that is not 15 digits starting and ending with 3', () => {
    for (const vat of ['31012239350000', '410122393500003', '310122393500004', 'abc']) {
      expect(() => encodeQr({ ...official, vatNumber: vat })).toThrow(ZatcaQrError);
    }
    expect(isValidVatNumber('310122393500003')).toBe(true);
  });

  it('refuses a timestamp without a timezone', () => {
    expect(() => encodeQr({ ...official, timestamp: '2022-04-25 15:30' })).toThrow(ZatcaQrError);
  });

  it('refuses an amount with more than two decimals', () => {
    expect(() => encodeQr({ ...official, total: '1000.001' })).toThrow(ZatcaQrError);
    expect(() => formatAmount('1000.001')).toThrow();
  });

  it('appends Phase 2 tags in order when they are supplied', () => {
    const payload = encodeQr({ ...official, invoiceHash: 'hash', signature: 'sig', publicKey: 'key', stampSignature: 'stamp' });
    const tags = decodeQr(payload).records.map((record) => record.tag);
    expect(tags).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });
});

describe('decodeQr', () => {
  it('reads ZATCA’s official example back into named fields', () => {
    const decoded = decodeQr(OFFICIAL_BASE64);
    expect(decoded.fields).toEqual(official);
    expect(decoded.missing).toEqual([]);
    expect(decoded.bytes).toBe(70);
    expect(decoded.overLimit).toBe(false);
  });

  it('round-trips an Arabic seller name', () => {
    const fields = { ...official, sellerName: 'مؤسسة الرياض التجارية' };
    expect(decodeQr(encodeQr(fields)).fields.sellerName).toBe(fields.sellerName);
  });

  it('reports which required fields are missing', () => {
    const partial = toBase64(encodeTlv([{ tag: 1, value: 'Only a name' }]));
    const decoded = decodeQr(partial);
    expect(decoded.missing).toEqual(['vatNumber', 'timestamp', 'total', 'vatTotal']);
  });

  it('flags a payload longer than the 700 characters ZATCA allows', () => {
    const long = encodeQr({ ...official, publicKey: 'k'.repeat(240), signature: 's'.repeat(240), stampSignature: 't'.repeat(200) });
    expect(long.length).toBeGreaterThan(700);
    expect(decodeQr(long).overLimit).toBe(true);
  });

  it('refuses text that is not base64', () => {
    expect(() => decodeQr('not base64!!')).toThrow(ZatcaQrError);
  });
});

describe('TLV', () => {
  it('refuses a record whose length runs past the end', () => {
    expect(() => decodeTlv(Uint8Array.of(1, 10, 65, 66))).toThrow(RangeError);
  });

  it('round-trips bytes through base64', () => {
    const bytes = Uint8Array.from([0, 1, 2, 250, 251, 252, 253, 254, 255]);
    expect([...fromBase64(toBase64(bytes))]).toEqual([...bytes]);
  });
});
