import { Grid } from '../pixel/grid.ts';
import { around, type Kind } from '../pixel/side.ts';
import { sprite } from '../pixel/sprites.ts';
import type { Bit, Sprite, Thing } from './types.ts';
import { FLOOR, type World } from './world.ts';

type Spot = readonly [x: number, y: number];
type Box = readonly [x: number, y: number, w: number, h: number];
/** One stage of a pad, a leaf or a blossom, and where it goes. */
type Look = { grid: Grid; at: Spot };
/** One of them: the piece of the plant it is on, the box it fills, and how it comes up before it is full. */
type Tuft = { on: number; box: Box; young: readonly Look[] };

const AIR = 1; // an empty row on top, for what comes up
const SIDE = 2; // and empty columns on both sides, for bending
const RIM = { pine: 20, bamboo: 17, plum: 19 }; // first row of the pot

// The bare trees. First the pine, with its twigs where the pads sit.
const TWIGS = Grid.from(`
.........K..............
.....K...K..K...........
......K.K..K............
...K..K.5K.K............
....KKK.5KK.............
.....kkk5Kk.............
.........5Kk............
..........5Kk...........
...........5k.....K.....
...........5Kk....K...K.
............5k..K.K..K..
............5k...K..K..K
...K........5KkKKkkkkkK.
...K.K.....5KKkk........
.K..K......5Kk..........
..K.KKKKKK5KKk..........
...kkk..kk5Kk...........
.........5KKk...........
.........5KKk...........
........5KKKKk..........`);

// The bamboo without its five leaves
const STALKS = Grid.from(`
.................
.................
.........9999....
.........9679....
.........9679....
.........9679....
.........9679....
.........9999....
....9999.9679....
....9679.9679....
....9679.9679....
....9679.9679....
....9999.9999....
....9679.9679....
....9679.9679....
....9679.9679....
....967979679....`);

// The plum without its four blossoms. The small buds always stay.
const BRANCH = Grid.from(`
......................U..
.....................UXU.
....................K.U..
...................K.....
.U................K......
UXU........K.....K.......
.U.........K.....K.......
..KK.......KK...K........
....KK.......K.5k.....K..
......K......K5k.....K...
.......K.....Kk.....K....
.......K.....5k...KK.....
........K.....5kKKU......
.......UK.....KK.UXU.....
......UXUK...5k...U......
.......U..KK.5k..........
............Kk...........
...........5k............
...........5k............`);

/**
 * How each one bends, from the foot up: the pieces that hold together, and how far each goes when the tip goes all the way.
 * What is in none of them stays put. Pieces only meet where the wood goes straight up.
 * Arms stick out to the side, so they dip when it lands.
 */
const BENDS: Record<Kind, readonly (readonly [box: Box, reach: number, arm?: boolean])[]> = {
  pine: [
    [[0, 12, 10, 5], 0.46, true],
    [[10, 15, 4, 2], 0.46],
    [[15, 8, 9, 6], 0.5, true],
    [[10, 11, 5, 4], 0.5],
    [[10, 9, 5, 2], 0.75],
    [[0, 0, 24, 9], 1],
  ],
  bamboo: [
    [[0, 13, 17, 4], 0],
    [[0, 8, 17, 5], 0.5],
    [[0, 0, 17, 8], 1],
  ],
  plum: [
    [[13, 13, 4, 2], 0.35],
    [[0, 4, 9, 7], 0.5, true],
    [[17, 8, 8, 7], 0.6, true],
    [[13, 11, 4, 2], 0.6],
    [[11, 8, 6, 3], 1],
    [[11, 0, 14, 8], 1],
  ],
};

// The pine's three pads as they come back: the low one, the top and the one on the right. They go over the bare twigs.
const STAGES = [
  // Candles
  `
...6.... ..6...6..6.. ...6.....
...7.6.. ..7...7..7.. ...7...6.
.6...7.. 6........... .6.....7.
.7...... 7........... .7......6
........ ............ ........7
........ ............ .........
........ ............ .........`,
  // Tufts
  `
........ ............ .........
........ ......6..... .........
..6..... .....6778... ...6.....
.6778... .67...99.67. ..6778.6.
..99.67. 6778....6778 ...99.678
.....99. .99......99. .......9.
........ ............ .........`,
  // Thin
  `
........ ............ .........
........ ....kkk..... .........
..kk.... ..kk677k.kk. ....kk...
.k77kkk. .k67888kk77k .kkk77kk.
k788k77k k77889K57888 k77k7888k
k899K99k k8999kK5k999 k89K9999k
.kkkkkk. .kkkk5Kkkkk. .kkkkkkk.`,
].map((art) => Grid.from(art));
/** The pad that starts at this column. */
const pad = (on: number, box: Box, from: number): Tuft => ({
  on,
  box,
  young: STAGES.map((art) => ({ grid: crop(art, [from, 0, box[2], box[3]]), at: [box[0], box[1]] })),
});

const BUD = Grid.from(`
.U.
UXU
.U.`);
const LEFT = Grid.from(`
.99
979
99.`);
const RIGHT = Grid.from(`
99.
979
.99`);

const GROWS: Record<Kind, readonly Tuft[]> = {
  pine: [pad(0, [0, 10, 8, 7], 0), pad(5, [3, -1, 12, 7], 9), pad(2, [15, 6, 9, 7], 22)],
  bamboo: [
    { on: 2, box: [5, 0, 5, 4], young: [{ grid: LEFT, at: [7, 1] }] },
    { on: 2, box: [12, 0, 5, 4], young: [{ grid: RIGHT, at: [12, 1] }] },
    { on: 1, box: [0, 6, 5, 4], young: [{ grid: LEFT, at: [2, 7] }] },
    { on: 1, box: [13, 7, 4, 4], young: [{ grid: RIGHT, at: [12, 7] }] },
    { on: 0, box: [1, 12, 3, 3], young: [{ grid: LEFT, at: [2, 12] }] },
  ],
  plum: [
    { on: 1, box: [2, 6, 7, 7], young: [{ grid: BUD, at: [4, 7] }] },
    { on: 5, box: [10, 3, 5, 5], young: [{ grid: BUD, at: [10, 4] }] },
    { on: 5, box: [15, 1, 7, 7], young: [{ grid: BUD, at: [17, 3] }] },
    { on: 2, box: [20, 8, 5, 5], young: [{ grid: BUD, at: [21, 8] }] },
  ],
};
const BARE = { pine: 8000, bamboo: 10000, plum: 8000 }; // ms before something new comes up
const GROW = { pine: 5500, bamboo: 5000, plum: 6000 }; // and between one stage and the next
const APART = { pine: 1800, bamboo: 0, plum: 0 }; // the pads wait for each other
const CHEER = 1200; // ms until something comes up when somebody cheers it on, and between the stages after that

// What falls. The first half of each shape is how it looks from the side.
const PETAL: Spot[][] = [
  [[0, 0], [1, 0]],
  [[0, 0], [1, 0], [1, 1]],
  [[0, 0], [0, 1]],
];
const LEAF: Spot[][] = [
  [[0, 1], [1, 1], [2, 0], [3, 0], [1, 0], [2, 1]],
  [[0, 0], [1, 0], [2, 1], [3, 1], [1, 1], [2, 0]],
];
const NEEDLE: Spot[][] = [
  [[0, 0], [0, 1]],
  [[0, 0], [1, 1]],
  [[1, 0], [0, 1]],
];
// A plum blossom has five petals. From 0 to 1 across its box.
const FIVE: Spot[] = [[0.4, 0.05], [0.05, 0.35], [0.7, 0.35], [0.15, 0.75], [0.6, 0.75]];

// A pine that was bare and has all grown back gets a cone. There is room for two, each on its own twig.
const CONE = Grid.from(`
.k
45
54
5.`);
const CONES: readonly { on: number; at: Spot }[] = [{ on: 2, at: [18, 13] }, { on: 5, at: [5, 6] }];

// How it bends: like a spring that swings about three times a second
const PULL = 340;
const DRAG = 7;
const FAR = 2.4; // as far as the tip goes
const LATE = 60; // ms the tip is behind the foot

function crop(from: Grid, [x, y, w, h]: Box): Grid {
  const out = new Grid(w, h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) out.put(i, j, from.get(x + i, y + j));
  return out;
}

/** What the drawing has in this box that the bare plant doesn't. */
function cut(art: Grid, bare: Grid, box: Box): Grid {
  const out = crop(art, box);
  const under = crop(bare, box);
  out.px.forEach((v, i) => v === under.px[i] && (out.px[i] = 0));
  return out;
}

/** A plant that somebody can turn round, cheer on, and pick a blossom from. */
export type Plant = Thing & {
  kind: Kind;
  /** You see it from the other side: what was on its left is on the right. It is as wide, but the vase of the plum isn't in the middle, so that moves 3 columns. */
  turned: boolean;
  /** The plum's low blossom is out, so it can be picked. */
  readonly ripe: boolean;
  /** Somebody has hold of the low blossom: it leaves the branch, and the branch comes along a pixel until it is let go. */
  pick(w: World): void;
  /** Let go of the branch. It springs back, away from the hand. */
  snap(w: World): void;
  /** What is missing comes back sooner, but not as soon as with tea. */
  cheer(w: World): void;
  /** Still, it stands straight: nothing swings or bends. */
  sprite(w: World, still?: boolean): Sprite;
};

/** Shake one and it sheds, and then it all grows back. Tea helps. */
export function plant(kind: Kind, x: number): Plant {
  const art = sprite(kind);
  const rim = RIM[kind];
  const pot = crop(art, [0, rim, art.w, art.h - rim]);
  const bare = new Grid(art.w, art.h).stamp({ pine: TWIGS, bamboo: STALKS, plum: BRANCH }[kind], 0, 0).stamp(pot, 0, rim);
  const foot = new Grid(art.w, art.h).stamp(bare, 0, 0);
  const pieces = BENDS[kind].map(([box, reach, arm]) => {
    const grid = crop(foot, box);
    foot.rect(...box, '.');
    return { grid, box, reach, arm };
  });
  // Stage 0 is bare, and the last one is the drawing itself
  const tufts = GROWS[kind].map(({ on, box, young }) => {
    const looks: Look[] = [...young, { grid: cut(art, bare, box), at: [box[0], box[1]] }];
    return { on, box, looks, stage: looks.length, since: -Infinity, next: Infinity, pace: 0 };
  });
  let [cones, spent] = [0, false];

  let [lean, swing] = [0, 0]; // how far the top is to the right, and how fast it is going there
  let past: [at: number, lean: number][] = []; // how far it was just now
  let [was, speed] = [x, 0]; // where the pot is going
  let hit = -Infinity; // when it came down on the table
  let [loose, side] = [0, -1]; // how many tufts are about to come off
  let later: [at: number, go: () => void][] = []; // and what is still coming down from them
  let [quick, tapped] = [0, -Infinity];
  let [way, back, shook] = [0, -Infinity, -Infinity]; // in the claw
  let held = false; // somebody has hold of the low branch
  let round: { from: Grid; to: Grid } | null = null; // the last picture of it turned round, and what it was of

  /** How far each piece is to the side. The further up, the later it moves, but never more than a pixel from the one below. */
  function bend(w: World): number[] {
    const out: number[] = [];
    pieces.forEach(({ reach }, i) => {
      const below = out[i - 1] ?? 0;
      const then = past.findLast(([at]) => at <= w.now - LATE * reach)?.[1] ?? 0;
      const to = w.calm ? 0 : Math.round(then * reach);
      out.push(pieces[i - 1]?.reach === reach ? below : Math.max(below - 1, Math.min(below + 1, to)));
    });
    return out;
  }

  /** From one side, and the next time from the other. */
  function push(w: World, hard: number) {
    if (!w.calm) swing = hard * (side = -side);
  }

  /** It comes off when the branch snaps back. */
  function shake(w: World, n: number) {
    if (w.calm) shed(w, n);
    else loose += n;
  }

  /** Where this pixel of one of its pieces is on the table. */
  const spot = (w: World, on: number, [px, py]: Spot): Spot => [thing.x + bend(w)[on] + (thing.turned ? art.w - 1 - px : px), thing.y - art.h + py];

  /** One after the other, the way the branch is going. */
  function drop(w: World, what: Bit['kind'], on: number, spots: Spot[], letters: string[], shapes: Spot[][]) {
    const to = Math.sign(swing);
    spots.forEach((from, i) => {
      const go = () => {
        const shape = shapes[Math.floor(w.random() * shapes.length)];
        const vx = to * w.random() * 24;
        const [x, y] = spot(w, on, from);
        w.spawn({ kind: what, x, y, vx, letters: letters[i % letters.length], shape });
      };
      later.push([w.now + i * 45, go]);
    });
  }

  /** A pad gets thinner, a blossom loses its petals, or a leaf comes off. The fullest go first. */
  function shed(w: World, n: number) {
    const full = tufts.filter((t) => t.stage > 1).map((t) => [t.stage + w.random(), t] as const);
    for (const [, t] of full.sort((a, b) => b[0] - a[0]).slice(0, n)) {
      const [tx, ty, tw, th] = t.box;
      const { grid } = t.looks[t.stage - 1];
      t.stage = t.stage > 2 ? t.stage - 1 : 0;
      t.next = w.now + BARE[kind] + APART[kind] * tufts.indexOf(t);
      t.pace = GROW[kind];
      if (kind === 'plum') {
        // Unless somebody catches it
        if (w.tell(thing, 'shook', spot(w, t.on, [tx + (tw >> 1), ty + (th >> 1)]))) continue;
        drop(w, 'leaf', t.on, FIVE.map(([i, j]) => [tx + i * tw, ty + j * th]), ['xXI3', 'XI3'], PETAL);
      }
      else if (kind === 'bamboo') drop(w, 'leaf', t.on, [[tx + tw / 2 - 2, ty + th / 2 - 1]], ['7834'], LEAF);
      else {
        // From all over the pad
        const from = [...grid.px.keys()].filter((i) => grid.px[i]);
        const spots = [1, 3, 0, 2].map((i): Spot => {
          const p = from[Math.floor(((i + w.random()) / 4) * from.length)];
          return [tx + (p % tw), ty + Math.floor(p / tw)];
        });
        drop(w, 'needle', t.on, spots, ['834', '734'], NEEDLE);
      }
    }
    if (spent || tufts.some((t) => t.stage)) return;
    spent = true;
    w.tell(thing, 'bare');
  }

  const thing: Plant = {
    kind,
    turned: false,
    x,
    y: FLOOR,
    w: art.w,
    vy: 0,
    held: false,
    layer: 1,
    anchor: 'left',
    lands: 'table',

    sprite(w, still = false) {
      const out = new Grid(art.w + 2 * SIDE, art.h + AIR).stamp(foot, SIDE, AIR);
      // From the other side it still bends the way it is really going
      const aside = bend(w).map((by) => (still ? 0 : thing.turned ? -by : by));
      const dip = !still && !w.calm && w.now < hit + 90;
      const put = (on: number, g: Grid, [i, j]: Spot) => {
        const pulled = held && on === tufts[0].on;
        out.stamp(g, SIDE + (pulled ? -1 : aside[on]) + i, AIR + j + (pulled || (dip && pieces[on].arm) ? 1 : 0));
      };
      pieces.forEach(({ grid, box }, i) => put(i, grid, [box[0], box[1]]));
      for (const { on, at } of CONES.slice(0, cones)) put(on, CONE, at);
      for (const { on, looks, stage, since } of tufts) {
        if (!stage) continue;
        const { grid, at } = looks[stage - 1];
        // Blossoms pop open
        const pop = kind === 'plum' && stage === looks.length && !w.calm && w.now < since + 120 ? 1 : 0;
        put(on, grid, [at[0], at[1] - pop]);
      }
      // Turned round, it is drawn again only when it looks different
      if (thing.turned && !out.same(round?.from)) round = { from: out, to: around({ kind, grid: out }).grid };
      return { grid: thing.turned ? round!.to : out, dx: -SIDE, dy: -out.h };
    },

    region: (_, y) => (y < AIR + rim ? 'top' : 'pot'),

    step(dt, w) {
      for (const t of tufts) {
        if (w.now < t.next) continue;
        const first = tufts.every((o) => !o.stage);
        t.stage = w.calm ? t.looks.length : t.stage + 1;
        t.since = w.now;
        t.next = t.stage < t.looks.length ? w.now + t.pace : Infinity;
        if (first) w.tell(thing, 'grew');
        if (!spent || tufts.some((o) => o.next < Infinity)) continue;
        spent = false;
        if (kind === 'pine') cones = Math.min(CONES.length, cones + 1);
      }
      const due = later.filter(([at]) => at <= w.now);
      later = later.filter(([at]) => at > w.now);
      for (const [, go] of due) go();
      if (dt <= 0) return;
      speed += ((thing.x - was) / dt - speed) * Math.min(1, dt * 20);
      was = thing.x;
      if (w.calm) return;
      // The top trails behind when the pot moves, and swings past when it stops
      const to = Math.max(-2, Math.min(2, -speed / 40));
      const before = swing;
      swing += ((to - lean) * PULL - swing * DRAG) * dt;
      lean = Math.max(-FAR, Math.min(FAR, lean + swing * dt));
      past = [...past.filter(([at]) => at > w.now - 200), [w.now, lean]];
      if (loose && before * swing <= 0) {
        shed(w, loose);
        loose = 0;
      }
    },

    tap(region, w) {
      // In somebody's arms it only wobbles
      if (region === 'pot' || w.holder(thing)) return push(w, 25);
      quick = w.now - tapped < 600 ? quick + 1 : 0;
      tapped = w.now;
      push(w, 60);
      shake(w, kind === 'pine' && quick > 1 ? 2 : 1);
    },

    lifted() {
      [way, back] = [0, -Infinity];
    },

    carried(_, w) {
      const now = Math.abs(speed) < 40 ? 0 : Math.sign(speed);
      if (!now || now === way) return;
      // Turning once is moving it. Turning again right after is shaking it.
      if (w.now - back < 350 && w.now - shook >= 250) {
        shook = w.now;
        shake(w, 1);
      }
      if (way) back = w.now;
      way = now;
    },

    // Let go over somebody who wants it, they take it. On somebody who can't, they find it a place by them.
    welcome: (w, on) => !!on?.wants?.(w, thing) || w.things.some((t) => t !== thing && !!t.finds?.(w, thing)),
    dropped(w, on, home) {
      if (!on?.wants?.(w, thing)) return w.things.some((t) => t !== thing && !!t.clear?.(w, thing, home));
      on.take!(w, thing, home);
      return true;
    },

    landed(w) {
      hit = w.now;
      w.tell(thing, 'put');
    },

    get ripe() {
      return kind === 'plum' && tufts[0].stage === tufts[0].looks.length;
    },

    pick(w) {
      const [low] = tufts;
      [low.stage, low.next, low.pace] = [0, w.now + BARE[kind], GROW[kind]];
      // Picked bare, it has nothing to tell
      spent ||= tufts.every((t) => !t.stage);
      held = true;
    },

    snap(w) {
      held = false;
      // The low branch is on the left, so away from the hand is to the right
      if (!w.calm) swing = thing.turned ? -25 : 25;
    },

    cheer(w) {
      tufts
        .filter((t) => t.next < Infinity)
        .sort((a, b) => a.next - b.next)
        .forEach((t, i) => {
          t.next = Math.min(t.next, w.now + CHEER * (i + 1));
          t.pace = Math.min(t.pace, CHEER);
        });
    },

    /** Everything missing comes back, one after the other. */
    drink(w) {
      tufts
        .filter((t) => t.next < Infinity)
        .sort((a, b) => a.next - b.next)
        .forEach((t, i) => {
          t.next = Math.min(t.next, w.now + i * 250);
          t.pace = 250;
        });
      push(w, 25);
    },
  };
  return thing;
}
