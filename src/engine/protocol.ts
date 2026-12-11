// YDOTCODE Draft 1 protocol (EXPERIMENTAL, unvalidated). See docs/protocol-draft-1.md.
//
// Marker = lattice of (dataCols+2) x (dataRows+2) nodes.
//  - three large "anchor" dots at the top-left, top-right and bottom-left corners
//  - one smaller "alignment" dot at the bottom-right corner
//  - the ring of nodes between the corners is left empty
//  - interior nodes carry data: dot present = 1, absent = 0
// Payload bytes: [header, id x5, crc8]; Reed-Solomon parity fills the rest of the grid.
// Bits are permuted and whitened with fixed pseudo-random sequences.

import { rsDecode, rsEncode } from './rs';
import { bytesToId, crc8, idToBytes, normalizeId } from './id';

export const PROTOCOL_VERSION = 1;
const PAYLOAD_BYTES = 7;

export interface Profile {
  id: number;
  name: string;
  dataCols: number;
  dataRows: number;
}

export const PROFILES: Profile[] = [
  { id: 0, name: 'Compact (12 x 8)', dataCols: 12, dataRows: 8 },
  { id: 1, name: 'Standard (14 x 10)', dataCols: 14, dataRows: 10 },
  { id: 2, name: 'Robust (16 x 12)', dataCols: 16, dataRows: 12 },
];

export function getProfile(id: number): Profile {
  const p = PROFILES.find((x) => x.id === id);
  if (!p) throw new Error(`Unknown profile ${id}`);
  return p;
}

export const cellCount = (p: Profile): number => p.dataCols * p.dataRows;
export const codewordBytes = (p: Profile): number => Math.floor(cellCount(p) / 8);
export const parityBytes = (p: Profile): number => codewordBytes(p) - PAYLOAD_BYTES;
export const latticeCols = (p: Profile): number => p.dataCols + 2;
export const latticeRows = (p: Profile): number => p.dataRows + 2;

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function permutation(count: number, profileId: number): number[] {
  const rnd = mulberry32(0x59444f54 + profileId * 7919);
  const perm = Array.from({ length: count }, (_, i) => i);
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [perm[i], perm[j]] = [perm[j], perm[i]];
  }
  return perm;
}

function whitening(count: number, profileId: number): number[] {
  const rnd = mulberry32(0x57484954 + profileId * 104729);
  return Array.from({ length: count }, () => (rnd() < 0.5 ? 0 : 1));
}

const headerByte = (profileId: number): number => ((PROTOCOL_VERSION & 0xf) << 4) | (profileId & 0xf);

/** Encode a short ID into data-cell values (1 = dot). Index = row * dataCols + col. */
export function encodeCells(idInput: string, profileId: number): Uint8Array {
  const id = normalizeId(idInput);
  if (!id) throw new Error('Invalid ID: expected 8 characters (0-9, A-Z without I, L, O, U)');
  const p = getProfile(profileId);
  const payload = [headerByte(p.id), ...idToBytes(id)];
  payload.push(crc8(payload));
  const cw = rsEncode(payload, parityBytes(p));
  const cells = cellCount(p);
  const white = whitening(cells, p.id);
  const perm = permutation(cells, p.id);
  const padRnd = mulberry32(0x50414431 + p.id);
  const bits: number[] = [];
  for (const byte of cw) for (let b = 7; b >= 0; b--) bits.push((byte >> b) & 1);
  while (bits.length < cells) bits.push(padRnd() < 0.5 ? 0 : 1);
  const out = new Uint8Array(cells);
  for (let k = 0; k < cells; k++) out[perm[k]] = bits[k] ^ white[k];
  return out;
}

export interface DecodedMarker {
  id: string;
  profileId: number;
  correctedBytes: number;
  parityBytes: number;
}

/** Decode data-cell values. Returns null (never a guess) if the checks fail. */
export function decodeCells(cells: ArrayLike<number>, profileId: number): DecodedMarker | null {
  const p = PROFILES.find((x) => x.id === profileId);
  if (!p || cells.length !== cellCount(p)) return null;
  const n = codewordBytes(p);
  const white = whitening(cellCount(p), p.id);
  const perm = permutation(cellCount(p), p.id);
  const bits: number[] = new Array(n * 8);
  for (let k = 0; k < n * 8; k++) bits[k] = (cells[perm[k]] ? 1 : 0) ^ white[k];
  const cw: number[] = [];
  for (let i = 0; i < n; i++) {
    let v = 0;
    for (let b = 0; b < 8; b++) v = (v << 1) | bits[i * 8 + b];
    cw.push(v);
  }
  const res = rsDecode(cw, parityBytes(p));
  if (!res) return null;
  const payload = res.data;
  if (payload.length !== PAYLOAD_BYTES) return null;
  if (payload[0] !== headerByte(p.id)) return null;
  if (crc8(payload.slice(0, PAYLOAD_BYTES - 1)) !== payload[PAYLOAD_BYTES - 1]) return null;
  return {
    id: bytesToId(payload.slice(1, 1 + 5)),
    profileId: p.id,
    correctedBytes: res.corrected,
    parityBytes: parityBytes(p),
  };
}
