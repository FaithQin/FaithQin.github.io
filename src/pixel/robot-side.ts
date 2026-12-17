import { Grid } from './grid.ts';
import { index, LETTERS } from './palette.ts';
import { ABOVE, aside, blob, BOT, head, lamp, MID, part, shade, sheet, SHUT, TOP, tray, trim, type Point, type RobotPose, type TrayPose } from './robot.ts';

/**
 * The robot turned to the side it drives to. Everything that can point somewhere is measured from that side:
 * back is away from dir, whichever way that is on the screen.
 */
export type TurnPose = TrayPose & Pick<RobotPose, 'light' | 'gaze' | 'blush' | 'lift'> & {
  /** 1 is halfway round, for a moment. 2 is how it drives. */
  view: 1 | 2;
  /** The side it faces: -1 is left, 1 is right. */
  dir: -1 | 1;
  eyes: 'open' | 'happy' | 'shut' | 'careful';
  /** Its body tips back (-1) when it speeds up and forward (1) when it brakes. The wheels stay where they are. */
  lean: -1 | 0 | 1;
  /** How far the top of the antenna stays behind. Less than 0 when it swings on ahead. */
  trail: number;
  /** Sinks onto its wheels. At 2 it doesn't lean. */
  squash: number;
  /** How far the wheels have rolled, in twelfths of a turn. One of those is 4 pixels of table. */
  spin: number;
};
const STILL: TurnPose = { ...SHUT, view: 2, dir: -1, light: 'Y', eyes: 'open', gaze: 0, blush: false, lean: 0, trail: 0, lift: 0, squash: 0, spin: 0 };

const W = 130; // of a sheet
const HALF = MID + 0.5; // the middle of the body is in the middle of that column
const AXLE = 78;

/** Fill in the specks of its body, 4 pixels or less, that still show between the things in front of it. */
function tidy(g: Grid, wheel: Grid) {
  const white = (i: number) => !wheel.px[i] && 'Wws'.includes(LETTERS[g.px[i] - 1]);
  g.px.forEach((v, i) => {
    if (!v || !white(i)) return;
    const spot = [i];
    for (const at of spot)
      for (const to of [at - 1, at + 1, at - W, at + W]) if (spot.length < 5 && g.px[to] && white(to) && !spot.includes(to)) spot.push(to);
    if (spot.length < 5) for (const at of spot) g.px[at] = index.k;
  });
}

// The dome looks the same from every side, and the light stays where it is, so these never turn.
const DOME: Point[] = [[86.5, 52], [75.5, 54.5], [69.5, 62], [69, 71], [73.5, 79], [86.5, 81.5], [99.5, 79], [104, 71], [103.5, 62], [97.5, 54.5]];
const SHINE: Point[] = [[72, 61], [78, 55.7], [86, 53], [92.5, 56.5], [93.5, 63], [90, 70], [84, 75], [77, 76], [72, 71]];
const SHADOW: Point[] = [[102.5, 56], [100.5, 61], [99.5, 67], [96, 73], [90, 77.5], [82, 79.8], [74, 79], [80, 86], [100, 86], [108, 72]];

// What does turn is placed by how far it is from the middle, towards the side it faces.
// On a dome this wide, something a degrees round the front is at 17.5 * sin(a + turn).
const SCREEN: Record<1 | 2, Point[]> = {
  1: [[0, 58], [9, 57], [18, 58], [21, 62.5], [18, 67], [9, 68], [0, 67], [-1.6, 64.5], [-1.6, 60.5]],
  2: [[6.6, 58], [13, 57], [20, 58], [22, 62.5], [20, 67], [13, 68], [6.6, 67], [4.7, 64.5], [4.7, 60.5]],
};

// The wheel from the side. Three windows between its spokes, one of them red, and some tread on the tyre.
// These are at 12, 1 and 2 o'clock, and a quarter turn of them gives the other hours, so no drawing is ever rotated by less.
const WINDOW: Point[][] = [
  [[-1, -3], [0, -3], [1, -3], [-1, -2], [0, -2], [1, -2]],
  [[0, -3], [1, -3], [2, -3], [1, -2], [2, -2], [3, -2]],
  [[3, 0], [3, -1], [3, -2], [2, -1], [2, -2], [2, -3]],
];
const TREAD: Point[][] = [[[0, -5], [0, -6]], [[3, -4], [3, -5]], [[4, -3], [5, -3]]];
const hours = (h: number) => ((h % 12) + 12) % 12;
function clock(of: Point[][], h: number): Point[] {
  let points = of[hours(h) % 3];
  for (let q = Math.floor(hours(h) / 3); q; q--) points = points.map(([x, y]): Point => [-y, x]);
  return points;
}
// And halfway round, where it is half as wide. The windows from 12 to 6 o'clock.
const NARROW: Point[][] = [[[0, -3], [0, -2]], [[1, -3], [1, -2]], [[1, -2], [1, -1]], [[1, -1], [1, 0], [1, 1]], [[1, 1], [1, 2]], [[1, 2], [1, 3]], [[0, 2], [0, 3]]];
const narrow = (h: number): Point[] => (hours(h) <= 6 ? NARROW[hours(h)] : NARROW[12 - hours(h)].map(([x, y]): Point => [-x, y]));
// How far each row of a tyre reaches from the middle, halfway round and from the side
const OVAL = [2, 3, 4, 4, 4, 4, 4, 4, 4, 4, 4, 3, 2];
const ROUND = [2, 4, 5, 5, 6, 6, 6, 6, 6, 5, 5, 4, 2];
const ROWS = [0, -5, -3, 0, 3, 5]; // where the tread is on the front of the tyre, from 12 to 5 o'clock

// The heart on its panel, halfway round and from the side
const HEARTS: Record<1 | 2, Grid> = {
  1: Grid.from(`
RR.rr
Rrrrr
.rrr.
..r..`),
  2: Grid.from(`
R.r
Rrr
rrr
.r.`),
};

/** How far its body tips, and how that moves a point: around the axle. */
function tipping({ lean, dir, lift, squash }: TurnPose) {
  const angle = squash > 1 ? 0 : (lean * dir * Math.PI) / 60;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  const tip = ([x, y]: Point): Point => [
    HALF + (x - HALF) * cos - (y - AXLE) * sin,
    AXLE + (x - HALF) * sin + (y - AXLE) * cos - lift + squash,
  ];
  return { sin, tip };
}

/** How far the top of its head is from where it rests. */
function headTurned(p: TurnPose): Point {
  const [x, y] = tipping(p).tip([HALF, 52]);
  return [p.dir * Math.round(p.dir * (x - HALF)), Math.round(y - 52)];
}

/** The robot in this pose, as big as the one from the front and with its body in the same place. */
export function robotTurned(pose: Partial<TurnPose>): Grid {
  const p = { ...STILL, ...pose };
  const out = sheet();
  const { dir, view, lift, squash } = p;
  const up = lift - squash;
  const side = view === 2;
  const { sin, tip } = tipping(p);
  /** The column this far towards the side it faces, and the leftmost of two. */
  const col = (u: number) => MID + dir * u;
  const from = (a: number, b: number) => Math.min(col(a), col(b));
  /** Things that tip as one, around the middle of them, so they never lose their shape. */
  const unit = (g: Grid, u: number, y: number) => {
    const [x, v] = tip([HALF + dir * u, y]);
    const [dx, dy] = [dir * Math.round(dir * (x - HALF) - u), Math.round(v - y)]; // the same both ways round
    return (a: number, b: number, y: number, h: number, letter: string) => g.rect(from(a, b) + dx, y + dy, Math.abs(b - a) + 1, h, letter);
  };
  /** The row of the teal band. The wheels are under the skirt just below it. */
  const band = (x: number) => Math.round(70 - up + (x - 86) * sin);
  const turn = p.spin * dir;
  const axle = AXLE - lift;

  // The wheel on the far side, peeking out ahead
  part(out, 'k', (g) => {
    const [a, b] = side ? [8, 8] : [10, 13];
    (side ? ROUND : OVAL).forEach((w, i) => {
      g.rect(from(a - w, b + w), axle - 6 + i, b - a + 2 * w + 1, 1, 'b');
      g.rect(from(a - w, b + w), axle - 6 + i, side ? 1 : 2, 1, 'B');
    });
    treads(g, b, side ? 5 : 2);
  });
  /** The tread on the front of a tyre goes down as it rolls on. */
  function treads(g: Grid, u: number, w: number) {
    for (let h = 1; h < 6; h++)
      if (hours(h - p.spin) % 3 === 1) for (let i = 0; i < 3; i++) g.set(col(u + w - i), axle + ROWS[h], 'B');
  }

  // Body
  const body = sheet();
  blob(body, DOME.map(([x, y]): Point => [HALF + (x - HALF) * [1, 1.04, 1.1][squash], y]).map(tip), 'w');
  shade(body, (s) => {
    blob(s, SHINE.map(tip), 'W');
    blob(s, SHADOW.map(tip), 's');
    for (let x = 60; x < 112; x++) s.rect(x, band(x), 1, 2, x < 78 ? 'T' : x < 98 ? 't' : 'q');
  });
  // The screen goes round the edge
  shade(body, (s) => part(s, 'q', (g) => blob(g, SCREEN[view].map(([u, y]) => tip([HALF + dir * u, y])), 'v')));
  // So does the panel
  shade(body, (s) => {
    const [a, b] = side ? [8, 14] : [3, 13];
    const put = unit(s, (a + b) / 2, 76);
    const round = side ? 1 : 2;
    if (side) put(a + 1, b - 1, 74, 5, 'w');
    for (const y of [73, 79]) put(a + round, b - round, y, 1, 'S');
    for (const u of [a, b]) put(u, u, 73 + round, 7 - 2 * round, 'S');
    if (!side) for (const u of [a + 1, b - 1]) for (const y of [74, 78]) put(u, u, y, 1, 'S');
    // The light comes from where it always does, so the heart never turns
    const heart = HEARTS[view];
    const [x, y] = tip([HALF + dir * ((a + b) / 2), 76]);
    s.stamp(heart, Math.floor(x) - (heart.w - 1) / 2, Math.round(y) - 1);
  });
  out.stampOutlined(body, 0, 0, 'k');

  // The near wheel, with its top under the body
  const near = sheet();
  if (side) {
    const x = col(-3);
    for (let j = -7; j <= 7; j++)
      for (let i = -7; i <= 7; i++) {
        const d = Math.hypot(i, j);
        if (d <= 7.4) near.set(x + i, axle + j, d > 6.45 ? 'k' : d > 4.5 ? 'b' : i + j > 3 ? 's' : 'w');
      }
    for (const h of [2, 5, 8, 11]) for (const [i, j] of clock(TREAD, turn + h)) near.set(x + i, axle + j, 'B');
    for (const h of [4, 8, 0]) for (const [i, j] of clock(WINDOW, turn + h)) near.set(x + i, axle + j, h ? 'q' : 'r');
  } else {
    const x = col(-13);
    part(near, 'k', (g) => {
      OVAL.forEach((w, i) => {
        g.rect(from(-9 + w, -13 - w), axle - 6 + i, 5 + 2 * w, 1, 'b');
        g.rect(from(-9 + w, -13 - w), axle - 6 + i, dir < 0 ? 2 : 1, 1, 'B');
      });
      treads(g, -9, 2);
      for (let j = -4; j <= 4; j++) g.rect(x - (Math.abs(j) < 3 ? 2 : 1), axle + j, Math.abs(j) < 3 ? 5 : 3, 1, 'w');
      for (const [i, j] of [[2, 0], [2, 1], [2, 2], [1, 3], [1, 4], [0, 4]]) g.set(x + i, axle + j, 's');
      for (const h of [4, 8, 0]) for (const [i, j] of narrow(turn + h)) g.set(x + i, axle + j, h ? 'q' : 'r');
    });
  }
  near.px.forEach((v, i) => {
    const below = Math.floor(i / W) - band(i % W) - 2;
    if (v && below >= 0) out.px[i] = below ? v : index.k;
  });
  tidy(out, near);

  // Antenna. It stands almost in the middle, so it hardly moves. Its head and the tray are in front of it.
  const at = headTurned(p);
  const back = sheet();
  if (p.aside) aside(back, p, -dir, at);
  else {
    const b = side ? -1 : -2;
    const end = (u: number, y: number): Point => {
      const [x, v] = tip([HALF + dir * u, y]);
      return [col(Math.round(dir * (x - HALF))), Math.round(v)];
    };
    const [x0, y0] = end(b, 51);
    const [x1, y1] = end(b - 2 - p.trail, Math.abs(p.trail) > 1 ? 47 : 46);
    back.line(x0, y0, x1, y1, 'k').line(x0 + 1, y0, x1 + 1, y1, 'k');
    lamp(back, dir < 0 ? x1 + 1 : x1, y1 - 3, p.light);
  }
  back.px.forEach((v, i) => v && !out.px[i] && (out.px[i] = v));
  tray(out, p, at);

  // Face. The light stays on the upper left of the glass. From the side it is so small that it only tips as a whole.
  const [gx, gy, gn] = side ? (dir < 0 ? [73, 60, 1] : [93, 61, 1]) : dir < 0 ? [76, 60, 2] : [87, 61, 2];
  const tipped = Math.round((AXLE - 62) * sin);
  out.line(gx + tipped, gy - up, gx + tipped + gn, gy - gn - up, 'W');
  const around = (u: number) => unit(out, side ? 9.5 : u, 63);
  const eye = (a: number, b: number) => {
    const put = around((a + b) / 2);
    if (p.eyes === 'open') put(a, b, 60 - p.gaze, 4, 'k');
    else if (p.eyes === 'careful') put(a, b, 60 - p.gaze, 3, 'k');
    else if (p.eyes === 'shut') put(a === b ? a : a - 1, b + 1, 62, 1, 'k');
    else {
      // Halfway round there is less room, so they smile a little higher
      const y = side ? 61 : 60;
      put(a, b, y, 1, 'k');
      put(a - 1, a - 1, y + 1, 1, 'k');
      put(b + 1, b + 1, y + 1, 1, 'k');
    }
  };
  const smile = (a: number, b: number, y: number) => {
    const put = around((a + b) / 2);
    y -= Math.min(1, p.gaze);
    put(a, a, y, 1, 'k');
    put(a + 1, b - 1, y + 1, 1, 'k');
    put(b, b, y, 1, 'k');
  };
  const rosy = p.blush ? 2 : 1;
  if (side) {
    eye(9, 10);
    // Looking up, the far eye stays off the edge of its head
    eye(p.gaze ? 14 : 15, p.gaze ? 14 : 15);
    smile(11, 14, 65);
    around(6)(p.blush ? 5 : 6, 7, 64, rosy, 'R');
  } else {
    eye(4, 5);
    eye(13, 14);
    smile(7, 11, 64);
    around(1)(p.blush ? 0 : 1, 2, 64, rosy, 'R');
    around(16)(16, p.blush ? 17 : 16, 64, rosy, 'R');
  }
  return trim(out);
}

/**
 * Where something goes to stand on the tray, whatever the robot is doing: the top left corner of its picture, from the
 * top left corner of the robot's. Draw the robot first, and then that.
 */
export function seat(pose: Partial<RobotPose> | Partial<TurnPose>, thing: Grid): Point {
  const [x, y] = 'view' in pose ? headTurned({ ...STILL, ...pose }) : head(pose);
  const { tray, sway } = { ...SHUT, ...pose };
  // The middle of its foot goes in the middle of the tray, and its last row into the rim
  const foot = [...Array(thing.w).keys()].filter((i) => thing.get(i, thing.h - 1));
  const middle = Math.floor((foot[0] + foot[foot.length - 1]) / 2);
  return [BOT.middle + x + sway - middle, TOP + 3 - ABOVE + y - Math.max(0, tray) - thing.h];
}
