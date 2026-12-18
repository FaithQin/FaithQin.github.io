import { Grid } from '../pixel/grid.ts';
import type { Bit, News, Thing, Tray } from './types.ts';

/** Rows of air above the picture in the footer, the picture itself, and the edge of the table where leaves lie. */
export const HEAD = 40;
export const SCENE = 53;
export const LIP = 4;
export const HEIGHT = HEAD + SCENE + LIP;
/** Everything stands on this row. */
export const FLOOR = HEAD + SCENE;

export const EDGE = 2; // how close to the sides things can go
export const GRAVITY = 900;
const SLIP = 3; // how far a press can move and still be a tap
export const GAP = 7; // the room between two things on the table
const CLOSE = 1; // between friends
const SNUG = 1; // and between the things on the tray
export const NUDGE = 14; // how far something slides over to find room
const FLY = 420; // ms to fly back when there is none
const ARC = 14; // rows it goes up on the way, at least
const LATE = 0.6; // the share of its way back, at most, that it goes straight up before it goes over
const LOOK = 2; // ms between the places it checks on the way back, before it goes
const STEPS = 0.04; // the shares of the way up it tries, before it goes
/** Slow at both ends. */
const ease = (s: number) => s * s * (3 - 2 * s);
const THROW = 260; // the fastest you can throw something, in art pixels a second
const LIE = 6000; // ms a leaf stays fresh on the table
const WITHER = 2500; // ms for each colour after that

const BUBBLES = {
  bang: Grid.from(`
.kkkk.
krRrrk
krrrrk
.krrk.
.krrk.
..kk..
.krrk.
.krrk.
..kk..`),
  heart: Grid.from(`
.kk.kk.
krRkrrk
krrrrrk
.krrrk.
..krk..
...k...`),
};
export type Bubble = keyof typeof BUBBLES;

type Loose = Bit & { age: number; phase: number; down: number };
/** On the way back to where it was picked up: from where to where, since when, how high it goes to get over everything in between, and the share of the way it goes straight up first. */
type Flight = { from: [number, number]; to: [number, number]; at: number; high: number; late: number };
/** The columns it takes up with its left edge here. */
const span = (t: Thing, left: number, solid = t.solid) => [left + (solid?.[0] ?? 0), left + (solid?.[1] ?? t.w)] as const;

type Steps = [wait: number, then: () => void][];
/** Thrown to somebody: from where to where, how fast up and over at the start, since when and how long it takes, where it was picked up, and what happens when it gets there. */
type Throw = {
  from: readonly [number, number];
  to: readonly [number, number];
  up: number;
  over: number;
  at: number;
  long: number;
  home: readonly [number, number];
  /** ms it stays where it got to, for one picture at least. */
  stay: number;
  /** It goes over to the side first and then down, as if it was pushed off, all the way over after this share of the time. 0 is evenly. */
  aside: number;
  /** How hard it is pulled down. Less than anything else when it has only a little way to go, so that it doesn't jump. */
  pull: number;
  there?: boolean;
  done: () => void;
};

/** Everything on the table and how it moves. No page in here, so it can be tested on its own. */
export class World {
  width: number;
  things: Thing[];
  tray?: Tray;
  /** Only move in answer to something the visitor did. */
  calm: boolean;
  /** ms since the start. */
  now: number;
  /** When somebody last pressed, carried, let go of something or used a button. */
  touched = -Infinity;

  private bits: Loose[] = [];
  private scripts = new Map<Thing, { steps: Steps; at: number }>();
  private bubbles = new Map<Thing, { what: Bubble; until: number }>();
  /** Let go of, and the column each one is going to land on. */
  private falling = new Map<Thing, number>();
  /** On the way back to where they were picked up. */
  private flying = new Map<Thing, Flight>();
  /** In somebody's arms or on a tray that moves: whose, and where it was picked up. */
  private lent = new Map<Thing, { to: Thing; home: readonly [number, number] }>();
  /** Thrown to somebody. */
  private throws = new Map<Thing, Throw>();
  /** Who is right under what is in the claw. */
  private below: Thing | null = null;
  /** How fast the claw is moving sideways, so that letting go can throw. */
  private hand = { speed: 0, last: 0 };
  private grab: { thing: Thing; region: string; x: number; y: number; dx: number; dy: number; home: [number, number] } | null = null;
  private seed: number;
  /** Most of the table is on the screen, since then. */
  private view = { on: false, at: 0 };

  constructor(o: { width: number; things: Thing[]; tray?: Tray; calm?: boolean; seed?: number; now?: number }) {
    this.width = o.width;
    this.things = o.things;
    this.tray = o.tray;
    this.calm = o.calm ?? false;
    this.seed = o.seed ?? 7;
    this.now = o.now ?? 0;
  }

  /** 0 to 1. The same every time for the same seed. */
  random(): number {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }

  get watched() {
    return this.view.on;
  }
  set watched(on: boolean) {
    if (on !== this.view.on) this.view = { on, at: this.now };
  }

  /** How long nobody has done anything here while it was on the screen, with nothing in the air. */
  get quiet(): number {
    if (!this.view.on || this.grab || this.falling.size || this.flying.size) return 0;
    return this.now - Math.max(this.touched, this.view.at);
  }

  find(kind: string): Thing | undefined {
    return this.things.find((t) => t.kind === kind);
  }

  spawn(bit: Bit) {
    this.bits.push({ ...bit, age: 0, phase: this.random() * 6.28, down: Math.floor(this.random() * LIP) });
  }

  say(thing: Thing, what: Bubble, ms = 700) {
    this.bubbles.set(thing, { what, until: this.now + ms });
  }

  /** Do things one after the other, each after its own wait in ms. Replaces whatever the thing was up to. */
  script(thing: Thing, steps: Steps) {
    if (steps.length) this.scripts.set(thing, { steps: [...steps], at: this.now + steps[0][0] });
    else this.scripts.delete(thing);
  }

  /** The row this thing would stand on with its left edge here. */
  surface(thing: Thing, x = thing.x): number {
    const middle = x + thing.w / 2;
    const on = thing.lands === 'any' && this.tray && middle > this.tray.x && middle < this.tray.x + this.tray.grid.w;
    return on ? FLOOR - this.tray!.up : FLOOR;
  }

  /** The column it stands at. In the air, it's the one it is heading for that counts. */
  private spot(thing: Thing): number {
    return this.falling.get(thing) ?? this.flying.get(thing)?.to[0] ?? thing.x;
  }

  /** Is there table from this column up to that one, with nothing on it apart from these? */
  free(from: number, to: number, ...not: Thing[]): boolean {
    if (from < EDGE || to > this.width - EDGE) return false;
    const off = ([a, b]: readonly [number, number]) => b <= from || a >= to;
    if (this.tray && !off([this.tray.x, this.tray.x + this.tray.grid.w])) return false;
    return this.things.every((t) => not.includes(t) || t.hidden || t.held || this.throws.has(t) || off(span(t, this.spot(t))));
  }

  /** Is there room for it with its left edge here? Nothing goes in front of, behind or half on top of something else, apart from this. */
  fits(thing: Thing, x = thing.x, not?: Thing): boolean {
    if (x < EDGE || x + thing.w > this.width - EDGE) return false;
    const [from, to] = span(thing, x);
    const row = this.surface(thing, x);
    if (this.tray) {
      const end = this.tray.x + this.tray.grid.w;
      if (row === FLOOR ? from < end + GAP && to > this.tray.x - GAP : from < this.tray.x || to > end) return false;
    }
    return this.things.every((t) => {
      if (t === thing || t === not || t.hidden || t.held || this.throws.has(t)) return true;
      const left = this.spot(t);
      const [a, b] = span(t, left, t.keeps?.(this, thing, x));
      const gap = row !== FLOOR ? SNUG : t.friend === thing.kind || thing.friend === t.kind ? CLOSE : GAP;
      return this.surface(t, left) !== row || from >= b + gap || to <= a - gap;
    });
  }

  /** The closest place with room for it, no further than this. */
  nearest(thing: Thing, x: number, reach = NUDGE): number | null {
    for (let d = 0; d <= reach; d++)
      for (const at of [x - d, x + d]) if (this.fits(thing, at)) return at;
    return null;
  }

  /** Nothing overlaps. After the window gets narrower, something might. */
  get tidy(): boolean {
    return this.things.every((t) => t.hidden || this.throws.has(t) || this.fits(t));
  }

  /** Can whatever isn't standing anywhere, in the claw or in somebody's arms, still go somewhere? */
  private get roomy(): boolean {
    return this.things.every((t) => !(t.held || this.lent.has(t) || this.throws.has(t)) || this.nearest(t, Math.round(t.x), this.width) !== null);
  }

  /** Who has it, if somebody does. */
  holder(thing: Thing): Thing | null {
    return this.lent.get(thing)?.to ?? null;
  }

  /** Somebody takes it. From now on it goes where they put it, and they draw it. This is where it was picked up. */
  lend(thing: Thing, to: Thing, home: readonly [number, number]) {
    this.falling.delete(thing);
    this.flying.delete(thing);
    this.throws.delete(thing);
    thing.vx = thing.vy = 0;
    thing.hidden = thing.busy = true;
    this.lent.set(thing, { to, home });
  }

  /** They don't have it anymore. It is on its own again, right where it is. */
  back(thing: Thing) {
    if (this.lent.delete(thing)) thing.hidden = thing.busy = false;
  }

  /** Whoever has it can't hold it any longer. They may say where it should go. */
  drop(thing: Thing) {
    const lent = this.lent.get(thing);
    if (!lent) return;
    this.back(thing);
    this.place(thing, lent.home, 0, lent.to.lost?.(this, thing) ?? undefined);
  }

  /** Let go in the air: it falls to the closest free spot, or flies back to where it was picked up. Or it is let go toward that column. */
  place(thing: Thing, home: readonly [number, number], speed = 0, to?: number) {
    this.throws.delete(thing);
    // It keeps the speed of the hand. Work out where that takes it, and whether there is room.
    const fall = (x: number) => Math.sqrt((2 * Math.max(0, this.surface(thing, x) - thing.y)) / GRAVITY);
    const aim = Math.max(EDGE, Math.min(this.width - thing.w - EDGE, to ?? thing.x + speed * fall(thing.x)));
    const x = this.nearest(thing, Math.round(aim)) ?? this.nearest(thing, Math.round(thing.x));
    if (x === null) return this.sendBack(thing, home);
    this.falling.set(thing, x);
    if (!this.roomy) {
      // Not in the last place for somebody else
      this.falling.delete(thing);
      return this.sendBack(thing, home);
    }
    let time = fall(x);
    thing.vy = 0;
    // Let go right on the table, next to a free spot: a little hop gets it there.
    if (time < 0.12 && Math.abs(x - thing.x) > 1) {
      thing.vy = -110;
      time = (2 * 110) / GRAVITY;
    }
    thing.vx = time > 0.01 ? (x - thing.x) / time : 0;
  }

  /**
   * Throw it from where it is, up until its foot is at this row, and down onto that spot, the way anything falls here and the same at any
   * frame rate. On its way nobody can grab it and nothing goes where it is. Once there, and after `stay` ms, `done` says who has it. Home is where
   * it was picked up, for when the table changes size on the way. If it is so close that it would get there sooner than `least` s, it floats.
   */
  toss(thing: Thing, to: readonly [number, number], top: number, home: readonly [number, number], done: () => void, { stay = 0, aside = 0, least = 0 } = {}) {
    const from = [thing.x, thing.y] as const;
    const fall = Math.sqrt((2 * (from[1] - top)) / GRAVITY) + Math.sqrt((2 * (to[1] - top)) / GRAVITY);
    const long = Math.max(fall, least);
    const pull = long && GRAVITY * (fall / long) ** 2;
    const up = Math.sqrt(2 * pull * (from[1] - top));
    this.falling.delete(thing);
    this.flying.delete(thing);
    thing.vx = thing.vy = 0;
    this.throws.set(thing, { from, to, up, over: (to[0] - from[0]) / long, at: this.now, long, home, done, stay, aside, pull });
  }

  /** Is it on its way to somebody? */
  tossed(thing: Thing): boolean {
    return this.throws.has(thing);
  }

  /** Everybody else hears about it. True if somebody does something about it. */
  tell(from: Thing, did: News, at?: readonly [number, number]): boolean {
    return this.things.filter((t) => t !== from && t.saw?.(this, from, did, at)).length > 0;
  }

  clamp(thing: Thing) {
    thing.x = Math.max(EDGE, Math.min(this.width - thing.w - EDGE, thing.x));
  }

  /** Back to front. */
  private order(): Thing[] {
    const depth = (t: Thing) => (t.held ? 30 : this.falling.has(t) || this.flying.has(t) || this.throws.has(t) ? 20 : t.layer);
    return this.things.map((t, i) => [t, i] as const).sort((a, b) => depth(a[0]) - depth(b[0]) || a[1] - b[1]).map(([t]) => t);
  }

  /** What is here, if anything. With some reach, the nearest thing counts too. */
  at(x: number, y: number, reach = 0, not?: Thing): { thing: Thing; region: string } | null {
    x = Math.floor(x);
    y = Math.floor(y);
    let best: { thing: Thing; region: string } | null = null;
    let near = reach * reach + 0.5;
    for (const thing of this.order().reverse()) {
      if (thing.hidden || thing === not) continue;
      const { grid, dx, dy } = thing.sprite(this);
      const [gx, gy] = [x - Math.round(thing.x) - dx, y - Math.round(thing.y) - dy];
      // What somebody holds is in their sprite
      const hit = (i: number, j: number) => {
        const load = thing.part?.(i, j);
        return load ? { thing: load, region: '' } : { thing, region: thing.region?.(i, j) ?? '' };
      };
      if (grid.get(gx, gy)) return hit(gx, gy);
      for (let j = Math.max(0, gy - reach); j <= Math.min(grid.h - 1, gy + reach); j++)
        for (let i = Math.max(0, gx - reach); i <= Math.min(grid.w - 1, gx + reach); i++) {
          const far = (i - gx) ** 2 + (j - gy) ** 2;
          if (far < near && grid.get(i, j)) {
            near = far;
            best = hit(i, j);
          }
        }
    }
    return best;
  }

  /**
   * Boxes around everything a press with this much reach could pick up right now, as left, top, width and height, inside the picture.
   * Wherever a press lands on something, it is in one of them.
   */
  grips(reach = 0): [number, number, number, number][] {
    const boxes: [number, number, number, number][] = [];
    for (const thing of this.things) {
      if (thing.hidden || thing.held || this.flying.has(thing) || this.throws.has(thing)) continue;
      const { grid, dx, dy } = thing.sprite(this);
      let [left, top, right, bottom] = [grid.w, grid.h, -1, -1];
      for (let j = 0; j < grid.h; j++)
        for (let i = 0; i < grid.w; i++)
          if (grid.get(i, j)) [left, top, right, bottom] = [Math.min(left, i), Math.min(top, j), Math.max(right, i), Math.max(bottom, j)];
      if (right < 0) continue;
      const [x, y] = [Math.round(thing.x) + dx, Math.round(thing.y) + dy];
      const [from, to] = [Math.max(0, x + left - reach), Math.min(this.width, x + right + 1 + reach)];
      const [up, down] = [Math.max(0, y + top - reach), Math.min(HEIGHT, y + bottom + 1 + reach)];
      if (to > from && down > up) boxes.push([from, up, to - from, down - up]);
    }
    return boxes;
  }

  get holding(): Thing | null {
    return this.grab?.thing.held ? this.grab.thing : null;
  }

  /** Who is right under what is in the claw. */
  get over(): Thing | null {
    return this.below;
  }

  press(x: number, y: number, reach = 0): boolean {
    this.touched = this.now;
    const hit = this.at(x, y, reach);
    if (!hit || (hit.thing.busy && !this.lent.has(hit.thing)) || this.flying.has(hit.thing) || this.throws.has(hit.thing)) return false;
    const { thing } = hit;
    const left = this.falling.get(thing) ?? thing.x;
    this.grab = { ...hit, x, y, dx: thing.x - x, dy: thing.y - y, home: [left, this.surface(thing, left)] };
    return true;
  }

  move(x: number, y: number) {
    const g = this.grab;
    if (!g) return;
    const { thing } = g;
    this.touched = this.now;
    if (!thing.held) {
      if (Math.hypot(x - g.x, y - g.y) < SLIP) return;
      thing.held = true;
      if (thing.grip) [g.dx, g.dy] = [-thing.grip[0], thing.grip[1]];
      thing.vy = 0;
      thing.vx = 0;
      this.hand = { speed: 0, last: thing.x };
      this.scripts.delete(thing);
      this.falling.delete(thing);
      const from = this.holder(thing);
      this.back(thing);
      from?.lost?.(this, thing);
      // In the claw nobody holds on to anything
      for (const [load, { to }] of this.lent) if (to === thing) this.drop(load);
      thing.lifted?.(this);
    }
    thing.x = x + g.dx;
    this.clamp(thing);
    const top = -thing.sprite(this).dy;
    thing.y = Math.max(top, Math.min(this.surface(thing), y + g.dy));
  }

  /** Let go. A press that never moved was a tap. */
  release(tap = true) {
    const g = this.grab;
    this.grab = null;
    if (!g) return;
    this.touched = this.now;
    const { thing } = g;
    if (!thing.held) {
      if (!tap) return;
      thing.tap(g.region, this);
      // Pinching what somebody holds pinches them there too
      this.holder(thing)?.tap('load', this);
      return;
    }
    thing.held = false;
    const on = this.under(thing);
    this.eye(null);
    // Put the newest on top of its own kind.
    this.things.push(...this.things.splice(this.things.indexOf(thing), 1));
    if (thing.dropped?.(this, on, g.home)) return;
    this.place(thing, g.home, Math.max(-THROW, Math.min(THROW, this.hand.speed)));
  }

  /**
   * Who says it is over them, or else what is behind the thing in the claw or right under its foot, if anything. If that is in somebody's
   * hands, it's them.
   */
  private under(thing: Thing): Thing | null {
    const mine = this.things.find((t) => t !== thing && !t.hidden && !t.held && t.over?.(this, thing));
    if (mine) return mine;
    const { grid, dx, dy } = thing.sprite(this);
    const x = thing.x + dx + grid.w / 2;
    const on = (this.at(x, thing.y + dy + grid.h / 2, 2, thing) ?? this.at(x, thing.y + 2, 2, thing))?.thing ?? null;
    return on && (this.holder(on) ?? on);
  }

  /** They see what hangs over them, and when it's gone. */
  private eye(on: Thing | null) {
    if (on === this.below) return;
    this.below?.eyed?.(this, null);
    this.below = on;
    on?.eyed?.(this, this.holding);
  }

  /** No room here, so back to where it was picked up, over the top of whatever stands in between. */
  sendBack(thing: Thing, [home]: readonly [number, number]) {
    const x = this.nearest(thing, home, this.width) ?? home;
    // What stands in between, not what it starts from or lands next to
    const ends = [span(thing, thing.x), span(thing, x)];
    const [a, b] = [Math.min(ends[0][1], ends[1][1]), Math.max(ends[0][0], ends[1][0])];
    const between = (t: Thing) => {
      const [c, d] = span(t, t.x);
      return c < b && d > a && ends.every(([e, f]) => d <= e || c >= f);
    };
    const tall = this.things.filter((t) => t !== thing && !t.hidden && between(t)).map((t) => -t.sprite(this).dy);
    // And over the top of whoever it starts in front of, if they say so
    const tops = this.things.filter((t) => t !== thing && !t.hidden).map((t) => t.tops?.(this, thing) ?? 0);
    const flight: Flight = { from: [thing.x, thing.y], to: [x, this.surface(thing, x)], at: this.now, high: Math.max(ARC, ...tall, ...tops), late: 0 };
    // From in front of somebody it goes straight up first, if it would go further in front of somebody else on its way over
    if (!this.calm && tops.some((n) => n > 0)) flight.late = this.late(thing, flight);
    thing.vx = thing.vy = 0;
    this.flying.set(thing, flight);
    if (this.calm) this.settle(thing);
  }

  /** Where it is at this share of its way back: up, over and down again, slow at both ends, and over only after `late` of it. */
  private flown({ from, to, high, late }: Flight, t: number): [number, number] {
    const over = ease(Math.max(0, (t - late) / (1 - late)));
    return [from[0] + (to[0] - from[0]) * over, from[1] + (to[1] - from[1]) * ease(t) - 4 * high * t * (1 - t)];
  }

  /**
   * How long it goes straight up before it goes over: no longer than it has to so that it never goes further in front of anybody who says how
   * high to go over them than when it was let go. Whoever it starts right in front of, it goes up over anyway.
   */
  private late(thing: Thing, flight: Flight): number {
    const middle = thing.x + thing.w / 2;
    // Anybody it doesn't start right in front of, and whatever somebody holds, which is drawn with them
    const others = this.things.filter((t) => {
      if (t === thing) return false;
      if (this.lent.has(t)) return true;
      if (t.hidden || !t.tops) return false;
      const [a, b] = span(t, t.x);
      return middle < a || middle >= b;
    });
    if (!others.length) return 0;
    const key = (x: number, y: number) => (x + 1000) * 2000 + y + 1000;
    const pixels = (t: Thing) => {
      const { grid, dx, dy } = t.sprite(this);
      const out: [number, number][] = [];
      grid.px.forEach((v, i) => v && out.push([dx + (i % grid.w), dy + Math.floor(i / grid.w)]));
      return out;
    };
    const box = (at: [number, number][]) => [Math.min(...at.map(([i]) => i)), Math.min(...at.map(([, j]) => j)), Math.max(...at.map(([i]) => i)), Math.max(...at.map(([, j]) => j))] as const;
    const mine = pixels(thing);
    const [l, t, r, b] = box(mine);
    const { dy } = thing.sprite(this);
    // Their pixels, and the same with the ones right round them, so that it keeps off them between two of the places it checks too
    const round = [-1, 0, 1].flatMap((a) => [-1, 0, 1].map((c) => [a, c] as const));
    const theirs = others.map((o) => {
      const at = pixels(o).map(([i, j]) => [Math.round(o.x) + i, Math.round(o.y) + j] as [number, number]);
      const [x0, y0, x1, y1] = box(at);
      const held = this.lent.has(o);
      return { held, on: new Set(at.map(([i, j]) => key(i, j))), near: new Set(at.flatMap(([i, j]) => round.map(([a, c]) => key(i + a, j + c)))), box: [x0 - 1, y0 - 1, x1 + 1, y1 + 1] };
    });
    // How many of its pixels are on each of them, and how many on them or right next to them, with it here
    const into = (x: number, y: number) =>
      theirs.map(({ on, near, box: [x0, y0, x1, y1] }) => {
        if (x + r < x0 || x + l > x1 || y + b < y0 || y + t > y1) return [0, 0] as const;
        let [n, m] = [0, 0];
        for (const [i, j] of mine) {
          const k = key(x + i, y + j);
          if (on.has(k)) n++;
          if (near.has(k)) m++;
        }
        return [n, m] as const;
      });
    const was = into(Math.round(thing.x), Math.round(thing.y));
    type Score = [number, number, number];
    // One way is better than another if it goes less far onto anybody, then if it is in front of what somebody holds for less of the way, then if it comes less close to anyone
    const less = (a: Score, b: Score) => a[0] < b[0] || (a[0] === b[0] && (a[1] < b[1] || (a[1] === b[1] && a[2] < b[2])));
    // How the way with this `late` does, or null as soon as it can't do better than the best so far: it only ever gets worse further along
    const worse = (late: number, best: Score | null): Score | null => {
      const score: Score = [0, 0, 0];
      for (let ms = LOOK; ms <= FLY; ms += LOOK) {
        const [x, y] = this.flown({ ...flight, late }, ms / FLY);
        let front = false;
        into(Math.round(x), Math.round(Math.max(-dy, y))).forEach(([n, m], i) => {
          if (theirs[i].held) front ||= n > 0;
          else score[0] = Math.max(score[0], n - was[i][0]);
          score[2] = Math.max(score[2], m - was[i][1]);
        });
        if (front) score[1]++;
        if (best && !less(score, best)) return null;
      }
      return score;
    };
    let [best, least] = [0, worse(0, null)!];
    for (let late = STEPS; least.some((n) => n > 0) && late <= LATE + 1e-9; late += STEPS) {
      const now = worse(late, least);
      if (now) [best, least] = [late, now];
    }
    return best;
  }

  /** If it is in the air, it is there now. */
  private settle(thing: Thing) {
    const x = this.spot(thing);
    if (!this.falling.delete(thing) && !this.flying.delete(thing)) return;
    [thing.x, thing.y] = [x, this.surface(thing, x)];
    thing.vx = thing.vy = 0;
    thing.landed?.(this);
  }

  step(dt: number) {
    this.now += dt * 1000;
    for (const [thing, s] of [...this.scripts]) {
      while (this.scripts.get(thing) === s && this.now >= s.at) {
        const [, then] = s.steps.shift()!;
        if (s.steps.length) s.at += s.steps[0][0];
        else this.scripts.delete(thing);
        then();
      }
    }
    for (const thing of [...this.things]) {
      if (thing.held) {
        // Smooth it out, because a mouse moves in little jumps.
        const speed = (thing.x - this.hand.last) / Math.max(dt, 0.001);
        this.hand.speed += (speed - this.hand.speed) * Math.min(1, dt * 18);
        this.hand.last = thing.x;
        thing.carried?.(dt, this);
      } else if (this.flying.has(thing)) this.fly(thing);
      else if (this.throws.has(thing)) this.arc(thing);
      else if (!this.lent.has(thing)) {
        const x = this.falling.get(thing) ?? thing.x;
        const floor = this.surface(thing, x);
        if (thing.y < floor || thing.vy < 0) {
          thing.vy += GRAVITY * dt;
          thing.y += thing.vy * dt;
          if (thing.vx) {
            thing.x += thing.vx * dt;
            this.clamp(thing);
          }
        }
        if (thing.y >= floor) {
          thing.y = floor;
          thing.x = x;
          thing.vx = 0;
          const back = thing.vy * (thing.bounce ?? 0);
          thing.vy = 0;
          // One small hop, then it stays.
          if (back > 30) thing.vy = -back;
          else if (this.falling.delete(thing)) thing.landed?.(this);
        }
      }
      thing.step?.(dt, this);
    }
    this.eye(this.holding && this.under(this.holding));
    this.bits = this.bits.filter((bit) => this.drift(bit, dt));
    for (const [thing, { until }] of this.bubbles) if (this.now > until) this.bubbles.delete(thing);
  }

  /** Up, over and down again, slow at both ends. */
  private fly(thing: Thing) {
    const flight = this.flying.get(thing)!;
    const t = Math.min(1, (this.now - flight.at) / FLY);
    const [x, y] = this.flown(flight, t);
    [thing.x, thing.y] = [x, Math.max(-thing.sprite(this).dy, y)];
    if (t === 1) this.settle(thing);
  }

  /** Up and over, and down. Where it gets to, it stays a moment before it is somebody's. */
  private arc(thing: Thing) {
    const f = this.throws.get(thing)!;
    const t = Math.min(f.long, (this.now - f.at) / 1000);
    thing.x = f.from[0] + f.over * (f.aside ? f.long * (1 - (1 - Math.min(1, t / f.long / f.aside)) ** 3) : t);
    thing.y = f.from[1] - f.up * t + (f.pull * t * t) / 2;
    if (t < f.long) return;
    [thing.x, thing.y] = f.to;
    if (!f.there || this.now - f.at < f.long * 1000 + f.stay) return void (f.there = true);
    this.throws.delete(thing);
    f.done();
  }

  /** Move a loose pixel. False when it is gone. */
  private drift(bit: Loose, dt: number): boolean {
    if (bit.kind === 'steam') {
      bit.age += dt * 1000;
      return bit.age < (bit.to ?? 4) * 260;
    }
    if (bit.kind === 'drop') {
      bit.vy = (bit.vy ?? 0) + GRAVITY * 0.5 * dt;
      bit.y += bit.vy * dt;
      bit.x += (bit.vx ?? 0) * dt;
      return bit.y < (bit.to ?? FLOOR);
    }
    const floor = FLOOR + bit.down;
    if (bit.y < floor) {
      const push = (bit.vx = (bit.vx ?? 0) * Math.max(0, 1 - 3 * dt));
      if (bit.kind === 'needle') {
        bit.x += push * dt;
        bit.y += 46 * dt;
      } else {
        // Thin and flat, so it glides to one side, slows down and lifts a little, then slides back the other way.
        bit.phase += dt * 3.4;
        const glide = Math.cos(bit.phase);
        bit.x += (glide * 15 + push) * dt;
        bit.y += (4 + 26 * glide * glide - (Math.abs(glide) < 0.3 ? 8 : 0)) * dt;
      }
      bit.y = Math.min(floor, bit.y);
      return true;
    }
    bit.age += dt * 1000;
    return bit.age < LIE + WITHER * (bit.letters.length - 1);
  }

  private drawBit(g: Grid, bit: Loose) {
    let [x, y, letter] = [bit.x, bit.y, bit.letters[0]];
    let shape = bit.shape ?? [[0, 0]];
    if (bit.kind === 'steam') {
      // Rises quickly, then slower, curling as it goes.
      const t = bit.age / ((bit.to ?? 4) * 260);
      const up = (bit.to ?? 4) * (1 - (1 - t) ** 1.6);
      x += Math.sin(up * 1.3 + bit.phase) * (0.4 + t);
      y -= up;
      if (t > 0.7) shape = shape.slice(0, Math.ceil(shape.length / 2));
    } else if (bit.kind !== 'drop') {
      const step = bit.age > LIE ? 1 + Math.floor((bit.age - LIE) / WITHER) : 0;
      letter = bit.letters[Math.min(bit.letters.length - 1, step)];
      // Edge on at each end of the swing, and curled up once it has dried out.
      const thin = bit.kind === 'leaf' && bit.y < FLOOR + bit.down && Math.abs(Math.cos(bit.phase)) < 0.45;
      if (thin || (step > 1 && step === bit.letters.length - 1)) shape = shape.slice(0, Math.ceil(shape.length / 2));
    }
    for (const [i, j] of shape) g.set(Math.round(x) + i, Math.round(y) + j, letter);
  }

  /** The shade of something in the air, straight below it and smaller the higher it is. Red where there is no room for it. */
  private shade(g: Grid, thing: Thing) {
    const [from, to] = thing.solid ?? [0, thing.w];
    if (thing.held && this.nearest(thing, Math.round(thing.x)) === null && !thing.welcome?.(this, this.under(thing))) {
      g.rect(Math.round(thing.x) + from, FLOOR + 1, to - from, 2, 'r');
      return;
    }
    const high = this.surface(thing) - thing.y;
    if (high < 2 || this.surface(thing) !== FLOOR) return;
    const w = Math.round((to - from) * Math.max(0.3, 1 - high / 110));
    g.rect(Math.round(thing.x + (from + to - w) / 2), FLOOR + 2, w, 1, '2');
  }

  draw(g: Grid) {
    g.clear();
    if (this.tray) g.stamp(this.tray.grid, this.tray.x, FLOOR - this.tray.grid.h);
    for (const thing of this.things) if (!thing.hidden) this.shade(g, thing);
    const lying = (bit: Loose) => (bit.kind === 'leaf' || bit.kind === 'needle') && bit.y >= FLOOR;
    let leaves = false;
    for (const thing of this.order()) {
      if (!leaves && (thing.layer > 2 || thing.held)) {
        for (const bit of this.bits) if (lying(bit)) this.drawBit(g, bit);
        leaves = true;
      }
      if (thing.hidden) continue;
      const { grid, dx, dy } = thing.sprite(this);
      g.stamp(grid, Math.round(thing.x) + dx, Math.round(thing.y) + dy);
    }
    for (const bit of this.bits) if (!leaves || !lying(bit)) this.drawBit(g, bit);
    for (const thing of this.things) {
      const loose = thing.loose?.(this);
      if (loose) g.stamp(loose.grid, Math.round(thing.x) + loose.dx, Math.round(thing.y) + loose.dy);
    }
    for (const [thing, { what }] of this.bubbles) {
      const { grid, dx, dy } = thing.sprite(this);
      const bubble = BUBBLES[what];
      g.stamp(bubble, Math.round(thing.x) + dx + grid.w / 2 - bubble.w / 2, Math.max(0, Math.round(thing.y) + dy - bubble.h - 2));
    }
  }

  resize(width: number) {
    for (const thing of this.things) thing.resized?.(this);
    // Nobody holds anything and nothing is in the air when the table changes
    for (const thing of this.lent.keys()) this.drop(thing);
    for (const [thing, { home }] of this.throws) this.place(thing, home);
    for (const thing of this.things) this.settle(thing);
    const more = width - this.width;
    this.width = width;
    for (const thing of this.things) {
      if (thing.anchor === 'right') thing.x += more;
      this.clamp(thing);
    }
  }

  /** What the buttons do. */
  act(kind: string) {
    const thing = this.find(kind);
    this.touched = this.now;
    if (!thing || thing.busy || thing.held) return;
    if (thing.play) thing.play(this);
    else thing.tap('', this);
  }
}
