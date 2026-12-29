/** One record in the ZATCA TLV list: a tag byte, a length byte, then UTF-8 bytes. */
export type TlvRecord = { tag: number; value: string };

export const TAGS = {
  1: 'sellerName',
  2: 'vatNumber',
  3: 'timestamp',
  4: 'total',
  5: 'vatTotal',
  6: 'invoiceHash',
  7: 'signature',
  8: 'publicKey',
  9: 'stampSignature',
} as const;

export type TagNumber = keyof typeof TAGS;
export type TagName = (typeof TAGS)[TagNumber];

const encoder = new TextEncoder();
const decoder = new TextDecoder();

/**
 * Encodes records into the ZATCA TLV byte array.
 * The length byte counts UTF-8 bytes, not characters: an Arabic seller name is
 * longer in bytes than its character count, and using `string.length` here is
 * the most common bug in ZATCA QR implementations.
 */
export function encodeTlv(records: TlvRecord[]): Uint8Array {
  const chunks: Uint8Array[] = [];
  let size = 0;

  for (const { tag, value } of records) {
    if (!Number.isInteger(tag) || tag < 1 || tag > 255) {
      throw new RangeError(`tag out of range: ${tag}`);
    }
    const bytes = encoder.encode(value);
    if (bytes.length > 255) {
      throw new RangeError(`value for tag ${tag} is ${bytes.length} bytes; the length byte allows at most 255`);
    }
    const header = Uint8Array.of(tag, bytes.length);
    chunks.push(header, bytes);
    size += header.length + bytes.length;
  }

  const out = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

export type DecodedRecord = { tag: number; name: string; value: string; bytes: number };

/** Decodes a TLV byte array, refusing a truncated or over-long record instead of guessing. */
export function decodeTlv(bytes: Uint8Array): DecodedRecord[] {
  const out: DecodedRecord[] = [];
  let offset = 0;

  while (offset < bytes.length) {
    if (offset + 2 > bytes.length) {
      throw new RangeError(`truncated record at byte ${offset}`);
    }
    const tag = bytes[offset]!;
    const length = bytes[offset + 1]!;
    const start = offset + 2;
    const end = start + length;
    if (end > bytes.length) {
      throw new RangeError(`tag ${tag} claims ${length} bytes but only ${bytes.length - start} remain`);
    }
    out.push({
      tag,
      name: (TAGS as Record<number, string>)[tag] ?? 'unknown',
      value: decoder.decode(bytes.subarray(start, end)),
      bytes: length,
    });
    offset = end;
  }

  return out;
}
