import { Grid } from './grid.ts';

/** The little robot I built. The red lid on its head is a tray, so it can bring people things. */
export const FRAMES = 8;
/** How big its picture is, standing on its wheels, and the column in the middle of its body. */
export const BOT = { w: 41, h: 50, middle: 20 };

/** What can change about it. Left, right and look are as you see them, whichever way it is turned. */
export type RobotPose = {
  /** The colour of its light. */
  light: string;
  /** Careful looks up at what it carries, and oof is for something heavy. */
  eyes: 'open' | 'shut' | 'happy' | 'heart' | 'star' | 'worried' | 'startled' | 'careful' | 'oof';
  /** How far it looks to the right, up to 2. Less than 0 is left. */
  look: number;
  /** Looks up by this many rows. At -1 it looks down. */
  gaze: number;
  /** Pinker cheeks. */
  blush: boolean;
  /** Jumps off the bench, wheels and all. */
  lift: number;
  /** Sinks onto its wheels, up to 2, and gets that much wider. */
  squash: number;
  /** How far the antenna lags behind, and how far it leans to the right. */
  trail: number;
  wag: number;
  /** How far its body leans to the right over the wheels: -1, 0 or 1. */
  lean: number;
  /** Where the tread on its wheels is when they turn, 1 to 8 from the right. At 0 they stand still. */
  roll: number;
  /** The antenna leans to the left instead. */
  flip: boolean;
  /** How brightly the heart on its belly shines, up to 2. */
  glow: number;
} & TrayPose;

/** The tray on its head. It looks the same from every side. */
export type TrayPose = {
  /** How far it is up. At 0 it is shut, at -1 the knob is pressed in, 6 is where it stops and 8 is as far as it bounces. */
  tray: number;
  /** How far it sways to the right on its neck. */
  sway: number;
  /** How far the antenna is out of the way: 0 stands up, 3 is right next to the tray. */
  aside: 0 | 1 | 2 | 3;
  /** Something stands on it. The knob goes in, and the rim comes up around its foot. */
  load: boolean;
};

export const SHUT: TrayPose = { tray: 0, sway: 0, aside: 0, load: false };
const REST: RobotPose = {
  ...SHUT,
  light: 'Y',
  eyes: 'open',
  look: 0,
  gaze: 0,
  blush: false,
  lift: 0,
  squash: 0,
  trail: 0,
  wag: 0,
  lean: 0,
  roll: 0,
  flip: false,
  glow: 0,
};

// What each frame of the hello changes. Everything else stays still, and frame 0 works alone.
const LIGHT = ['Y', 'Y', 'y', 'o', 'o', 'y', 'Y', 'Y'];
const HAPPY = [0, 0, 0, 1, 1, 1, 0, 0]; // smiles with its eyes
const LIFT = [0, 0, 1, 2, 2, 1, 0, 0]; // jumps off the bench
const SQUASH = [0, 1, 0, 0, 0, 0, 1, 0]; // sinks before and after
const TRAIL = [0, 1, -1, -1, 0, 1, 1, 0];
const WAG = [0, 0, 0, 2, -1, 2, 0, 0]; // says hello with its antenna
export const hello = (f: number): Partial<RobotPose> => ({
  light: LIGHT[f],
  eyes: HAPPY[f] ? 'happy' : 'open',
  lift: LIFT[f],
  squash: SQUASH[f],
  trail: TRAIL[f],
  wag: WAG[f],
});

// These draw it turned to the side too.
export type Point = readonly [number, number];

/** A smooth closed line through the points. */
function smooth(points: readonly Point[], steps = 8): Point[] {
  const n = points.length;
  return points.flatMap((p1, i) => {
    const [p0, p2, p3] = [points[(i + n - 1) % n], points[(i + 1) % n], points[(i + 2) % n]];
    return Array.from({ length: steps }, (_, s): Point => {
      const t = s / steps;
      const at = (k: 0 | 1) =>
        0.5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t +
          (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t * t * t);
      return [at(0), at(1)];
    });
  });
}

// Drawn with a little room around it, then trimmed
export const sheet = () => new Grid(130, 100);
export const blob = (g: Grid, points: readonly Point[], letter: string) => g.poly(smooth(points), letter);

/** Draw one part on its own layer, then lay it down with an outline. */
export function part(out: Grid, outline: string, draw: (g: Grid) => void) {
  const g = sheet();
  draw(g);
  out.stampOutlined(g, 0, 0, outline);
}

/** Paint on top of g, but only where g already has something. */
export function shade(g: Grid, paint: (layer: Grid) => void) {
  const layer = sheet();
  paint(layer);
  layer.px.forEach((v, i) => v && g.px[i] && (g.px[i] = v));
}

// The tray from the side. Shut, it is the lid of the robot, with a soft shadow under its edge.
const LID = Grid.from(`
.......kkkkkkk.......
......kRRRrrrrk......
...kkkkdddddddkkkk...
.kkRRRRRrrrrrrrrrrkk.
.RRRRrrrrrrrrrrrrrdd.
.sssssssssssssssssss.`);
const PRESSED = Grid.from(`
.....................
.......kkkkkkk.......
...kkkkdddddddkkkk...
.kkRRRRRrrrrrrrrrrkk.
.RRRRrrrrrrrrrrrrrdd.
.sssssssssssssssssss.`);
const UP = Grid.from(`
.....................
.......kkkkkkk.......
.kkk..kRRRrrrrk..kkk.
kRRRkkkdddddddkkkrrrk
kRRRrrrrrrrrrrrrrrddk
.kkkkkkkkkkkkkkkkkkk.`);
const LOADED = Grid.from(`
.....................
.....................
.kkk.............kkk.
kRRRkkkkkkkkkkkkkrrrk
kRRRrrrrrrrrrrrrrrddk
.kkkkkkkkkkkkkkkkkkk.`);

// The wire of the antenna on its way down next to the tray. Its light goes on the end.
const ASIDE = [
  Grid.from(`
....kk
...kk.
..kk..
..kk..
.kk...
kk....`),
  Grid.from(`
......kk
.....kk.
....kk..
...kk...
.kkk....
kkk.....`),
  Grid.from(`
...........kk
..........kk.
........kkk..
......kkk....
..kkkkk......
kkkk.........`),
];

export const MID = 86; // the column in the middle of its body
export const TOP = 51; // the row of its outline up there
export const ABOVE = 36; // the rows over it that get trimmed off

/** The tray on its neck. (x, y) is how far its head is from where it rests. */
export function tray(out: Grid, p: TrayPose, [x, y]: Point) {
  const foot = TOP + 4 + y - Math.max(0, p.tray); // the last row of the tray
  // A short neck, with folds that open when it goes up
  for (let row = foot + 1; row < TOP + y; row++) {
    const fold = (row - foot) % 2 === 0;
    out.rect(MID + x - 4, row, 9, 1, 'k').rect(MID + x - 3, row, 7, 1, fold ? 'q' : 't');
    if (!fold) out.rect(MID + x - 3, row, 2, 1, 'T');
  }
  out.stamp(p.load ? LOADED : p.tray > 0 ? UP : p.tray ? PRESSED : LID, MID - 10 + x + p.sway, foot - 5);
}

/** The light at the end of the antenna. It shines on the upper left whichever way it leans. */
export const lamp = (out: Grid, x: number, y: number, letter: string) => part(out, 'k', (g) => g.disc(x, y, 2.4, letter).set(x - 1, y - 1, 'W'));

/** The antenna out of the way of the tray, on this side. */
export function aside(out: Grid, p: TrayPose & { light: string }, side: number, [x, y]: Point) {
  if (!p.aside) return;
  const wire = ASIDE[p.aside - 1];
  const at = (i: number) => MID + x + side * (3 + i);
  // When the tray is just above its head, there is no room to see the wire under it
  const from = p.aside === 3 && p.tray > 3 && p.tray < 7 ? 7 + side * p.sway : 0;
  wire.px.forEach((on, i) => on && i % wire.w >= from && out.set(at(i % wire.w), TOP - 5 + y + Math.floor(i / wire.w), 'k'));
  lamp(out, at(wire.w - (p.aside < 3 ? 2 : 1)), TOP - 8 + y, p.light);
}

// The panel on its belly, with a heart that can light up
const PANEL = [
  Grid.from(`
...............
...SSSSSSSSS...
..S.........S..
.S...RR.rr...S.
.S...Rrrrr...S.
.S....rrr....S.
..S....r....S..
...SSSSSSSSS...
...............`),
  Grid.from(`
...............
...SSSSSSSSS...
..SxxxxxxxxxS..
.SxxxRRxrrxxxS.
.SxxxRrrrrxxxS.
.SxxxxrrrxxxxS.
..SxxxxrxxxxS..
...SSSSSSSSS...
...............`),
  Grid.from(`
...xxxxxxxxx...
..xXXXXXXXXXx..
.xXxxRRxrrxxXx.
xXxxRWrrrrrxxXx
xXxxxrrrrrxxxXx
xXxxxxrrrxxxxXx
.xXxxxxrxxxxXx.
..xXXXXXXXXXx..
...xxxxxxxxx...`),
];

// In its eyes
const HEART = Grid.from(`
.r.r.
rRrrr
rrrrr
.rrr.
..r..`);
const STAR = Grid.from(`
..o..
..o..
ooYoo
.ooo.
.o.o.`);

/** How far the top of its head is from where it rests. It doesn't lean when it is pressed all the way down. */
export const head = ({ lean = 0, lift = 0, squash = 0 }: Partial<Pick<RobotPose, 'lean' | 'lift' | 'squash'>>): Point => [squash > 1 ? 0 : lean, squash - lift];

/** The robot, from the front. */
export function robot(pose: Partial<RobotPose> = {}): Grid {
  const p = { ...REST, ...pose };
  const out = sheet();
  const { lift, squash } = p;
  const up = lift - squash;
  part(out, 'k', (g) => {
    for (const x of [69, 96]) {
      g.rect(x, 75 - lift, 8, 10, 'b').rect(x, 75 - lift, 2, 9, 'B');
      if (p.roll) for (let i = 0; i < 3; i++) g.rect(x + ((i + 8 - p.roll) % 8), 81 - lift, 1, 3, 'B');
    }
    g.rect(77, 78 - lift, 19, 3, 'b');
  });
  // Antenna. It is two pixels thick, so its mirror image is one column over.
  if (p.aside) aside(out, p, p.flip ? -1 : 1, [0, -up]);
  else {
    const [from, to] = p.flip ? [85, 83 + p.wag] : [86, 88 + p.wag];
    const top = 46 - up - p.trail;
    out.line(from, 52 - up, to, top, 'k').line(from + 1, 52 - up, to + 1, top, 'k');
    lamp(out, p.flip ? to : to + 1, top - 3, p.light);
  }
  // Body
  const at = (points: Point[]): Point[] => points.map(([x, y]) => [x, y - up]);
  const wide = (points: Point[]): Point[] => at(points).map(([x, y]) => [86.5 + (x - 86.5) * [1, 1.04, 1.1][squash], y]);
  part(out, 'k', (g) => {
    blob(g, wide([[86.5, 52], [75.5, 54.5], [69.5, 62], [69, 71], [73.5, 79], [86.5, 81.5], [99.5, 79], [104, 71], [103.5, 62], [97.5, 54.5]]), 'w');
    shade(g, (s) => {
      blob(s, at([[72, 60], [78, 55], [88, 53], [94, 60], [90, 74], [80, 77], [72, 72]]), 'W');
      blob(s, at([[104, 58], [99, 60], [100, 70], [95, 77], [84, 80], [74, 78], [80, 84], [100, 84], [106, 72]]), 's');
      s.rect(60, 70 - up, 50, 2, 't').rect(60, 70 - up, 18, 2, 'T').rect(98, 70 - up, 12, 2, 'q');
    });
  });
  // Screen face
  part(out, 'q', (g) => blob(g, at([[77, 58], [86.5, 57], [96, 58], [98, 62.5], [96, 67], [86.5, 68], [77, 67], [75, 62.5]]), 'v'));
  out.line(77, 61 - up, 79, 59 - up, 'W');
  face(out, p, up);
  out.stamp(PANEL[p.glow], 79, 72 - up);
  tray(out, p, [0, -up]);
  // Everything above the belt leans
  const [lean] = head(p);
  if (!lean) return trim(out);
  const g = sheet();
  out.px.forEach((v, i) => v && g.put((i % g.w) + (i < (70 - up) * g.w ? lean : 0), Math.floor(i / g.w), v));
  return trim(g);
}

function face(out: Grid, p: RobotPose, up: number) {
  const [dx, y] = [p.look, 64 - up - p.gaze];
  const mouth = 64 - up - Math.min(1, p.gaze);
  for (const side of [1, -1]) {
    const x = (side > 0 ? 80 : 91) + dx;
    if (p.eyes === 'happy') out.rect(x, y - 3, 2, 1, 'k').set(x - 1, y - 2, 'k').set(x + 2, y - 2, 'k');
    else if (p.eyes === 'shut') out.rect(x - 1, y - 2, 4, 1, 'k');
    else if (p.eyes === 'heart') out.stamp(HEART, x - 2, y - 5);
    else if (p.eyes === 'star') out.stamp(STAR, x - 2, y - 5);
    else if (p.eyes === 'startled') out.rect(x, y - 3, 2, 2, 'k');
    else if (p.eyes === 'careful') out.rect(x, y - 4, 2, 3, 'k');
    else if (p.eyes === 'oof') {
      const [lid, fold] = side > 0 ? [x - 1, x + 1] : [x + 1, x];
      out.rect(lid, y - 4, 2, 1, 'k').set(fold, y - 3, 'k').rect(lid, y - 2, 2, 1, 'k');
    } else if (p.eyes === 'worried') {
      out.rect(x, y - 3, 2, 3, 'k');
      out.rect(x, y - 5, 2, 1, 'k').set(x + (side > 0 ? 2 : -1), y - 6, 'k');
    } else out.rect(x, y - 4, 2, 4, 'k');
  }
  const [w, h] = p.blush ? [3, 2] : [2, 1];
  // The pink moves less than the eyes, so it stays off the edge of the screen
  const cheeks = Math.sign(dx);
  out.rect(79 - w + cheeks, 64 - up, w, h, 'R').rect(94 + cheeks, 64 - up, w, h, 'R');
  if (p.eyes === 'startled' || p.eyes === 'careful') out.rect(85 + dx, mouth, 2, 2, 'k');
  else if (p.eyes === 'oof') out.rect(85 + dx, mouth, 3, 1, 'k');
  else if (p.eyes === 'worried') out.set(84 + dx, mouth + 1, 'k').rect(85 + dx, mouth, 3, 1, 'k').set(88 + dx, mouth + 1, 'k');
  else out.set(84 + dx, mouth, 'k').rect(85 + dx, mouth + 1, 3, 1, 'k').set(88 + dx, mouth, 'k');
}

/** Cut the room around it off. */
export const trim = (g: Grid) => new Grid(BOT.w, BOT.h).stamp(g, BOT.middle - MID, -ABOVE);

// What it does with the tray: how long each look lasts. I look at these from the front, and halfway round when it turns to me.
type Reel = (readonly [ms: number, look: Partial<RobotPose>])[];
const UPON = { aside: 3, load: true } as const;
const JOY = { eyes: 'happy', blush: true } as const;

/** How far up the tray stays with something on it. The heavier that is, the lower. */
export const RIDE = { cup: 7, bamboo: 6, pine: 6, plum: 4 };

/** Something is held over it. It squats, the tray pops up, and the antenna gets out of the way. */
export const OPEN: Reel = [
  [220, { gaze: 2, blush: true }],
  [110, { tray: -1, squash: 1, eyes: 'shut', trail: -1 }],
  [40, { tray: 4, aside: 2, gaze: 1, light: 'y' }],
  [110, { tray: 8, aside: 3, gaze: 1, light: 'y' }],
  [60, { tray: 5, aside: 3, gaze: 2 }],
  [0, { tray: 6, aside: 3, gaze: 2 }],
];

/** It sinks under the weight, comes back up and is proud. */
export const settle = (ride: number): Reel => {
  const heavy = ride < 5;
  return [
    [heavy ? 150 : 100, { ...UPON, tray: ride - (heavy ? 1 : 2), squash: heavy ? 2 : 1, eyes: heavy ? 'oof' : 'shut' }],
    [90, { ...UPON, tray: ride + 1, eyes: 'careful', gaze: 2 }],
    [60, { ...UPON, tray: ride, eyes: 'careful', gaze: 2 }],
    [600, { ...UPON, tray: ride, light: 'y', ...JOY }],
  ];
};

/** Something rides on the tray, this far up. */
export const riding = (ride: number): Partial<RobotPose> => ({ ...UPON, tray: ride });

/** While it drives. The tray sways a pixel: behind when it starts, ahead when it stops. */
export const drive = (ride: number, sway = 0): Partial<RobotPose> => ({ ...riding(ride), sway, eyes: 'careful', gaze: 1 });

/** It ducks and slides the tray this far out to me, -1 to the left or 1 to the right, like a drawer, until I have what is on it. */
export const offer = (ride: number, to: -1 | 1, reach = 3): Reel => [
  [130, { ...UPON, tray: ride, eyes: 'happy' }],
  [70, { ...UPON, tray: ride - 2, squash: 1, sway: to, ...JOY }],
  [0, { ...UPON, tray: 1, squash: 2, sway: reach * to, ...JOY }],
];

/**
 * It throws a plant up to me, the way the tray pops up when you pinch it: it looks up at it, ducks under the weight,
 * and the tray springs up as far as it goes. The plant is off it from there.
 */
export const toss = (ride: number): Reel => [
  [300, { ...UPON, tray: ride, eyes: 'careful', gaze: 2 }],
  [180, { ...UPON, tray: ride - (ride < 5 ? 1 : 2), squash: 2, eyes: 'shut' }],
  [40, { ...UPON, tray: 7, eyes: 'careful', gaze: 2 }],
  [130, { tray: 8, aside: 3, gaze: 2, light: 'o' }],
  [60, { tray: 5, aside: 3, gaze: 2, light: 'o' }],
  [0, { tray: 6, aside: 3, light: 'y', ...JOY }],
];

/** So light! The tray springs up and goes back in, and the antenna swings past once. */
export const CLOSE: Reel = [
  [110, { tray: 8, aside: 3, light: 'y', ...JOY }],
  [60, { tray: 5, aside: 3, light: 'y', ...JOY }],
  [50, { tray: 3, aside: 2, ...JOY }],
  [50, { tray: 1, aside: 1, ...JOY }],
  [90, { tray: -1, trail: -1, ...JOY }],
  [80, { ...JOY }],
];
