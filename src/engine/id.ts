// Short, readable ID: 8 characters of Crockford base32 (no I, L, O, U) = 40 bits.
// Shown to people as XXXX-XXXX. Final length is provisional (decided by capacity tests).

export const ID_CHARS = 8;
export const ID_BYTES = 5;
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/** Normalizes user input: uppercases, maps look-alikes, strips separators. Returns null if invalid. */
export function normalizeId(input: string): string | null {
  const s = input
    .toUpperCase()
    .replace(/[\s-]/g, '')
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1');
  if (s.length !== ID_CHARS) return null;
  for (const ch of s) if (!ALPHABET.includes(ch)) return null;
  return s;
}

export function formatId(id: string): string {
  return `${id.slice(0, 4)}-${id.slice(4)}`;
}

export function idToBytes(id: string): number[] {
  const norm = normalizeId(id);
  if (!norm) throw new Error('Invalid ID');
  let bits = 0n;
  for (const ch of norm) bits = (bits << 5n) | BigInt(ALPHABET.indexOf(ch));
  const bytes: number[] = [];
  for (let i = ID_BYTES - 1; i >= 0; i--) bytes.push(Number((bits >> BigInt(i * 8)) & 0xffn));
  return bytes;
}

export function bytesToId(bytes: number[]): string {
  let bits = 0n;
  for (const b of bytes) bits = (bits << 8n) | BigInt(b);
  let out = '';
  for (let i = ID_CHARS - 1; i >= 0; i--) out += ALPHABET[Number((bits >> BigInt(i * 5)) & 31n)];
  return out;
}

export function randomId(): string {
  const bytes = new Uint8Array(ID_BYTES);
  crypto.getRandomValues(bytes);
  return bytesToId(Array.from(bytes));
}

export function crc8(bytes: number[]): number {
  let crc = 0;
  for (const b of bytes) {
    crc ^= b;
    for (let i = 0; i < 8; i++) crc = crc & 0x80 ? ((crc << 1) ^ 0x07) & 0xff : (crc << 1) & 0xff;
  }
  return crc;
}
