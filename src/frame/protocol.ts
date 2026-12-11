// YDOTCODE card-frame protocol (draft): 4 corner dots locate the card, 1-6 code dots sit in
// fixed slots around the edge. The pattern of filled slots is a number plus a check value.
// Corner dot at top-left is larger, so a card can never be read rotated or mirrored.

export const SLOTS = 24;
export const MIN_K = 1;
export const MAX_K = 6;

export type LayoutId = 'landscape' | 'portrait' | 'square';
/** Slots per edge, clockwise from the top-left corner: top, right, bottom, left. */
export const LAYOUTS: Record<LayoutId, [number, number, number, number]> = {
  landscape: [7, 5, 7, 5],
  portrait: [5, 7, 5, 7],
  square: [6, 6, 6, 6],
};
export const LAYOUT_IDS: LayoutId[] = ['landscape', 'portrait', 'square'];

export function pickLayout(cw: number, ch: number): LayoutId {
  const r = cw / ch;
  return r > 1.15 ? 'landscape' : r < 0.87 ? 'portrait' : 'square';
}

export interface Slot {
  u: number; // 0..1 across the rectangle through the corner-dot centres
  v: number;
}

/** Slot positions in order, clockwise from the top-left, in card-normalised coordinates. */
export function slotPositions(layout: LayoutId): Slot[] {
  const [t, r, b, l] = LAYOUTS[layout];
  const out: Slot[] = [];
  for (let j = 0; j < t; j++) out.push({ u: (j + 1) / (t + 1), v: 0 });
  for (let j = 0; j < r; j++) out.push({ u: 1, v: (j + 1) / (r + 1) });
  for (let j = 0; j < b; j++) out.push({ u: 1 - (j + 1) / (b + 1), v: 1 });
  for (let j = 0; j < l; j++) out.push({ u: 0, v: 1 - (j + 1) / (l + 1) });
  return out;
}

const C: number[][] = [];
for (let n = 0; n <= SLOTS; n++) {
  C[n] = [];
  for (let k = 0; k <= n; k++) C[n][k] = k === 0 || k === n ? 1 : C[n - 1][k - 1] + C[n - 1][k];
}
const binom = (n: number, k: number): number => (k < 0 || k > n ? 0 : C[n][k]);

export interface Capacity {
  k: number;
  combos: number;
  totalBits: number;
  checkBits: number;
  payloadBits: number;
  maxNumber: number;
}

export function capacity(k: number): Capacity {
  const combos = binom(SLOTS, k);
  const totalBits = Math.floor(Math.log2(combos));
  const checkBits = Math.min(7, totalBits >> 1);
  const payloadBits = totalBits - checkBits;
  return { k, combos, totalBits, checkBits, payloadBits, maxNumber: 2 ** payloadBits - 1 };
}

const checkOf = (n: number, bits: number): number => (bits <= 0 ? 0 : (Math.imul(n + 1, 0x9e3779b1) >>> 0) >>> (32 - bits));

function unrank(value: number, k: number): number[] {
  const pos: number[] = [];
  let v = value;
  for (let i = k; i >= 1; i--) {
    let c = i - 1;
    while (binom(c + 1, i) <= v) c++;
    v -= binom(c, i);
    pos.push(c);
  }
  return pos.sort((a, b) => a - b);
}

function rank(pos: number[]): number {
  let r = 0;
  pos.forEach((c, i) => (r += binom(c, i + 1)));
  return r;
}

/** Slot flags (length SLOTS) for a number, or null if the number does not fit with k code dots. */
export function encodeSlots(n: number, k: number): boolean[] | null {
  if (!Number.isInteger(n) || n < 0 || k < MIN_K || k > MAX_K) return null;
  const cap = capacity(k);
  if (n > cap.maxNumber) return null;
  const value = n * 2 ** cap.checkBits + checkOf(n, cap.checkBits);
  const flags = new Array<boolean>(SLOTS).fill(false);
  for (const p of unrank(value, k)) flags[p] = true;
  return flags;
}

export interface DecodedSlots {
  number: number;
  k: number;
}

export function decodeSlots(flags: ArrayLike<boolean | number>): DecodedSlots | null {
  const pos: number[] = [];
  for (let i = 0; i < SLOTS; i++) if (flags[i]) pos.push(i);
  const k = pos.length;
  if (k < MIN_K || k > MAX_K) return null;
  const cap = capacity(k);
  const value = rank(pos);
  if (value >= 2 ** cap.totalBits) return null;
  const check = value % 2 ** cap.checkBits;
  const n = Math.floor(value / 2 ** cap.checkBits);
  if (checkOf(n, cap.checkBits) !== check) return null;
  return { number: n, k };
}

export const formatCard = (n: number): string => String(n).padStart(4, '0');
