import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { SHELVES, VOLUMES, move, Loc } from './address';
import { advance } from './physics';
import {
  APOTHEM, BOOK_W, COLUMN, EYE, FLOOR_H, GATE, SIDE, WALL_ANGLES, WELL,
  getState, input, openBook, player, shelfY, step, useStore, volumeOffset,
} from './store';

const RANGE = 2; // 前後2階・2室を展開
const CELLS: [number, number][] = [];
for (let f = -RANGE; f <= RANGE; f++) for (let r = -RANGE; r <= RANGE; r++) CELLS.push([f, r]);
const PER_CELL = 4 * SHELVES * VOLUMES;
const origin = (f: number, r: number) => new THREE.Vector3(r * 2 * APOTHEM, f * FLOOR_H, 0);

/** 同じ形を各チャンクへ配るインスタンス群 */
function Instances({ geo, mat, local }: { geo: THREE.BufferGeometry; mat: THREE.Material; local: THREE.Matrix4[] }) {
  const ref = useRef<THREE.InstancedMesh>(null!);
  useLayoutEffect(() => {
    const m = new THREE.Matrix4(), t = new THREE.Matrix4();
    let n = 0;
    for (const [f, r] of CELLS) {
      const o = origin(f, r); t.makeTranslation(o.x, o.y, o.z);
      for (const l of local) ref.current.setMatrixAt(n++, m.multiplyMatrices(t, l));
    }
    ref.current.instanceMatrix.needsUpdate = true;
  }, [local]);
  return <instancedMesh ref={ref} args={[geo, mat, CELLS.length * local.length]} frustumCulled={false} />;
}
const mat4 = (x: number, y: number, z: number, ry = 0, sx = 1, sy = 1, sz = 1) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(sx, sy, sz));
/** 壁の法線角 th の位置に、壁に沿った箱を置く */
const onWall = (th: number, dist: number, along: number, y: number, len: number, h: number, depth: number) =>
  mat4(Math.cos(th) * dist - Math.sin(th) * along, y, Math.sin(th) * dist + Math.cos(th) * along, -th - Math.PI / 2, len, h, depth);

function hash(s: number) { s = Math.imul(s ^ (s >>> 16), 0x45d9f3b); s = Math.imul(s ^ (s >>> 16), 0x45d9f3b); return (s ^ (s >>> 16)) >>> 0; }
const seedOf = (l: Loc) => hash(Number(l.sect % 1000003n) ^ hash(l.floor * 131 + l.room));
const LEATHER = ['#5a1f1a', '#6e3b1f', '#2f4434', '#24344f', '#4a2a48', '#7a5a2a', '#3a2a20', '#63221f', '#1f3d42'].map((c) => new THREE.Color(c));

function Books() {
  const { loc } = useStore();
  const ref = useRef<THREE.InstancedMesh>(null!);
  const geo = useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ roughness: 0.7 }), []);
  useLayoutEffect(() => {
    const c = new THREE.Color();
    let n = 0;
    for (const [f, r] of CELLS) {
      const seed = seedOf(move(loc, f, r)); // 場所ごとに決まった見た目
      for (let w = 0; w < 4; w++) for (let s = 0; s < SHELVES; s++) for (let v = 0; v < VOLUMES; v++) {
        const k = hash(seed + w * 977 + s * 113 + v);
        const h = 0.38 + ((k >>> 8) % 100) / 1000;
        const m = onWall(WALL_ANGLES[w], APOTHEM - 0.28, volumeOffset(v), shelfY(s) - 0.24 + h / 2, BOOK_W * 0.86, h, 0.32);
        const o = origin(f, r); m.premultiply(new THREE.Matrix4().makeTranslation(o.x, o.y, o.z));
        ref.current.setMatrixAt(n, m);
        ref.current.setColorAt(n++, c.copy(LEATHER[k % LEATHER.length]));
      }
    }
    ref.current.instanceMatrix.needsUpdate = true;
    ref.current.instanceColor!.needsUpdate = true;
  }, [loc]);
  return <instancedMesh ref={ref} args={[geo, mat, CELLS.length * PER_CELL]} frustumCulled={false} />;
}

function Architecture() {
  const a = useMemo(() => {
    const box = new THREE.BoxGeometry(1, 1, 1);
    const std = (color: string, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...extra });
    // 床: 中央に吹き抜けのある六角形
    const shape = new THREE.Shape();
    const R = SIDE;
    for (let i = 0; i < 6; i++) { const t = ((i * 60 + 30) * Math.PI) / 180; shape[i ? 'lineTo' : 'moveTo'](Math.cos(t) * R, Math.sin(t) * R); }
    const hole = new THREE.Path(); hole.absarc(0, 0, WELL, 0, Math.PI * 2, true); shape.holes.push(hole);
    const floor = new THREE.ExtrudeGeometry(shape, { depth: 0.2, bevelEnabled: false, curveSegments: 24 });
    floor.rotateX(Math.PI / 2);

    const shelves: THREE.Matrix4[] = [], walls: THREE.Matrix4[] = [], trims: THREE.Matrix4[] = [], lamps: THREE.Matrix4[] = [];
    for (const th of WALL_ANGLES) {
      walls.push(onWall(th, APOTHEM, 0, FLOOR_H / 2, SIDE, FLOOR_H, 0.16));
      for (let s = 0; s <= SHELVES; s++) shelves.push(onWall(th, APOTHEM - 0.28, 0, shelfY(s) + 0.32, VOLUMES * BOOK_W + 0.2, 0.07, 0.42));
      for (const e of [-1, 1]) shelves.push(onWall(th, APOTHEM - 0.28, e * (VOLUMES * BOOK_W / 2 + 0.1), 1.6, 0.12, 3.2, 0.46));
    }
    // 東西のアーチ壁(隣のチャンクと重ねて共有)
    const face = new THREE.Shape();
    face.moveTo(-SIDE / 2, 0); face.lineTo(-1.5, 0); face.lineTo(-1.5, 2.05);
    face.absarc(0, 2.05, 1.5, Math.PI, 0, true);
    face.lineTo(1.5, 0); face.lineTo(SIDE / 2, 0); face.lineTo(SIDE / 2, FLOOR_H); face.lineTo(-SIDE / 2, FLOOR_H);
    const archWall = new THREE.ExtrudeGeometry(face, { depth: 0.3, bevelEnabled: false, curveSegments: 20 });
    archWall.translate(0, 0, -0.15);
    const ring = new THREE.TorusGeometry(1.5, 0.13, 8, 24, Math.PI);
    const arches: THREE.Matrix4[] = [], rings: THREE.Matrix4[] = [];
    for (const th of [0, Math.PI]) {
      arches.push(onWall(th, APOTHEM, 0, 0, 1, 1, 1));
      rings.push(onWall(th, APOTHEM - 0.17, 0, 2.05, 1, 1, 1));
      for (const e of [-1, 1]) {
        trims.push(onWall(th, APOTHEM - 0.17, e * 1.5, 1.025, 0.26, 2.05, 0.26));
        lamps.push(onWall(th, APOTHEM - 0.3, e * 2.3, 2.4, 0.22, 0.32, 0.22));
      }
    }
    // 吹き抜けの手すり(南側に階段の入口)
    const rail: THREE.Matrix4[] = [];
    for (let i = 0; i < 36; i++) {
      const t = (i / 36) * Math.PI * 2, d = Math.atan2(Math.sin(t), Math.cos(t));
      if (Math.abs(d) < GATE) continue;
      const x = Math.sin(t) * (WELL + 0.08), z = Math.cos(t) * (WELL + 0.08);
      rail.push(mat4(x, 0.5, z, t, 0.08, 1, 0.08), mat4(x, 1.02, z, t, 0.6, 0.09, 0.12));
    }
    // 螺旋階段: 1周で1階ぶん
    const stairs: THREE.Matrix4[] = [];
    const STEPS = 24, r = (WELL + COLUMN) / 2, len = WELL - COLUMN;
    for (let i = 0; i < STEPS; i++) {
      const t = (i / STEPS) * Math.PI * 2;
      stairs.push(mat4(Math.sin(t) * r, (i / STEPS) * FLOOR_H - 0.09, Math.cos(t) * r, t + Math.PI / 2, len, 0.14, 0.62));
    }
    const column = new THREE.CylinderGeometry(COLUMN, COLUMN, FLOOR_H, 12);
    column.translate(0, FLOOR_H / 2, 0);
    return {
      box, floor, column, archWall, ring, arches, rings, shelves, walls, trims, lamps, rail, stairs,
      floorMat: std('#4b3a2c'), wallMat: std('#2b2119'), wood: std('#6b4424'), stone: std('#8a7a62'),
      brass: std('#b08a46', { metalness: 0.6, roughness: 0.4 }),
      glow: new THREE.MeshBasicMaterial({ color: '#ffd28a' }),
      one: [new THREE.Matrix4()],
    };
  }, []);
  return (
    <>
      <Instances geo={a.floor} mat={a.floorMat} local={a.one} />
      <Instances geo={a.column} mat={a.stone} local={a.one} />
      <Instances geo={a.box} mat={a.wallMat} local={a.walls} />
      <Instances geo={a.archWall} mat={a.wallMat} local={a.arches} />
      <Instances geo={a.ring} mat={a.stone} local={a.rings} />
      <Instances geo={a.box} mat={a.wood} local={a.shelves} />
      <Instances geo={a.box} mat={a.stone} local={a.trims} />
      <Instances geo={a.box} mat={a.brass} local={a.rail} />
      <Instances geo={a.box} mat={a.stone} local={a.stairs} />
      <Instances geo={a.box} mat={a.glow} local={a.lamps} />
    </>
  );
}

/** シーンの初回描画が終わったことを親へ通知 */
function FirstFrame({ onReady }: { onReady: () => void }) {
  const done = useRef(false);
  useFrame(() => {
    if (!done.current) {
      done.current = true;
      requestAnimationFrame(onReady);
    }
  });
  return null;
}

/** ワープ先の本を光らせる */
function Highlight() {
  const { target } = useStore();
  const ref = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => { if (ref.current) (ref.current.material as THREE.MeshBasicMaterial).opacity = 0.45 + 0.3 * Math.sin(clock.elapsedTime * 4); });
  if (!target) return null;
  const m = onWall(WALL_ANGLES[target.wall], APOTHEM - 0.46, volumeOffset(target.vol), shelfY(target.shelf), BOOK_W * 1.15, 0.54, 0.05);
  const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  m.decompose(p, q, s);
  return (
    <mesh ref={ref} position={p} quaternion={q} scale={s}>
      <boxGeometry />
      <meshBasicMaterial color="#ffe9a8" transparent depthWrite={false} />
    </mesh>
  );
}

function Controls() {
  const { camera, gl } = useThree();
  const lamp = useRef<THREE.PointLight>(null!);
  useEffect(() => {
    const el = gl.domElement;
    let id: number | null = null, lx = 0, ly = 0, moved = 0;
    const down = (e: PointerEvent) => { if (id !== null) return; id = e.pointerId; lx = e.clientX; ly = e.clientY; moved = 0; el.setPointerCapture(id); };
    const drag = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      const dx = e.clientX - lx, dy = e.clientY - ly;
      lx = e.clientX; ly = e.clientY; moved += Math.abs(dx) + Math.abs(dy);
      player.yaw -= dx * 0.005;
      player.pitch = Math.max(-1.3, Math.min(1.3, player.pitch - dy * 0.004));
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      id = null;
      if (moved < 8 && e.type === 'pointerup') pick(e);
    };
    // 本棚の平面と視線の交点から本を特定する
    const pick = (e: PointerEvent) => {
      if (player.stair && Math.abs(player.phi) > 0.6) return;
      const rect = el.getBoundingClientRect();
      const ray = new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1), camera);
      const { origin: o, direction: d } = ray.ray;
      for (let w = 0; w < 4; w++) {
        const c = Math.cos(WALL_ANGLES[w]), s = Math.sin(WALL_ANGLES[w]);
        const speed = d.x * c + d.z * s;
        if (speed <= 0) continue;
        const t = (APOTHEM - 0.44 - (o.x * c + o.z * s)) / speed;
        if (t <= 0 || t > 14) continue;
        const along = -(o.x + d.x * t) * s + (o.z + d.z * t) * c;
        const y = o.y + d.y * t;
        const vol = Math.floor(along / BOOK_W + 16);
        const shelf = Math.round((shelfY(0) - y) / 0.58);
        if (vol >= 0 && vol < VOLUMES && shelf >= 0 && shelf < SHELVES) {
          const tg = getState().target;
          const hit = tg && tg.wall === w && tg.shelf === shelf && tg.vol === vol;
          openBook({ wall: w, shelf, vol, page: hit ? tg.page : 0 }, hit ? tg.mark : undefined);
          return;
        }
      }
    };
    const kd = (e: KeyboardEvent) => { if (!(e.target as HTMLElement).matches('input,textarea')) input.keys.add(e.code); };
    const ku = (e: KeyboardEvent) => input.keys.delete(e.code);
    const blur = () => input.keys.clear();
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', drag);
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    addEventListener('keydown', kd); addEventListener('keyup', ku); addEventListener('blur', blur);
    return () => {
      el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', drag);
      el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up);
      removeEventListener('keydown', kd); removeEventListener('keyup', ku); removeEventListener('blur', blur);
    };
  }, [camera, gl]);

  useFrame((_, dt) => {
    const st = getState();
    if (!st.menu && !st.reader) {
      const k = (...c: string[]) => (c.some((x) => input.keys.has(x)) ? 1 : 0);
      let fwd = -input.y + k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown');
      let side = input.x + k('KeyD') - k('KeyA');
      player.yaw += (k('ArrowLeft', 'KeyQ') - k('ArrowRight', 'KeyE')) * dt * 1.8;
      const len = Math.hypot(fwd, side);
      if (len > 0.05) {
        if (len > 1) { fwd /= len; side /= len; }
        const v = 4.2 * Math.min(dt, 0.05), s = Math.sin(player.yaw), c = Math.cos(player.yaw);
        advance(player, (-s * fwd + c * side) * v, (-c * fwd - s * side) * v, step);
      }
    }
    const y = player.stair ? (player.phi / (Math.PI * 2)) * FLOOR_H : 0;
    camera.position.set(player.x, y + EYE, player.z);
    camera.rotation.set(player.pitch, player.yaw, 0, 'YXZ');
    lamp.current.position.set(player.x, y + 2.8, player.z);
  });
  return <pointLight ref={lamp} color="#ffd9a0" intensity={28} distance={20} decay={1.6} />;
}

export default function World() {
  const [loaded, setLoaded] = useState(false);
  return (
    <>
    <Canvas camera={{ fov: 72, near: 0.1, far: 80 }} dpr={[1, 1.75]} style={{ touchAction: 'none' }}>
      <color attach="background" args={['#0b0806']} />
      <fog attach="fog" args={['#0b0806', 10, 42]} />
      <hemisphereLight args={['#ffe6c0', '#241a12', 1.1]} />
      <Architecture />
      <Books />
      <Highlight />
      <Controls />
      <FirstFrame onReady={() => setLoaded(true)} />
    </Canvas>
    {!loaded && <div className="loading-screen" role="status" aria-live="polite">
      <div className="loading-content">
        <div className="loading-spinner" aria-hidden="true" />
        <h1>バベル図書館</h1>
        <p>図書館を準備しています…</p>
        <span>初回の読み込みには時間がかかることがあります。</span>
      </div>
    </div>}
    </>
  );
}
