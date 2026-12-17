// The SO-101, seen from its left side. Sizes are the real arm's, in millimetres,
// measured from The Robot Studio's open model (github.com/TheRobotStudio/SO-ARM100).
// Every part is written down in the pose where the upper arm stands up and the
// forearm points forward, relative to the joint it turns on. x is forward, z is up.
import { Grid } from '../pixel/grid.ts';
import { index } from '../pixel/palette.ts';

type Point = readonly [number, number];
type Shape = { fill: string; at: Point[] };
type Part = {
  shapes: Shape[];
  dots?: Point[];
  seams?: [Point, Point][];
  horn?: [number, number, number];
  /** Servo lead, routed flat along the part and clipped down. */
  lead?: Point[];
  clips?: Point[];
};

/** World angles of each link, in radians, counted from that pose. */
export type Pose = { upper: number; fore: number; hand: number; jaw: number };

export const SHOULDER: Point = [69.2, 116.6];
const ELBOW: Point = [28, 112.6]; // from the shoulder
const WRIST: Point = [134.9, 5.2]; // from the elbow
const ROLL: Point = [61.1, 0]; // from the wrist to the gripper's body
export const HINGE: Point = [84.5, 21.1]; // from the wrist to the moving jaw's hinge
/** Where the middle of a held prize sits, from the wrist. */
export const GRIP: Point = [156, 12];
export const TIP = 165; // wrist to the end of the jaws
export const JAW_SHUT = -0.13;

const arc = (cx: number, cz: number, r: number, from: number, to: number, steps = 8): Point[] =>
  Array.from({ length: steps + 1 }, (_, i) => {
    const a = ((from + ((to - from) * i) / steps) * Math.PI) / 180;
    return [cx + r * Math.cos(a), cz + r * Math.sin(a)];
  });
const shift = (points: Point[], [dx, dz]: Point): Point[] => points.map(([x, z]) => [x + dx, z + dz]);

const base: Part = {
  shapes: [
    { fill: 's', at: [[-20, 70], [24, 70], [24, 60], [-20, 60]] },
    { fill: 's', at: [[0, 38], [18, 34], [18, 14], [0, 14]] },
    { fill: 'b', at: [[14, 61], [49, 61], [49, 28], [14, 28]] },
    { fill: 'b', at: [[29, 64], [49, 64], [49, 25], [29, 25]] },
    { fill: 'w', at: [[-22, 40], [1, 40], [1, 14], [-22, 14]] },
    { fill: 'w', at: [[-27, 67], [6, 67], [6, 56], [53, 56], [53, 36], [-27, 36]] },
    { fill: 'w', at: [[-31, 69], [-27, 69], [-27, 27], [-31, 27]] },
    { fill: 'w', at: [[-22, 15], [62, 15], [64, 13], [64, -2], [-22, -2]] },
  ],
  seams: [[[-27, 66], [-27, 37]], [[6, 56], [6, 37]], [[24, 12], [24, 0]]],
  dots: [[-11, 46]],
  lead: [[-16, 62], [-2, 62], [2, 58], [2, 50], [14, 50]],
};

// From the pan joint, which points away from us, so it never turns here.
const shoulder: Part = {
  shapes: [
    { fill: 'b', at: shift([[19, 61], [22, 64], [39, 64], [42, 61], [42, 30], [19, 30]], [38.8, 62.4]) },
    {
      fill: 'w',
      at: shift(
        [[-12, 9], [48, 9], [48, -35], [37, -47], [-12, -47], [-12, -37], [13, -37], [23, -32], [23, -6], [17, -1], [-12, -1]],
        [38.8, 62.4],
      ),
    },
    { fill: 's', at: shift([[23, -5], [40, -5], [40, -33], [23, -33]], [38.8, 62.4]) },
    { fill: 'w', at: shift([[15, 37], [51, 37], [51, 9], [15, 9]], [38.8, 62.4]) },
  ],
  dots: shift([[21, 25], [41, 25]], [38.8, 62.4]),
  lead: shift([[44, -30], [44, 2], [32, 6], [32, 36]], [38.8, 62.4]),
};

const upper: Part = {
  shapes: [
    { fill: 'b', at: [[6, 125], [35, 125], [38, 122], [38, 103], [35, 100], [6, 100]] },
    { fill: 'w', at: [...arc(0, 0, 12, 180, 360), [12, 128], [10, 130], [-10, 130], [-12, 128]] },
  ],
  horn: [28, 112.6, 10],
  dots: [[-1, 122], [-1, 102], [-5, 5], [5, 5], [-5, -5], [5, -5]],
  lead: [[-7, 12], [-7, 108], [-3, 112], [12, 112]],
  clips: [[-7, 38], [-7, 78]],
};

const fore: Part = {
  shapes: [
    { fill: 'b', at: [[112, 17], [142, 17], [145, 14], [145, -5], [142, -8], [112, -8]] },
    { fill: 'w', at: [...arc(0, 0, 12, 90, 270), [91, -12], [91, 12]] },
    { fill: 's', at: [[42, 11], [51, 11], [51, -12], [42, -12]] },
    { fill: 'w', at: [[91, 20], [93, 22], [117, 22], [119, 20], [119, -13], [117, -15], [93, -15], [91, -13]] },
  ],
  horn: [134.9, 5.2, 10],
  dots: [[106, 15], [106, -5], [-5, 5], [5, 5], [-5, -5], [5, -5]],
  lead: [[12, 7], [91, 7], [96, 10], [119, 10]],
  clips: [[34, 7], [70, 7]],
};

const wrist: Part = {
  shapes: [
    { fill: 'b', at: [[40, 10], [63, 10], [63, -10], [40, -10]] },
    { fill: 'w', at: [[38, 20], [49, 20], [49, 12], [38, 12]] },
    {
      fill: 'w',
      at: [...arc(0, 0, 12, 90, 270), [23, -12], [28, -15], [62, -15], [62, -11], [54, -11], [43, 0], [54, 11], [62, 11], [65, 15], [28, 15], [23, 12]],
    },
  ],
  dots: [[-5, 5], [5, 5], [-5, -5], [5, -5]],
  lead: [[12, 8], [34, 10], [52, 12]],
};

const palm: Part = {
  shapes: [
    { fill: 'r', at: shift([[42, -5], [100, -3], [103, -8], [103, -14], [42, -18]], ROLL) },
    { fill: 's', at: shift([[-1, 12], [6, 12], [6, -5], [-1, -5]], ROLL) },
    { fill: 'b', at: shift([[10, 31], [33, 31], [36, 28], [36, -14], [10, -14]], ROLL) },
    { fill: 'w', at: shift([[5, 29], [7, 31], [10, 31], [12, 29], [12, -10], [5, -10]], ROLL) },
    {
      fill: 'w',
      at: shift([[5, 3], [12, 3], [37, -5], [37, -13], [45, -13], [100, -8], [104, -8], [104, -12], [99, -15], [46, -35], [7, -35], [5, -33]], ROLL),
    },
  ],
  horn: [HINGE[0], HINGE[1], 10],
  seams: [shift([[5, -24], [36, -24]], ROLL) as [Point, Point], shift([[37, -13], [37, -24]], ROLL) as [Point, Point]],
  dots: shift([[13, -13], [33, -13], [57, -23], [75, -18]], ROLL),
};

const jaw: Part = {
  shapes: [
    { fill: 'r', at: [[24, -6], [62, -6], [81, -9], [80, -17], [60, -15], [24, -13]] },
    {
      fill: 'w',
      at: [...arc(0, 0, 10, 90, 225), [0, -12], [22, -12], [22, -9], [62, -9], [64, -11], [82, -12], [82, -8], [60, 3], [20, 8]],
    },
  ],
  seams: [[[22, 7], [22, -11]]],
  dots: [[-4, 4], [4, 4], [-4, -5], [4, -5], [38, -1], [55, -2]],
};

const turn = ([x, z]: Point, a: number): [number, number] => [
  x * Math.cos(a) - z * Math.sin(a),
  x * Math.sin(a) + z * Math.cos(a),
];
const plus = (a: Point, b: Point): [number, number] => [a[0] + b[0], a[1] + b[1]];

const UPPER = Math.hypot(...ELBOW);
const FORE = Math.hypot(...WRIST);
export const REACH = UPPER + FORE; // shoulder to wrist, with the arm straight

export function joints(p: Pose) {
  const elbow = plus(SHOULDER, turn(ELBOW, p.upper));
  const wristAt = plus(elbow, turn(WRIST, p.fore));
  return {
    elbow,
    wrist: wristAt,
    hinge: plus(wristAt, turn(HINGE, p.hand)),
    grip: plus(wristAt, turn(GRIP, p.hand)),
  };
}

/** Upper arm and forearm angles that put the wrist at a point, elbow up. */
export function wristPose(wristAt: Point, hand: number): Omit<Pose, 'jaw'> {
  const dx = wristAt[0] - SHOULDER[0];
  const dz = wristAt[1] - SHOULDER[1];
  const span = Math.min(Math.max(Math.hypot(dx, dz), FORE - UPPER + 2), REACH * 0.999);
  const lift = Math.acos((UPPER ** 2 + span ** 2 - FORE ** 2) / (2 * UPPER * span));
  const along = Math.atan2(dz, dx);
  const up = along + lift;
  return {
    upper: up - Math.atan2(ELBOW[1], ELBOW[0]),
    fore:
      Math.atan2(Math.sin(along) * span - UPPER * Math.sin(up), Math.cos(along) * span - UPPER * Math.cos(up)) -
      Math.atan2(WRIST[1], WRIST[0]),
    hand,
  };
}

/** The same for a held prize at (x, z). strain is over 1 when the arm is too stretched, too high, or bent past its wrist. */
export function solve(x: number, z: number, hand: number) {
  const grip = turn(GRIP, hand);
  const at: Point = [x - grip[0], z - grip[1]];
  const far = Math.hypot(at[0] - SHOULDER[0], at[1] - SHOULDER[1]);
  const pose = wristPose(at, hand);
  return { ...pose, strain: Math.max(far / (REACH * 0.975), at[1] / 236, (pose.fore - hand) / 1.65) };
}

/**
 * How the real arm waits: the upper arm leans back onto its stop and the forearm folds down over
 * it, with the elbow at 85.6 degrees, the average of the home pose I record from. That leaves a gap
 * between the two, and the fingertips about 2 cm above the table.
 */
export const REST: Pose = { upper: 1.745, fore: 0.25, hand: -0.95, jaw: JAW_SHUT };

export type View = { x: number; y: number; scale: number }; // where the model's origin lands, and px per mm

const SHELL = new Set(['w', 's'].map((c) => index[c]));

function drawPart(g: Grid, part: Part, view: View, pivot: Point, angle: number) {
  const px = (p: Point): [number, number] => {
    const [x, z] = plus(pivot, turn(p, angle));
    return [view.x + x * view.scale, view.y - z * view.scale];
  };
  const outlines = part.shapes.map(({ at }) => at.map(px));
  const xs = outlines.flat().map(([x]) => x);
  const ys = outlines.flat().map(([, y]) => y);
  const left = Math.floor(Math.min(...xs)) - 2;
  const top = Math.floor(Math.min(...ys)) - 2;
  const w = Math.ceil(Math.max(...xs)) - left + 3;
  const h = Math.ceil(Math.max(...ys)) - top + 3;
  const near = ([x, y]: Point): [number, number] => [x - left, y - top];

  // Draw on a spare layer first, so the light and the outline follow the turned shape.
  const layer = new Grid(w, h);
  const owner = new Uint8Array(w * h);
  part.shapes.forEach(({ fill }, i) => {
    layer.poly(outlines[i].map(near), fill, (k) => (owner[k] = i + 1));
  });
  const lit = layer.px.slice();
  for (let y = 2; y < h - 2; y++)
    for (let x = 1; x < w - 1; x++) {
      const k = y * w + x;
      const v = layer.px[k];
      if (!v) continue;
      const mine = owner[k];
      const onTop = owner[k - w] < mine;
      if (SHELL.has(v)) {
        if (onTop) lit[k] = index.W;
        else if (!owner[k + w]) lit[k] = index.S;
        else if (!owner[k + 2 * w] || !owner[k + 1]) lit[k] = index.s;
        else if (owner[k + w] > mine || owner[k + 1] > mine || owner[k - 1] > mine || owner[k - w] > mine) lit[k] = index.S;
      } else if (onTop) {
        if (v === index.b) lit[k] = index.B;
        if (v === index.r) lit[k] = index.R;
      }
    }
  layer.px.set(lit);
  for (const [a, b] of part.seams ?? []) layer.line(...near(px(a)), ...near(px(b)), 's');
  const lead = part.lead?.map((p) => near(px(p)));
  lead?.slice(1).forEach((p, i) => layer.line(...lead[i], ...p, 'b'));
  for (const c of part.clips ?? []) {
    const [x, y] = near(px(c)).map(Math.round);
    layer.rect(x - 1, y - 1, 3, 3, 'S').set(x, y, 'b');
  }
  if (part.horn) {
    const [x, y] = near(px([part.horn[0], part.horn[1]])).map(Math.round);
    const r = part.horn[2] * view.scale;
    layer.disc(x, y, r, 'B').disc(x, y, r - 1.4, 'b').set(x, y, 'S');
  }
  for (const d of part.dots ?? []) {
    const [x, y] = near(px(d));
    layer.put(Math.floor(x), Math.floor(y), index.S);
  }
  g.stampOutlined(layer, left, top, 'k');
}

export function drawArm(g: Grid, view: View, pose: Pose) {
  const at = joints(pose);
  drawPart(g, base, view, [0, 0], 0);
  drawPart(g, shoulder, view, [0, 0], 0);
  drawPart(g, upper, view, SHOULDER, pose.upper);
  drawPart(g, fore, view, at.elbow, pose.fore);
  drawPart(g, wrist, view, at.wrist, pose.hand);
  drawPart(g, palm, view, at.wrist, pose.hand);
  drawPart(g, jaw, view, at.hinge, pose.hand + pose.jaw);
}
