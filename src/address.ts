/** 住所: SECT(ラテン文字・巨大) / FL(AAAA-ZZZZ) / RM / W / S / V / P */
import { SPACE } from './engine';

export const FLOORS = 26 ** 4, ROOMS = 100, WALLS = 4, SHELVES = 5, VOLUMES = 32, PAGES = 400;
export interface Loc { sect: bigint; floor: number; room: number }
export interface Book { wall: number; shelf: number; vol: number; page: number } // すべて0始まり
export type Address = Loc & Book;

const PER_ROOM = BigInt(WALLS * SHELVES * VOLUMES * PAGES);
const PER_SECT = BigInt(FLOORS) * BigInt(ROOMS) * PER_ROOM;
export const SECTS = (SPACE + PER_SECT - 1n) / PER_SECT;

export function toIndex(a: Address): bigint {
  const room = (a.sect * BigInt(FLOORS) + BigInt(a.floor)) * BigInt(ROOMS) + BigInt(a.room);
  return (room * PER_ROOM + BigInt(((a.wall * SHELVES + a.shelf) * VOLUMES + a.vol) * PAGES + a.page)) % SPACE;
}
export function fromIndex(i: bigint): Address {
  let rest = Number(i % PER_ROOM);
  let q = i / PER_ROOM;
  const page = rest % PAGES; rest = Math.floor(rest / PAGES);
  const vol = rest % VOLUMES; rest = Math.floor(rest / VOLUMES);
  const shelf = rest % SHELVES, wall = Math.floor(rest / SHELVES);
  const room = Number(q % BigInt(ROOMS)); q /= BigInt(ROOMS);
  const floor = Number(q % BigInt(FLOORS));
  return { sect: q / BigInt(FLOORS), floor, room, wall, shelf, vol, page };
}

/** 階・室の移動。繰り上がりは棟へ */
export function move(l: Loc, dFloor: number, dRoom: number): Loc {
  let room = l.room + dRoom, floor = l.floor + dFloor, sect = l.sect;
  floor += Math.floor(room / ROOMS); room = ((room % ROOMS) + ROOMS) % ROOMS;
  sect += BigInt(Math.floor(floor / FLOORS)); floor = ((floor % FLOORS) + FLOORS) % FLOORS;
  sect = ((sect % SECTS) + SECTS) % SECTS;
  return { sect, floor, room };
}

export function letters(n: bigint, width = 1): string {
  return Array.from(n.toString(26), (c) => String.fromCharCode(65 + parseInt(c, 26))).join('').padStart(width, 'A');
}
function fromLetters(s: string): bigint {
  let x = 0n;
  for (let i = 0; i < s.length; i += 8) {
    const part = s.slice(i, i + 8);
    let v = 0;
    for (const c of part) v = v * 26 + (c.charCodeAt(0) - 65);
    x = x * 26n ** BigInt(part.length) + BigInt(v);
  }
  return x;
}
export const shortSect = (s: bigint) => { const t = letters(s, 4); return t.length <= 10 ? t : `${t.slice(0, 4)}…${t.slice(-4)}`; };
const pad = (n: number, w: number) => String(n).padStart(w, '0');
export const floorName = (f: number) => letters(BigInt(f), 4);

export function formatAddress(a: Loc & Partial<Book>, short = false): string {
  let s = `SECT-${short ? shortSect(a.sect) : letters(a.sect, 4)} / FL-${floorName(a.floor)} / RM-${pad(a.room, 2)}`;
  if (a.wall !== undefined) s += ` / W-${a.wall + 1} / S-${a.shelf! + 1} / V-${pad(a.vol! + 1, 2)} / P-${pad(a.page! + 1, 3)}`;
  return s;
}

/** 住所文字列を読む。省略した階層は現在地を引き継ぐ。本の指定がなければ book=null */
export function parseAddress(input: string, here: Loc): { loc: Loc; book: Book | null } {
  const text = input.toUpperCase().replace(/\s+/g, ' ').trim();
  if (!text) throw new Error('住所を入力してください');
  const seen = new Map<string, string>();
  for (const part of text.split('/').map((p) => p.trim()).filter(Boolean)) {
    const m = /^(SECT|FL|RM|W|S|V|P) ?- ?([A-Z0-9]+)$/.exec(part);
    if (!m) throw new Error(`読めない部分があります: ${part.slice(0, 30)}`);
    seen.set(m[1], m[2]);
  }
  const num = (k: string, max: number, min: number) => {
    const v = seen.get(k)!;
    if (!/^\d+$/.test(v) || +v < min || +v > max) throw new Error(`${k} は ${min}〜${max} です`);
    return +v;
  };
  const alpha = (k: string) => {
    const v = seen.get(k)!;
    if (!/^[A-Z]+$/.test(v)) throw new Error(`${k} はラテン文字(A-Z)です`);
    return fromLetters(v);
  };
  const loc: Loc = { ...here };
  if (seen.has('SECT')) {
    if (seen.get('SECT')!.length > 5000) throw new Error('SECT が長すぎます');
    loc.sect = alpha('SECT');
    if (loc.sect >= SECTS) throw new Error('その棟は存在しません');
  }
  if (seen.has('FL')) { const f = alpha('FL'); if (f >= BigInt(FLOORS)) throw new Error('FL は4文字までです'); loc.floor = Number(f); }
  if (seen.has('RM')) loc.room = num('RM', ROOMS - 1, 0);
  let book: Book | null = null;
  if (['W', 'S', 'V', 'P'].some((k) => seen.has(k))) {
    const g = (k: string, max: number) => (seen.has(k) ? num(k, max, 1) - 1 : 0);
    book = { wall: g('W', WALLS), shelf: g('S', SHELVES), vol: g('V', VOLUMES), page: g('P', PAGES) };
  }
  return { loc, book };
}
