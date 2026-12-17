import { Grid } from './grid.ts';
import { index } from './palette.ts';
import { BOT, FRAMES, hello, robot } from './robot.ts';

/** Mini me saying hello next to the robot I built. We both stand on the last row. */
export { FRAMES };
export const SIZE = { w: 72, h: 53 };
const BESIDE = 32; // from the middle of me to the middle of the robot
/** Just me. My middle is column 20. */
export const ME = { w: 41, h: 53, middle: 20 };

export type Arm = 'mid' | 'in' | 'far' | 'down' | 'up' | 'out' | 'sip';
/** What can change about me. Left, right and look are as you see them, whichever way I am turned. */
export type MePose = {
  /** The arm on the left, then the one on the right. */
  arms: readonly [Arm, Arm];
  eyes: 'open' | 'shut' | 'happy' | 'cross' | 'tight';
  /** One eye shut: -1 left, 1 right. */
  wink: number;
  /** How far I look to the right, up to 2. Less than 0 is left. */
  look: number;
  mouth: 'smile' | 'laugh' | 'oh' | 'pout' | 'none';
  /** Pinker cheeks. */
  blush: boolean;
  /** A cheek pulled out: the left one for -1 and -2, the right one for 1 and 2. */
  pull: number;
  /** Head down by this many rows. At -1 it goes back. */
  nod: number;
  /** Everything but the feet down by this many rows. */
  squash: number;
  /** How far up each foot is. */
  feet: readonly [number, number];
  /** How far my feet swing to the right when I hang in the air, up to 2. Less than 0 is left. */
  swing: number;
  /** How far the ends of my hair swing to the right, up to 2, and how far up they fly, up to 2. At -1 they hang lower. */
  hair: readonly [number, number];
  /** Holding a cup. */
  cup: boolean;
  /** Arms crossed. */
  fold: boolean;
};

// Hair h and H, skin i and I
const HEAD = Grid.from(`
........hhhhhhhhh........
.....hhhhhhhhhhhhhhh.....
....hhhhhhhhhhhnhhhhh....
...hhhhhhhhhhhhnhhhhhh...
..hhhhhhhhHHHhhnhhhhhhh..
..hhhhhHHHHhHhhnhHHhhhh..
.hhhhHHHhHhhhhhnhhHHHhhh.
.hhhHHhHhhhhhhhhhhhhHHhh.
.hhHHhhhhhhhhhhhhhhhhHHh.
hhhHhhhhhhhhhhhhhhhhhhHhh
hhHhhhhhhhhhhhiihhhhhhhhh
hhhhhhhhhhhhhiiiihhhhhhhh
hhhhhhhhhhhiiiiiiiihhhhhh
hhhhhhhhiiiiiiiiiiiihhhhh
hhhhhiiiiiiiiiiiiiiiihhhh
hHhhiiiiiiiiiiiiiiiiihhhh
hHhhiiiiiiiiiiiiiiiiihhHh
hHhhiiiiiiiiiiiiiiiiihhHh
hHhhiiiiiiiiiiiiiiiiihhHh
.Hhhiiiiiiiiiiiiiiiiihhh.
.hhhiiiiiiiiiiiiiiiiihhh.
.hhhhiiiiiiiiiiiiiiihhhh.
.hhhhhiiiiiiiiiiiiihhHhh.
..hhhhnniiiiiiiiinnhhHh..`);

// The hair behind my shoulders, then one long lock that falls in front on each side
const BACK = Grid.from(`
..hHhhnnnnIIIIInnnnhhHh..
..hHhhnnnnIIIIInnnnhhHh..
..hHhhhnnnnnnnnnnnhhhHh..
..hhhhhnnnnnnnnnnnhhhhh..
..hhhhh...........hhhhh..
..hhhhh...........hhhhh..
...hhhh...........hhhh...`);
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

// Black jacket b and B, white T-shirt W
const TORSO = Grid.from(`
...nBBIIIBBn...
.nnBBWIIIWBBnn.
nBbBBWWWWWBBbBn
nbbbBWWWWWBbbbn
nbbbbBWWWBbbbbn
.nbbbbWWWbbbbn.
.nbbbbWWWbbbbn.
.nbbbbWWWbbbbn.
.nbbbbWWWbbbbn.
.nbbbbWWwbbbbn.
.nbbbbWWwbbbbn.
.nbbbbWwwbbbbn.
.nbbbbWwsbbbbn.
.nnnnnsssnnnnn.`);

// Blue jeans C and c with a turn-up G, red sneakers r
const LEGS = Grid.from(`
.DCCcDCCcD.
.DCCcDCCcD.
.DCCcDCCcD.
.DCCcDCCcD.
.DCCcDCCcD.
.DCCcDCCcD.
.DCCcDCCcD.
.DCCcDCCcD.
.DGGCDGGCD.
.frrd.frrd.
fRrrf.frrRf
kWWWk.kWWWk
kkkkk.kkkkk`);

// My raised hand, one solid piece in every pose. The one that hangs is the same size.
const HAND = Grid.from(`
.kk.
kiik
kiik`);
// Short arms, the same sleeve on both sides. This one waves from the elbow, which stays put.
const WAVE = [
  Grid.from(`
..nBBn.......
..nbbn...nn..
...nbbn.nBB..
...nbbbnbbbb.
....nbbbbbbn.
....nnbbbnn..
......nnn....`),
  Grid.from(`
...nBBn......
...nbbn..nn..
....nbbnnBB..
....nbbbbbbb.
....nbbbbbbn.
....nnbbbnn..
......nnn....`),
  Grid.from(`
.............
.nBBn....nn..
..nbbn..nBB..
...nbbnnbbbb.
....nbbbbbbn.
....nnbbbnn..
......nnn....`),
];
// The other one just hangs at my side.
const DOWN = Grid.from(`
nn...
bBnn.
bbBBn
bbbbn
.nbbn
.nbbn
.nbbn
.nbbn
.nbbn
.nBBn
.kiik
.kiik
..kk.`);

// Arms up, reaching out, and bent to hold a cup
const UP = Grid.from(`
..kk.........
.kiik........
.kiik........
.nBBn........
.nBbbn.......
..nbbbn......
..nbbbbn.....
...nbbbbnn...
....nbbbbbn..
.....nbbbbbn.
......nnbbbn.
........nnn..`);
const OUT = Grid.from(`
.kk..........
kiik.........
kiiBnn.......
.kBBbbnnn....
..nbbbbbbnn..
...nnbbbbbbn.
.....nnnbbbn.
........nnn..`);
const SIP = Grid.from(`
.....kk
....kii
....kii
...nBBn
..nBbbn
.nbbbn.
nbbbbn.
nbbbn..
.nnn...`);
const CUP = Grid.from(`
.kkkkk.
kvvvVuk
kvvVVuk
kvVVVuk
.kVVuk.
..kkk..`);
// Arms crossed, in one piece, with one hand on the other sleeve
const FOLD = Grid.from(`
...nnnnnnnnnnnnn...
..nBbbbbbbbbbbbBn..
.nBbbbnnnnnnkkbbBn.
.nbbnnBBBBBkiikbbn.
.nbbBbbbbbbkiikbbn.
..nbbbbbbbbbkkbbn..
...nnnnnnnnnnnnn...`);

const mirror = (g: Grid) => {
  const out = new Grid(g.w, g.h);
  g.px.forEach((v, i) => out.put(g.w - 1 - (i % g.w), Math.floor(i / g.w), v));
  return out;
};
const layer = () => new Grid(ME.w, ME.h);

const X = 8; // my left edge
// Every arm as the one on the left. The one on the right is its mirror image.
const wave = (p: number, x: number, y: number) => layer().stamp(WAVE[p], 2, 28).stamp(HAND, x, y);
const ARMS: Record<Arm, Grid> = {
  mid: wave(0, 4, 25),
  in: wave(1, 5, 25),
  far: wave(2, 3, 26),
  down: mirror(layer().stamp(DOWN, X + 18, 27)),
  up: layer().stamp(UP, 1, 18),
  out: layer().stamp(OUT, 0, 23),
  sip: layer().stamp(SIP, 10, 22),
};
// A cheek pulled out over the hair, a little and then a lot
const CHEEK = [
  Grid.from(`
......
...ii.
..ijji
..ijji
...ii.`),
  Grid.from(`
...ii.
..ijji
.ijjjj
.ijjjj
..ijji`),
];
const LAUGH = Grid.from(`
fffff
fjjjf
.fff.`);

/** Simple black eyes with a glint, and a smile with room to breathe. */
function face(g: Grid, p: MePose) {
  const [x, y] = [X + p.look, p.nod + p.squash];
  // The pink stays on my face when I look aside
  const [wide, tall] = p.blush ? [3, 2] : [2, 1];
  for (const at of [x + 6 - wide, x + 19]) {
    const [from, to] = [Math.max(at, X + 6 - wide), Math.min(at + wide, X + 19 + wide)];
    g.rect(from, y + 19, to - from, tall, 'j');
  }
  for (const side of [-1, 1]) {
    // When I turn my head, the far eye stops short of my hair
    const at = X + 11 + side * 5 + (p.look * side > 1 ? side : p.look);
    const eyes = p.wink === side ? 'happy' : p.eyes;
    if (eyes === 'shut') g.rect(at, y + 18, 3, 1, 'n');
    else if (eyes === 'tight') {
      const [lids, fold] = side < 0 ? [at, at + 2] : [at + 1, at];
      g.rect(lids, y + 16, 2, 1, 'n').set(fold, y + 17, 'n').rect(lids, y + 18, 2, 1, 'n');
    }
    else if (eyes === 'happy') g.rect(at, y + 16, 3, 1, 'n').set(at - 1, y + 17, 'n').set(at + 3, y + 17, 'n');
    else if (eyes === 'cross') g.rect(at - side, y + 15, 3, 4, 'n').rect(at - side + (side < 0 ? 2 : 0), y + 16, 1, 2, 'W');
    else g.rect(at, y + 15, 3, 4, 'n').rect(at, y + 15, 1, 2, 'W');
  }
  if (p.pull) {
    const cheek = CHEEK[Math.abs(p.pull) - 1];
    g.stamp(p.pull < 0 ? cheek : mirror(cheek), p.pull < 0 ? X : X + 19, y + 17);
  }
  if (p.mouth === 'smile') g.set(x + 10, y + 20, 'K').rect(x + 11, y + 21, 3, 1, 'K').set(x + 14, y + 20, 'K');
  else if (p.mouth === 'laugh') g.stamp(LAUGH, x + 10, y + 20);
  else if (p.mouth === 'pout') g.set(x + 11, y + 21, 'K').set(x + 12, y + 20, 'K').set(x + 13, y + 21, 'K');
  else if (p.mouth === 'oh') g.rect(x + 11, y + 20, 3, 2, 'f');
}

const REST: MePose = {
  arms: ['mid', 'down'],
  eyes: 'open',
  wink: 0,
  look: 0,
  mouth: 'smile',
  blush: false,
  pull: 0,
  nod: 0,
  squash: 0,
  feet: [0, 0],
  swing: 0,
  hair: [0, 0],
  cup: false,
  fold: false,
};

// Hair, or nothing at all
const isHair = (v: number) => !v || v === index.h || v === index.H;

/**
 * Let the hair swing. The further below the top of my head, the more it moves, and my face and neck stay where they are.
 * Flying up it gets shorter and spreads out.
 */
function loose(g: Grid, top: number, [aside, fly]: MePose['hair']): Grid {
  const out = layer();
  for (let y = 0; y < g.h; y++) {
    // It moves more from the rows where its outline steps in, so the edge stays smooth
    const below = y - top;
    const far = below < 19 ? 0 : below < 23 ? 0.5 : below < 31 ? 1 : 1.5;
    const most = far < 1 ? 1 : fly > 0 ? 2 : 3;
    const spread = Math.trunc(Math.max(0, fly) * Math.min(1, far));
    const from = below < 27 ? y : y + fly;
    for (let x = 0; x < g.w; x++) {
      const by = Math.max(-most, Math.min(most, Math.trunc(aside * far) + Math.sign(x - ME.middle) * spread));
      const [here, there] = [g.get(x, from), g.get(x - by, from)];
      out.put(x, y, isHair(here) && isHair(there) ? there : here);
    }
  }
  return out;
}

/** Me, standing on the last row. */
export function me(pose: Partial<MePose> = {}): Grid {
  const p = { ...REST, ...pose };
  const down = p.squash;
  const top = down + p.nod;
  const out = layer();
  // Behind my hair, unless they hold a cup
  const arms = (front: boolean) =>
    p.arms.forEach((arm, i) => (arm === 'sip') === front && out.stamp(i ? mirror(ARMS[arm]) : ARMS[arm], 0, down));
  out.stamp(loose(layer().stamp(BACK, X, 24 + top), top, p.hair), 0, 0).rect(X + 10, 24 + down, 5, 2, 'I');
  // Short legs when I land, and one foot higher than the other when I kick
  LEGS.px.forEach((v, i) => {
    const [x, y] = [i % LEGS.w, Math.floor(i / LEGS.w)];
    const up = p.feet[x < 5.5 ? 0 : 1];
    const aside = (up && y > 6 ? (x < 5.5 ? -1 : 1) : 0) + Math.round((p.swing * Math.min(y - up, 9)) / 9);
    if (v && y >= up + down) out.put(X + 7 + x + aside, 40 + y - up, v);
  });
  out.stamp(TORSO, X + 5, 26 + down);
  if (!p.fold) arms(false);
  out.stamp(loose(layer().stamp(LOCK, X + 4, 24 + top).stamp(mirror(LOCK), X + 17, 24 + top).stamp(HEAD, X, top), top, p.hair), 0, 0);
  face(out, p);
  arms(true);
  if (p.fold) out.stamp(FOLD, 11, 29 + down);
  if (p.cup) out.stamp(CUP, 17, 20 + top);
  return out;
}

// What each frame changes about me. The robot keeps its own tables.
const WAVING: Arm[] = ['mid', 'in', 'mid', 'far', 'mid', 'in', 'mid', 'far'];
const BLINK = 6;
/** Me in this frame of the flip book. */
export const waving = (f: number): Pick<MePose, 'arms' | 'eyes'> => ({ arms: [WAVING[f], 'down'], eyes: f === BLINK ? 'shut' : 'open' });

/** One frame of the flip book. */
export function friends(frame: number): Grid {
  const f = frame % FRAMES;
  return new Grid(SIZE.w, SIZE.h).stamp(robot(hello(f)), ME.middle + BESIDE - BOT.middle, SIZE.h - BOT.h).stamp(me(waving(f)), 0, 0);
}
