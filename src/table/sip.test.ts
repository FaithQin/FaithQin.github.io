import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { me as meAs, ME } from '../pixel/friends.ts';
import { Grid } from '../pixel/grid.ts';
import { index, LETTERS } from '../pixel/palette.ts';
import { bot, faith } from './pals.ts';
import { plant } from './plants.ts';
import { teaSet } from './tea.ts';
import type { Thing } from './types.ts';
import { FLOOR, GRAVITY, HEIGHT, World } from './world.ts';

// Tea for me: a full cup let go anywhere high over me comes down into my raised hand, and I drink it.
const AT = 180; // my left edge
const BESIDE = 32;
const STEP = 0.016;
type Me = ReturnType<typeof faith>;
type Robot = Thing & { load: Thing | null };
const letter = (v: number) => (v ? LETTERS[v - 1] : '.');

/**
 * Me on a long table, the robot on my right (1) or left (-1), right beside me or far off, and the little tea set far out on my other side.
 * Its first cup is full, unless it says empty. With `first` I come before the robot in the table's list of things.
 */
const table = (side: 1 | -1, o: { far?: boolean; calm?: boolean; first?: boolean; empty?: boolean; more?: Thing[] } = {}) => {
  const me = faith(AT);
  const robot = bot(AT + side * (o.far ? 120 : BESIDE)) as Robot;
  const set = teaSet(true, side > 0 ? 10 : 370);
  const pals = o.first ? [me, robot] : [robot, me];
  const w = new World({ width: 420, things: [...set.things, ...(o.more ?? []), ...pals], tray: set.tray, calm: o.calm });
  const cup = set.things.find((t) => t.kind === 'cup')!;
  // Pressed twice, the first cup is full right away
  if (!o.empty) for (let i = 0; i < 2; i++) w.act('teapot');
  return { w, me, robot, cup, home: [cup.x, cup.y] as const };
};
const run = (w: World, ms: number, each?: () => void) => {
  for (let t = 0; t < ms; t += STEP * 1000) {
    w.step(STEP);
    each?.();
  }
};
const until = (w: World, ready: () => boolean, most: number, each: () => void, why: string) => {
  for (let t = 0; !ready(); t += STEP * 1000) {
    assert.ok(t < most, `never: ${why}`);
    w.step(STEP);
    each();
  }
};
const full = (w: World, cup: Thing) => cup.sprite(w).grid.get(1, 0) === index.Y;
/** The side away from the robot. */
const open = (side: 1 | -1) => -side as 1 | -1;
/** Pick up the cup by its rim, straight up from where it is. */
const lift = (w: World, cup: Thing) => {
  const [x, y] = [cup.x + 1, cup.y - 3];
  assert.equal(w.at(x, y)?.thing, cup);
  assert.ok(w.press(x, y));
  w.move(x, y - 10);
  assert.equal(w.holding, cup);
};
/** Hold the cup in the claw with its middle this far from my left edge, and its foot on this row. */
const hold = (w: World, cup: Thing, middle: number, foot: number) => w.move(AT + middle - cup.w / 2 + cup.grip![0], foot - cup.grip![1]);
/** Is a pixel of `a` on a pixel of `b`, where they are on the table? */
const touching = (w: World, a: Thing, b: Thing) => {
  const [p, q] = [a.sprite(w), b.sprite(w)];
  const [ox, oy] = [Math.round(a.x) + p.dx - Math.round(b.x) - q.dx, Math.round(a.y) + p.dy - Math.round(b.y) - q.dy];
  return p.grid.px.some((v, i) => v > 0 && q.grid.get(ox + (i % p.grid.w), oy + Math.floor(i / p.grid.w)) > 0);
};
/** Me with my hand up on this side, looking at it, happy. */
const reaching = (side: 1 | -1) => meAs({ arms: side > 0 ? ['down', 'up'] : ['up', 'down'], eyes: 'happy', look: side });
/** A cup at my mouth, in my picture. */
const drinking = (w: World, me: Me) => me.sprite(w).grid.px.some((v) => letter(v) === 'v');
/** The highest row of my picture in these columns of the table. */
const topOf = (w: World, me: Me, from: number, to: number) => {
  const { grid, dx, dy } = me.sprite(w);
  const [left, top] = [Math.round(me.x) + dx, Math.round(me.y) + dy];
  let row = Infinity;
  for (let x = Math.max(from, left); x < Math.min(to, left + grid.w); x++)
    for (let j = 0; j < grid.h; j++)
      if (grid.get(x - left, j)) {
        row = Math.min(row, top + j);
        break;
      }
  return row;
};

/** Two rows over the top of my head: the lowest the foot of a cup can be over the middle of me for me to reach up for it. */
const HEAD = FLOOR - ME.h - 2;
/** The highest the claw can hold the cup. */
const TOP = 5;

/**
 * Let the full cup go with its middle this far from my left edge, and its foot on this row. Every step until it is mine it comes down, never
 * onto me or the robot, never faster than it would fall and only a little sideways. Then I drink it, and it goes home empty.
 */
function give(side: 1 | -1, far: boolean, middle: number, foot: number, o: { first?: boolean; more?: Thing[] } = {}) {
  const why = `robot ${side}${far ? ' far off' : ''}, middle ${middle}, foot ${foot}${o.first ? ', me first' : ''}`;
  const { w, me, robot, cup, home } = table(side, { far, first: o.first, more: o.more });
  lift(w, cup);
  // Long enough for me to see which side the robot is on, and to wave with the hand away from it
  run(w, 160);
  hold(w, cup, middle, foot);
  run(w, 48);
  assert.deepEqual([cup.x + cup.w / 2, cup.y], [AT + middle, foot], why);
  const [t0, others] = [w.now, [me, robot, ...(o.more ?? [])]];
  let [x, y] = [cup.x, cup.y];
  w.release();
  assert.ok(w.tossed(cup), `${why}: on its way to my hand`);
  const hand = reaching(open(side));
  until(w, () => w.holder(cup) === me, 3000, () => {
    if (w.holder(cup) === me) return;
    const since = (w.now - t0) / 1000;
    for (const t of others) assert.ok(!touching(w, cup, t), `${why}: on the ${t.kind} at ${cup.x},${cup.y}`);
    assert.ok(Math.abs(cup.x - x) <= 3, `${why}: ${cup.x - x} columns in one step`);
    assert.ok(cup.y >= y, `${why}: up from ${y} to ${cup.y}`);
    assert.ok((cup.y - y) / STEP <= GRAVITY * since + 1e-6, `${why}: faster than it falls`);
    assert.ok(me.sprite(w).grid.same(hand), `${why}: my hand is not up`);
    [x, y] = [cup.x, cup.y];
  }, why);
  // Right on top of my raised hand, and nowhere over my head
  const top = Math.min(...Array.from({ length: cup.w }, (_, i) => {
    const j = [...Array(hand.h).keys()].find((j) => hand.get(Math.round(cup.x) - AT + i, j));
    return j ?? Infinity;
  }));
  assert.equal(cup.y, FLOOR - ME.h + top, `${why}: on my hand`);
  assert.ok(top > 9, `${why}: over my head`);
  let drank = false;
  until(w, () => !cup.hidden, 3000, () => void (drank ||= drinking(w, me)), why);
  assert.ok(drank, `${why}: I drank it`);
  until(w, () => cup.x === home[0] && cup.y === home[1], 3000, () => {}, `${why}: home`);
  assert.ok(!full(w, cup) && !cup.busy && !w.tossed(cup), `${why}: back empty`);
}

test('a full cup let go anywhere over me, at any height, comes down into my raised hand, and I drink it', () => {
  // Every column of me and the one on each side of me, and every row from just over my head up to the top of the table
  const middles = [7.5, ...Array.from({ length: 26 }, (_, i) => 8 + i), 33.5];
  const feet = Array.from({ length: HEAD - TOP + 1 }, (_, i) => HEAD - i);
  for (const side of [1, -1] as const)
    for (const far of [false, true])
      for (const middle of middles) for (const foot of feet) give(side, far, middle, foot);
});

test('a full cup let go lower, over me but clear of me, is mine too: it comes down into my raised hand, or I take it at once', () => {
  // Every column of me and the one on each side of me, and every row from just under the lowest one above down to the top of me there
  const middles = [7.5, ...Array.from({ length: 26 }, (_, i) => 8 + i), 33.5];
  let [reached, taken] = [0, 0];
  for (const side of [1, -1] as const)
    for (const far of [false, true])
      for (const middle of middles)
        for (let foot = HEAD + 1; ; foot++) {
          const why = `robot ${side}${far ? ' far off' : ''}, middle ${middle}, foot ${foot}`;
          const { w, me, cup, home } = table(side, { far });
          lift(w, cup);
          run(w, 160);
          hold(w, cup, middle, foot);
          run(w, 48);
          assert.deepEqual([cup.x + cup.w / 2, cup.y], [AT + middle, foot], why);
          if (foot > topOf(w, me, Math.floor(cup.x), Math.ceil(cup.x + cup.w))) break;
          // The table under it is not red, and my hand is up only for a cup that comes down into it
          const g = new Grid(w.width, HEIGHT);
          w.draw(g);
          const under = Array.from({ length: cup.w }, (_, i) => g.get(Math.round(cup.x) + i, FLOOR + 1));
          assert.ok(!under.includes(index.r), `${why}: red under it`);
          const up = me.sprite(w).grid.same(reaching(open(side)));
          w.release();
          assert.equal(w.tossed(cup), up, `${why}: my hand ${up ? 'is up' : 'is not up'}`);
          // High enough to get over my head to my hand: just like further up
          if (up) {
            reached++;
            give(side, far, middle, foot);
            continue;
          }
          // Too close to my head for that: mine at once, as where it touches me
          taken++;
          assert.ok(w.holder(cup) === me && cup.hidden, `${why}: mine at once`);
          let drank = false;
          until(w, () => !cup.hidden, 3000, () => void (drank ||= drinking(w, me)), why);
          assert.ok(drank, `${why}: I drank it`);
          until(w, () => cup.x === home[0] && cup.y === home[1], 3000, () => {}, `${why}: home`);
          assert.ok(!full(w, cup) && !cup.busy && !w.tossed(cup), `${why}: back empty`);
        }
  assert.ok(reached > 0 && taken > 0, `${reached} came down into my hand, ${taken} I took at once`);
});

test('the column between me and the robot is mine, whoever comes first', () => {
  for (const side of [1, -1] as const)
    for (const first of [false, true])
      for (const foot of [HEAD, 20, TOP]) {
        // The robot's edge is one column past mine. The one in between is mine.
        give(side, false, side > 0 ? 33.5 : 7.5, foot, { first });
        if (side > 0) give(side, false, 33, foot, { first });
      }
});

test('a plum right beside my open side is never in its way', () => {
  for (const side of [1, -1] as const) {
    const p = plant('plum', 0);
    // As close as anything can stand to me
    p.x = side < 0 ? AT + 33 + 7 : AT + 8 - 7 - p.w;
    for (const middle of [8, 20, 33]) for (const foot of [HEAD, TOP]) give(side, false, middle, foot, { more: [p] });
  }
});

/**
 * The first full cup let go from right by the robot, the furthest from my hand it can be over me. While it comes down to my hand, the
 * second cup or a plant is held still with its middle over this column from my left edge and its foot on this row, and is about to be let
 * go. Nothing if it can't be held there, or the first cup is mine already.
 */
function meanwhile(side: 1 | -1, kind: 'cup' | 'pine' | 'bamboo' | 'plum', middle: number, foot: number) {
  const p = kind === 'cup' ? null : plant(kind, side > 0 ? 70 : 320);
  const { w, me, cup } = table(side, { more: p ? [p] : [] });
  // Both cups full
  run(w, 300);
  lift(w, cup);
  run(w, 160);
  hold(w, cup, side > 0 ? 33 : 8, TOP);
  run(w, 48);
  w.release();
  assert.ok(w.tossed(cup), `${side} ${kind} ${middle} ${foot}: on its way to my hand`);
  // Then the second cup, or the plant by its pot
  const it = p ?? w.things.find((t) => t.kind === 'cup' && t !== cup)!;
  if (p) {
    assert.ok(w.press(p.x + p.w / 2, p.y - 4));
    w.move(AT + middle, foot - 4);
  } else {
    assert.ok(full(w, it));
    lift(w, it);
    hold(w, it, middle, foot);
  }
  // The claw keeps still a moment, so that it just drops when let go
  run(w, 300);
  if (it.x + it.w / 2 !== AT + middle || it.y !== foot || !w.tossed(cup)) return null;
  return { w, me, cup, it };
}

/** Let it go. It never goes through me, nor through the first cup while that is on its way to my hand. */
function letGo({ w, me, cup, it }: NonNullable<ReturnType<typeof meanwhile>>, why: string) {
  w.release();
  let mine = false;
  run(w, 2500, () => {
    if (it.hidden || w.holder(it)) return;
    assert.ok(!touching(w, it, me), `${why}: on me at ${it.x},${it.y}`);
    mine ||= w.holder(cup) === me;
    if (!mine) assert.ok(!touching(w, it, cup), `${why}: on the cup at ${it.x},${it.y}, the cup at ${cup.x},${cup.y}`);
  });
}

test('while a cup comes down to my raised hand, what you let go under it, over or beside that side of me, never goes through me or the cup', () => {
  let tries = 0;
  for (const side of [1, -1] as const)
    for (const kind of ['cup', 'pine', 'bamboo', 'plum'] as const)
      for (let out = 2; out <= 36; out += 2)
        for (let foot = 30; foot <= FLOOR; foot += 3) {
          const middle = 20 + open(side) * out;
          const s = meanwhile(side, kind, middle, foot);
          if (!s) continue;
          const { w, me, cup, it } = s;
          // Under the cup, and over me or out beside me
          const [from, to] = [Math.floor(it.x) - 2, Math.ceil(it.x + it.w) + 2];
          const under = it.y + it.sprite(w).dy > cup.y;
          const over = it.y < topOf(w, me, from, to);
          const beside = open(side) < 0 ? to <= AT : from >= AT + ME.w;
          if (!under || !(over || beside) || touching(w, it, me) || touching(w, it, cup)) continue;
          tries++;
          letGo(s, `robot ${side}, ${kind}, middle ${middle}, foot ${foot}`);
        }
  assert.ok(tries > 200, `only ${tries} tries`);
});

test('while a cup comes down to my raised hand, a cup let go under that arm goes down beside me, never through me and never home', () => {
  let tries = 0;
  for (const side of [1, -1] as const)
    // In front of me, between my arm and my hair
    for (let out = 9; out <= 15; out++)
      for (let foot = 74; foot <= 79; foot++) {
        const middle = 20 + open(side) * out;
        const why = `robot ${side}, middle ${middle}, foot ${foot}`;
        const s = meanwhile(side, 'cup', middle, foot);
        if (!s || touching(s.w, s.it, s.me)) continue;
        const { w, it } = s;
        // There is room for it beside me, so the table under it is not red
        const g = new Grid(w.width, HEIGHT);
        w.draw(g);
        const under = Array.from({ length: it.w }, (_, i) => g.get(Math.round(it.x) + i, FLOOR + 1));
        assert.ok(!under.includes(index.r), `${why}: red under it`);
        tries++;
        letGo(s, why);
        // On the table out past my body, columns 8 to 33 of me, and not far
        const near = open(side) < 0 ? it.x + it.w <= AT + 8 && it.x > AT - 30 : it.x >= AT + 33 && it.x < AT + ME.w + 30;
        assert.ok(it.y === FLOOR && near, `${why}: at ${it.x},${it.y}`);
      }
  assert.ok(tries > 40, `only ${tries} tries`);
});

test('while a full cup hangs over me, my hand goes up for it, and the table under it is not red', () => {
  for (const side of [1, -1] as const)
    for (const far of [false, true]) {
      const why = `robot ${side}${far ? ' far off' : ''}`;
      const { w, me, cup } = table(side, { far });
      lift(w, cup);
      run(w, 160);
      hold(w, cup, 20, HEAD - 10);
      run(w, 100);
      const g = new Grid(w.width, HEIGHT);
      w.draw(g);
      const under = Array.from({ length: cup.w }, (_, i) => g.get(Math.round(cup.x) + i, FLOOR + 1));
      assert.ok(!under.includes(index.r), `${why}: red under it`);
      assert.ok(me.sprite(w).grid.same(reaching(open(side))), `${why}: my hand is not up`);
      // Somewhere else, my hand comes down again
      hold(w, cup, side > 0 ? -60 : 100, HEAD - 10);
      run(w, 100);
      assert.ok(!me.sprite(w).grid.same(reaching(open(side))), `${why}: my hand is still up`);
    }
});

test('with motion turned off, a full cup let go high over me is mine at once, and nothing flies', () => {
  for (const side of [1, -1] as const) {
    const { w, me, cup, home } = table(side, { calm: true });
    lift(w, cup);
    run(w, 160);
    hold(w, cup, 20, HEAD - 10);
    run(w, 100);
    assert.ok(me.sprite(w).grid.same(reaching(open(side))), `${side}: my hand is up`);
    w.release();
    assert.ok(w.holder(cup) === me && cup.hidden && !w.tossed(cup), `${side}: mine at once`);
    let drank = false;
    run(w, 3000, () => {
      assert.ok(!w.tossed(cup), `${side}: in the air`);
      drank ||= drinking(w, me);
    });
    assert.ok(drank, `${side}: I drank it`);
    assert.deepEqual([cup.x, cup.y], home, `${side}: home`);
    assert.ok(!full(w, cup) && !cup.hidden, `${side}: back empty`);
  }
});

/** Every picture from here on for this long, as one fingerprint. */
const film = (w: World, ms = 2400) => {
  const hash = createHash('sha256');
  const g = new Grid(w.width, HEIGHT);
  run(w, ms, () => {
    w.draw(g);
    hash.update(g.px);
  });
  return hash.digest('hex').slice(0, 16);
};

// What these did before I could reach for a cup over me, picture by picture
const BEFORE: Record<string, string> = {
  'empty 1': '3e02f966318bf87f',
  'empty -1': '337983833d6abfb5',
  'plant 1': 'b54825767e2ed36b',
  'drinking 1': '29f41aef05395dbf',
  'aloft 1': '82f90c5e38180003',
  'plant -1': 'a9a0521aa17c2516',
  'drinking -1': 'a886938cdb2b7357',
  'aloft -1': 'c1ee30b2b7110e53',
  'robot 1 52': '7f18111ce183509d',
  'robot 1 34': 'ab25fd0b9202090c',
  'robot -1 -12': '4b93996b8a29fad2',
  'robot -1 7': 'fbd691683fc9be86',
  'past 1 false 7': '413b18e9fb46fc43',
  'past 1 true 7': 'd8e3cc2e76031fc7',
  'past 1 true 34': '9da9f44172b95376',
  'past -1 false 34': '87ecbfa9f74cdf77',
  'past -1 true 7': 'd9f00774d39ad273',
  'past -1 true 34': '2151abeed3494769',
};

type Scene = { w: World; me: Me; robot: Robot; cup: Thing };
/**
 * Let a cup go high over me, or where it says, and film what happens, picture by picture. It should be just what happened before.
 * Before that I might be doing something, and right after it is let go there may be something to check.
 */
function scene(
  name: string,
  side: 1 | -1,
  o: { far?: boolean; empty?: boolean; middle?: number; foot?: number; wait?: number; first?: (s: Scene) => void; then?: (s: Scene) => void } = {},
) {
  const s = table(side, { far: o.far, empty: o.empty });
  o.first?.(s);
  lift(s.w, s.cup);
  run(s.w, 16);
  hold(s.w, s.cup, o.middle ?? 20, o.foot ?? HEAD - 5);
  run(s.w, o.wait ?? 300);
  s.w.release();
  o.then?.(s);
  assert.equal(film(s.w), BEFORE[name], name);
}

test('an empty cup over me just falls, as it always did', () => {
  for (const side of [1, -1] as const)
    scene(`empty ${side}`, side, { empty: true, then: ({ w, cup }) => assert.ok(!w.tossed(cup) && w.holder(cup) === null) });
});

test('busy, I let a full cup over me fall, as I always did', () => {
  const fell = ({ w, cup }: Scene) => assert.ok(!w.tossed(cup) && w.holder(cup) === null);
  for (const side of [1, -1] as const) {
    // With a plant in my arms
    scene(`plant ${side}`, side, {
      first({ w, me }) {
        const p = plant('pine', side > 0 ? 100 : 270);
        w.things.unshift(p);
        assert.ok(w.press(p.x + 12, FLOOR - 4));
        w.move(p.x + 16, FLOOR - 10);
        w.move(AT + 20, FLOOR - 36);
        run(w, 300);
        w.release();
        run(w, 600);
        assert.equal(w.holder(p), me);
      },
      then: fell,
    });
    // Drinking the other cup, which I took from in front of me
    scene(`drinking ${side}`, side, {
      first({ w, me }) {
        run(w, 300);
        const other = w.things.filter((t) => t.kind === 'cup')[1];
        assert.ok(full(w, other));
        lift(w, other);
        hold(w, other, 20, FLOOR - 15);
        run(w, 32);
        w.release();
        assert.equal(w.holder(other), me);
        run(w, 100);
        assert.ok(drinking(w, me));
      },
      then: fell,
    });
    // Just let go of, and still in the air
    scene(`aloft ${side}`, side, {
      first({ w, me }) {
        assert.ok(w.press(AT + 20, FLOOR - 20));
        w.move(AT + 20, FLOOR - 30);
        w.move(AT + 20, 0);
        run(w, 100);
        w.release();
        assert.ok(me.up(w));
      },
      foot: TOP,
      wait: 32,
      then: ({ w, me }) => assert.ok(me.up(w)),
    });
  }
});

test('a full cup over the robot and not over me goes onto its tray, as it always did', () => {
  for (const side of [1, -1] as const)
    // Over the middle of its tray, and over its first column past the one that is mine
    for (const [middle, foot] of [[20 + side * BESIDE, FLOOR - 40], [side > 0 ? 34 : 7, HEAD - 5]] as const)
      scene(`robot ${side} ${middle}`, side, { middle, foot, then: ({ robot, cup }) => assert.equal(robot.load, cup, `${side} ${middle}`) });
});

test('one column past me, a full cup just falls, as it always did', () => {
  for (const side of [1, -1] as const)
    for (const far of [false, true])
      for (const edge of far ? [7, 34] : [side > 0 ? 7 : 34])
        scene(`past ${side} ${far} ${edge}`, side, {
          far,
          middle: edge,
          then: ({ w, cup }) => assert.ok(!w.tossed(cup) && w.holder(cup) === null, `${side} ${far} ${edge}`),
        });
});
