// ---- 建築の寸法 ----
export const APOTHEM = 8;                       // 中心から壁まで
export const SIDE = (2 * APOTHEM) / Math.sqrt(3); // 六角形の一辺
export const FLOOR_H = 4.2, WELL = 3.2, COLUMN = 0.45, EYE = 1.6, GATE = 0.42;
export const BOOK_W = 0.22;
export const WALL_ANGLES = [-120, -60, 60, 120].map((d) => (d * Math.PI) / 180); // W-1..W-4 (x,z 平面)
export const shelfY = (s: number) => 2.75 - s * 0.58; // S-1 が最上段
export const volumeOffset = (v: number) => (v - 15.5) * BOOK_W;
