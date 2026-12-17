import { me, ME, type Arm, type MePose } from './friends.ts';
import { Grid } from './grid.ts';
import { index } from './palette.ts';
import { sprite } from './sprites.ts';
import { around, BLOSSOM, BLOSSOM_SIDE, UNDER, WORN, type Kind, type Plant } from './side.ts';
import type { Sprite } from '../table/types.ts';

/** Me looking after my plants. -1 is on the left and 1 on the right, as you see it. */
export type Side = -1 | 1;
/**
 * With the plant in my arm, at my side: it lands there, I hug it, I go down with it, it slides down until my hand
 * is at its side, it stands, and I let go of it. I hold the pot from below and never the plant itself. My face and both my legs always show.
 */
export type Held = 'catch' | 'hug' | 'lower' | 'slide' | 'set' | 'let go';
/** With the plant right beside me, close enough to touch it. */
export type Close = 'smell' | 'pet' | 'comfort';
/**
 * A blossom of the plum, from the branch or out of the air to my hair. I see it, reach for it, pull at it, have it in my fingers,
 * lift it to my hair and press it in. From the air: I look up at it, hold my hand out, it comes down on it, and I look at it.
 */
export type Picking = 'see' | 'reach' | 'tug' | 'got it' | 'lift' | 'tuck' | 'press' | 'look up' | 'hold out' | 'catch it' | 'look at it';
/** With the plant on the table, the usual distance away. Or still in the air, when I am ready to catch it. */
export type Near = 'ready' | 'greet' | 'proud' | 'cheer' | 'gasp' | 'worry';
export type Care = Held | Close | Near | Picking;
/** How far I sway to the right (-1, 0 or 1), what else changes about me, and a plum blossom in my hair. */
export type Also = Partial<Pick<MePose, 'hair' | 'nod' | 'eyes' | 'mouth'>> & {
  sway?: number;
  /** I look up: everything on my face is a row higher. */
  up?: boolean;
  blossom?: Side;
  /** The arm next to the plant, then the other one. */
  arms?: readonly [Arm, Arm];
  /** The blossom on its way to my hair: its left edge and its top from my top left corner, when the plum is on my right. Edge-on, it is thin. */
  free?: readonly [x: number, y: number, edge?: boolean];
  /** What the plum does when this starts: I take its low blossom, I let go of the branch, or the shake takes the blossom off. Or the blossom is in my hair from here on. */
  cue?: 'pick' | 'snap' | 'shed' | 'wear';
  /** The plum stands the usual distance away and draws itself, while I catch its blossom. */
  apart?: boolean;
  /** A plant I stand next to is this many columns further out than the pose has it, because my last step was short of it. */
  out?: number;
  /** How far I look toward the plant's side, -2 to 2, instead of where the pose looks. My hair stays where it is. */
  gaze?: number;
  /** The loose blossom is up in the air, in front of everything. The table draws it with adrift(), not my own picture. */
  aloft?: boolean;
};

const SIDE = 34; // room beside me
const TOP = 6; // and above, for when my head goes back, and for the plum, which is taller than me when I hold it
const SHOULDER = 27; // the first row of my arms
const FOOT = ME.h; // everything stands just above this row

const mirror = (g: Grid) => {
  const out = new Grid(g.w, g.h);
  g.px.forEach((v, i) => out.put(g.w - 1 - (i % g.w), Math.floor(i / g.w), v));
  return out;
};

// My left arm as you see it. The right one is its mirror image. Down to the elbow they are all the arm that hangs at my side,
// and none of them is longer than that one.
/** Just hanging. It is the one in friends.ts. */
const HANG = Grid.from(`
...nn
.nnBb
nBBbb
nbbbb
nbbn.
nbbn.
nbbn.
nbbn.
nbbn.
nBBn.
kiik.
kiik.
.kk..`);
/** On the way down, with my hand low at the side of the pot, below its rim. */
const BESIDE = Grid.from(`
.....nn
...nnBb
..nBBbb
..nbbbb
.nBbbn.
.nbbbn.
.nbbn..
nbbbn..
nBBn...
kiik...
kiik...
.kk....`);
/** Further out, for the side of the vase. Its blossoms need more room. */
const OUT = Grid.from(`
.......nn
.....nnBb
....nBBbb
...nBbbbb
..nBbbbn.
.nBbbbn..
.nbbbn...
nBBbn....
kiik.....
kiik.....
.kk......`);
/** A hand on my hip. */
const HIP = Grid.from(`
......nn
....nnBb
...nBbbb
..nBbbbn
.nBbbbn.
nBbbbn..
nbbbn...
.nbbbnk.
..nbbBik
...nnBik
.....nk.`);

/** Held out, palm up, with my fingertips up, so that something can land in it. */
const OPEN = Grid.from(`
.........nn
.......nnBb
......nBBbb
......nbbbb
.....nbbbbn
.k...nbbbn.
kik.nnbbbn.
kiikBbbbn..
kiiiBbbbn..
.kkknnnn...`);
/** Folded, with two fingers at a blossom that hangs next to my shoulder. */
const PINCH = Grid.from(`
......nn
....nnBb
...nBBbb
.kknbbbb
kiiknbbn
kiiknbbn
nBBnnbbn
nBbbbbn.
nbbbbbn.
.nbbbn..
..nnn...`);
/** And a pixel closer to me, when I pull at it. */
const TUG = Grid.from(`
......nn
....nnBb
...nBBbb
...nbbbb
..kknbbn
.kiiknbn
.kiiknbn
.nBBnbbn
.nBbbbbn
.nbbbbn.
..nnnn..`);
/** In front of my jacket, with the blossom in my fingers. */
const HAVE = Grid.from(`
.....nn..
...nnBb..
..nBBbb..
..nbbbb..
..nbbbkk.
.nBbbkiik
.nBbbkiik
.nbbbbBBn
..nbbbbn.
...nnnn..`);
/** On the way up, next to my cheek. */
const LIFT = Grid.from(`
.kk.....
kiik....
kiik....
nBBn....
nbbn....
nbbn..nn
nbbbnnBb
.nbbbBbb
.nbbbbbb
..nbbbbn
...nnnn.`);
/** Up at my hair. As long as the one that hangs. */
const TUCK = Grid.from(`
....kk..
...kiik.
...kiik.
...nBBn.
..nbbn..
..nbbn..
.nBbn...
.nBbn...
.nBbbn..
..nbbbn.
...nbbbn
....nBBn`);

/**
 * An arm of mine: the drawing, the column it starts at on my left, how far it is below my shoulder, and my hand, which goes in front of a plant
 * (from this column and row on, and above the last one). When it is over, it is in front of my hair too.
 */
type Limb = { art: Grid; x: number; y?: number; front?: readonly [x: number, y: number, below?: number]; over?: boolean };
type Limbs = readonly [Limb, Limb];
const LIMB = {
  hang: { art: HANG, x: 10 },
  under: { art: UNDER, x: 4, front: [0, 5] },
  beside: { art: BESIDE, x: 8, front: [0, 9] },
  out: { art: OUT, x: 6, front: [0, 8] },
  hip: { art: HIP, x: 7 },
  open: { art: OPEN, x: 4, front: [0, 5] },
  // These are in front of my hair
  pinch: { art: PINCH, x: 7, front: [0, 3], over: true },
  tug: { art: TUG, x: 7, front: [0, 4], over: true },
  have: { art: HAVE, x: 8, front: [5, 4], over: true },
  lift: { art: LIFT, x: 7, y: -5, front: [0, 0, 3], over: true },
  tuck: { art: TUCK, x: 5, y: -11, front: [0, 0, 4], over: true },
  // My shoulder goes up with it
  press: { art: TUCK, x: 5, y: -12, front: [0, 0, 4], over: true },
} satisfies Record<string, Limb>;

/** Where the left edge of a plant goes, from mine, how many rows off the table its feet are, and the arm it is on. */
type Hold = { x: number; up: number; arm: Limb };
type Carried = Exclude<Held, 'let go'>;
/** The same on both sides of me, but for how far the plant is from me. */
const both = (left: number, right: number, up: number, arm: Limb): readonly [Hold, Hold] => [
  { x: left, up, arm },
  { x: right, up, arm },
];
/**
 * On my left and on my right. On my left the plant is turned round, so it is the same from there: its long branch points away from my face.
 * The other arm doesn't get there without growing or going across my body like a bar, so it hangs.
 * My hand stays under the pot, not just under the end of it, or it would tip over. My arms end well above the table,
 * so it slides down until I hold it low at its side, and goes the last bit by itself.
 */
const HOLDS: Record<Kind, Record<Carried, readonly [Hold, Hold]>> = {
  pine: {
    catch: both(-9, 26, 17, LIMB.under),
    hug: both(-9, 26, 19, LIMB.under),
    lower: both(-9, 26, 17, LIMB.under),
    slide: both(-10, 27, 11, LIMB.beside),
    set: both(-15, 32, 0, LIMB.hang),
  },
  bamboo: {
    catch: both(-5, 29, 17, LIMB.under),
    hug: both(-5, 29, 19, LIMB.under),
    lower: both(-5, 29, 17, LIMB.under),
    slide: both(-5, 29, 11, LIMB.beside),
    set: both(-8, 32, 0, LIMB.hang),
  },
  plum: {
    catch: both(-8, 24, 18, LIMB.under),
    hug: both(-8, 24, 20, LIMB.under),
    lower: both(-8, 24, 18, LIMB.under),
    slide: both(-11, 27, 11, LIMB.out),
    set: both(-11, 27, 0, LIMB.out),
  },
};
const WIDE: Record<Kind, number> = { pine: sprite('pine').w, bamboo: sprite('bamboo').w, plum: sprite('plum').w };
/**
 * Where one goes when I stand right next to it on my right: with the blossoms at my cheek, or the top of it under my hand.
 * First as it is, then turned round. On my left it is the other way round.
 */
const SMELL = [26, 29] as const;
const TOUCH: Record<Kind, readonly [number, number]> = { pine: [30, 24], bamboo: [25, 30], plum: [32, 31] };

/** What I do. Arms go as [the one next to the plant, the other one]. */
type Doing = { me: Partial<Omit<MePose, 'arms'>>; arms?: readonly [Arm, Arm]; limb?: Limb; hips?: boolean; look?: number };
const JOY = { eyes: 'happy', blush: true } as const;
const CALM = { eyes: 'shut', blush: true } as const;
const DOING: Record<Care, Doing> = {
  ready: { me: { mouth: 'oh', nod: -1 }, arms: ['up', 'up'] },
  catch: { me: { mouth: 'oh', squash: 2, hair: [0, 1] } },
  hug: { me: CALM },
  lower: { me: { ...JOY, squash: 2 } },
  slide: { me: { ...JOY, squash: 2 } },
  set: { me: { ...JOY, squash: 2 } },
  'let go': { me: JOY, arms: ['down', 'mid'] },
  smell: { me: { ...CALM, nod: 1 }, arms: ['down', 'down'], look: 2 },
  pet: { me: JOY, arms: ['far', 'down'], look: 2 },
  comfort: { me: { blush: true }, arms: ['far', 'down'], look: 2 },
  greet: { me: JOY, arms: ['mid', 'down'], look: 2 },
  proud: { me: { ...JOY, nod: -1 }, hips: true },
  cheer: { me: JOY, arms: ['in', 'in'], look: 2 },
  gasp: { me: { mouth: 'oh', nod: -1 }, arms: ['sip', 'sip'], look: 2 },
  worry: { me: { mouth: 'pout', nod: -1 }, arms: ['sip', 'sip'], look: 2 },
  see: { me: { blush: true }, arms: ['down', 'down'], look: 2 },
  reach: { me: { blush: true }, limb: LIMB.pinch, look: 2 },
  tug: { me: { blush: true, mouth: 'oh' }, limb: LIMB.tug, look: 2 },
  'got it': { me: JOY, limb: LIMB.have, look: 1 },
  lift: { me: JOY, limb: LIMB.lift, look: 1 },
  tuck: { me: { ...CALM, nod: 2 }, limb: LIMB.tuck },
  press: { me: { ...CALM, nod: 2 }, limb: LIMB.press },
  'look up': { me: { mouth: 'oh', nod: -1 }, arms: ['down', 'down'], look: 2 },
  'hold out': { me: { blush: true, nod: -1 }, limb: LIMB.open, look: 2 },
  'catch it': { me: { blush: true, squash: 1 }, limb: LIMB.open, look: 2 },
  'look at it': { me: JOY, limb: LIMB.open, look: 1 },
};

const HELD: readonly string[] = ['catch', 'hug', 'lower', 'slide', 'set', 'let go'] satisfies Held[];
const CLOSE: readonly string[] = ['smell', 'pet', 'comfort'] satisfies Close[];
const PICK: readonly string[] = ['see', 'reach', 'tug', 'got it', 'lift', 'tuck', 'press', 'look up', 'hold out', 'catch it', 'look at it'] satisfies Picking[];
export const isHeld = (pose: Care): pose is Held => HELD.includes(pose);
export const isClose = (pose: Care): pose is Close => CLOSE.includes(pose);
export const isPick = (pose: Care): pose is Picking => PICK.includes(pose);
/** Is it turned round when I hold it here? */
export const turns = (side: Side) => side < 0;
const isHair = (v: number) => v === index.h || v === index.H;

/** Both arms on their own, on the grid I stand on. With a part in front of a plant, only that part. */
export function limbs(arms: Limbs, squash = 0, front = false): [Grid, Grid] {
  const draw = ({ art, x, y = 0, front: from }: Limb) => {
    const out = new Grid(ME.w, ME.h);
    art.px.forEach((v, i) => {
      const [ax, ay] = [i % art.w, Math.floor(i / art.w)];
      if (v && !(front && (!from || ax < from[0] || ay < from[1] || ay >= (from[2] ?? art.h)))) out.put(x + ax, SHOULDER + y + ay + squash, v);
    });
    return out;
  };
  return [draw(arms[0]), mirror(draw(arms[1]))];
}

/** Me with one of the arms above. The long locks of my hair fall over my sleeves, like they do when my arms hang. */
function figure(p: Partial<MePose>, arms: Limbs): Grid {
  const out = me({ ...p, arms: [] as unknown as MePose['arms'] });
  const hangs = me({ ...p, arms: ['down', 'down'] });
  limbs(arms, p.squash).forEach((arm, side) =>
    arm.px.forEach((v, i) => {
      const x = i % ME.w;
      const lock = !arms[side].over && isHair(hangs.px[i]) && ((x > 9 && x < 15) || (x > 25 && x < 31));
      if (v && !lock) out.px[i] = v;
    }),
  );
  return out;
}

/** My face when I look up: all of it a row higher, and still under my hair. This is where the top of my head is. */
function upward(g: Grid, top: number): Grid {
  const out = new Grid(g.w, g.h).stamp(g, 0, 0);
  for (let y = top + 14; y < top + 22; y++)
    for (let x = 13; x < 29; x++) {
      const below = g.get(x, y + 1);
      if (!isHair(g.get(x, y))) out.put(x, y, isHair(below) ? index.i : below);
    }
  return out;
}

/** The blossom in my hair, like a clip, on a drawing of me with my left edge and the top of my head here. */
export const clip = (g: Grid, side: Side, x: number, top: number, art = BLOSSOM) => g.stamp(art, x + WORN[side][0], top + WORN[side][1]);

/** Any other pose of mine with it: laughing, waving, picked up. It moves with my head. */
export const wearing = (pose: Partial<MePose>, side: Side) => clip(me(pose), side, 0, (pose.squash ?? 0) + (pose.nod ?? 0));

const at = (side: Side) => (side < 0 ? 0 : 1);

/** Which arms a pose uses, if they are not the ones I already had. */
export function armsOf(pose: Care, side: Side, kind: Kind): Limbs | null {
  if (DOING[pose].hips) return [LIMB.hip, LIMB.hip];
  const near = DOING[pose].limb ?? (isHeld(pose) && pose !== 'let go' ? HOLDS[kind][pose][at(side)].arm : null);
  if (!near) return null;
  return side < 0 ? [near, LIMB.hang] : [LIMB.hang, near];
}

/** What goes into me() for this pose. */
export function stance(pose: Care, side: Side, also: Also = {}): Partial<MePose> {
  const { me: mine, arms = ['down', 'down'], look = 0 } = DOING[pose];
  const { sway = 0 } = also;
  const [near, other] = also.arms ?? arms;
  const [aside, fly] = also.hair ?? mine.hair ?? [0, 0];
  return {
    ...mine,
    arms: side < 0 ? [near, other] : [other, near],
    look: (also.gaze ?? look) * side + sway,
    // My hair comes after my head
    hair: [aside - sway, fly],
    nod: also.nod ?? mine.nod ?? 0,
    squash: mine.squash ?? 0,
    ...(also.eyes && { eyes: also.eyes }),
    ...(also.mouth && { mouth: also.mouth }),
  };
}

/**
 * Where a plant goes when I hold it or stand right next to it: its left edge and the row it stands on, from my own top left corner.
 * Held, it is turned round on my left. Otherwise it stays as it is.
 */
export function seat(pose: Held | Close | Picking, side: Side, kind: Kind, turned = turns(side)): [x: number, y: number] {
  if (isClose(pose)) {
    const x = (pose === 'smell' ? SMELL : TOUCH[kind])[+(turned !== turns(side))];
    return [side < 0 ? ME.w - WIDE[kind] - x : x, FOOT];
  }
  // It stays where I put it
  const { x, up } = HOLDS[kind][isPick(pose) || pose === 'let go' ? 'set' : pose][at(side)];
  return [x, FOOT - up];
}

/** The hand that pats a plant, and the end of its sleeve: the top four rows of that arm. */
function patting(p: Partial<MePose>, side: Side): Grid {
  const [mine, bare] = [me(p), me({ ...p, arms: [] as unknown as MePose['arms'] })];
  const out = new Grid(ME.w, ME.h);
  const arm = [...mine.px.keys()].filter((i) => mine.px[i] !== bare.px[i] && (side < 0 ? i % ME.w < 12 : i % ME.w > 28));
  const top = Math.floor(arm[0] / ME.w);
  for (const i of arm) if (i < (top + 4) * ME.w) out.px[i] = mine.px[i];
  return out;
}

/**
 * Does my hand still come down on a plant that stands this many columns further out than the pose has it? On it or right beside it,
 * or at least as close as when it stands right there.
 */
export function pats(pose: 'pet' | 'comfort', side: Side, { kind, grid, turned = false }: Plant, out: number) {
  const at = (g: Grid, keep: (v: number) => boolean) => [...g.px.keys()].filter((i) => keep(g.px[i])).map((i) => [i % g.w, Math.floor(i / g.w)] as const);
  // My hand without its sleeve, and all of the plant
  const [hand, it] = [at(patting(stance(pose, side), side), (v) => v === index.k || v === index.i), at(grid, (v) => v > 0)];
  const [x, foot] = seat(pose, side, kind, turned);
  // From my hand to the nearest bit of it, across and down: 0 on it, 1 right beside it
  const off = (out: number) => {
    const [left, top] = [x + side * out - (grid.w - WIDE[kind]) / 2, foot - grid.h];
    return Math.min(...hand.flatMap(([hx, hy]) => it.map(([px, py]) => Math.abs(left + px - hx) + Math.abs(top + py - hy))));
  };
  return off(out) <= Math.max(1, off(0));
}

/**
 * Me looking after a plant on this side. It is in the picture when I hold it, stand right next to it or pick a blossom,
 * whole and in front of me. Only my hand goes over it. Further away it draws itself, and so it does while I pick when it is `apart`.
 */
export function caring(pose: Care, side: Side, plant: Plant, also: Also = {}): Sprite {
  const p = stance(pose, side, also);
  const { squash = 0, nod = 0 } = p;
  const arms = armsOf(pose, side, plant.kind);
  const out = new Grid(ME.w + 2 * SIDE, ME.h + TOP);
  const mine = arms ? figure(p, arms) : me(p);
  out.stamp(also.up ? upward(mine, squash + nod) : mine, SIDE, TOP);
  // When my head goes back, the top row of my hair is above the drawing
  if (squash + nod < 0) for (let x = 0; x < ME.w; x++) out.put(SIDE + x, TOP - 1, me({ arms: p.arms }).get(x, 0));
  // The plant goes over the blossom in my hair too
  if (also.blossom) clip(out, also.blossom, SIDE, TOP + squash + nod);
  if ((isHeld(pose) || isClose(pose) || isPick(pose)) && !also.apart) {
    const { grid, turned = false } = isClose(pose) || !!plant.turned === turns(side) ? plant : around(plant);
    const [x, foot] = seat(pose, side, plant.kind, turned);
    out.stamp(grid, SIDE + x + side * (also.out ?? 0) - (grid.w - WIDE[plant.kind]) / 2, TOP + foot - grid.h);
  }
  if (also.free && !also.aloft) {
    const [x, y, edge] = also.free;
    const art = edge ? BLOSSOM_SIDE : BLOSSOM;
    out.stamp(side < 0 ? mirror(art) : art, SIDE + (side < 0 ? ME.w - art.w - x : x), TOP + y);
  }
  if (pose === 'pet' || pose === 'comfort') out.stamp(patting(p, side), SIDE, TOP);
  else if (arms) for (const arm of limbs(arms, squash, true)) out.stamp(arm, SIDE, TOP);
  return { grid: out, dx: -SIDE, dy: -out.h };
}

type Spot = readonly [x: number, y: number];
/**
 * Where a loose blossom is after this many ms. It swings from one of these places to the next like a petal does: slow at the ends,
 * where you see its edge and it lifts a little, and fast and flat in between.
 */
function flutter(ends: readonly Spot[], times: readonly number[], ms: number): NonNullable<Also['free']> {
  let i = 0;
  while (i < times.length - 1 && ms >= times[i]) ms -= times[i++];
  const [[x0, y0], [x1, y1]] = [ends[i], ends[i + 1]];
  const t = Math.min(1, ms / times[i]);
  const last = i === times.length - 1;
  const x = x0 + ((x1 - x0) * (1 - Math.cos(Math.PI * t))) / 2;
  const y = y0 + (y1 - y0) * t + 2.4 * Math.sin(Math.PI * t) * (last ? 1 - t : 1);
  const edge = t < 0.16 || (t > 0.84 && !last);
  return [Math.round(x) + (edge ? 1 : 0), Math.round(y), edge];
}

const PALM = [31, 27] as const; // a blossom on my open hand
const TOSS = 180; // ms the branch throws it up
const GLIDES = [300, 240, 300] as const;
/** The last three places it turns at, beside my face, down to my hand. */
const LAST: readonly Spot[] = [[30, 15], [33, 21], PALM];
/** How long a blossom takes from its branch to my hand. */
export const FALL = TOSS + GLIDES[0] + GLIDES[1] + GLIDES[2];
/**
 * A blossom that a shake takes off, from here on its branch (its left edge and its top, with the plum on my right) to my hand.
 * The branch throws it up, over the plum and higher than my eyes. Then it comes down between me and the plum in three swings,
 * each shorter than the last, and never back over the branch, or it would look as if it was on there again.
 */
export function falling(from: Spot, ms: number): NonNullable<Also['free']> {
  const up: Spot = [Math.max(39, Math.min(45, from[0] + 2)), 10];
  if (ms >= TOSS) return flutter([up, ...LAST], GLIDES, ms - TOSS);
  const t = 1 - (1 - ms / TOSS) ** 2;
  return [Math.round(from[0] + (up[0] - from[0]) * t), Math.round(from[1] + (up[1] - from[1]) * t)];
}

const SLIP = 120;
const DOWN = [240, 240, 240] as const;
/** How long it takes from my hair to the table. */
export const LOSE = SLIP + DOWN[0] + DOWN[1] + DOWN[2];
// It slips to the outside, so that it stays clear of my eye
const LOOSE: Spot = [WORN[1][0] + 2, WORN[1][1] + 1];
/** The one in my hair comes off, on my right: it slips, and swings down next to me. */
export const losing = (ms: number): NonNullable<Also['free']> =>
  ms < SLIP ? LOOSE : flutter([LOOSE, [36, 17], [31, 31], [34, 46]], DOWN, ms - SLIP);

/** What I do after each other: how long, the pose, and what else. */
export type Reel = readonly (readonly [ms: number, pose: Care, also?: Also])[];
/** Cut a stretch of time into pictures: how long each one is there, and when it is taken. */
const every = (long: number, ms: number) => Array.from({ length: Math.ceil(long / ms) }, (_, i) => [Math.min(ms, long - i * ms), i * ms] as const);
/** From my fingers into my hair, and then I smile and wave. */
const PUT_IT_IN: Reel = [
  [70, 'lift', { free: [28, 17] }],
  [320, 'tuck', { free: [25, 10] }],
  [120, 'press', { cue: 'wear' }],
  [900, 'let go', { arms: ['down', 'down'] }],
  [160, 'let go'],
  [160, 'let go', { arms: ['down', 'in'] }],
  [160, 'let go'],
  [160, 'let go', { arms: ['down', 'far'] }],
  [400, 'let go'],
];
// Up in the claw. All of it is from my top left corner, with the hand that catches on my right, like on the table.
const SKY = -39; // a row under the top of the picture, so that what is flicked up stays in it
const RISE = 14; // how far a shake flicks it up, as on the table
const DROP = 11; // rows a swing, at most
const LANE = [30, 44] as const; // it swings between these columns, beside my face
const DRIFT = 8; // and comes at most this much further over in a swing
const MOST = 5; // swings before the last two
const LONGEST = 6; // and six only when it has to come all the way round my head from the robot's side
const CLEAR = -6; // a turn lower than this is beside my head, not above it
const FACE = [11, 29, 8] as const; // my face: these columns, from this row down. Nothing loose starts in front of it.
const CROWN = [12, 28, 8] as const; // the top of my head: these columns, down to this row. It comes down beside it, never over it.
const SHOT = 40; // ms a picture while it is up there, so that it never jumps
const STEADY = 160; // my head only turns to where it stays this long, so it doesn't flick back and forth with every swing
const NEAR = 12; // the far edge of my hair: on the robot's side it is only mine above my head
const FAR = 48; // and on my open side up to here, from my middle
const HAND = 900; // my hand is out this long before it lands
const ROBOT = 32; // from my middle to the robot's, when it stands beside me

/** A loose blossom on its way: where it comes off, where it turns, how long each swing takes, how long the flick is, and all of it. */
export type Flight = { from: Spot; ends: readonly Spot[]; times: readonly number[]; toss: number; long: number };
const flown = (from: Spot, ends: readonly Spot[], times: readonly number[], toss: number): Flight => ({
  from,
  ends,
  times,
  toss,
  long: toss + times.reduce((a, b) => a + b, 0),
});

/** My hair, as I stand and with my head back, on both sides. */
const HEAD = me();
/** Does a loose blossom here touch the top of my head? Beside it is all right, like on the table. */
function onTop(x: number, y: number, edge?: boolean): boolean {
  const art = edge ? BLOSSOM_SIDE : BLOSSOM;
  return art.px.some((v, i) => {
    const [ax, ay] = [x + (i % art.w), y + Math.floor(i / art.w)];
    if (!v || ax < CROWN[0] || ax > CROWN[1] || ay > CROWN[2]) return false;
    return [ax, ME.w - 1 - ax].some((c) => HEAD.get(c, ay) || HEAD.get(c, ay + 1));
  });
}

/**
 * The places it turns at on the way down to the first of LAST, in n swings. The last one comes in from outside, and they take turns
 * from there back up. It drifts over to beside my face evenly, or first, at most DRIFT a swing, and then flutters down there.
 */
function swings(up: Spot, n: number, early: boolean): Spot[] | null {
  const [first] = LAST;
  const half = (LANE[1] - LANE[0]) / 2;
  const out = (i: number) => ((n - i) % 2 ? 1 : -1);
  const [c0, c1] = [up[0] - out(0) * half, LANE[0] + half];
  const centre = (i: number) => (early ? c0 + Math.sign(c1 - c0) * Math.min(Math.abs(c1 - c0), DRIFT * i) : c0 + ((c1 - c0) * i) / n);
  const ends = Array.from({ length: n + 1 }, (_, i): Spot => {
    if (!i) return up;
    const x = i === n ? first[0] : Math.round(centre(i) + out(i) * half);
    const y = Math.round(up[1] + ((first[1] - up[1]) * i) / n);
    return [y >= CLEAR ? Math.max(LANE[0], x) : x, y];
  });
  return ends.every(([x], i) => !i || Math.abs(x - ends[i - 1][0]) <= LANE[1] - LANE[0] + DRIFT) ? ends : null;
}

/**
 * A blossom that a shake takes off the plum while it hangs in the claw, from here (the top left of its box). The branch flicks it up,
 * and it swings down in front of everything, at most 11 rows a swing, and lower than my hair only beside my face, never over the top of my head.
 * The last three swings are the ones from the table. Null when it isn't mine: further out than that, lower than my hair
 * on the robot's side, or in front of my face already.
 */
export function flight(from: Spot): Flight | null {
  const centre = from[0] + 3 - ME.middle;
  if (centre > FAR || centre < -NEAR) return null;
  if (from[0] + BLOSSOM.w > FACE[0] && from[0] <= FACE[1] && from[1] + BLOSSOM.h > FACE[2]) return null;
  const up: Spot = [from[0] + 2, from[1] - Math.min(RISE, from[1] - SKY)];
  const least = Math.max(1, Math.ceil((LAST[0][1] - up[1]) / DROP));
  const fly = (ends: Spot[]) =>
    flown(from, [...ends, ...LAST.slice(1)], [...ends.slice(1).map(() => GLIDES[0]), GLIDES[1], GLIDES[2]], TOSS);
  // Once it swings it stays off the top of my head, or it would look as if it landed there
  const clear = (f: Flight) => {
    for (let ms = f.toss; ms <= f.long; ms += 10) if (onTop(...drifting(f, ms))) return false;
    return true;
  };
  // As few swings as it takes, or one more if they would be too wide. Nothing else is mine.
  const even = [least, least + 1].filter((n) => n <= MOST).map((n) => swings(up, n, false)).find((ends) => ends);
  if (!even) return null;
  // If that goes over my head, it drifts out first, and then it takes another swing or two if it has to
  const more = Array.from({ length: LONGEST - least + 1 }, (_, i) => [swings(up, least + i, true), swings(up, least + i, false)]);
  for (const ends of [even, ...more.flat()]) {
    const f = ends && fly(ends);
    if (f && clear(f)) return f;
  }
  return null;
}

/**
 * When nobody catches it after all (I'm lifted, or the robot rolls in): it flutters straight down from where it is, a few columns
 * out and back, onto the table, where it falls apart into five petals like the one from my hair. Off my open hand the same.
 * From where I stood when it started, so it doesn't go where I go.
 */
export function astray(at: Spot): Flight {
  const table = Math.max(at[1], ME.h - BLOSSOM.h);
  const n = Math.max(1, Math.ceil((table - at[1]) / DROP));
  const ends = Array.from({ length: n + 1 }, (_, i): Spot => [at[0] + (i % 2) * 3, Math.round(at[1] + ((table - at[1]) * i) / n)]);
  return flown(at, ends, ends.slice(1).map(() => GLIDES[0]), 0);
}

/** Where it is after this many ms: flicked up first, then swinging like a petal. */
export function drifting({ from, ends, times, toss }: Flight, ms: number): NonNullable<Also['free']> {
  if (ms >= toss) return flutter(ends, times, ms - toss);
  const t = 1 - (1 - ms / toss) ** 2;
  return [Math.round(from[0] + (ends[0][0] - from[0]) * t), Math.round(from[1] + (ends[0][1] - from[1]) * t)];
}

/**
 * The hand I catch with: the one away from the robot, because my open hand on its side would be in front of it. When it stands
 * 5 or more columns further off, the one on the side the blossom is. Both are columns from my middle, more is further right.
 */
export const catcher = (centre: number, robot: number): Side =>
  Math.abs(robot) >= ROBOT + 5 && centre ? (Math.sign(centre) as Side) : robot > 0 ? -1 : 1;
/** A blossom's centre on the table, from my top left corner, the way flight() and caught() want it: its box, with that hand on my right. */
export const seen = ([x, y]: Spot, side: Side): Spot => [side > 0 ? x - 3 : ME.w - 4 - x, y - 3];

/**
 * The blossom while it is up in the air, on its own, for the table to draw in front of everything else, like a falling leaf.
 * Where it is at my open hand, my fingers stay in front of it, as on my own picture. Its corner is from where I stand, like my sprite's.
 */
export function adrift(pose: Care, side: Side, also: Also): Sprite | null {
  if (!also.free || !also.aloft) return null;
  const [x, y, edge] = also.free;
  const art = edge ? BLOSSOM_SIDE : BLOSSOM;
  const left = side < 0 ? ME.w - art.w - x : x;
  const out = new Grid(art.w, art.h).stamp(side < 0 ? mirror(art) : art, 0, 0);
  const arms = armsOf(pose, side, 'plum');
  for (const arm of arms ? limbs(arms, stance(pose, side, also).squash, true) : [])
    out.px.forEach((v, i) => {
      const hand = arm.get(left + (i % art.w), y + Math.floor(i / art.w));
      if (v && hand) out.px[i] = hand;
    });
  return { grid: out, dx: left, dy: y - ME.h };
}

/** The plum hung right over me, so my arms were up, and it still hangs there when the blossom is in my hair. */
export type Aloft = { armsUp?: boolean; still?: boolean };
// The robot stands beside me on the other side, and my other arm bent or held up would be in front of it. So that one only hangs
// or goes straight up and down, and the hand I caught it with does the rest.
const BENT = ['mid', 'down'] as const;
/** Up again for the plum, through the bent arm I wave with, never straight out to the side. */
const AGAIN: Reel = [
  [80, 'ready', { arms: BENT }],
  [400, 'ready'],
];
/** The wave from the table, with the hand I caught it with. */
const WAVE: Reel = PUT_IT_IN.slice(4).map(([ms, pose, also]): Reel[number] => [ms, pose, { arms: [(also?.arms ?? DOING[pose].arms!)[1], 'down'] }]);
/**
 * It lands on my open hand, I look at it, and it goes to my hair. Then I smile and wave. Up in the air I wave with the hand I caught it with,
 * or put my arms up again for the plum.
 */
const inHand = (air?: Aloft): Reel =>
  ([
    [90, 'catch it', { free: [PALM[0], PALM[1] + 1] }],
    [300, 'look at it', { free: PALM }],
    ...(air ? [...PUT_IT_IN.slice(0, 4), ...(air.still ? AGAIN : WAVE)] : PUT_IT_IN),
  ] satisfies Reel).map(([ms, pose, also]): Reel[number] => [ms, pose, { ...also, apart: true }]);

/** It came off up there: I look up and follow it with my eyes and my head, and my hand goes out for the last 900 ms. */
function overhead(from: Spot, air: Aloft): Reel {
  const f = flight(from);
  if (!f) return [];
  const T = f.long;
  // A picture every 40 ms, and a new one where my arms come down and where my hand goes out
  const cuts = [0, ...(air.armsUp ? [80] : []), T - HAND, T];
  const shots = cuts.slice(1).flatMap((end, i) => every(end - cuts[i], SHOT).map(([ms, at]) => [ms, cuts[i] + at] as const));
  const where = shots.map(([, at]) => drifting(f, at));
  // My eyes are on it all the way: up while it is above them, head back until it is down at my chin, and aside as far as it is
  const head = where.map(([x, y]) => {
    const far = x + 3 - ME.middle;
    const aside = Math.abs(far) < 5 ? 0 : Math.abs(far) < 10 ? 1 : 2;
    return { gaze: aside && Math.sign(far) * aside, up: y < 15, nod: y < 20 ? -1 : 0 };
  });
  for (const k of ['gaze', 'up', 'nod'] as const) {
    const turned = steady(head.map((h) => h[k]), shots.map(([ms]) => ms));
    head.forEach((h, i) => Object.assign(h, { [k]: turned[i] }));
  }
  return [
    ...shots.map(([ms, at], i): Reel[number] => {
      const also: Also = { free: where[i], aloft: true, apart: true, ...head[i], ...(at === 0 && { cue: 'shed' as const }) };
      if (at >= T - HAND) return [ms, 'hold out', also];
      // My arm comes down from up there through the bent one, never straight out to the side
      return [ms, 'look up', air.armsUp && at < 80 ? { ...also, arms: BENT } : also];
    }),
    ...inHand(air),
  ];
}

/** Where my head is in each picture: it only goes somewhere new when it stays there long enough, or until it lands. */
function steady<T>(raw: readonly T[], ms: readonly number[]): T[] {
  const out: T[] = [];
  raw.forEach((v, i) => {
    let [j, held] = [i, 0];
    while (j < raw.length && raw[j] === v) held += ms[j++];
    out.push(!i || held >= STEADY || j === raw.length ? v : out[i - 1]);
  });
  return out;
}

/**
 * A blossom comes off a plum that stands next to me and doesn't touch me. I look up at it, hold out my hand, and follow it with my eyes
 * and my head until it lies there. From my hand it goes straight up to my hair. The plum draws itself.
 * With `air` the plum hangs in the claw instead, anywhere above or beside me, and the blossom comes down from up there (see flight()).
 * Nothing when it isn't mine.
 */
export const caught = (from: Spot, air?: Aloft): Reel =>
  air
    ? overhead(from, air)
    : [
        ...every(FALL, 60).map(([ms, at]): Reel[number] => {
          const also = { free: falling(from, at), apart: true, ...(at === 0 && { cue: 'shed' as const }) };
          if (at < 120) return [ms, 'look up', { ...also, up: true }];
          return [ms, 'hold out', { ...also, nod: at < 600 ? -1 : 0, up: at < 420 }];
        }),
        ...inHand(),
      ];
export const REELS = {
  // Dropped on me. I catch it from below, hold it close, sway, and put it down. Then I wave.
  // The heart comes with the first sway.
  hug: [
    [130, 'catch'],
    [120, 'hug', { eyes: 'happy', mouth: 'laugh' }],
    [280, 'hug'],
    [260, 'hug', { sway: -1 }],
    [110, 'hug', { nod: 1 }],
    [260, 'hug', { sway: 1 }],
    [110, 'hug', { nod: 1 }],
    [260, 'hug', { sway: -1 }],
    [320, 'hug', { eyes: 'happy' }],
    [90, 'hug', { eyes: 'happy', nod: 1 }],
    [150, 'lower'],
    [80, 'slide'],
    [200, 'set'],
    [160, 'let go'],
    [160, 'let go', { arms: ['down', 'in'] }],
    [160, 'let go'],
    [160, 'let go', { arms: ['down', 'far'] }],
    [400, 'let go'],
  ],
  // After I put the plum down: I pick its low blossom and put it in my hair. The branch springs back. Then I wave.
  // Only when that blossom is there and I don't wear one yet.
  pluck: [
    [160, 'let go', { arms: ['down', 'down'] }],
    [200, 'see'],
    [140, 'reach'],
    [90, 'tug', { free: [28, 25], cue: 'pick' }],
    [260, 'got it', { free: [23, 25], cue: 'snap' }],
    ...PUT_IT_IN,
  ],
  // After a while it slips out of my hair. I look where it goes and smile about it. On the table it falls apart into petals.
  lose: [
    ...every(LOSE, 60).map(([ms, at]) => [ms, 'see', { free: losing(at), apart: true, nod: at < 480 ? 0 : 1 }] as const),
    [300, 'see', { eyes: 'happy', apart: true }],
  ],
  // Breathe in, stay there, and look happy about it. A petal comes off when I breathe in.
  smell: [
    [160, 'smell', { nod: 0, eyes: 'open' }],
    [1100, 'smell'],
    [160, 'smell', { nod: 0 }],
    [600, 'smell', { nod: 0, eyes: 'happy' }],
  ],
  pet: [
    [160, 'pet', { arms: ['mid', 'down'] }],
    [240, 'pet'],
    [160, 'pet', { arms: ['mid', 'down'] }],
    [240, 'pet'],
    [160, 'pet', { arms: ['mid', 'down'] }],
    [600, 'pet'],
  ],
  // Head down a little first, then up as tall as I can
  proud: [
    [110, 'proud', { nod: 1 }],
    [900, 'proud'],
    [300, 'proud', { mouth: 'laugh' }],
    [500, 'proud'],
  ],
  worry: [
    [400, 'gasp'],
    [700, 'worry'],
  ],
  // Next to the bare one, until something comes up. Then I cheer it on.
  comfort: [
    [180, 'comfort', { arms: ['mid', 'down'] }],
    [320, 'comfort'],
    [180, 'comfort', { arms: ['mid', 'down'] }],
    [320, 'comfort'],
  ],
  cheer: [
    [150, 'cheer', { arms: ['mid', 'mid'] }],
    [150, 'cheer'],
    [150, 'cheer', { arms: ['mid', 'mid'] }],
    [150, 'cheer'],
  ],
} satisfies Record<string, Reel>;
