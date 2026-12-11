// Reed-Solomon over GF(256), primitive polynomial 0x11d, first consecutive root alpha^0.
// Codewords are byte arrays: data bytes first, parity bytes last.

const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
})();

const mul = (a: number, b: number): number => (a === 0 || b === 0 ? 0 : EXP[LOG[a] + LOG[b]]);
const div = (a: number, b: number): number => {
  if (b === 0) throw new Error('GF division by zero');
  return a === 0 ? 0 : EXP[(LOG[a] + 255 - LOG[b]) % 255];
};
const pow = (a: number, n: number): number => (n === 0 ? 1 : EXP[(LOG[a] * n) % 255]);

function generator(nsym: number): number[] {
  let g = [1];
  for (let i = 0; i < nsym; i++) {
    const next = new Array(g.length + 1).fill(0);
    for (let j = 0; j < g.length; j++) {
      next[j] ^= g[j];
      next[j + 1] ^= mul(g[j], EXP[i]);
    }
    g = next;
  }
  return g;
}

export function rsEncode(data: number[], nsym: number): number[] {
  if (nsym < 2 || data.length + nsym > 255) throw new Error('Invalid Reed-Solomon sizes');
  const gen = generator(nsym);
  const out = data.concat(new Array(nsym).fill(0));
  for (let i = 0; i < data.length; i++) {
    const c = out[i];
    if (c !== 0) for (let j = 1; j < gen.length; j++) out[i + j] ^= mul(gen[j], c);
  }
  return data.concat(out.slice(data.length));
}

function evalHigh(poly: number[], x: number): number {
  let y = poly[0];
  for (let i = 1; i < poly.length; i++) y = mul(y, x) ^ poly[i];
  return y;
}

function syndromes(r: number[], nsym: number): { S: number[]; any: boolean } {
  const S: number[] = [];
  let any = false;
  for (let j = 0; j < nsym; j++) {
    const s = evalHigh(r, EXP[j]);
    S.push(s);
    if (s !== 0) any = true;
  }
  return { S, any };
}

export interface RsResult {
  data: number[];
  corrected: number;
}

/** Returns null when the word cannot be corrected (too many errors). Never guesses. */
export function rsDecode(received: number[], nsym: number): RsResult | null {
  const n = received.length;
  const { S, any } = syndromes(received, nsym);
  if (!any) return { data: received.slice(0, n - nsym), corrected: 0 };

  // Berlekamp-Massey (polynomials stored lowest degree first)
  let C = [1];
  let B = [1];
  let L = 0;
  let m = 1;
  let b = 1;
  for (let k = 0; k < nsym; k++) {
    let d = S[k];
    for (let i = 1; i <= L; i++) d ^= mul(C[i] ?? 0, S[k - i]);
    if (d === 0) {
      m++;
      continue;
    }
    const T = C.slice();
    const coef = div(d, b);
    const need = Math.max(C.length, B.length + m);
    while (C.length < need) C.push(0);
    for (let i = 0; i < B.length; i++) C[i + m] ^= mul(coef, B[i]);
    if (2 * L <= k) {
      L = k + 1 - L;
      B = T;
      b = d;
      m = 1;
    } else {
      m++;
    }
  }
  while (C.length > L + 1 && C[C.length - 1] === 0) C.pop();
  if (2 * L > nsym) return null;

  // Chien search: error at degree position pos when C(alpha^-pos) == 0
  const positions: number[] = [];
  for (let pos = 0; pos < n; pos++) {
    const xinv = EXP[(255 - (pos % 255)) % 255];
    let y = 0;
    let xp = 1;
    for (let i = 0; i < C.length; i++) {
      y ^= mul(C[i], xp);
      xp = mul(xp, xinv);
    }
    if (y === 0) positions.push(pos);
  }
  if (positions.length !== L) return null;

  // Error evaluator Omega = S(x) * C(x) mod x^nsym
  const omega = new Array(nsym).fill(0);
  for (let i = 0; i < nsym; i++) {
    for (let j = 0; j < C.length && i + j < nsym; j++) omega[i + j] ^= mul(S[i], C[j]);
  }

  const out = received.slice();
  for (const pos of positions) {
    const X = EXP[pos % 255];
    const Xinv = EXP[(255 - (pos % 255)) % 255];
    let om = 0;
    let xp = 1;
    for (let i = 0; i < nsym; i++) {
      om ^= mul(omega[i], xp);
      xp = mul(xp, Xinv);
    }
    let dp = 0;
    for (let i = 1; i < C.length; i += 2) dp ^= mul(C[i], pow(Xinv, i - 1));
    if (dp === 0) return null;
    out[n - 1 - pos] ^= mul(X, div(om, dp));
  }

  if (syndromes(out, nsym).any) return null;
  return { data: out.slice(0, n - nsym), corrected: positions.length };
}
