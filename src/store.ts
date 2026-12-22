import { useSyncExternalStore } from 'react';
import { APOTHEM, EYE, WALL_ANGLES, shelfY, volumeOffset } from './dimensions';
import { Address, Book, FLOORS, Loc, formatAddress, move, parseAddress, toIndex } from './address';

export interface State {
  loc: Loc;
  menu: null | 'search' | 'warp' | 'help';
  reader: null | { address: Address; mark?: [number, number] };
  target: null | (Book & { mark?: [number, number] }); // 光らせる本
  warp: number; // ワープ演出の番号
  toast: string;
}
const KEY = 'babel-unicode-3d';
function initial(): Loc {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved) return parseAddress(saved, { sect: 0n, floor: 0, room: 0 }).loc;
  } catch { /* 保存なし */ }
  // 初回は適当な深い棟から
  const r = new Uint32Array(64); crypto.getRandomValues(r);
  let sect = 0n; for (const v of r) sect = (sect << 32n) | BigInt(v);
  return { sect, floor: r[0] % FLOORS, room: r[1] % 100 };
}
let state: State = { loc: initial(), menu: 'help', reader: null, target: null, warp: 0, toast: '' };
const subs = new Set<() => void>();
export const getState = () => state;
export function set(patch: Partial<State>) { state = { ...state, ...patch }; subs.forEach((f) => f()); }
export const useStore = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, getState);

/** プレイヤーの位置(描画の外に置く) */
export const player = { x: 0, z: 5.2, yaw: 0, pitch: 0, stair: false, phi: 0 };
export const input = { x: 0, y: 0, keys: new Set<string>() };

let saveTimer = 0;
function save() {
  clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => { try { localStorage.setItem(KEY, formatAddress(state.loc)); } catch { /* 無視 */ } }, 600);
}
export function step(dFloor: number, dRoom: number) { set({ loc: move(state.loc, dFloor, dRoom), target: null }); save(); }

/** ワープ。book があれば本の正面、'stair' なら数段下の階段、なければ踊り場 */
export function warpTo(loc: Loc, book: (Book & { mark?: [number, number] }) | null, how: 'book' | 'stair' = 'book') {
  if (book && how === 'book') {
    const th = WALL_ANGLES[book.wall];
    const along = volumeOffset(book.vol);
    const d = APOTHEM - 2.6;
    player.stair = false;
    player.x = Math.cos(th) * d - Math.sin(th) * along;
    player.z = Math.sin(th) * d + Math.cos(th) * along;
    player.yaw = Math.atan2(-Math.cos(th), -Math.sin(th));
    player.pitch = Math.atan2(shelfY(book.shelf) - EYE, 2.2);
  } else {
    // 階段の上、目的の階より少し下
    player.stair = true;
    player.phi = book ? -2.2 : 0;
    const r = 2.0;
    player.x = Math.sin(player.phi) * r; player.z = Math.cos(player.phi) * r;
    player.yaw = Math.atan2(-Math.cos(player.phi), Math.sin(player.phi));
    player.pitch = 0;
  }
  set({ loc, target: book, menu: null, reader: null, warp: state.warp + 1 });
  save();
}
export const openBook = (b: Book, mark?: [number, number]) => set({ reader: { address: { ...state.loc, ...b }, mark } });
export function toast(t: string) { set({ toast: t }); setTimeout(() => state.toast === t && set({ toast: '' }), 2200); }
export async function copy(text: string, label: string) {
  try { await navigator.clipboard.writeText(text); toast(`${label}をコピーしました`); }
  catch {
    const el = document.createElement('textarea'); el.value = text; document.body.appendChild(el); el.select();
    const ok = document.execCommand('copy'); el.remove();
    toast(ok ? `${label}をコピーしました` : 'コピーできませんでした');
  }
}
export { toIndex };
export * from './dimensions';

