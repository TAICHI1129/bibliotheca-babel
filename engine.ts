/**
 * Babel-Unicode 変換エンジン
 * 住所(整数) <-> 1ページ(記号1000個) の全単射。
 * 住所を N 進 1000 桁にして、文字配列を半分ずつ使う Feistel 網で混ぜる。
 */
import { RANGES } from './ranges';

export const PAGE_LEN = 1000;
const HALF = PAGE_LEN / 2;
const ROUNDS = 6;

// ---- 文字表 ----
const starts: number[] = [];
let total = 0;
for (const [a, b] of RANGES) { starts.push(total); total += b - a + 1; }
export const N = total;

export function symbolToCodePoint(i: number): number {
  let lo = 0, hi = starts.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (starts[m] <= i) lo = m; else hi = m - 1; }
  return RANGES[lo][0] + (i - starts[lo]);
}
export function codePointToSymbol(cp: number): number {
  let lo = 0, hi = RANGES.length - 1;
  while (lo <= hi) {
    const m = (lo + hi) >> 1, [a, b] = RANGES[m];
    if (cp < a) hi = m - 1; else if (cp > b) lo = m + 1; else return starts[m] + (cp - a);
  }
  return -1;
}

// ---- ラウンド関数 (PRF)。変更すると全住所がずれる ----
function roundStream(half: Uint32Array, round: number): Uint32Array {
  let a = 0x9e3779b9 ^ round, b = 0x243f6a88, c = 0xb7e15162, d = 0xdeadbeef;
  for (let i = 0; i < half.length; i++) {
    const k = half[i];
    a = b ^ Math.imul(a ^ k, 597399067);
    b = c ^ Math.imul(b ^ k, 2869860233);
    c = d ^ Math.imul(c ^ k, 951274213);
    d = a ^ Math.imul(d ^ k, 2716044179);
  }
  a = Math.imul(c ^ (a >>> 18), 597399067);
  b = Math.imul(d ^ (b >>> 22), 2869860233);
  c = Math.imul(a ^ (c >>> 17), 951274213);
  d = Math.imul(b ^ (d >>> 19), 2716044179);
  const out = new Uint32Array(HALF);
  for (let i = 0; i < HALF; i++) { // sfc32
    const t = (((a + b) | 0) + d) | 0;
    d = (d + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (((c << 21) | (c >>> 11)) + t) | 0;
    out[i] = (t >>> 0) % N;
  }
  return out;
}

function feistel(src: Uint32Array, inverse: boolean): Uint32Array {
  let L = src.slice(0, HALF), R = src.slice(HALF);
  for (let n = 0; n < ROUNDS; n++) {
    if (!inverse) {
      const f = roundStream(R, n);
      for (let i = 0; i < HALF; i++) L[i] = (L[i] + f[i]) % N;
      [L, R] = [R, L];
    } else {
      [L, R] = [R, L];
      const f = roundStream(R, ROUNDS - 1 - n);
      for (let i = 0; i < HALF; i++) L[i] = (L[i] - f[i] + N) % N;
    }
  }
  const out = new Uint32Array(PAGE_LEN);
  out.set(L); out.set(R, HALF);
  return out;
}

// ---- BigInt <-> N進 (分割統治) ----
const pows = new Map<number, bigint>();
const npow = (k: number) => { let v = pows.get(k); if (v === undefined) pows.set(k, (v = BigInt(N) ** BigInt(k))); return v; };
function toDigits(x: bigint, out: Uint32Array, from: number, len: number) {
  if (len <= 4) {
    for (let i = from + len - 1; i >= from; i--) { out[i] = Number(x % BigInt(N)); x /= BigInt(N); }
    return;
  }
  const low = len >> 1, p = npow(low);
  toDigits(x / p, out, from, len - low);
  toDigits(x % p, out, from + len - low, low);
}
function fromDigits(d: Uint32Array, from: number, len: number): bigint {
  if (len <= 4) { let x = 0n; for (let i = from; i < from + len; i++) x = x * BigInt(N) + BigInt(d[i]); return x; }
  const low = len >> 1;
  return fromDigits(d, from, len - low) * npow(low) + fromDigits(d, from + len - low, low);
}

export const SPACE = npow(PAGE_LEN); // 全ページ数

/** 住所番号 -> ページの記号列 */
export function pageAt(index: bigint): Uint32Array {
  const d = new Uint32Array(PAGE_LEN);
  toDigits(((index % SPACE) + SPACE) % SPACE, d, 0, PAGE_LEN);
  return feistel(d, false);
}
/** ページの記号列 -> 住所番号 */
export function indexOf(symbols: Uint32Array): bigint {
  return fromDigits(feistel(symbols, true), 0, PAGE_LEN);
}
export const symbolsToChars = (s: Uint32Array) => Array.from(s, (i) => String.fromCodePoint(symbolToCodePoint(i)));

export interface SearchPage { symbols: Uint32Array; offset: number; length: number }
/** 文章を含むページを作る。pad='random' は前後をランダム文字、'blank' は空白 */
export function makePage(text: string, pad: 'random' | 'blank'): SearchPage {
  const chars = Array.from(text.replace(/\r\n?/g, '\n'));
  if (!chars.length) throw new Error('文章を入力してください');
  if (chars.length > PAGE_LEN) throw new Error(`1ページは${PAGE_LEN}文字までです（現在 ${chars.length}）`);
  const body = chars.map((ch) => {
    const s = codePointToSymbol(ch.codePointAt(0)!);
    if (s < 0) throw new Error(`図書館にない文字があります: U+${ch.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}`);
    return s;
  });
  const symbols = new Uint32Array(PAGE_LEN);
  let offset = 0;
  if (pad === 'blank') symbols.fill(codePointToSymbol(32));
  else {
    const rnd = new Uint32Array(PAGE_LEN + 1);
    crypto.getRandomValues(rnd);
    for (let i = 0; i < PAGE_LEN; i++) symbols[i] = rnd[i] % N;
    offset = rnd[PAGE_LEN] % (PAGE_LEN - body.length + 1);
  }
  symbols.set(body, offset);
  return { symbols, offset, length: body.length };
}
