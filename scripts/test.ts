import { strict as assert } from 'node:assert';
import { N, PAGE_LEN, SPACE, pageAt, indexOf, makePage, symbolsToChars, codePointToSymbol, symbolToCodePoint } from '../src/engine';
import { fromIndex, toIndex, formatAddress, parseAddress, move, SECTS, letters } from '../src/address';

for (let i = 0; i < N; i += 97) assert.equal(codePointToSymbol(symbolToCodePoint(i)), i);
const samples = [0n, 1n, 2n, SPACE - 1n, SPACE / 3n];
for (const i of samples) assert.equal(indexOf(pageAt(i)), i);
const a = pageAt(0n), b = pageAt(1n);
const same = a.filter((v, k) => v === b[k]).length;
assert.ok(same < 5, `隣接ページが似すぎ: ${same}`);
const text = '吾輩は猫である。🐈‍⬛👨‍👩‍👧🏴󠁧󠁢󠁥󠁮󠁧󠁿 𠮷野家\nمرحبا';
for (const pad of ['random', 'blank'] as const) {
  const p = makePage(text, pad);
  const addr = fromIndex(indexOf(p.symbols));
  const s = formatAddress(addr);
  const { loc, book } = parseAddress(s, { sect: 0n, floor: 0, room: 0 });
  const got = symbolsToChars(pageAt(toIndex({ ...loc, ...book! })));
  assert.equal(got.slice(p.offset, p.offset + p.length).join(''), text);
  console.log(pad, '住所の長さ', s.length);
}
const top = { sect: 5n, floor: 0, room: 0 };
assert.deepEqual(move(move(top, 0, -1), 0, 1), top);
assert.deepEqual(move(move({ sect: 0n, floor: 0, room: 0 }, -1, 0), 1, 0), { sect: 0n, floor: 0, room: 0 });
let t = performance.now(); for (let i = 0; i < 20; i++) pageAt(SPACE / 7n + BigInt(i));
console.log('N', N, 'SECT桁', letters(SECTS - 1n).length, '順変換ms', (performance.now() - t) / 20);
t = performance.now(); for (let i = 0; i < 20; i++) indexOf(a); console.log('逆変換ms', (performance.now() - t) / 20, PAGE_LEN);
console.log('OK');

// ---- 移動と当たり判定 ----
import { advance } from '../src/physics';
const p = { x: 0, z: 5.2, yaw: 0, pitch: 0, stair: false, phi: 0 };
let fl = 0, rm = 0;
const st = (f: number, r: number) => { fl += f; rm += r; };
const walk = (n: number, yaw?: number) => { if (yaw !== undefined) p.yaw = yaw; for (let i = 0; i < n; i++) advance(p, -Math.sin(p.yaw) * 0.1, -Math.cos(p.yaw) * 0.1, st); };
walk(32, 0); assert.ok(p.stair, '南の入口から階段に乗る');
walk(130, -Math.PI / 2); assert.ok(fl >= 1, `右へ進むと上る: ${fl}`);
walk(260, Math.atan2(Math.cos(p.phi), -Math.sin(p.phi))); assert.ok(fl <= -0, `反転すると下る: ${fl}`);
Object.assign(p, { x: 0, z: 5.2, stair: false, phi: 0 }); rm = 0;
Object.assign(p, { x: 4, z: 0 }); walk(60, -Math.PI / 2);
assert.equal(rm, 1, '東のアーチで隣室へ');
Object.assign(p, { x: 0, z: 6.5, stair: false }); walk(100, -Math.PI / 2);
assert.ok(Math.abs(p.x) <= 8 && rm === 1, '壁は抜けない');
console.log('移動 OK');
