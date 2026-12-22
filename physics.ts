import { APOTHEM, COLUMN, GATE, WELL } from './dimensions';

export interface Player { x: number; z: number; yaw: number; pitch: number; stair: boolean; phi: number }
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** 当たり判定込みの1歩。step は階・室が変わったときに呼ぶ */
export function advance(player: Player, dx: number, dz: number, step: (dFloor: number, dRoom: number) => void) {
  let x = player.x + dx, z = player.z + dz;
  const r = Math.hypot(x, z);
  const angle = Math.atan2(x, z); // 南(+z)が0
  if (player.stair) {
    const clamped = Math.min(Math.max(r, COLUMN + 0.35), WELL - 0.2);
    const phi = player.phi + wrap(angle - player.phi);
    if (r > WELL - 0.2 && Math.abs(wrap(angle)) < GATE && Math.abs(player.phi) < GATE + 0.15) {
      // 入口から床へ降りる
      player.stair = r < WELL + 0.35; player.phi = wrap(angle);
    } else {
      x *= clamped / r; z *= clamped / r;
      player.yaw += phi - player.phi; // 螺旋に沿って向きも回す
      player.phi = phi;
    }
    // 半周を越えたら次の階として数える
    if (player.phi > Math.PI) { player.phi -= Math.PI * 2; step(1, 0); }
    else if (player.phi < -Math.PI) { player.phi += Math.PI * 2; step(-1, 0); }
  } else {
    if (r < WELL + 0.35) {
      if (Math.abs(angle) < GATE) { player.stair = true; player.phi = angle; }
      else { x *= (WELL + 0.35) / r; z *= (WELL + 0.35) / r; }
    }
    // 六角形の壁。東西のアーチ(|z|<1.25)は通り抜けられる
    const arch = Math.abs(player.z) < 1.25 && Math.abs(player.x) > APOTHEM - 1;
    if (arch) z = Math.min(1.25, Math.max(-1.25, z));
    for (let i = 0; i < 6; i++) {
      const th = (i * Math.PI) / 3, c = Math.cos(th), s = Math.sin(th);
      if ((i === 0 || i === 3) && Math.abs(z) < 1.25) continue;
      const over = x * c + z * s - (APOTHEM - 0.8);
      if (over > 0) { x -= over * c; z -= over * s; }
    }
    if (x > APOTHEM) { x -= 2 * APOTHEM; step(0, 1); }
    else if (x < -APOTHEM) { x += 2 * APOTHEM; step(0, -1); }
  }
  player.x = x; player.z = z;
}
