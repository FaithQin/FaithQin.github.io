// On a phone held upright the claw machine turns into a handheld: the same machine on its screen,
// a pad to steer the claw with your thumb and one button to grab. It is printed like my SO-101,
// because with it you teleoperate the arm, the way I did to record its demonstrations.
import { Grid } from '../pixel/grid.ts';
import { base, BASE, door, GLASS, shine, WIDTH, type Box, type Key, type Look, type Shell } from './cabinet.ts';

/** When the page shows the handheld: a phone held upright. Narrow windows and tablets keep the cabinet. */
export const PHONE = '(pointer: coarse) and (max-width: 479px)';

/** What the sign on the handheld says before anything happens. */
export const SIGN = 'Grab a toy, then let go over the chute';

export type Way = Exclude<Key, 'grab'>;

/** The glass and the base under it, just where the cabinet has them. */
export const SCREEN = { left: GLASS.left, top: GLASS.top, right: GLASS.right, bottom: GLASS.bottom + BASE };
/** The middle of the pad. Its keys are as far from the bumper and the screen as from the bottom. */
export const PAD = { x: 84, y: 392 };
/** A thumb this close to the middle of the pad steers nowhere. */
const DEAD = 10;
const KEY = 44;
const HEIGHT = 485;
/** The body in its bumper, between its top and bottom edges. The bottom one sits down in the stand. */
export const BODY = { top: 5, bottom: 475 };
/** How wide the bumper is. */
const BUMPER = 5;
const BEZEL = { left: 7, top: 19, right: 362, bottom: 312 };
const STAND = { left: 14, top: 474, right: 355, bottom: 484 };
/** Where the sign is on the base: on the cabinet the keys are there. */
export const STRIP = { x: 16, y: 266, w: 276, h: 27 };

const KEYS: Record<Key, Box> = {
  left: { x: PAD.x - KEY * 1.5, y: PAD.y - KEY / 2, w: KEY, h: KEY },
  up: { x: PAD.x - KEY / 2, y: PAD.y - KEY * 1.5, w: KEY, h: KEY },
  down: { x: PAD.x - KEY / 2, y: PAD.y + KEY / 2, w: KEY, h: KEY },
  right: { x: PAD.x + KEY / 2, y: PAD.y - KEY / 2, w: KEY, h: KEY },
  grab: { x: 262, y: 354, w: 76, h: 76 },
};

// The pad is one plus-shaped piece in the gripper pads' coral: a bar across and a bar down through its middle.
const ACROSS = [PAD.x - KEY * 1.5, PAD.y - KEY / 2, PAD.x + KEY * 1.5 - 1, PAD.y + KEY / 2 - 1];
const DOWNWARD = [PAD.x - KEY / 2, PAD.y - KEY * 1.5, PAD.x + KEY / 2 - 1, PAD.y + KEY * 1.5 - 1];
/** How thick the pad is: its front side shows under each arm. */
const SIDE = 3;

/** The pad, lit from the top. An arm being pressed tips down into the body and goes dark. */
function pad(g: Grid, pressed: ReadonlySet<Key>) {
  const [al, at, ar] = ACROSS;
  const [dl, dt, dr] = DOWNWARD;
  // Its outline, then its front side, then its top face with light along the edges that face up.
  for (const [l, t, r, b] of [ACROSS, DOWNWARD]) g.rect(l, t, r - l + 1, b - t + 1, 'k');
  for (const [l, t, r, b] of [ACROSS, DOWNWARD]) g.rect(l + 1, t + 1, r - l - 1, b - t - 1, 'd');
  for (const [l, t, r, b] of [ACROSS, DOWNWARD]) g.rect(l + 1, t + 1, r - l - 1, b - t - 1 - SIDE, 'r');
  g.rect(al + 1, at + 1, dl - al - 1, 1, 'R').rect(dr + 1, at + 1, ar - dr - 1, 1, 'R').rect(dl + 1, dt + 1, dr - dl - 1, 1, 'R');
  for (const way of ['left', 'up', 'down', 'right'] as const) {
    const { x, y, w, h } = KEYS[way];
    // A pressed arm is darker, as if it tipped away from the light.
    if (pressed.has(way)) {
      const [l, r] = way === 'left' ? [x + 1, x + w - 1] : way === 'right' ? [x, x + w - 2] : [x + 1, x + w - 2];
      const [t, b] = way === 'up' ? [y + 1, y + h - 1] : way === 'down' ? [y, y + h - 2 - SIDE] : [y + 1, y + h - 2 - SIDE];
      g.rect(l, t, r - l + 1, b - t + 1, 'd');
    }
    // An arrow pointing out from the middle of the pad.
    const cx = x + w / 2 - 1;
    const cy = y + 19;
    for (let i = 0; i < 8; i++) {
      const n = i * 2 + 2;
      if (way === 'left') g.rect(cx - 3 + i, cy - i, 1, n, 'f');
      if (way === 'right') g.rect(cx + 4 - i, cy - i, 1, n, 'f');
      if (way === 'up') g.rect(cx - i, cy - 3 + i, n, 1, 'f');
      if (way === 'down') g.rect(cx - i, cy + 4 - i, n, 1, 'f');
    }
  }
}

// Way round the pad, a quarter turn at a time from pointing right.
const ROSE: Way[][] = [['right'], ['right', 'up'], ['up'], ['left', 'up'], ['left'], ['left', 'down'], ['down'], ['right', 'down']];

/** Which ways a thumb steers from (dx, dy) off the middle of the pad: none in the middle, one or two anywhere else. */
export function ways(dx: number, dy: number): Way[] {
  if (Math.hypot(dx, dy) < DEAD) return [];
  return ROSE[(Math.round(Math.atan2(-dy, dx) / (Math.PI / 4)) + 8) % 8];
}

/** A box with its corners cut off at 45°, outlined. Lit from the top left. */
function slab(g: Grid, left: number, top: number, right: number, bottom: number, cut: number, [edge, fill, light, shade]: string[]) {
  for (let y = top; y <= bottom; y++) {
    const c = Math.max(0, cut - (y - top), cut - (bottom - y));
    g.rect(left + c, y, right - left + 1 - 2 * c, 1, edge);
    if (y === top || y === bottom) continue;
    const [from, to] = [left + c + 1, right - c - 1];
    g.rect(from, y, to - from + 1, 1, y === top + 1 ? light : y === bottom - 1 ? shade : fill);
    if (y > top + 1 && y < bottom - 1) g.set(from, y, light).set(to, y, shade);
  }
}

/** A small round-headed screw. */
function screw(g: Grid, x: number, y: number) {
  g.rect(x, y - 1, 3, 5, 'S').rect(x - 1, y, 5, 3, 'S').rect(x, y, 3, 3, 's').set(x + 1, y, 'S').rect(x, y + 1, 3, 1, 'S').set(x + 1, y + 2, 'S');
}

/** The body, the screen's frame, the holes for the keys and the stand. Empty where the screen is. */
function front(): Grid {
  const g = new Grid(WIDTH, HEIGHT);
  // A bumper round it, servo black like the SO-101's motors, and the white print inside it.
  slab(g, 0, BODY.top, WIDTH - 1, BODY.bottom, 5, ['k', 'b', 'B', 'n']);
  const b = BUMPER - 1;
  slab(g, b, BODY.top + b, WIDTH - 1 - b, BODY.bottom - b, 3, ['n', 'w', 'W', 's']);
  for (const x of [BUMPER + 3, WIDTH - BUMPER - 6]) for (const y of [BODY.top + BUMPER + 3, BODY.bottom - BUMPER - 5]) screw(g, x, y);

  // The frame around the screen, servo black.
  slab(g, BEZEL.left, BEZEL.top, BEZEL.right, BEZEL.bottom, 2, ['k', 'b', 'B', 'b']);
  const { left, top, right, bottom } = SCREEN;
  g.rect(left - 1, top - 1, right - left + 2, bottom - top + 2, 'n');

  // On the screen: the base of the machine, with its door, and the sign where the keys were.
  const inside = new Grid(WIDTH, HEIGHT);
  base(inside, WIDTH);
  door(inside);
  const { x, y, w, h } = STRIP;
  inside.rect(x, y, w, h, 'k').rect(x + 1, y + 1, w - 2, h - 2, 'p').rect(x + 1, y + 1, w - 2, 1, 'P');
  shine(inside);
  for (let j = top; j < bottom; j++) g.px.set(inside.px.subarray(j * WIDTH + left, j * WIDTH + right), j * WIDTH + left);

  // A plus-shaped hole in the body for the pad.
  for (const [l, t, r, b] of [ACROSS, DOWNWARD]) g.rect(l - 1, t - 1, r - l + 3, b - t + 3, 'S');
  const { x: gx, y: gy, w: gw } = KEYS.grab;
  g.disc(gx + gw / 2 - 0.5, gy + gw / 2 - 0.5, gw / 2 + 1, 'S');

  // It stands on the bench in a wooden stand.
  slab(g, STAND.left, STAND.top, STAND.right, STAND.bottom, 2, ['k', '2', '1', '4']);
  g.rect(STAND.left + 2, STAND.bottom - 2, STAND.right - STAND.left - 3, 1, '3');
  return g;
}

// The claw on the button, drawn for what the next press does: shut to grab, open to let go.
const SHUT = Grid.from(`
  ..........kkkkk..........
  ..........kkkkk..........
  ..........kkkkk..........
  .....kkkkkkkkkkkkkkk.....
  .....kkkkkkkkkkkkkkk.....
  .....kkkkkkkkkkkkkkk.....
  ....kkkk.........kkkk....
  ...kkkk...........kkkk...
  ...kkkk...........kkkk...
  ...kkkk...........kkkk...
  ...kkkk...........kkkk...
  ....kkkk.........kkkk....
  .....kkkk.......kkkk.....
  .......kkkk...kkkk.......
  .........kkkkkkk.........
  .........................
  .........................
  .........................
`);
const OPEN = Grid.from(`
  ..........kkkkk..........
  ..........kkkkk..........
  ..........kkkkk..........
  .....kkkkkkkkkkkkkkk.....
  .....kkkkkkkkkkkkkkk.....
  .....kkkkkkkkkkkkkkk.....
  ....kkkk.........kkkk....
  ....kkkk.........kkkk....
  ...kkkk...........kkkk...
  ...kkkk...........kkkk...
  ..kkkk.............kkkk..
  ..kkkk.............kkkk..
  .kkkk...............kkkk.
  .kkkk...............kkkk.
  kkkk.................kkkk
  kkkk.................kkkk
  .kkkk...............kkkk.
  ..kkk...............kkk..
`);

// Everything is won: an arrow going round, to play again.
const AGAIN = Grid.from(`
  .......kkkkkk......
  .....kkkkkkkkkk..k.
  ....kkkk....kkkkkk.
  ...kkk........kkkk.
  ..kkk.......kkkkkk.
  ..kk...............
  .kkk...............
  .kk................
  .kk................
  .kk................
  .kk.............kk.
  .kkk...........kkk.
  ..kk...........kk..
  ..kkk.........kkk..
  ...kkk.......kkk...
  ....kkkk...kkkk....
  .....kkkkkkkkk.....
  .......kkkkk.......
`);

/** The keys and the button. Pressed ones sit lower in their holes. */
function trim(g: Grid, { pressed, closed, empty }: Look) {
  // Nothing inside the machine shows above the handheld.
  g.px.fill(0, 0, WIDTH * BODY.top);
  pad(g, pressed);
  const { x, y, w } = KEYS.grab;
  const down = pressed.has('grab') ? 2 : 0;
  const [cx, cy] = [x + w / 2 - 0.5, y + w / 2 - 0.5];
  g.disc(cx, cy, w / 2, 'k').disc(cx, cy, w / 2 - 1, 'o');
  if (down) g.disc(cx, cy, w / 2 - 1, 'k');
  const top = cy - 2 + down;
  g.disc(cx, top, w / 2 - 3, 'Y').disc(cx + 1.5, top + 1.5, w / 2 - 4, 'y');
  const glyph = empty ? AGAIN : closed ? OPEN : SHUT;
  g.stamp(glyph, Math.round(cx - glyph.w / 2 + 0.5), Math.round(top - glyph.h / 2 + 0.5));
}

/** The claw machine on a phone, as a handheld. */
export const HANDHELD: Shell = { height: HEIGHT, keys: KEYS, front, trim };
