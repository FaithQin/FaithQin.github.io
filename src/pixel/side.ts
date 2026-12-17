import { me, ME, type MePose } from './friends.ts';
import { Grid } from './grid.ts';
import { sprite } from './sprites.ts';
import { index, LETTERS } from './palette.ts';

/** Left is -1, right is 1. */
export type Dir = -1 | 1;
export type WalkPose = Partial<Pick<MePose, 'blush'>> & {
  /** I never laugh on a walk: from the side it looks like talking. Worried, it is a flat line. */
  mouth?: 'smile' | 'oh' | 'pout';
  eyes?: 'open' | 'shut' | 'happy';
  /** A plant that I carry in front of me with both hands under its pot, or just the arms that would. Then my face is turned to you, so that all of the plant fits beside it. */
  carry?: Plant | Kind | true;
  /** A plum blossom in my hair: on the side you see, or on my left or right as you see it from the front. */
  flower?: boolean | Dir;
  /** My face turned to you, as when I carry something, for the last steps up to a plant, so that it doesn't go into its branches. */
  glance?: boolean;
};

/** Contact, down, passing and up with one leg, then with the other. */
export const STEPS = 8;
/** How long each of the four lasts. Together a step is 10 px, as far as my feet are apart. */
export const TIMES = [110, 80, 110, 80] as const;

// ---- Small tools

const turned = (g: Grid) => {
  const out = new Grid(g.w, g.h);
  g.px.forEach((v, i) => out.put(g.w - 1 - (i % g.w), Math.floor(i / g.w), v));
  return out;
};
/** Other colours, for what is further away. */
const dyed = (g: Grid, dye: Record<string, string>) => {
  const out = new Grid(g.w, g.h);
  g.px.forEach((v, i) => (out.px[i] = v && index[dye[LETTERS[v - 1]] ?? LETTERS[v - 1]]));
  return out;
};
const layer = () => new Grid(ME.w, ME.h);

// ---- What I carry

export type Kind = 'pine' | 'bamboo' | 'plum';
/** A plant as it looks right now, and whether it is turned round. The grid can have the same room on both sides of the drawing. */
export type Plant = { kind: Kind; grid: Grid; turned?: boolean };
// The rows of each one that are its pot
const POT: Record<Kind, number> = { pine: 6, bamboo: 8, plum: 16 };

/** A plant from its other side, still lit from the upper left. The pot looks the same from there. */
export function around({ kind, grid, turned: was }: Plant): Plant {
  const [out, mirrored] = [turned(grid), turned(grid)];
  const rim = grid.h - POT[kind];
  const at = (x: number, y: number, from = out) => (from.get(x, y) ? LETTERS[from.get(x, y) - 1] : '.');
  const flip = (from: number, to: number, y: number) => {
    const run = Array.from({ length: to - from + 1 }, (_, k) => out.get(from + k, y)).reverse();
    run.forEach((v, k) => out.put(from + k, y, v));
  };
  for (let y = 0; y < grid.h; y++) {
    if (y >= rim) {
      const row = [...Array(grid.w).keys()].filter((x) => out.get(x, y));
      if (row.length) flip(row[0], row[row.length - 1], y);
      continue;
    }
    // Wood has its light edge on the left
    for (let x = 0; x < grid.w; x++) {
      if (at(x, y) === 'K' && at(x - 1, y) === 'k' && !'Kk5'.includes(at(x - 2, y)) && !'Kk5'.includes(at(x + 1, y))) flip(x - 1, x, y);
      if (at(x, y) !== '5') continue;
      let from = x;
      while (at(from - 1, y) === 'K') from--;
      if (at(from - 1, y) === 'k') from--;
      flip(from, x, y);
    }
    // And so do a pad of needles and a stalk. A leaf of the bamboo is just the one from the other side
    for (let x = 0; x < grid.w; x++) {
      let to = x;
      while ('678'.includes(at(to, y))) to++;
      if (to === x) continue;
      const stalk = [-1, 1].some((d) => [x, to - 1].every((i) => at(i, y + d, mirrored) === at(i, y)));
      if (kind === 'pine' || (to - x === 2 && stalk)) flip(x, to - 1, y);
      x = to;
    }
  }
  return { kind, grid: out, turned: !was };
}
/** How much wider the drawing gets on each side when I carry something, and how much higher. The plum is taller than me then. */
export const ROOM = 12;
export const ABOVE = 4;

// ---- The side of my head. The outline is the one from the front, to the pixel.

const CROWN: Record<Dir, string> = {
  1: `
........hhhhhhhhh........
.....hhhhhhhhhhhhhhh.....
....hhhhhhhhhhhhhhnhh....
...hhhhhhhhhhhhhhhnhhh...
..hhhhhhhHHHHhhhhhhnhhh..
..hhhhhHHHhhHhHHhhhnhhh..
.hhhhHHHhHhhhhhHHhhnhhhh.
.hhHHhHhhhhhhhhhHHhhhhhh.
.hhHHhhhhhhhhhhhhHhhhhhh.
hhhHhhhhhhhhhhhhhhhhhhhhh
hhHhhhhhhhhhhhhhhhhhhhhhh`,
  [-1]: `
........hhhhhhhhh........
.....hhhhhhhhhhhhhhh.....
....hhnhhhhhhhhhhhhhh....
...hhhnhhhhhhhhhhhhhhh...
..hhhnhhhHHHHhhhhhhhhhh..
..hhhnhHHHhHhhHHhhhhhhh..
.hhhhnHHhHhhhhhhHHHhhhhh.
.hhhhhHhhhhhhhhhhhHHHhhh.
.hhhhhhhhhhhhhhhhhhHHhhh.
hhhhhhhhhhhhhhhhhhhhhHhhh
hhhhhhhhhhhhhhhhhhhhhhHhh`,
};
// From the fringe down, going right. The edge of my face is soft, like the shade on my neck
const CHEEK = `
hhhhhhhhhhhhhhhhhhiiihhhh
hhhhhhhhhhhhhhhhiiiiiihhh
hhhhhhhhhhhhhhiiiiiiiiihh
hhhhhhhhhhhhiiiiiiiiiiih.
hHhhhhhhhHhhiiiiiiiiiiiI.
hHhhhhhhhHhhiiiiiiiiiiiI.
hHhhhhhhhHhhiiiiiiiiiiiiI
hHhhhhhhhHhhiiiiiiiiiiiI.
.HhhhhhhhHhhiiiiiiiiiiiI.
.hhhhhhhhHhhiiiiiiiiiiI..
.hhhhhhhhHhhhiiiiiiiiiI..
.hhhhhhhhhHhhhiiiiiiII...
..hhhhhhhhHhhnnIIIII.....`;
const HEAD: Record<Dir, Grid> = {
  1: Grid.from(CROWN[1] + CHEEK),
  [-1]: new Grid(25, 24).stamp(turned(Grid.from(CHEEK)), 0, 11).stamp(Grid.from(CROWN[-1]), 0, 0),
};
// My hair down my back
const BACK = Grid.from(`
hHhhhhhhhhhh
hHhhhhhHhhhh
hhHhhhhHhhhh
hhHhhhhHhhh.
hhHhhhhHhhh.
.hhHhhhHhhh.
.hhHhhhHhh..
.hhHhhHhhh..
..hhhHhhh...
..hhhhhhh...
...hh.hh....`);
// And the lock on my far side, when my face is turned to you. It falls behind my jacket
const FAR_LOCK = Grid.from(`
hhHhh
hhHhh
hhHhh
hhHh.
hhHh.
hhhH.
.hhH.
.hhh.
.hHh.
..hh.
..h..`);
const TORSO: Record<Dir, Grid> = {
  1: Grid.from(`
...nBBIIBn.
..nBbbBIWBn
.nBbbbbBWbn
nbbbbbBWWbn
nbbbbbBWWbn
nbbbbbbWWbn
nbbbbbbWWbn
nbbbbbbWWbn
nbbbbbbWWbn
nbbbbbbWWbn
nbbbbbbWwbn
nbbbbbbWwbn
nbbbbbbwsbn
.nnnnnnssnn`),
  [-1]: Grid.from(`
.nBIIBBn...
nBWIBbbBn..
nBWBbbbbbn.
nBWWBbbbbbn
nbWWBbbbbbn
nbWWbbbbbbn
nbWWbbbbbbn
nbWWbbbbbbn
nbWWbbbbbbn
nbWWbbbbbbn
nbWwbbbbbbn
nbWwbbbbbbn
nbwsbbbbbbn
nnssnnnnnn.`),
};
const ARM = Grid.from(`
.nn.
nBBn
nBbn
nBbn
nbbn
nbbn
nbbn
nbbn
nbbn
nBBn
kiik
kiik
.kk.`);
// Bent: my upper arm along my body, then my hand, palm up, under a pot. About as long as the one that hangs
const HIGH: Record<Dir, Grid> = {
  1: Grid.from(`
.nn.........
nBBn........
nBbn........
nbbn........
nbbbn....kk.
nbbbbnnnBiik
.nbbbbbbBiik
..nnbbbnnkk.
....nnn.....`),
  [-1]: Grid.from(`
.........nn.
........nBBn
........nBbn
........nbbn
.kk....nBbbn
kiiBnnnBbbbn
kiiBbbbbbbn.
.kknnbbbnn..
.....nnn....`),
};
// And a little lower, for the bamboo
const LOW: Record<Dir, Grid> = {
  1: Grid.from(`
.nn........
nBBn.......
nBbn.......
nbbn.......
nbbbn......
nbbbbn.....
nbbbbbn....
.nbbbbbnkk.
..nnbbbBiik
....nnnBiik
.......nkk.`),
  [-1]: Grid.from(`
........nn.
.......nBBn
.......nBbn
.......nbbn
......nBbbn
.....nBbbbn
....nBbbbbn
.kknBbbbbn.
kiiBbbbnn..
kiiBnnn....
.kkn.......`),
};
/** Where I hold each one, going right: its left edge, the row of its feet, the bottom row of its pot, my arm, the row of it where my hand starts, and the column of my far hand. */
type Hold = { x: number; foot: number; under: number; arm: Record<Dir, Grid>; hand: number; far: number };
const HOLDS: Record<Kind, Hold> = {
  pine: { x: 25, foot: 34, under: 33, arm: HIGH, hand: 4, far: 33 },
  bamboo: { x: 27, foot: 36, under: 35, arm: LOW, hand: 7, far: 32 },
  plum: { x: 24, foot: 33, under: 33, arm: HIGH, hand: 4, far: 33 },
};
const holdOf = (carry: NonNullable<WalkPose['carry']>) => HOLDS[carry === true ? 'plum' : typeof carry === 'string' ? carry : carry.kind];
/** The plant I carry, whole, the way round that its long branch points away from my face. */
function load(carry: NonNullable<WalkPose['carry']>, dir: Dir): Plant | null {
  if (carry === true) return null;
  const plant = typeof carry === 'string' ? { kind: carry, grid: sprite(carry) } : carry;
  return !!plant.turned === dir < 0 ? plant : around(plant);
}

// My other hand and the end of its sleeve, in the shade. That arm is the same one 4 px further, like when I walk
const PALM = Grid.from(`
bIIk
bIIk
nkk.`);

/** A blossom like the ones on the plum, with its yellow centre. */
export const CLIP = Grid.from(`
.UxU.
UxYxU
xYoYx
UxYxU
.U.U.`);

/** The same one as big as it is on the branch, for when you see my face, and then from its edge. */
export const BLOSSOM = Grid.from(`
..UUU..
UUxxxUU
UxxYxxU
UxYoYxU
.UxYxU.
UxxUxxU
.UU.UU.`);
export const BLOSSOM_SIDE = Grid.from(`
..U.
.UxU
UxxU
UYoU
UxxU
.UxU
..U.`);
/** The column and the row it starts at when I look straight at you, on my left and on my right. */
export const WORN: Record<Dir, readonly [number, number]> = { [-1]: [9, 6], 1: [25, 6] };

// ---- Legs and shoes

const SHOE = Grid.from(`
.frrd.
fRrrrf
kWWWWk
kkkkkk`);
// The heel comes down first, going right
const HEELED: Record<Dir, Grid> = {
  1: Grid.from(`
.frrdf
fRrrrf
kWWWWk
kkkkk.`),
  [-1]: Grid.from(`
ffrrd.
fRrrrf
kWWWWk
.kkkkk`),
};
// And my toes leave last
const TOED: Record<Dir, Grid> = {
  1: Grid.from(`
.frr..
ffRrrd
kWrrrf
.kWWWk
..kkkk`),
  [-1]: Grid.from(`
..frr.
fRrrdf
frrrWk
kWWWk.
kkkk..`),
};
const SHOES = { flat: { 1: SHOE, [-1]: SHOE }, heel: HEELED, toe: TOED };
const SHADE = { R: 'r', r: 'd', d: 'f', W: 's' };

/** One leg: the column of every row of my jeans, then the shoe and how high it is. */
type Leg = { rows: readonly number[]; shoe: keyof typeof SHOES; at: number; up: number };
/** Where my near leg and my far leg are, how far down I am, and how far my near arm swings forward. */
type Frame = { down: number; near: Leg; far: Leg; swing: number };
const ON: Leg = { rows: [0, 0, 0, 0, 0, 0, 0, 0, 0], shoe: 'flat', at: 0, up: 0 };
/** Standing on the spot: how far ahead of my hip each shoe is, 0 to 2. */
export type Stand = { near: number; far: number };
/** A frame of the walk, a stand, or null for standing the usual way. */
export type Step = number | Stand | null;
/** A straight leg straight down. */
const upright = (at: number): Leg => ({ rows: Array<number>(9).fill(at), shoe: 'flat', at, up: 0 });
const stand = ({ near, far }: Stand): Frame => ({ down: 0, near: upright(near), far: upright(far), swing: 0 });
const STAND = stand({ near: 0, far: 2 });
const CYCLE: readonly Frame[] = [
  // An open A
  {
    down: 1,
    near: { rows: [1, 1, 2, 2, 3, 3, 4, 4], shoe: 'heel', at: 5, up: 0 },
    far: { rows: [-1, -1, -2, -2, -3, -3, -4, -4], shoe: 'toe', at: -5, up: 0 },
    swing: -3,
  },
  // All my weight on the front foot
  {
    down: 1,
    near: { rows: [1, 1, 1, 2, 2, 2, 3, 3], shoe: 'flat', at: 3, up: 0 },
    far: { rows: [-1, -1, -2, -2, -3, -4, -5], shoe: 'toe', at: -6, up: 1 },
    swing: -2,
  },
  // Up on one straight leg, the other passes
  {
    down: 0,
    near: ON,
    far: { rows: [0, 1, 1, 1, 0, -1, -2], shoe: 'toe', at: -3, up: 2 },
    swing: 0,
  },
  // And it goes ahead
  {
    down: 0,
    near: { rows: [0, 0, 0, -1, -1, -1, -2, -2, -2], shoe: 'flat', at: -2, up: 0 },
    far: { rows: [1, 1, 2, 2, 3, 3, 4], shoe: 'flat', at: 4, up: 2 },
    swing: 1,
  },
];
const FLOOR = ME.h - 1;

/** Legs, always lit from the left. */
function leg(g: Grid, { rows, shoe, at, up }: Leg, dir: Dir, top: number, far: boolean, hip: number) {
  rows.forEach((x, i) => {
    const row = i < rows.length - 1 ? (far ? 'DcccD' : 'DCCcD') : far ? 'DCCcD' : 'DGGCD';
    const left = dir > 0 ? hip + x : ME.w - hip - x - 5;
    [...row].forEach((c, j) => g.set(left + j, top + i, c));
  });
  const art = SHOES[shoe][dir];
  const left = dir > 0 ? hip + at : ME.w - hip - at - art.w;
  g.stamp(far ? dyed(art, SHADE) : art, left, FLOOR - up - art.h + 1);
}
/**
 * An arm that hangs from the shoulder and swings from there. x is its left edge, going right.
 * The further it swings, the fewer rows it has, so it stays as long as the one that hangs straight down.
 */
function arm(x: number, y: number, swing: number, dir: Dir): Grid {
  const out = layer();
  const left = dir > 0 ? x : ME.w - x - ARM.w;
  const less = Math.ceil(Math.abs(swing) / 2);
  const rows = ARM.h - less;
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < ARM.w; i++) {
      const v = ARM.get(i, j < 4 ? j : j + less);
      const by = Math.round(Math.abs(swing) * Math.min(1, Math.max(0, (j - 2) / (rows - 6)))) * Math.sign(swing);
      if (v) out.put(left + i + by * dir, y + j, v);
    }
  return out;
}
const at = (g: Grid, x: number, y: number, dir: Dir) => layer().stamp(g, dir > 0 ? x : ME.w - x - g.w, y);

const X = 8; // where my head starts
/** The face from the side: one eye, a cheek, and half a mouth. It starts at the front edge and runs back to its one corner. */
function face(g: Grid, dir: Dir, y: number, { eyes = 'open', mouth = 'smile', blush = false }: WalkPose) {
  const put = (x: number, row: number, w: number, h: number, c: string) =>
    g.rect(dir > 0 ? X + x : X + 25 - x - w, y + row, w, h, c);
  put(blush ? 13 : 14, 19, blush ? 3 : 2, blush ? 2 : 1, 'j');
  if (eyes === 'shut') put(18, 17, 3, 1, 'n');
  else if (eyes === 'happy') put(18, 16, 3, 1, 'n'), put(17, 17, 1, 1, 'n'), put(21, 17, 1, 1, 'n');
  else put(18, 15, 3, 4, 'n'), g.rect(dir > 0 ? X + 18 : X + 4, y + 15, 1, 2, 'W');
  if (mouth === 'smile') put(19, 20, 1, 1, 'K'), put(20, 21, 2, 1, 'K');
  else if (mouth === 'pout') put(20, 21, 2, 1, 'K');
  else put(21, 20, 1, 2, 'f');
}

const frameOf = (step: Step) => {
  if (step === null) return { f: STAND, swap: false };
  if (typeof step === 'object') return { f: stand(step), swap: false };
  const s = ((step % STEPS) + STEPS) % STEPS;
  return { f: CYCLE[s % 4], swap: s > 3 };
};
/** How far down I am in this frame. What I carry goes along. */
export const bob = (step: Step) => frameOf(step).f.down;

/** Where both shoes are in a frame: how far ahead, and how high. */
export const feet = (step: Step) => {
  const { f, swap } = frameOf(step);
  return { near: swap ? f.far : f.near, far: swap ? f.near : f.far };
};

const swinging = (step: Step) => {
  const { f, swap } = frameOf(step);
  return swap ? -f.swing : f.swing;
};
/** The ends of my hair trail a pixel when I go. */
const trail = (step: Step) => (typeof step === 'number' ? [1, 1, 1, 0][((step % 4) + 4) % 4] : 0);

/** My arms on their own, so that they can be measured: the one I see, then what shows of the one on the far side. */
export function arms(dir: Dir, step: Step, pose: WalkPose = {}): [Grid, Grid | null] {
  const y = 27 + bob(step);
  if (pose.carry) {
    const { arm: near, hand, under, far } = holdOf(pose.carry);
    return [at(near[dir], 21, under + bob(step) - hand, dir), at(dir > 0 ? PALM : turned(PALM), far, under + 1 + bob(step), dir)];
  }
  const swing = swinging(step);
  return [arm(19, y, swing, dir), swing < -1 ? dyed(arm(23, y, 4, dir), { B: 'b', i: 'I' }) : null];
}

/** Me from the side, standing, or in one of the eight frames of the walk. With a plant the drawing is wider. */
export function sideA(dir: Dir, step: Step = null, pose: WalkPose = {}): Grid {
  const y = bob(step);
  const { f, swap } = frameOf(step);
  const [near, far] = arms(dir, step, pose);
  const g = layer();
  leg(g, swap ? f.near : f.far, dir, 40 + y, true, 19);
  if (far) g.stamp(far, 0, 0);
  if (pose.carry) g.stamp(at(dir > 0 ? FAR_LOCK : turned(FAR_LOCK), 26, 24 + y, dir), 0, 0);
  leg(g, swap ? f.far : f.near, dir, 40 + y, false, 19);
  g.rect(dir > 0 ? 21 : 16, 24 + y, 4, 3, 'I').stamp(at(TORSO[dir], 17, 26 + y, dir), 0, 0);
  const hair = at(dir > 0 ? BACK : turned(BACK), 10, 24 + y, dir);
  for (let j = 0; j < hair.h; j++)
    for (let i = 0; i < hair.w; i++) {
      const v = hair.get(i + (j > 28 + y ? trail(step) * dir : 0), j);
      if (v) g.put(i, j, v);
    }
  g.stamp(near, 0, 0);
  if (!pose.carry && !pose.glance) {
    g.stamp(HEAD[dir], X, y);
    face(g, dir, y, pose);
    if (pose.flower === true || pose.flower === -dir) g.stamp(at(CLIP, 14, 8 + y, dir), 0, 0);
    return g;
  }
  // My face as it looks aside in the front view
  const { eyes = 'open', mouth = 'smile', blush = false } = pose;
  const head = me({ look: 2 * dir, eyes, mouth, blush });
  for (let j = 0; j < 24; j++) for (let i = 0; i < ME.w; i++) if (head.get(i, j)) g.put(i, j + y, head.get(i, j));
  const worn = pose.flower === true ? (-dir as Dir) : pose.flower;
  if (!pose.carry) return worn ? g.stamp(BLOSSOM, WORN[worn][0], WORN[worn][1] + y) : g;
  const plant = load(pose.carry, dir);
  if (!plant) return g;
  const { x, foot, under } = HOLDS[plant.kind];
  return withPlant(g, plant, dir, x, foot + y, worn, y, [...(far ? [far] : []), handOf(near, under + y)]);
}

/** Only the part of an arm from this row down. */
function handOf(arm: Grid, from: number): Grid {
  const out = layer();
  arm.px.forEach((v, i) => i >= from * ME.w && (out.px[i] = v));
  return out;
}
/**
 * Me with a plant: all of it is in front of me, also of the flower I wear, and only my hands go over its pot.
 * x is its left edge going right, and foot the row of its feet.
 */
function withPlant(g: Grid, { kind, grid }: Plant, dir: Dir, x: number, foot: number, worn: Dir | false | undefined, y: number, hands: readonly Grid[]): Grid {
  const wide = sprite(kind).w;
  const out = new Grid(ME.w + 2 * ROOM, ME.h + ABOVE).stamp(g, ROOM, ABOVE);
  if (worn) out.stamp(BLOSSOM, ROOM + WORN[worn][0], ABOVE + WORN[worn][1] + y);
  out.stamp(grid, ROOM + (dir > 0 ? x : ME.w - x - wide) - (grid.w - wide) / 2, ABOVE + foot - grid.h + 1);
  for (const hand of hands) out.stamp(hand, ROOM, ABOVE);
  return out;
}

// ---- Halfway round: my face as it looks aside in the front view, on a body that turns along

const TURNED: Record<Dir, Grid> = {
  1: Grid.from(`
...nBBIIIBn..
.nnBBWIIIWBn.
nBbbBWWWWWBBn
nbbbBBWWWWBbn
nbbbbBWWWBBbn
.nbbbbWWWbbn.
.nbbbbWWWbbn.
.nbbbbWWWbbn.
.nbbbbWWWbbn.
.nbbbbWWwbbn.
.nbbbbWWwbbn.
.nbbbbWwwbbn.
.nbbbbWwsbbn.
.nnnnnsssnnn.`),
  [-1]: Grid.from(`
..nBIIIBBn...
.nBWIIIWBBnn.
nBBWWWWWBbbBn
nbBWWWWBBbbbn
nbBBWWWBbbbbn
.nbbWWWbbbbn.
.nbbWWWbbbbn.
.nbbWWWbbbbn.
.nbbWWWbbbbn.
.nbbWWwbbbbn.
.nbbWWwbbbbn.
.nbbWwwbbbbn.
.nbbWwsbbbbn.
.nnnsssnnnnn.`),
};
// My hair as it falls in the front view: behind my shoulders, then one lock on each side
const BEHIND = Grid.from(`
hHhhnnnnnnnnnnnnnhhHh
hHhhnnnnnnnnnnnnnhhHh
hHhhhnnnnnnnnnnnhhhHh
hhhhhnnnnnnnnnnnhhhhh
hhhhh...........hhhhh
hhhhh...........hhhhh
.hhhh...........hhhh.`);
const LOCK = Grid.from(`
hhHh
hhHh
hhHh
hhhH
hhhH
.hhH
.hHh
.hHh
.hhh
..hh
..h.`);
/** My left arm as you see it from the front, bent, with my hand flat under the middle of a pot, so the pot stands on it. */
export const UNDER = Grid.from(`
.........nn
.......nnBb
......nBBbb
......nbbbb
.....nbbbbn
.kkn.nbbbn.
kiiBnnbbbn.
kiiBbbbbn..
.kknnbbn...
....nnn....`);
// Where a plant is when I hug it on my right: its left edge and the row of its feet
const HUG: Record<Kind, readonly [x: number, foot: number]> = { pine: [26, 33], bamboo: [29, 33], plum: [24, 32] };
/**
 * Me, halfway between the front and the side. Only to turn, or to stand: walking like this looks like a curtsy.
 * With a plant I still hold it at my side, the way I hug it, and the drawing is wider.
 */
export function turnedB(dir: Dir, { eyes = 'open', mouth = 'smile', blush = false, flower = false, carry }: WalkPose = {}): Grid {
  const g = layer().stamp(BEHIND, 10, 24).rect(18 + dir, 24, 5, 2, 'I');
  leg(g, { ...ON, rows: ON.rows.map(() => 4), at: 4 }, dir, 40, true, 18);
  leg(g, ON, dir, 40, false, 18);
  const under = at(dir > 0 ? turned(UNDER) : UNDER, 26, 27, dir);
  g.stamp(carry ? under : dyed(arm(25, 27, 0, dir), { B: 'b' }), 0, 0).stamp(at(TURNED[dir], 15, 26, dir), 0, 0).stamp(arm(13, 27, 0, dir), 0, 0);
  g.stamp(LOCK, 12, 24).stamp(turned(LOCK), 25, 24);
  const head = me({ look: 2 * dir, eyes, mouth, blush });
  for (let j = 0; j < 24; j++) for (let i = 0; i < ME.w; i++) g.put(i, j, head.get(i, j));
  const plant = carry && load(carry, dir);
  if (plant) {
    const [x, foot] = HUG[plant.kind];
    return withPlant(g, plant, dir, x, foot, flower === true ? (-dir as Dir) : flower, 0, [handOf(under, 32)]);
  }
  if (!flower) return g;
  // On the side I turn away from you it is just going round my head, so you see its edge
  return flower === dir ? g.stamp(at(dir > 0 ? turned(BLOSSOM_SIDE) : BLOSSOM_SIDE, 30, 7, dir), 0, 0) : g.stamp(at(CLIP, 10, 8, dir), 0, 0);
}

/** Where a plant I carry stands, from my own top left corner: its left edge, and the row under its feet. Halfway round I hold it at my side. */
export function carried(dir: Dir, kind: Kind, half: boolean, step: Step = null): [x: number, y: number] {
  const [x, foot] = half ? HUG[kind] : [HOLDS[kind].x, HOLDS[kind].foot + bob(step)];
  return [dir > 0 ? x : ME.w - x - sprite(kind).w, foot + 1];
}

/** I set off with this frame, and after frame 2 I can stand still without a foot moving. */
export const START = 3;
