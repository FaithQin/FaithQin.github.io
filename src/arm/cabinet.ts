// The claw machine's cabinet, in art pixels.
import { Grid } from '../pixel/grid.ts';

export type Key = 'left' | 'up' | 'down' | 'right' | 'grab';

/** The controls and the prize door on the front panel. The page puts real buttons over the keys. */
export const KEYS = {
  left: { x: 16, y: 266, w: 29, h: 27 },
  up: { x: 49, y: 266, w: 29, h: 27 },
  down: { x: 82, y: 266, w: 29, h: 27 },
  right: { x: 115, y: 266, w: 29, h: 27 },
  grab: { x: 166, y: 266, w: 126, h: 27 },
  door: { x: 313, y: 262, w: 46, h: 37 },
};

const GLASS = { left: 10, top: 29, right: 359, bottom: 258 };
// Where the shelf ends, and the low walls on both sides of the toys. Drawn where they really are:
// claw.ts has the same shapes in millimetres.
const SHELF = { right: 189, top: 215 };
const WALLS = [
  { x: 188, w: 3, top: 164 },
  { x: 322, w: 3, top: 164 },
];
const SLOPES: [number, number][][] = [
  [[191, 256], [191, 238.5], [221, 256]],
  [[322, 256], [322, 238.5], [292, 256]],
];

/** Everything behind the toys and the arm: the hand reaches in from the front. */
export function backdrop(w: number, h: number): Grid {
  const g = new Grid(w, h);
  const { left, top, right, bottom } = GLASS;
  g.rect(left, top, right - left, bottom - top, 'v');
  for (let x = left; x < right; x += 24) g.rect(x, top, Math.min(12, right - x), bottom - top, 'V');
  // Small stars on the wallpaper
  for (let j = 0; j < 10; j++)
    for (let i = 0; i < 15; i++) {
      const x = left + 6 + i * 24 + (j % 2) * 12;
      const y = top + 12 + j * 26;
      if (x < right - 3 && y < bottom) g.rect(x - 1, y, 3, 1, 'W').rect(x, y - 1, 1, 3, 'W');
    }
  g.rect(left, top, right - left, 3, 'u');
  // The chute, and a sign pointing down it
  const [near, far] = WALLS;
  g.rect(far.x, far.top + 8, right - far.x, bottom - far.top, 'q').rect(far.x, far.top + 8, right - far.x, 3, 'k');
  g.rect(328, 143, 27, 24, 'k').rect(329, 144, 25, 22, 'b');
  // The floor of the bin, sloping up to both walls
  g.rect(near.x, bottom - 2, far.x - near.x, 2, 'u');
  for (const slope of SLOPES) {
    g.poly(slope, 'd');
    const [, top, foot] = slope;
    g.line(...top, ...foot, 'k').line(top[0], top[1] + 1, foot[0], foot[1] + 1, 'r');
  }
  // The shelf the arm is screwed to
  const deep = bottom - SHELF.top;
  g.rect(left, SHELF.top, SHELF.right - left, deep, 'k').rect(left, SHELF.top + 1, SHELF.right - left - 1, 3, '1');
  g.rect(left, SHELF.top + 4, SHELF.right - left - 1, deep - 4, '2');
  for (const y of [224, 234, 244, 254]) g.rect(left, y, SHELF.right - left - 1, 1, '3');
  for (const [x, y] of [[40, 229], [96, 239], [150, 229], [64, 249], [132, 249], [112, 227]]) g.rect(x, y, 14, 1, '3');
  return g;
}

/** The two low walls. Toys on their way down the chute pass behind the second one. */
export const walls = () =>
  WALLS.map(({ x, w, top }) => {
    const h = GLASS.bottom - top;
    const at = new Grid(w + 2, h).rect(0, 0, w + 2, h, 'k').rect(1, 1, w, h, 'C').rect(1, 1, 1, h, 'W');
    return { x: x - 1, y: top, at };
  });

/** The cabinet itself. Empty where the glass is. */
export function front(w: number, h: number): Grid {
  const g = new Grid(w, h);
  const { left, top, right, bottom } = GLASS;

  // Side posts
  for (const [x, n] of [[0, left], [right, w - right]]) {
    g.rect(x, 20, n, h - 24, 'k').rect(x + 1, 20, n - 2, h - 25, 'r').rect(x + 1, 20, 2, h - 25, 'R').rect(x + n - 3, 20, 2, h - 25, 'd');
  }

  // Sign
  g.rect(4, 0, w - 8, 29, 'k').rect(1, 2, w - 2, 27, 'k').rect(0, 5, w, 23, 'k');
  g.rect(4, 1, w - 8, 27, 'r').rect(2, 3, w - 4, 24, 'r').rect(1, 5, w - 2, 21, 'r').rect(4, 1, w - 8, 1, 'R').rect(2, 26, w - 4, 2, 'd');
  g.rect(9, 8, w - 18, 17, 'k').rect(10, 9, w - 20, 15, 'p').rect(10, 9, w - 20, 1, 'P');

  // Front panel
  g.rect(0, bottom, w, 45, 'k').rect(1, bottom + 1, w - 2, 43, 'r').rect(1, bottom + 1, w - 2, 1, 'R').rect(1, bottom + 41, w - 2, 3, 'd');
  for (const x of [6, w - 8]) for (const y of [bottom + 5, bottom + 37]) g.rect(x, y, 2, 2, 'd').set(x, y, 'R');
  const d = KEYS.door;
  g.rect(d.x - 1, d.y - 1, d.w + 2, d.h + 1, 'k').rect(d.x, d.y, d.w, d.h, 'f').rect(d.x + 2, d.y + 2, d.w - 4, d.h - 2, 'F');
  g.rect(d.x, d.y, d.w, 1, 'R').rect(d.x + 2, d.y + d.h - 3, d.w - 4, 3, 'd');
  // Feet
  for (const x of [8, w - 34]) g.rect(x, bottom + 45, 26, 2, 'k');

  // A shine on the glass
  for (const [x, n] of [[right - 46, 30], [right - 38, 30], [right - 20, 14]])
    for (let i = 0; i < n; i++) g.set(x - i, top + 8 + i, 'W').set(x - i + (n > 14 && x === right - 46 ? 1 : 0), top + 8 + i, 'W');
  return g;
}
