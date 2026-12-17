import { Grid } from '../pixel/grid.ts';
import { index } from '../pixel/palette.ts';
import { sprite } from '../pixel/sprites.ts';
import type { Sprite, Thing, Tray } from './types.ts';
import { FLOOR } from './world.ts';
import type { World } from './world.ts';

const HOT = 20000; // ms a cup steams
const WET = 10000; // ms the chick stays dark
const SIP = 900; // ms somebody keeps a cup


const DWELL = 150; // ms over something before a pot starts to tilt
const TILT = 60; // ms for each step of the tilt, and quicker once you let go
const LEAN = 110; // px per second it moves over to line up its spout
const REACH = 8; // how far to the side of a cup's middle the spout can be
const ABOVE = 6; // rows between the spout and what it pours on
const PORTION = 170; // ms of pouring for a third of a cup

// Tea leaves the spout a little forward and down, then falls. In px and seconds.
const OUT = 19;
const DOWN = 11;
const FALL = 225;
const fell = (t: number) => DOWN * t + FALL * t * t;
const ahead = (rows: number) => Math.round((OUT * (Math.sqrt(DOWN * DOWN + 4 * FALL * rows) - DOWN)) / (2 * FALL));

type Side = 1 | -1;

// The teapot tipping over in two steps, to the right and to the left. The light stays on the upper left.
const POT: Record<Side, Grid[]> = {
  1: [
    Grid.from(`
.........kk.....
......kkkaek....
..kk.kaeeeeek...
.keekk555eeek...
.ke.kaaee555k.kk
.ke.kaeeeeeeekek
.keekeeeeeee44k.
..kk.keeeee44k..
.....k4eee44k...
......k44455k...
.......kkkkk....`),
    Grid.from(`
..........kk.....
...kkk.kkkaek....
..keeekaeeeek....
.ke..ka55eeeek...
.ke.kaaee55eek...
.keekaeeeee55k...
..kkkeeeeeeeek...
....keeeeeee4ek..
....k4eeee44k4ek.
.....kk4455k.kkk.
.......kkkk......`),
  ],
  [-1]: [
    Grid.from(`
.....kk.........
....kaekkk......
...kaeeeeek.kk..
...keee555kkeek.
kk.k555eeeek.ek.
kekaaeeeeeek.ek.
.keaeeeeee4keek.
..keeeee44k.kk..
...keeee44k.....
...k44455k......
....kkkkk.......`),
    Grid.from(`
.....kk..........
....kaekkk.kkk...
....kaeeeekeeek..
...kaeee55ek..ek.
...kae55eeeek.ek.
...k55eeeeeekeek.
...kaaeeeeeekkk..
..keaeeeeee4k....
.keekeeeee44k....
.kkk.k4455kk.....
......kkkk.......`),
  ],
};
// Turning round, with its spout towards you
const POT_FRONT = Grid.from(`
.......kk......
.....kkaekk....
....kaeeeeek...
....k555555k...
...kaaekkeeek..
...kaekeekeek..
...keekaekeek..
...keeekke44k..
....keeee44k...
....k444455k...
.....kkkkkk....`);

// The glass pitcher tipping over. The less tea, the further it has to go: the second pours
// the first row of tea, and the last pours the last one. Tea never gets above row `brim`.
const GLASS = [
  { brim: 4, tip: [10, 2], grid: Grid.from(`
..kkk......
.kGGGkkk...
.kGGGGGGkkk
.kGGGGGGGGk
kGGGGGGGkk.
kGGGGGGGk..
kGGGGGGGk..
.kkGGGGk...
...kkkk....`) },
  { brim: 4, tip: [10, 4], grid: Grid.from(`
...kk......
..kGGkk....
.kGGGGGkk..
kGGGGGGGGkk
kGGGGGGGGGk
kGGGGGGGkk.
.kGGGGGGk..
..kGGGGk...
...kkkk....`) },
  { brim: 5, tip: [10, 5], grid: Grid.from(`
....kk.....
..kkGGk....
.kGGGGGk...
kGGGGGGGk..
kGGGGGGGGk.
kGGGGGGGGGk
.kGGGGGkkk.
.kGGGGGk...
..kkkkk....`) },
  { brim: 6, tip: [10, 6], grid: Grid.from(`
.....kk....
..kkkGGk...
.kGGGGGk...
kGGGGGGGk..
kGGGGGGGk..
kGGGGGGGGk.
.kGGGGGGGGk
..kGGGGkkk.
...kkkk....`) },
  { brim: 7, tip: [10, 7], grid: Grid.from(`
......kk...
..kkkkGk...
.kGGGGGk...
.kGGGGGGk..
kGGGGGGGk..
kGGGGGGGk..
.kGGGGGGGk.
..kGGGGGGGk
...kkkkkkk.`) },
] as const;
const GLASS_FRONT = Grid.from(`
...kkk....
.kkGGGkk..
.kGGGGGk..
.kGGGGGk..
kGGGGGGGk.
kGGGGGGGk.
kGGGGGGGk.
.kkGGGkk..
...kkk....`);

function cut(from: Grid, x: number, y: number, w: number, h: number): Grid {
  const out = new Grid(w, h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) out.put(i, j, from.get(x + i, y + j));
  return out;
}

function mirror(g: Grid): Grid {
  const out = new Grid(g.w, g.h);
  g.px.forEach((v, i) => out.put(g.w - 1 - (i % g.w), Math.floor(i / g.w), v));
  return out;
}

/** The upright pitcher with n of its four rows of tea left. */
function level(g: Grid, n: number): Grid {
  const out = cut(g, 0, 0, g.w, g.h);
  const top = 8 - n; // the row it comes up to
  for (let y = 4; y <= top; y++)
    for (let x = 2, first = true; x < g.w; x++) {
      if (![index.Y, index.y, index.o].includes(g.get(x, y))) continue;
      if (y < top) out.set(x, y, 'G');
      else if (first) out.set(x, y, 'Y');
      first = false;
    }
  return out;
}

/**
 * Tea in an empty glass, always level: as many rows from the bottom as `tea` pixels fill, but not above row `brim`.
 * When it pours, it is right up there. Glass shines on the left, and tea is darker on the lower right.
 */
function filled(glass: Grid, tea: number, brim = 0, pours = false): Grid {
  const rows = [...Array(glass.h).keys()].map((y) => [...Array(glass.w).keys()].filter((x) => glass.get(x, y) === index.G));
  const bottom = rows.findLastIndex((row) => row.length);
  const out = cut(glass, 0, 0, glass.w, glass.h);
  // Not the thick bottom, and not the tea on its way out of the spout.
  rows.forEach((row, y) => row.length && y < bottom && !(pours && y === brim) && out.set(row.shift()!, y, 'g'));
  let top = pours ? brim : bottom + 1;
  while (top > brim && tea > 0 && tea >= rows[top - 1].length / 2) tea -= rows[--top].length;
  for (let y = top; y <= bottom; y++)
    rows[y].forEach((x, i) => {
      const edge = x > glass.w / 2 && (glass.get(x + 1, y) === index.k || glass.get(x, y + 1) === index.k);
      out.set(x, y, y === top ? (i ? 'y' : 'Y') : edge ? 'o' : 'y');
    });
  return out;
}

const clamp = (v: number, low: number, high: number) => Math.max(low, Math.min(high, v));

/** How high a hop is by now. The path has one number for every 60 ms. */
const hop = (w: World, since: number, path: readonly number[]) => path[Math.floor((w.now - since) / 60)] ?? 0;

/**
 * Steam over something hot. It trails behind when that moves, thins out when it is far away,
 * and what the vessel runs into is gone, so it is never on the glass.
 */
function steamer() {
  let wisps: { x: number; y: number; to: number; since: number; shape: [number, number][] }[] = [];
  return {
    wisp(w: World, x: number, y: number, to: number) {
      const shape: [number, number][] = [[0, 0]];
      wisps.push({ x, y, to, since: w.now, shape });
      w.spawn({ kind: 'steam', x, y, letters: 'm', to, shape });
    },
    /** A small curl. */
    puff(w: World, x: number, y: number, n: number) {
      for (let i = 0; i < n; i++) this.wisp(w, x + (i % 2), y - i, 3);
    },
    /** Takes away what is not just above the middle of the vessel anymore, where its top is at row `top`. */
    clear(w: World, middle: number, top: number) {
      wisps = wisps.filter(({ x, y, to, since, shape }) => {
        const t = (w.now - since) / (to * 260);
        const row = Math.round(y - to * (1 - (1 - t) ** 1.6));
        if (t < 1 && row < top && row > top - 14 && Math.abs(x - middle) < 14) return true;
        shape.length = 0;
        return false;
      });
    },
  };
}

type Start = Omit<Thing, 'sprite' | 'tap'>;

/** The clay chick is a tea pet. You pour spare tea over it, and it stays dark until it dries. */
function teapet(start: Start, art: Grid): Thing {
  const soaked = cut(art, 0, 0, art.w, art.h);
  for (const [from, to] of ['NM', 'MO', 'O4']) art.px.forEach((v, i) => v === index[from] && (soaked.px[i] = index[to]));
  let [hopped, wet] = [-Infinity, -Infinity];
  const chick: Thing = {
    ...start,
    bounce: 0.15,
    grip: [3, 5],
    sprite: (w) => ({ grid: w.now < wet ? soaked : art, dx: 0, dy: -art.h - hop(w, hopped, [1, 2, 1]) }),
    tap(_, w) {
      hopped = w.now;
    },
    drink(w) {
      wet = w.now + WET;
      w.say(chick, 'heart');
    },
  };
  return chick;
}

/** What a pot can fill, a third of a cup at a time: the glass pitcher or a cup. */
type Vessel = Thing & {
  /** ms of pouring for each fill */
  every: number;
  /** Rows from where it stands up to its rim, and from its rim down to the tea. */
  rim: number;
  deep(): number;
  /** You see the tea fall inside it, behind the rim. */
  glass?: boolean;
  room(): boolean;
  fill(w: World): void;
};
type Cup = Vessel & { empty(w: World): void };
type Pitcher = Vessel & { less(): void };

function teacup(start: Start, art: Grid): Cup {
  // A little tea, dark and deep down. Then it gets to the rim.
  const looks = ['', 'oo', 'oyyo', 'Yyyy'].map((tea) => {
    const out = cut(art, 0, 0, art.w, art.h);
    [...tea].forEach((letter, i) => out.set(3 - tea.length / 2 + i, 0, letter));
    return out;
  });
  let tea = 0;
  let [hopped, hot] = [-Infinity, -Infinity];
  let next = 0;
  const steam = steamer();
  const cup: Cup = {
    ...start,
    bounce: 0.25,
    grip: [3, 5],
    sprite: (w) => ({ grid: looks[tea], dx: 0, dy: -art.h - hop(w, hopped, [1]) }),
    tap(_, w) {
      hopped = w.now;
    },
    step(_, w) {
      steam.clear(w, cup.x + 3, Math.round(cup.y) - art.h);
      if (w.calm || tea < 3 || cup.hidden || w.now > hot || w.now < next) return;
      steam.wisp(w, cup.x + 2 + Math.round(w.random()), cup.y - art.h - 2, 2);
      next = w.now + 400 + w.random() * 300;
    },
    // Hand somebody a full cup and they drink it, or take it to whoever does. Then it goes back empty.
    welcome: (w, on) => tea === 3 && !!on?.drink && !on.busy && (on.wants?.(w, cup) ?? true),
    dropped(w, on, home) {
      if (!cup.welcome!(w, on)) return;
      if (on!.take) on!.take(w, cup, home);
      else {
        cup.sipped!(w, home, on!);
        on!.drink!(w);
      }
      return true;
    },
    // It stays in their hands while they drink, and then it flies back empty from there
    sipped(w, home, by) {
      tea = 0;
      w.lend(cup, by, home);
      w.script(cup, [[SIP, () => {
        if (w.holder(cup) !== by) return;
        w.back(cup);
        [cup.x, cup.y] = by.mouth?.(w) ?? [cup.x, cup.y];
        w.sendBack(cup, home);
      }]]);
    },
    every: PORTION,
    rim: art.h,
    deep: () => 0,
    room: () => tea < 3 && !cup.hidden,
    fill(w) {
      if (++tea < 3) return;
      hot = w.now + HOT;
      next = w.now + 300; // once the last of it has fallen in
    },
    empty(w) {
      tea = 0;
      hopped = w.now;
    },
  };
  return cup;
}

/** A pot at one tilt, and the tip of its spout in the picture. */
type Pose = Sprite & { tip: readonly [number, number] };

/** Something under the spout: the part of it that can catch tea, where its top is there, and how far down the tea is. */
type Target = {
  thing: Thing;
  every: number;
  left: number;
  right: number;
  top(x: number, from: number): number;
  deep: number;
  /** The row of a glass rim, which the tea falls behind. */
  rim?: number;
  /** The nth portion of tea. */
  take(w: World, n: number): void;
};

/** Tea on its way down: the pixels it falls through, and the seconds since it started and since it stopped. */
type Stream = { path: [number, number][]; ran: number; cut: number; rim?: number };

/** The teapot and the pitcher. Over something that takes tea, they tilt and pour. */
function pourer(
  start: Start,
  o: {
    /** Upright, tilted in steps, or upright on the way to the left, where you see the front. */
    pose(tilt: number, side: Side, w: World): Pose;
    /** How many steps it tilts to pour. */
    steps(): number;
    into: readonly Vessel[];
    some(): boolean;
    poured?(): void;
    /** Every step, with where you see it and how far it is tilted. */
    step?(w: World, x: number, y: number, tilt: number): void;
  } & Pick<Thing, 'tap' | 'play' | 'bounce' | 'grip'>,
): Thing {
  let [tilt, turned] = [0, 0]; // which step, and ms since the last one
  let side: Side = 1; // pours to the right, or -1 to the left
  let [leanX, leanY] = [0, 0];
  let target: (Target & { side: Side }) | null = null;
  let [over, flow] = [0, 0]; // ms above the target, and ms of pouring into it
  const fed = new Set<Thing>(); // they had their tea, until the pot moves away
  let stream: Stream | null = null;

  /** Where the tip of its spout is with the pot at x, y. */
  const tip = (p: Pose, x: number, y: number) => [Math.round(x) + p.dx + p.tip[0], Math.round(y) + p.dy + p.tip[1]] as const;

  const vessel = (v: Vessel): Target => {
    const middle = Math.round(v.x) + Math.floor((v.w - 1) / 2);
    const rim = Math.round(v.y) - v.rim;
    return {
      thing: v, every: v.every, left: middle, right: middle,
      top: () => rim, deep: v.deep(), rim: v.glass ? rim : undefined, take: (w) => v.fill(w),
    };
  };
  const other = (t: Thing, w: World): Target => {
    const { grid, dx, dy } = t.sprite(w);
    const [x, y] = [Math.round(t.x) + dx, Math.round(t.y) + dy];
    const half = Math.max(1, grid.w / 2 - 4);
    const middle = x + (grid.w - 1) / 2;
    return {
      thing: t, every: PORTION, left: middle - half, right: middle + half,
      top(at, from) {
        let j = Math.max(0, from - y);
        while (j < grid.h && !grid.get(Math.round(at) - x, j)) j++;
        return j < grid.h ? y + j : Infinity;
      },
      deep: -1,
      take(w, n) {
        if (n < 3) return;
        t.drink!(w);
        fed.add(t);
      },
    };
  };

  function aim(w: World) {
    let best: typeof target = null;
    let least = Infinity;
    const near = new Set<Thing>();
    const cups = o.into.filter((v) => v.room()).map(vessel);
    const rest = w.things.filter((t) => t.drink && !t.hidden).map((t) => other(t, w));
    const [right, y] = tip(o.pose(0, 1, w), pot.x, pot.y);
    for (const to of o.some() ? [...cups, ...rest] : [])
      for (const way of [side, -side as Side]) {
        const x = way > 0 ? right : 2 * Math.round(pot.x) + pot.w - 1 - right;
        const middle = (to.left + to.right) / 2;
        const far = Math.abs(x - middle);
        const drop = to.top(clamp(x, to.left, to.right), y) - y;
        const cup = cups.includes(to);
        if (far > (cup ? REACH : middle - to.left + 4) || drop < 2 || drop > 30) continue;
        near.add(to.thing);
        if (to.thing.busy || fed.has(to.thing)) continue;
        // Cups and the pitcher first, then the closest. No changing its mind for a pixel or two.
        const score = (cup ? 0 : 100) + far + (way === side ? 0 : 3) + (to.thing === target?.thing ? 0 : 3);
        if (score < least) [best, least] = [{ ...to, side: way }, score];
      }
    for (const t of fed) if (!near.has(t)) fed.delete(t);
    if (best?.thing !== target?.thing || best?.side !== target?.side) over = flow = 0;
    target = best;
  }

  /** The pixels from the spout to the tea, or to the top of whoever is under it. */
  function course(to: Target, w: World): Stream['path'] {
    const [x, y] = tip(o.pose(tilt, side, w), pot.x + leanX, pot.y + leanY);
    const path: [number, number][] = [];
    for (let j = 0; j < 60; j++) {
      const at = x + side * ahead(j);
      if (y + j > to.top(at, y + j) + to.deep) break;
      path.push([at, y + j]);
    }
    return path;
  }

  /** Tea in the air right now. */
  function falling(): [number, number, string][] {
    if (!stream) return [];
    const { path, ran, cut, rim } = stream;
    const last = path.length - 1;
    const [from, to] = [Math.ceil(fell(cut)), Math.min(last, Math.floor(fell(ran)))];
    const tea: [number, number, string][] = [];
    const add = (j: number, letter: string, by = 0) => {
      if (j >= from && j <= to && path[j][1] !== rim) tea.push([path[j][0] + by, path[j][1], letter]);
    };
    for (let j = from; j <= to; j++) add(j, 'y');
    // Thick where it leaves the spout
    if (!cut) for (const j of [0, 1]) add(j, 'Y', -side);
    // Darker specks, further apart the faster it falls
    for (let t = ran % 0.11; t < ran; t += 0.11) add(Math.floor(fell(t)), 'o');
    // It splashes a little.
    const beat = Math.floor(ran / 0.09) % 3;
    if (to === last) add(last, 'Y');
    if (to === last && beat) add(last - 1, 'Y', beat * 2 - 3);
    return tea;
  }

  const pot: Thing = {
    ...start,
    bounce: o.bounce,
    grip: o.grip,
    sprite(w) {
      const p = o.pose(tilt, side, w);
      const [x, y] = [Math.round(pot.x + leanX) + p.dx, Math.round(pot.y + leanY) + p.dy];
      const at = { dx: x - Math.round(pot.x), dy: y - Math.round(pot.y) };
      const tea = falling();
      if (!tea.length) return { grid: p.grid, ...at };
      const xs = tea.map(([tx]) => tx - x);
      const left = Math.min(0, ...xs);
      const grid = new Grid(Math.max(p.grid.w - 1, ...xs) - left + 1, Math.max(p.grid.h, ...tea.map(([, ty]) => ty - y + 1)));
      grid.stamp(p.grid, -left, 0);
      for (const [tx, ty, letter] of tea) grid.set(tx - x - left, ty - y, letter);
      return { grid, dx: at.dx + left, dy: at.dy };
    },
    carried(dt, w) {
      aim(w);
      if (target) over += dt * 1000;
    },
    step(dt, w) {
      if (!pot.held) target = null;
      const on = target && over >= DWELL ? target : null;
      const full = o.steps();
      turned += dt * 1000;
      if (turned >= (pot.held ? TILT : TILT * 0.7)) {
        // To the left it turns round first, and back when it is done.
        const to = on?.side === side ? full : 0;
        if (tilt !== to) [tilt, turned] = [tilt + Math.sign(to - tilt), 0];
        else if (!tilt && side !== (on?.side ?? 1)) [side, turned] = [-side as Side, 0];
      }
      // Move over until the tea will land in the middle.
      let [toX, toY] = [0, 0];
      if (on) {
        const p = o.pose(full, on.side, w);
        const [x, y] = [pot.x + p.dx + p.tip[0], pot.y + p.dy + p.tip[1]];
        const top = on.top(clamp(x + on.side * 3, on.left, on.right), tip(o.pose(0, 1, w), pot.x, pot.y)[1]);
        toY = Math.min(0, top - ABOVE - y);
        const far = on.side * ahead(top + on.deep - y - toY);
        toX = clamp(x + far, on.left, on.right) - x - far;
      }
      leanX += clamp(toX - leanX, -LEAN * dt, LEAN * dt);
      leanY += clamp(toY - leanY, -LEAN * dt, LEAN * dt);

      const pours = on?.side === side && tilt === full && Math.abs(toX - leanX) + Math.abs(toY - leanY) < 0.5;
      const path = on && pours ? course(on, w) : [];
      if (on && path.length && !stream?.cut) {
        stream = { path, ran: (stream?.ran ?? 0) + dt, cut: 0, rim: on.rim };
        if (fell(stream.ran) >= path.length) {
          const before = Math.floor(flow / on.every);
          flow += dt * 1000;
          const n = Math.floor(flow / on.every);
          if (n > before) {
            on.take(w, n);
            o.poured?.();
            aim(w);
          }
        }
      } else if (stream) {
        // The last of it falls in, or further down if whoever was there has moved.
        const { path } = stream;
        let [x, y] = path[path.length - 1];
        while (y < FLOOR && !w.at(x, y, 0, pot) && !w.at(x, y + 1, 0, pot)) path.push([x, ++y]);
        stream.ran += dt;
        stream.cut += dt;
        if (fell(stream.cut) >= path.length) stream = null;
      }
      o.step?.(w, pot.x + leanX, pot.y + leanY, tilt);
    },
    dropped(w) {
      // Stay where you saw it, and straighten up on the way down.
      pot.x += leanX;
      pot.y += leanY;
      w.clamp(pot);
      leanX = leanY = 0;
      target = null;
      fed.clear();
    },
    welcome: () => !!target,
    tap: o.tap,
    play: o.play,
  };
  return pot;
}

/** Everything for gongfu tea: the tray, the clay chick, the pot, the glass pitcher to share from, and the cups. */
export function teaSet(small: boolean, x: number): { tray: Tray; things: Thing[] } {
  const art = sprite(small ? 'traylet' : 'tray');
  const up = 6;
  const top = art.h - up;
  const start = (kind: string, left: number, width: number): Start =>
    ({ kind, x: x + left, y: FLOOR - up, w: width, vy: 0, held: false, layer: 2, anchor: 'left', lands: 'any' });

  const chick = teapet(start('teapet', 2, 7), cut(art, 2, top - 5, 7, 5));
  const cups = (small ? [27, 34] : [39, 46, 53]).map((left) => teacup(start('cup', left, 6), cut(art, left, top - 5, 6, 5)));
  const pitcher = small ? null : glass();

  function glass(): Pitcher {
    const drawn = cut(art, 27, 0, 10, 3); // steam
    const upright = cut(art, 27, 4, 10, 9);
    const full = 12; // thirds of a cup, and each row is a cup
    const grids = [0, 1, 2, 3, 4].map((n) => level(upright, n));
    const still = grids.map((g, n) => (n ? new Grid(10, 13).stamp(drawn, 0, 0).stamp(g, 0, 4) : g));
    let tea = full;
    const rows = () => Math.ceil(tea / 3);
    let hopped = -Infinity;
    let next = -1;
    let left = false; // the side the last wisp came from
    const steam = steamer();
    const self: Pitcher = Object.assign(
      pourer(start('pitcher', 27, 10), {
        bounce: 0.12,
        grip: [4, 9],
        into: cups,
        some: () => tea > 0,
        steps: () => 6 - Math.max(1, rows()),
        poured: () => void tea--,
        pose(tilt, side, w) {
          const inside = tea > 3 ? 2 * tea - 3 : tea; // pixels of tea in the upright drawing
          if (tilt) {
            const { grid, brim, tip } = GLASS[tilt - 1];
            const g = filled(side > 0 ? grid : mirror(grid), inside, brim, tea > 0 && tilt === 6 - rows());
            return { grid: g, dx: side > 0 ? 0 : -2, dy: -9, tip: side > 0 ? tip : [g.w - 1 - tip[0], tip[1]] };
          }
          if (side < 0) return { grid: filled(GLASS_FRONT, inside), dx: 0, dy: -9, tip: [4, 1] };
          const g = w.calm || next < 0 ? still[rows()] : grids[rows()];
          return { grid: g, dx: 0, dy: -g.h - hop(w, hopped, [1]), tip: [9, g.h - 8] };
        },
        tap(_, w) {
          if (!tea) hopped = w.now;
          else steam.puff(w, self.x + 4, self.y - 11, 3);
        },
        step(w, x, y, tilt) {
          steam.clear(w, x + 5, Math.round(y) - 9);
          if (w.calm) return;
          if (next < 0) {
            // The wisps in the drawing go first.
            next = w.now + 200;
            if (tea) drawn.px.forEach((v, i) => v && steam.wisp(w, x + (i % 10), y - 13 + Math.floor(i / 10), Math.floor(i / 10) + 1));
          }
          if (!tea || tilt || w.now < next) return;
          next = w.now + 180 + w.random() * 100;
          const at = x + ((left = !left) ? 2 : 6);
          // Not through a pot that is pouring into it
          if (!w.at(at, y - 12, 1, self)) steam.wisp(w, at, y - 10, 4);
        },
      }),
      {
        every: 60,
        rim: 8,
        deep: () => 3 + Math.min(3, 4 - rows()),
        glass: true,
        room: () => tea < full,
        fill: () => void tea++,
        less: () => void (tea = Math.max(0, tea - 3)),
      },
    );
    return self;
  }

  const rest = cut(art, 11, top - 11, 15, 11);
  // Its lid up a row, and dark inside
  const open = new Grid(15, 12)
    .stamp(cut(rest, 0, 0, 15, 3), 0, 0)
    .stamp(cut(rest, 4, 3, 8, 1), 4, 3)
    .stamp(cut(rest, 0, 3, 15, 8), 0, 4);
  let hopped = -Infinity;
  let due = Infinity; // when the next cup gets its tea
  const serve = (w: World) => {
    due = Infinity;
    const cup = cups.find((cup) => cup.room());
    if (!cup) return;
    while (cup.room()) cup.fill(w);
    pitcher?.less();
  };
  const steam = steamer();
  const lid = (w: World) => {
    hopped = w.now;
    steam.puff(w, pot.x + 7, pot.y - 14, 3);
  };
  const pot: Thing = pourer(start('teapot', 11, 15), {
    bounce: 0.12,
    grip: [7, 11], // by the knob on its lid
    into: pitcher ? [pitcher] : cups,
    some: () => true,
    steps: () => 2,
    pose(tilt, side, w) {
      // It tips around its middle.
      if (tilt) return { grid: POT[side][tilt - 1], dx: side > 0 ? -1 : 2 - tilt, dy: -11, tip: [side > 0 ? 16 : 0, 9] };
      if (side < 0) return { grid: POT_FRONT, dx: 0, dy: -11, tip: [8, 4] };
      const g = hop(w, hopped, [1, 1]) ? open : rest;
      return { grid: g, dx: 0, dy: -g.h, tip: [14, g.h - 8] };
    },
    tap: (_, w) => lid(w),
    // One cup at a time, then all empty again.
    play(w) {
      if (due < Infinity) serve(w);
      if (!cups.some((cup) => cup.room())) return cups.forEach((cup) => cup.empty(w));
      lid(w);
      while (pitcher?.room()) pitcher.fill(w);
      due = w.now + 250;
    },
    step(w, x, y) {
      steam.clear(w, x + 7, Math.round(y) - 12);
      if (w.now >= due) serve(w);
    },
  });

  return {
    tray: { x, grid: cut(art, 0, top, art.w, up), up },
    things: [chick, pot, ...(pitcher ? [pitcher] : []), ...cups],
  };
}
