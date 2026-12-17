import assert from 'node:assert/strict';
import { test } from 'node:test';
import { seat, stance, turns, type Also, type Care } from '../pixel/care.ts';
import { me as meAs, ME, SIZE } from '../pixel/friends.ts';
import { Grid } from '../pixel/grid.ts';
import { index } from '../pixel/palette.ts';
import { robot as robotAs } from '../pixel/robot.ts';
import { bot, faith, LIFT } from './pals.ts';
import { plant, type Plant } from './plants.ts';
import { soon } from './testing.ts';
import type { Bit, Thing } from './types.ts';
import { STEP } from './walk.ts';
import { FLOOR, GAP, World } from './world.ts';

const BESIDE = 32;
const KINDS = ['pine', 'bamboo', 'plum'] as const;
type Kind = (typeof KINDS)[number];
type Me = ReturnType<typeof faith>;

/** Me with my left edge at 150, the robot on my right (1) or left (-1), and these plants. Everything that falls is in `fell`. */
const table = (side: 1 | -1, plants: Thing[] = [], o: { width?: number; calm?: boolean; watched?: boolean; seed?: number } = {}) => {
  const [me, robot] = [faith(150), bot(150 + side * BESIDE)];
  const w = new World({ width: o.width ?? 320, things: [...plants, robot, me], calm: o.calm, seed: o.seed });
  w.watched = !!o.watched;
  const fell: Bit[] = [];
  const spawn = w.spawn.bind(w);
  w.spawn = (bit) => (fell.push(bit), spawn(bit));
  return { w, me, robot, fell };
};
const run = (w: World, ms: number, each?: () => void) => {
  for (let t = 0; t < ms; t += 10) {
    w.step(0.01);
    each?.();
  }
};
/** Until I am done, with a check in every step. */
const done = (w: World, me: Me, each?: () => void) => {
  for (let t = 0; me.out; t += 10) {
    assert.ok(t < 40000, 'never done');
    w.step(0.01);
    each?.();
  }
};
/** Pick it up by its pot, hold it over me for a moment and let go. */
const dropOn = (w: World, thing: Thing, me: Me) => {
  if (!w.press(thing.x + thing.w / 2, thing.y - 4)) return;
  w.move(thing.x + thing.w / 2 + 4, thing.y - 10);
  w.move(me.x + 20, FLOOR - 36);
  run(w, 300);
  w.release();
};
const middle = ({ x, w, solid = [0, w] }: Thing) => x + (solid[0] + solid[1] - 1) / 2;
/** The table between the two. */
const room = (a: Thing, b: Thing) => {
  const [l, r] = a.x < b.x ? [a, b] : [b, a];
  return r.x + (r.solid?.[0] ?? 0) - l.x - (l.solid?.[1] ?? l.w);
};
/** Beside the robot again, with nothing in anybody's hands and nothing too close. */
const home = (w: World, me: Me, robot: Thing, why = '') => {
  const where = `${why} ${w.things.map((t) => `${t.kind} ${t.x}`)}`;
  assert.equal(Math.abs(middle(robot) - middle(me)), BESIDE, where);
  assert.ok(!me.out && w.tidy, where);
  assert.ok(w.things.every((t) => !t.hidden && !t.busy && !w.holder(t) && !t.held && t.y === FLOOR), `nothing lent or in the air: ${where}`);
};
/** Whatever still rides on the robot's tray because it can't bring it to me, you take off and put down where there is room. */
const takeOff = (w: World, robot: Thing) => {
  const { load } = robot as unknown as { load: Thing | null };
  if (!load) return;
  const { grid, dx, dy } = load.sprite(w);
  const i = grid.px.findIndex((v) => v > 0);
  const [x, y] = [load.x + dx + (i % grid.w), load.y + dy + Math.floor(i / grid.w)];
  assert.ok(w.press(x, y), 'it can be taken off');
  const to = w.nearest(load, 4, w.width)!;
  w.move(x, 20);
  w.move(to + x - load.x, 20);
  w.step(0.016);
  w.release();
};
/** What I am busy with right now, if anything. */
const doing = (me: Me) => (me as unknown as { job: { kind: string } | null }).job?.kind;
/** A plum blossom on me, by its yellow middle: in my hair, or lower down in my hand. */
const blossom = (w: World, me: Me, high: boolean) => {
  const { grid, dy } = me.sprite(w);
  return grid.px.some((v, i) => v === index.o && Math.floor(i / grid.w) + dy < -35 === high);
};
const wears = (w: World, me: Me) => blossom(w, me, true);
const petals = (fell: Bit[]) => fell.filter((bit) => bit.kind === 'leaf' && bit.letters.endsWith('I3')).length;
/** The side away from the robot. */
const open = (side: 1 | -1) => -side as 1 | -1;
/** A plant this far from me on my open side, between our edges. */
const near = (kind: Kind, side: 1 | -1, far: number) => {
  const p = plant(kind, 0);
  p.x = side > 0 ? 150 + 33 + far : 150 + 8 - far - p.w;
  return p;
};
/**
 * Shake the plum next to me, a blossom at a time, until one comes off that is mine to catch: one that comes down near me.
 * The ones further out fall apart as always, the one I catch doesn't.
 */
const shake = (w: World, p: Plant, me: Me, fell: Bit[]) => {
  for (let i = 0; i < 4 && !me.out; i++) {
    const before = petals(fell);
    p.tap('top', w);
    run(w, 400);
    if (me.out) assert.equal(petals(fell), before, 'it stays whole');
  }
  assert.ok(me.out, 'caught one');
};
/** Somebody who only listens, to hear when the first thing grows again. It is out of everybody's way. */
const ear = (w: World) => {
  const heard = { grew: -1 };
  const it: Thing = {
    kind: 'ear', x: 0, y: FLOOR, w: 1, vy: 0, held: false, hidden: true, layer: 0, anchor: 'left', lands: 'table',
    sprite: () => ({ grid: new Grid(1, 1), dx: 0, dy: -1 }),
    tap() {},
    saw: (_, __, did) => void (did === 'grew' && heard.grew < 0 && (heard.grew = w.now)),
  };
  w.things.push(it);
  return { heard, gone: () => w.things.splice(w.things.indexOf(it), 1) };
};
/** Shake it until it is bare, or until somebody does something about it. */
const bare = (w: World, p: Plant, me?: Me) => {
  for (let i = 0; i < 12 && !me?.out; i++) {
    p.tap('top', w);
    run(w, 150);
  }
};

test('dropped on me, I hug it, carry it out a little, put it down the usual distance away and come back', () => {
  for (const side of [1, -1] as const)
    for (const kind of KINDS) {
      const p = plant(kind, side > 0 ? 20 : 260);
      const { w, me, robot } = table(side, [p]);
      run(w, 100);
      const at = robot.x;
      dropOn(w, p, me);
      // It falls the last bit to me first
      assert.ok(w.tossed(p), `${kind} ${side}`);
      run(w, 600);
      assert.equal(w.holder(p), me, `${kind} ${side}`);
      let carried = false;
      done(w, me, () => {
        assert.equal(robot.x, at, 'the robot waits');
        if (w.holder(p) === me) carried ||= me.x !== 150;
      });
      assert.ok(carried, 'out with it');
      assert.equal(me.x, 150);
      assert.ok(room(me, p) >= GAP && room(me, p) < GAP + STEP, `${kind} ${side}: ${room(me, p)}`);
      // Put down where my hand had it, whole steps out, and the plum gave me its blossom
      assert.equal(Math.abs(p.x - 150 - seat('set', open(side), kind)[0]) % STEP, 0, `${kind} ${side}`);
      if (kind === 'plum') assert.ok(wears(w, me), `${side}`);
      assert.equal(p.turned, turns(open(side)));
      assert.equal(Math.sign(middle(p) - middle(me)), open(side));
      home(w, me, robot);
    }
});

test('with another plant on the table, I put the first one down far enough out that I can still catch the other one and put it down too', () => {
  for (const side of [1, -1] as const)
    for (const first of KINDS)
      for (const second of KINDS) {
        if (first === second) continue;
        const why = `robot ${side}, ${first} then ${second}`;
        // Both start behind the robot
        const [a, b] = [plant(first, side > 0 ? 240 : 60), plant(second, side > 0 ? 290 : 4)];
        const { w, me, robot } = table(side, [a, b]);
        dropOn(w, a, me);
        run(w, 600);
        assert.equal(w.holder(a), me, why);
        done(w, me);
        assert.ok((middle(a) - middle(me)) * open(side) > 0 && a.y === FLOOR, why);
        dropOn(w, b, me);
        run(w, 600);
        assert.equal(w.holder(b), me, `${why}: caught the second one too, the first one at ${a.x}`);
        done(w, me);
        assert.ok((middle(b) - middle(me)) * open(side) > 0 && (middle(a) - middle(b)) * open(side) > 0, `${why}: ${a.x} ${b.x}`);
        home(w, me, robot, why);
      }
});

test('a plant in my arms sways with me, trails when I carry it, and wobbles when you pinch it', () => {
  const p = plant('pine', 20);
  const { w, me } = table(1, [p]);
  dropOn(w, p, me);
  const looks = new Set<string>();
  run(w, 1500, () => looks.add(p.sprite(w).grid.px.join()));
  assert.ok(looks.size > 1, 'it bends when I sway');
  // A pinch on the pot in my arms is for the pot, and I go on hugging
  const { grid, dx, dy } = me.sprite(w);
  const i = [...grid.px.keys()].find((i) => me.part!(i % grid.w, Math.floor(i / grid.w)) === p)!;
  const [x, y] = [me.x + dx + (i % grid.w), me.y + dy + Math.floor(i / grid.w)];
  assert.equal(w.at(x, y)?.thing, p);
  looks.clear();
  assert.ok(w.press(x, y));
  w.release();
  run(w, 300, () => looks.add(p.sprite(w).grid.px.join()));
  assert.ok(looks.size > 1 && w.holder(p) === me);
  looks.clear();
  done(w, me, () => w.holder(p) === me && looks.add(p.sprite(w).grid.px.join()));
  assert.ok(looks.size > 1, 'and trails when I walk with it');
});

test('a hug is always answered, but the third in a row is a short one', () => {
  const p = plant('bamboo', 20);
  const { w, me } = table(1, [p]);
  const long: number[] = [];
  for (let i = 0; i < 3; i++) {
    dropOn(w, p, me);
    let t = 0;
    done(w, me, () => (t += 10));
    long.push(t);
  }
  assert.ok(long[2] < long[0] - 500 && Math.abs(long[1] - long[0]) < 100, `${long}`);
});

test('whatever happens while I hold it, it ends up on the table and we end up side by side', () => {
  for (const what of ['drag', 'lift me', 'resize', 'drop on me', 'take its spot'] as const)
    for (let ms = 0; ms < 5000; ms += 250) {
      const p = plant('pine', 20);
      const other = plant('bamboo', 270);
      const { w, me, robot } = table(1, [p, other], { width: 320 });
      dropOn(w, p, me);
      run(w, ms);
      if (what === 'drag' && w.holder(p) === me) {
        const { grid, dx, dy } = me.sprite(w);
        const i = [...grid.px.keys()].find((i) => me.part!(i % grid.w, Math.floor(i / grid.w)) === p)!;
        assert.ok(w.press(me.x + dx + (i % grid.w), me.y + dy + Math.floor(i / grid.w)));
        w.move(60, 50);
        run(w, 100);
        w.release();
      } else if (what === 'lift me') {
        assert.ok(w.press(me.x + 20, FLOOR - 10));
        w.move(me.x + 30, 40);
        run(w, 300);
        w.release();
      } else if (what === 'resize') w.resize(340);
      else if (what === 'drop on me') dropOn(w, other, me);
      else if (what === 'take its spot') {
        assert.ok(w.press(other.x + 8, other.y - 4));
        w.move(other.x + 4, 60);
        w.move(100, 60);
        run(w, 100);
        w.release();
      }
      run(w, 20000);
      // Carried off, I may come down where the robot can't get next to me
      if (what === 'lift me') assert.ok(!me.out && w.tidy && w.things.every((t) => !t.hidden && !t.busy && !w.holder(t) && t.y === FLOOR));
      else home(w, me, robot, `${what} ${ms}`);
    }
});

test('the plum gives me its low blossom when I hug it, and it grows back', () => {
  const p = plant('plum', 20);
  const { w, me, fell } = table(1, [p]);
  assert.ok(p.ripe && !wears(w, me));
  dropOn(w, p, me);
  done(w, me);
  assert.ok(!p.ripe && wears(w, me) && petals(fell) === 0);
  run(w, 15000);
  assert.ok(p.ripe);
  // One at a time: the next hug has no blossom for me
  dropOn(w, p, me);
  done(w, me);
  assert.ok(p.ripe);
});

test('the plum next to me is shaken: its blossom comes down into my hand and into my hair, and it does not fall apart', () => {
  for (const side of [1, -1] as const) {
    const p = near('plum', open(side), GAP);
    const { w, me, fell } = table(side, [p]);
    shake(w, p, me, fell);
    let hand = false;
    done(w, me, () => (hand ||= !wears(w, me) && blossom(w, me, false)));
    assert.ok(hand && wears(w, me));
    // One at a time: the next one falls apart
    const before = petals(fell);
    p.tap('top', w);
    run(w, 1000);
    assert.ok(!me.out && petals(fell) === before + 5);
  }
});

test('after 20 s the blossom slips out of my hair and falls apart on the table into five petals', () => {
  const p = near('plum', -1, GAP);
  const { w, me, fell, robot } = table(1, [p]);
  shake(w, p, me, fell);
  const shook = w.now - 400;
  done(w, me);
  const before = petals(fell);
  for (const more = soon(); wears(w, me); more()) w.step(0.01);
  // About two seconds to come down into my hair, then twenty there
  assert.ok(w.now - shook >= 21000 && w.now - shook < 23000, `${w.now - shook}`);
  done(w, me);
  assert.equal(petals(fell), before + 5);
  assert.ok(fell.slice(-5).every((bit) => bit.y <= FLOOR && Math.abs(bit.x - (me.x - 20)) < 60));
  run(w, 300);
  home(w, me, robot);
});

test('lifted up, the blossom in my hair falls to the table on its own', () => {
  const p = near('plum', -1, GAP);
  const { w, me, fell } = table(1, [p]);
  shake(w, p, me, fell);
  done(w, me);
  const before = petals(fell);
  assert.ok(w.press(me.x + 20, FLOOR - 10));
  w.move(me.x + 40, 30);
  run(w, 3000, () => w.move(me.x + 20, 30));
  assert.ok(!wears(w, me) && petals(fell) === before + 5);
  w.release();
});

test('cheered on, it grows back sooner than by itself, but not as soon as with tea', () => {
  const when = (help: (w: World, p: Plant) => void) => {
    const p = plant('pine', 20);
    const w = new World({ width: 100, things: [p] });
    bare(w, p);
    const { heard } = ear(w);
    const from = w.now;
    help(w, p);
    for (const more = soon(); heard.grew < 0; more()) w.step(0.01);
    return heard.grew - from;
  };
  const [alone, cheered, tea] = [when(() => {}), when((w, p) => p.cheer(w)), when((w, p) => p.drink!(w))];
  assert.ok(tea < cheered && cheered < alone, `${tea} ${cheered} ${alone}`);
});

test('a plant shaken bare next to me: I hurry over, comfort it until it comes back, cheer it on and come home', () => {
  for (const side of [1, -1] as const) {
    // Whole steps from where I comfort it
    const p = near('pine', open(side), 30);
    for (const more = soon(); (p.x - seat('comfort', open(side), 'pine', p.turned)[0] - 150) % STEP; more()) p.x += open(side);
    const { w, me, robot } = table(side, [p]);
    const { heard, gone } = ear(w);
    bare(w, p, me);
    const from = w.now;
    // As close as whole steps take me to where I comfort it, and never past it
    const to = p.x - seat('comfort', open(side), 'pine', p.turned)[0];
    let close = false;
    done(w, me, () => {
      assert.ok((to - me.x) * open(side) >= 0);
      close ||= Math.abs(to - me.x) < STEP;
    });
    assert.ok(close && heard.grew > 0 && heard.grew - from < 7000, `${heard.grew - from}`);
    gone();
    home(w, me, robot);
  }
});

test('I walk over to something at most once every 8 s, and otherwise I look from where I am', () => {
  const [a, b] = [plant('pine', 60), plant('bamboo', 4)];
  const { w, me, robot } = table(1, [a, b]);
  const drop = (p: Plant, x: number) => {
    assert.ok(w.press(p.x + 8, p.y - 4));
    w.move(p.x + 4, 50);
    w.move(x, 50);
    run(w, 100);
    w.release();
  };
  const xs: number[] = [];
  drop(a, 80);
  run(w, 8000, () => xs.push(me.x));
  assert.ok(Math.min(...xs) < 150, 'over to the pine');
  done(w, me);
  xs.length = 0;
  drop(b, 40);
  run(w, 3000, () => xs.push(me.x));
  assert.ok(xs.every((x) => x === 150), 'too soon to go again');
  home(w, me, robot);
});

test('a plant held over me or beside me: my hand goes up, and the shade under it is not red, because I will take it', () => {
  for (const [far, x] of [['robot beside me', 20], ['robot away', 20], ['beside me', -6]] as const) {
    const p = plant('pine', 20);
    const { w, me, robot } = table(1, [p]);
    if (far === 'robot away') robot.x += 40;
    assert.ok(w.press(p.x + 12, p.y - 4));
    w.move(p.x + 16, p.y - 10);
    w.move(me.x + x, FLOOR - 36);
    run(w, 200);
    const { grid } = me.sprite(w);
    // The hand on my open side up above my shoulders. The other one too, unless the robot is right there.
    const top = (x0: number, x1: number) => [...grid.px.keys()].filter((i) => grid.px[i] && i % grid.w >= x0 && i % grid.w < x1).map((i) => Math.floor(i / grid.w))[0];
    assert.ok(top(0, 34 + 8) < 6 + 27, far);
    assert.equal(top(34 + 33, grid.w) < 6 + 27, far === 'robot away', far);
    assert.ok(p.welcome!(w, me), far);
    // Moved away, and my arms are down again
    w.move(10, FLOOR - 36);
    run(w, 100);
    assert.equal(me.sprite(w).grid.h, grid.h - 6, far);
    w.release();
  }
});

test('let go over me or beside me, it falls the last bit beside my face, and I catch it: never into my arms in one picture', () => {
  /** My eyes and mouth, or all of my face down to my chin. */
  const eyes = (w: World, me: Me, all = false) => {
    const { grid, dx, dy } = me.sprite(w);
    const [top, end] = all ? [10, 25] : [12, 22];
    return [...grid.px.keys()]
      .filter((i) => (all || [index.n, index.W, index.K, index.f].includes(grid.px[i])) && Math.floor(i / grid.w) + dy > -ME.h + top && Math.floor(i / grid.w) + dy < -ME.h + end && Math.abs((i % grid.w) + dx - 20) < 9)
      .map((i) => [me.x + dx + (i % grid.w), me.y + dy + Math.floor(i / grid.w), grid.px[i]] as const);
  };
  for (const kind of KINDS)
    for (const side of [1, -1] as const)
      for (const [x, y] of [[20, FLOOR - 36], [20, FLOOR - 75], [20, FLOOR - 46], [20 + open(side) * 10, FLOOR - 30], [open(side) * 26 + 20, FLOOR - 26], [open(side) * 20 + 20, FLOOR - 40]] as const) {
        const why = `${kind} robot ${side}, let go at ${x},${y}`;
        const p = plant(kind, side > 0 ? 20 : 260);
        const { w, me } = table(side, [p]);
        assert.ok(w.press(p.x + p.w / 2, p.y - 4));
        w.move(p.x + p.w / 2, p.y - 20);
        w.move(me.x + x, y);
        run(w, 300);
        w.release();
        const g = new Grid(w.width, 97);
        const covered = (all = false) => (w.draw(g), eyes(w, me, all).filter(([ex, ey, v]) => g.get(ex, ey) !== v).length);
        let [falls, last, clear, from, high] = [0, [p.x, p.y], !covered(true), p.y, p.y];
        for (let t = 0; !w.holder(p); t += 16) {
          assert.ok(t < 1500 && w.tossed(p), why);
          w.step(0.016);
          falls++;
          // Up or down no faster than anything falls from where it was let go, and aside a few pixels a picture.
          // Off my eyes and mouth soon if you let go of it right there, and never onto them.
          assert.ok(Math.abs(p.y - last[1]) <= Math.sqrt(2 * 900 * Math.max(0, p.y - (FLOOR - 75))) * 0.016 + 1 && Math.abs(p.x - last[0]) <= 8, `${why}: ${p.x - last[0]}, ${p.y - last[1]}`);
          last = [p.x, p.y];
          high = Math.min(high, p.y);
          const over = covered();
          assert.ok(!over || (!clear && t < 100), `${why}: over my face at ${t} ms`);
          clear ||= !over;
        }
        assert.ok(falls >= 3, `${why}: ${falls}`);
        // If it goes up at all, only a little, and onto my raised hand
        assert.ok(from - high <= LIFT && (high === from || high === me.hand(p)[1]), `${why}: up from ${from} to ${high}`);
      }
});

/** How many pixels of my eyes and my mouth something is drawn over. */
const covering = (w: World, me: Me, g: Grid) => {
  const [left, right, top, bottom] = [8, 33, 11, 22];
  const looks: number[] = [index.n, index.W, index.K, index.f];
  w.draw(g);
  const { grid, dx, dy } = me.sprite(w);
  return [...grid.px.keys()].filter((i) => {
    const [i0, j0] = [(i % grid.w) + dx, Math.floor(i / grid.w) + dy + ME.h];
    return looks.includes(grid.px[i]) && j0 >= top && j0 <= bottom && i0 >= left && i0 <= right && g.get(me.x + i0, me.y - ME.h + j0) !== grid.px[i];
  }).length;
};

test('let go on me at arm height or above, from either half of me, it is mine: it never floats up far, and lower down it goes beside me', () => {
  for (const kind of KINDS)
    for (const side of [1, -1] as const)
      // From my edge on the robot's side to well out on my open side
      for (let k = -12; k <= 30; k += 3)
        for (let y = FLOOR - 70; y <= FLOOR - 10; y += 4) {
          const x = 20 + open(side) * k;
          const why = `${kind} robot ${side}, let go at ${x},${y}`;
          const p = plant(kind, side > 0 ? 4 : 290);
          const { w, me } = table(side, [p]);
          const g = new Grid(w.width, 97);
          const covered = () => covering(w, me, g);
          assert.ok(w.press(p.x + p.w / 2, p.y - 4));
          w.move(p.x + p.w / 2, 20);
          w.move(me.x + x, 20);
          w.move(me.x + x, y);
          run(w, 300);
          const [hint, foot, clear] = [me.sprite(w).grid.h > ME.h, p.y, !covered()];
          // Over me, or over where I hold one on my open side
          const hold = (['catch', 'hug', 'lower', 'slide', 'set'] as const).map((pose) => 150 + seat(pose, open(side), kind)[0]);
          const middle = p.x + p.w / 2;
          const on = (middle >= 150 + 8 && middle <= 150 + 33) || (middle >= Math.min(...hold) - GAP && middle <= Math.max(...hold) + p.w + GAP);
          const robots = (middle - me.middle) * open(side) < 0;
          w.release();
          // Every picture until it is mine or stands on the table: how high it is, and over my eyes
          const way: { y: number; over: number }[] = [];
          for (let t = 0; t < 3000 && !(w.holder(p) === me && !w.tossed(p)); t += 10) {
            w.step(0.01);
            way.push({ y: p.y, over: covered() });
            if (t > 1500 && p.y === FLOOR && !w.tossed(p)) break;
          }
          const mine = w.holder(p) === me;
          // Mine exactly when it is over me and no more than a little lower than where it comes into my arm, and my arms only go up for that
          assert.equal(mine, on && foot <= FLOOR - ME.h + seat('catch', open(side), kind)[1] + LIFT, why);
          assert.equal(hint, mine, why);
          // Up a little at most, onto my hand, and only from below it. Not mine, it never goes up at all.
          const rise = foot - Math.min(...way.map((at) => at.y));
          assert.ok(rise <= (mine && foot > me.hand(p)[1] ? LIFT : 0), `${why}: up ${rise}`);
          // If it wasn't over my eyes and my mouth, it is only for a moment on its way past from the robot's half, and only a little
          const over = way.filter((at) => at.over);
          // On my half, caught from a little below my arm, it may brush my chin on its way into my arm
          const [most, ms] = robots ? [22, 100] : [3, 80];
          if (clear) assert.ok(over.length * 10 <= ms && over.every((at) => at.over <= most), `${why}: over my eyes ${over.length * 10} ms, ${Math.max(0, ...over.map((at) => at.over))} px`);
          done(w, me);
          run(w, 600);
          assert.ok(w.tidy && p.y === FLOOR && !w.holder(p), why);
        }
});

/** Hold it in the claw with its foot about here, until I have seen it. */
const holdAt = (w: World, p: Thing, x: number, foot: number) => {
  assert.ok(w.press(p.x + p.w / 2, p.y - 4));
  w.move(p.x + p.w / 2, 20);
  w.move(x, 20);
  w.move(x, foot - 4);
  run(w, 300);
};
/** Where it is in every picture until it stands still somewhere, and who has it then. */
const follow = (w: World, p: Thing) => {
  const ys = [p.y];
  for (let t = 0; t < 1500 || w.tossed(p) || p.y !== w.surface(p); t += 10) {
    assert.ok(t < 5000, 'it lands');
    w.step(0.01);
    if (w.holder(p)) break;
    ys.push(p.y);
  }
  return ys;
};
const rises = (ys: number[]) => ys.some((y, i) => i && y < ys[i - 1]);

test('let go too low for me, over my legs: it goes down beside me on my open side, never home, and I go and see it', () => {
  for (const kind of KINDS)
    for (const side of [1, -1] as const)
      for (const foot of [FLOOR - 6, FLOOR - 2]) {
        const why = `${kind} robot ${side}, foot ${foot}`;
        const p = plant(kind, side > 0 ? 4 : 290);
        const { w, me } = table(side, [p]);
        holdAt(w, p, me.x + 20, foot);
        w.release();
        let saw = false;
        const ys = [p.y];
        for (let t = 0; t < 2000; t += 10) {
          w.step(0.01);
          if (t < 600) ys.push(p.y);
          saw ||= doing(me) === 'admire';
        }
        assert.ok(!rises(ys), `${why}: up`);
        // Beside where I stood, no further than it would slide to find room
        const [mine, its] = [[150 + 8, 150 + 33], [p.x + (p.solid?.[0] ?? 0), p.x + (p.solid?.[1] ?? p.w)]];
        const gap = open(side) > 0 ? its[0] - mine[1] : mine[0] - its[1];
        assert.ok(gap >= GAP && gap <= GAP + 14 && p.y === FLOOR && !w.holder(p), `${why}: ${gap}`);
        // Each in its own way. Hands on hips right beside the robot, my elbow would touch it: by the bamboo I beam at it from where I am
        assert.ok(saw, why);
        done(w, me);
      }
});

/** The frames the site draws, 60 a second. */
const FRAME = 1 / 60;
/** How many pixels of the two are drawn in the same place. */
const overlap = (w: World, a: Thing, b: Thing) => {
  const at = (t: Thing) => {
    const { grid, dx, dy } = t.sprite(w);
    const set = new Set<number>();
    grid.px.forEach((v, i) => v && set.add((Math.round(t.x) + dx + (i % grid.w)) * 1000 + Math.round(t.y) + dy + Math.floor(i / grid.w)));
    return set;
  };
  const [as, bs] = [at(a), at(b)];
  return [...as].filter((k) => bs.has(k)).length;
};

test('busy with one plant, a second one let go on me: high on the robot\'s half onto its tray, and it brings it to me by itself once I am done; over the top of us or beside me, down past the one I hold. The one in my arms never leaves them', () => {
  for (const side of [1, -1] as const)
    for (const first of KINDS)
      for (const [where, dx, foot] of [['tray', -8, FLOOR - 43], ['over', 4, FLOOR - 62], ['beside', 16, FLOOR - 29]] as const) {
        const second = KINDS[(KINDS.indexOf(first) + 1) % KINDS.length];
        const why = `robot ${side}, ${first} then ${second}, ${where}`;
        const [b, p] = [plant(first, side > 0 ? 4 : 290), plant(second, side > 0 ? 40 : 250)];
        const { w, me, robot } = table(side, [b, p]);
        const tray = robot as unknown as { load: Thing | null };
        const home = w.sendBack.bind(w);
        const flew: Thing[] = [];
        w.sendBack = (t, at) => (flew.push(t), home(t, at));
        dropOn(w, b, me);
        for (const more = soon(); !me.has(b); more()) w.step(0.01);
        holdAt(w, p, me.middle + open(side) * dx, foot);
        assert.ok(!me.has(p) && me.has(b), why);
        w.release();
        // The one in my arms stays there until I put it down myself, and it is never thrown anywhere
        let mine = true;
        let [through, falling] = [0, true];
        const watch = () => {
          if (falling && w.tossed(p) && where === 'tray') through = Math.max(through, overlap(w, p, robot));
          if (w.holder(b) !== me) mine &&= b.y === FLOOR;
          assert.ok(!w.tossed(b), `${why}: thrown out of my arms`);
        };
        const ys = [p.y];
        for (let t = 0; t < 1500 || w.tossed(p); t += 10) {
          assert.ok(t < 5000, `${why}: it lands`);
          w.step(0.01);
          watch();
          if (w.holder(p)) break;
          ys.push(p.y);
        }
        assert.ok(!rises(ys), `${why}: up`);
        falling = false;
        if (where === 'tray') {
          assert.equal(tray.load, p, why);
          // Never through its lid or its antenna, only standing on the tray
          assert.ok(through <= 10, `${why}: ${through} pixels through the robot`);
          // Once I am done with the first one, it brings it to me, and nobody has to help
          for (const more = soon(); !me.has(p); more()) {
            w.step(0.01);
            watch();
          }
        } else {
          assert.ok(!tray.load && !w.holder(p) && p.y === FLOOR, why);
          assert.ok((middle(p) - middle(me)) * open(side) > 0, `${why}: on my open side`);
        }
        done(w, me, watch);
        run(w, 600);
        assert.ok(mine && !flew.includes(b), `${why}: it left my arms`);
        assert.ok(b.y === FLOOR && (middle(b) - middle(me)) * open(side) > 0, `${why}: the first one on my open side, ${b.x}`);
        if (where !== 'tray') assert.ok((middle(p) - middle(b)) * open(side) > 0, `${why}: the second one past it`);
        assert.ok(w.tidy && !w.holder(p) && !w.holder(b) && !tray.load, why);
      }
});

/** Is the shade under it red, because there is no room for it there? */
const red = (w: World, p: Thing) => {
  const g = new Grid(w.width, 97);
  w.draw(g);
  return [...Array(p.w).keys()].some((i) => g.get(Math.round(p.x) + i, FLOOR + 1) === index.r);
};

/** One plant in my arms: the first one, dropped on me and caught. The second one stands at its own place on the table. */
const busy = (side: 1 | -1, first: Kind, second: Kind, o: { calm?: boolean } = {}) => {
  const [b, p] = [plant(first, side > 0 ? 4 : 290), plant(second, side > 0 ? 40 : 250)];
  const { w, me, robot } = table(side, [b, p]);
  const sent: Thing[] = [];
  const back = w.sendBack.bind(w);
  w.sendBack = (t, at) => (sent.push(t), back(t, at));
  dropOn(w, b, me);
  for (const more = soon(); !me.has(b); more()) w.step(0.01);
  if (o.calm) w.calm = true;
  return { w, me, robot, b, p, sent, home: p.x };
};
/** A moment, in ms: 7 pictures at 60 a second. Let go in front of the robot or of the plant in my arms, a plant that flies home is off them by then. */
const MOMENT = 117;
/** The top row of my picture, with the plant in my arms. */
const top = (w: World, me: Me) => me.y + me.sprite(w).dy;
/** Where the second plant goes in the busy test below, with its foot here and its middle this far out from mine on my open side. */
const SPOTS = [-12, -8, -4, 0, 4, 8, 12].flatMap((dx) => [FLOOR - 45, FLOOR - 38, FLOOR - 31, FLOOR - 24, FLOOR - 17, FLOOR - 10, FLOOR - 7, FLOOR - 4].map((foot) => [dx, foot] as const));

/**
 * Let go of the second plant over my body while I hold the first: what happens to it in each picture, 60 a second, until it stands somewhere
 * or somebody has it. Keys are pressed on the way, if there are any.
 */
const second = (o: ReturnType<typeof busy>, keys: string[] = []) => {
  const { w, me, robot, b, p, sent } = o;
  const was = [overlap(w, p, b), overlap(w, p, robot)] as const;
  const shade = red(w, p);
  const g = new Grid(w.width, 97);
  w.release();
  const got = { shade, was, most: [...was], last: [0, 0], held: true, thrown: false, flew: false, rose: 0, faced: 0 };
  const from = p.y;
  for (let i = 0, go = soon(500); !w.holder(p) && (w.tossed(p) || p.y !== w.surface(p)); i++, go()) {
    if (i % 3 === 0) for (const key of keys) w.act(key);
    w.step(FRAME);
    [overlap(w, p, b), overlap(w, p, robot)].forEach((n, j) => {
      got.most[j] = Math.max(got.most[j], n);
      if (n) got.last[j] = (i + 1) * FRAME * 1000;
    });
    if (covering(w, me, g)) got.faced += FRAME * 1000;
    got.held &&= w.holder(b) === me;
    got.thrown ||= w.tossed(b);
    got.rose = Math.max(got.rose, from - p.y);
  }
  got.flew = sent.includes(p);
  return got;
};

/** Everything the busy test below asks of a plant that flies home: it all comes out the same with the keyboard, and with motion turned off. */
const homeward = (o: ReturnType<typeof busy>, got: ReturnType<typeof second>, why: string) => {
  const { w, me, robot, b, p, sent, home } = o;
  assert.ok(got.shade, `${why}: the shade was not red`);
  assert.ok(got.held && !got.thrown && !sent.includes(b), `${why}: the one in my arms left them`);
  // Past the one in my arms it goes in front of it, as past my face, but only for a moment
  assert.ok(got.last[0] <= MOMENT, `${why}: ${got.most[0]} pixels in the one in my arms for ${Math.round(got.last[0])} ms`);
  // Clear of the robot when you let go of it, it never touches it. Let go in front of it, it is off it in a moment.
  assert.ok(got.was[1] ? got.last[1] <= MOMENT : got.most[1] === 0, `${why}: ${got.most[1]} pixels in the robot for ${Math.round(got.last[1])} ms, ${got.was[1]} when let go`);
  // Up past my face it goes in front of my eyes and mouth, as it always has, but only for a moment
  assert.ok(got.faced <= 84, `${why}: over my eyes or mouth for ${Math.round(got.faced)} ms`);
  // Right back in its own place, standing
  assert.ok(p.x === home && p.y === FLOOR && !w.holder(p) && !w.tossed(p), `${why}: at ${p.x},${p.y}, its place is ${home}`);
  // I put the first one down myself, on my open side, when I am done
  done(w, me);
  run(w, 600);
  assert.ok(b.y === FLOOR && !w.holder(b) && (middle(b) - middle(me)) * open(robot.x > me.x ? 1 : -1) > 0, `${why}: the first one at ${b.x}`);
  assert.ok(p.x === home && w.tidy, `${why}: ${w.things.map((t) => `${t.kind} ${t.x}`)}`);
};

test('busy with one plant, a second one let go on my body that can\'t get to the table over the top of me and the one I hold: the shade is red, it flies home over us and not through the robot, and stands in its own place again. The one in my arms stays there', () => {
  let flown = 0;
  for (const side of [1, -1] as const)
    for (const first of KINDS)
      for (const [dx, foot] of SPOTS) {
        const next = KINDS[(KINDS.indexOf(first) + 1) % KINDS.length];
        const why = `robot ${side}, ${first} then ${next}, ${dx} out, foot ${foot}`;
        const o = busy(side, first, next);
        const { w, me, robot, p } = o;
        holdAt(w, p, me.middle + open(side) * dx, foot);
        const over = middle(p) >= me.x + 8 && middle(p) <= me.x + 33;
        // It would have to go through my picture to get to the table
        const under = p.y > top(w, me);
        const got = second(o);
        const tray = (robot as unknown as { load: Thing | null }).load === p;
        if (!over || !under || tray) continue;
        flown++;
        assert.ok(got.flew, `${why}: it went to the table at ${p.x}`);
        homeward(o, got, why);
      }
  assert.ok(flown >= 60, `only ${flown} flew home`);
});

test('the same with the keyboard: pressing every button while it flies home changes none of that', () => {
  for (const side of [1, -1] as const)
    for (const first of KINDS)
      for (const [dx, foot] of [[-8, FLOOR - 25], [4, FLOOR - 29]] as const) {
        const next = KINDS[(KINDS.indexOf(first) + 1) % KINDS.length];
        const why = `robot ${side}, ${first} then ${next}, ${dx} out, foot ${foot}`;
        const o = busy(side, first, next);
        holdAt(o.w, o.p, o.me.middle + open(side) * dx, foot);
        // My button, the robot's, the teapot's when there is one, and the plum's, which shakes it if it is the one in the air
        const got = second(o, ['faith', 'bot', 'teapot', 'plum']);
        assert.ok(got.flew, `${why}: it went to the table at ${o.p.x}`);
        homeward(o, got, why);
      }
});

test('the same with motion turned off: the shade is red, and when you let go it stands in its own place at once, while I still hold the first one', () => {
  for (const side of [1, -1] as const)
    for (const first of KINDS)
      for (const [dx, foot] of [[-8, FLOOR - 25], [4, FLOOR - 29]] as const) {
        const next = KINDS[(KINDS.indexOf(first) + 1) % KINDS.length];
        const why = `robot ${side}, ${first} then ${next}, ${dx} out, foot ${foot}`;
        const o = busy(side, first, next);
        const { w, me, b, p, sent, home } = o;
        holdAt(w, p, me.middle + open(side) * dx, foot);
        // Turned off just now, between two pictures
        w.calm = true;
        assert.ok(red(w, p), `${why}: the shade was not red`);
        w.release();
        // Not a single picture in between
        assert.ok(p.x === home && p.y === FLOOR && !w.tossed(p) && sent.includes(p), `${why}: at ${p.x},${p.y}, its place is ${home}`);
        assert.ok(w.holder(b) === me && !w.tossed(b) && !sent.includes(b), `${why}: the one in my arms left them`);
        // From the next picture on, everything ends at once: the first one where I was going to put it
        w.step(FRAME);
        assert.ok(b.y === FLOOR && !w.holder(b) && !sent.includes(b) && p.x === home && w.tidy, `${why}: ${w.things.map((t) => `${t.kind} ${t.x}`)}`);
      }
});

test('while I hold a plant, one that flies home from in front of it goes up over me and it, as from in front of me', () => {
  for (const side of [1, -1] as const) {
    const o = busy(side, 'plum', 'pine');
    const { w, me, b, p } = o;
    const load = [b.x, b.x + b.w] as const;
    // In front of the one in my arms only, beside my body, its foot below my top
    p.x = open(side) > 0 ? Math.max(me.x + 33, load[0]) : Math.min(me.x + 8, load[1]) - p.w;
    p.y = FLOOR - 20;
    assert.equal(me.tops!(w, p), FLOOR - top(w, me), `robot ${side}`);
    // Clear of it and of me, or above us, it doesn't
    p.x = open(side) > 0 ? load[1] + 1 : load[0] - p.w - 1;
    assert.equal(me.tops!(w, p), 0, `robot ${side}`);
  }
});

test('no room beside me for a plant let go on me: it flies home, high or low, the shade under it was red, and the robot never keeps it for ever', () => {
  for (const side of [1, -1] as const)
    for (const [where, foot] of [['high', FLOOR - 43], ['low', FLOOR - 25]] as const) {
      const why = `robot ${side}, ${where}`;
      const [b, p] = [near('bamboo', open(side), GAP), plant('pine', side > 0 ? 4 : 290)];
      const { w, me, robot } = table(side, [b, p]);
      const tray = robot as unknown as { load: Thing | null };
      const home = p.x;
      holdAt(w, p, me.middle - open(side) * 4, foot);
      assert.ok(red(w, p), why);
      w.release();
      follow(w, p);
      assert.ok(Math.abs(p.x - home) <= 14 && !tray.load && !w.holder(p), `${why}: ${p.x}`);
    }
});

test('no room beside me, a plant let go over my face flies home up over my head: off my eyes and mouth quickly, never onto the robot if it was clear of it, and off it quickly if it wasn\'t', () => {
  let seen = 0;
  for (const kind of KINDS)
    for (const side of [1, -1] as const)
      for (const way of ['open', 'robot'] as const)
        for (const k of [-12, -8, -6, -4, 4, 8, 12])
          for (let foot = FLOOR - 60; foot <= FLOOR - 4; foot += 4) {
            const why = `${kind} robot ${side}, home on the ${way} side, ${k} out, foot ${foot}`;
            const b = near('bamboo', open(side), GAP);
            const p = plant(kind, (way === 'open' ? open(side) : side) > 0 ? 290 : 4);
            const { w, me, robot } = table(side, [b, p]);
            const back = w.sendBack.bind(w);
            let sent = false;
            w.sendBack = (t, at) => ((sent ||= t === p), back(t, at));
            holdAt(w, p, me.middle + open(side) * k, foot);
            const g = new Grid(w.width, 97);
            const [from, faced, through, head] = [p.y, covering(w, me, g), overlap(w, p, robot), me.y + me.sprite(w).dy];
            w.release();
            let [gone, high, most, last] = [0, from, through, 0];
            for (let t = FRAME * 1000, go = soon(500); !w.holder(p) && (w.tossed(p) || p.y !== w.surface(p)); t += FRAME * 1000, go()) {
              w.step(FRAME);
              if (covering(w, me, g)) gone = t;
              high = Math.min(high, p.y);
              const n = overlap(w, p, robot);
              most = Math.max(most, n);
              if (n) last = t;
            }
            if (!sent) continue;
            // Clear of the robot when you let go of it, it never touches it. Let go in front of it, it is off it in a moment.
            assert.ok(through ? last <= MOMENT : most === 0, `${why}: ${most} pixels in the robot for ${Math.round(last)} ms, ${through} when let go`);
            if (!faced) continue;
            seen++;
            // Off my eyes and mouth within 5 pictures
            assert.ok(gone <= 84, `${why}: over my eyes or mouth for ${Math.round(gone)} ms`);
            // Its foot gets higher than the top of my head
            assert.ok(high < head, `${why}: only ${from - high} rows up`);
          }
  assert.ok(seen >= 20, `only ${seen} flew home from over my face`);
});

test('the pine let go low over the robot\'s far edge, with no room there, flies home behind it up over its head', () => {
  for (const side of [1, -1] as const)
    for (let foot = FLOOR - 46; foot <= FLOOR - 28; foot += 6) {
      const why = `robot ${side}, foot ${foot}`;
      const p = plant('pine', side > 0 ? 290 : 4);
      const { w, robot } = table(side, [p]);
      const back = w.sendBack.bind(w);
      let sent = false;
      w.sendBack = (t, at) => ((sent ||= t === p), back(t, at));
      // Its middle just past the robot's body, on the side away from me
      holdAt(w, p, side > 0 ? robot.x + 40 : robot.x, foot);
      const head = robot.y + robot.sprite(w).dy;
      w.release();
      let high = p.y;
      for (const more = soon(500); !w.holder(p) && (w.tossed(p) || p.y !== w.surface(p)); more()) {
        w.step(0.01);
        high = Math.min(high, p.y);
      }
      assert.ok(sent, `${why}: it flew home`);
      assert.ok(high < head, `${why}: only ${foot - high} rows up`);
    }
});

test('the shade under a plant held on me or near me is red exactly when it will fly home once you let go', () => {
  for (const side of [1, -1] as const)
    for (const now of ['free', 'busy', 'full'] as const)
      for (let k = -12; k <= 30; k += 6)
        for (let foot = FLOOR - 70; foot <= FLOOR - 6; foot += 8) {
          const why = `robot ${side}, ${now}, ${k} out, foot ${foot}`;
          const [b, p] = [now === 'full' ? near('bamboo', open(side), GAP) : plant('bamboo', side > 0 ? 40 : 250), plant('pine', side > 0 ? 4 : 290)];
          const { w, me } = table(side, [b, p]);
          if (now === 'busy') {
            dropOn(w, b, me);
            for (const more = soon(); !me.has(b); more()) w.step(0.01);
          }
          const home = p.x;
          holdAt(w, p, me.middle + open(side) * k, foot);
          const shade = red(w, p);
          w.release();
          follow(w, p);
          assert.equal(shade, !w.holder(p) && Math.abs(p.x - home) <= 14, why);
        }
});

test('put down near me, each plant is enjoyed in its own way, and stays where it was put', () => {
  for (const kind of KINDS) {
    const p = plant(kind, 4);
    const { w, me, robot, fell } = table(1, [p]);
    assert.ok(w.press(p.x + p.w / 2, p.y - 4));
    w.move(p.x + 8, 50);
    // A few steps away, and the pine whole steps from where I pat it
    w.move({ pine: 83, bamboo: 90, plum: 80 }[kind] + p.w / 2, 60);
    run(w, 100);
    w.release();
    run(w, 600);
    const x = p.x;
    const looks = new Set<string>();
    let heart = false;
    done(w, me, () => {
      looks.add(p.sprite(w).grid.px.join());
      heart ||= (w as unknown as { bubbles: Map<Thing, unknown> }).bubbles.has(me);
    });
    assert.ok(heart, kind);
    assert.equal(p.x, x);
    // The plum's blossoms lose a petal or two when I smell them, and the pine wobbles when I pat it
    if (kind === 'plum') assert.equal(petals(fell), 2);
    if (kind === 'pine') assert.ok(looks.size > 1);
    home(w, me, robot);
  }
});

test('hands on hips by the bamboo, my elbow never touches the robot: right beside it I only look, with a heart', () => {
  /** Where the pixels of its picture are on the table. */
  const pixels = (w: World, t: Thing) => {
    const { grid, dx, dy } = t.sprite(w);
    return [...grid.px.keys()].filter((i) => grid.px[i]).map((i) => [Math.round(t.x) + dx + (i % grid.w), Math.round(t.y) + dy + Math.floor(i / grid.w)]);
  };
  for (const side of [1, -1] as const)
    for (let far = GAP; far < GAP + 3 * STEP; far++) {
      const p = near('bamboo', open(side), far);
      const { w, me, robot } = table(side, [p]);
      const mine = me as unknown as { admire(w: World, p: Plant): boolean; look: { care?: { pose: Care } } | null };
      w.step(0.01);
      const went = mine.admire(w, p);
      let [proud, hearts] = [false, 0];
      const say = w.say.bind(w);
      w.say = (who, what, ms) => (what === 'heart' && hearts++, say(who, what, ms));
      done(w, me, () => {
        if (mine.look?.care?.pose !== 'proud') return;
        proud = true;
        const it = new Set(pixels(w, robot).map(String));
        for (const [x, y] of pixels(w, me)) for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) assert.ok(!it.has(`${x + a},${y + b}`), `${side} ${far}`);
      });
      assert.ok(went && hearts > 0, `${side} ${far}`);
      assert.equal(proud, far >= GAP + STEP, `${side} ${far}`);
      home(w, me, robot);
    }
});

test('my button tickles me, as it says, every time, and I stay where I am', () => {
  const p = near('bamboo', -1, 30);
  const { w, me, robot } = table(1, [p]);
  for (let i = 0; i < 3; i++) {
    w.act('faith');
    assert.ok(!me.out && (me as unknown as { look: unknown }).look);
    run(w, 2000);
    home(w, me, robot);
  }
});

/** A plum on my open side that I can go and hug by myself: at least this far away, and whole steps from where I pick it up. */
const quiet = (o: { calm?: boolean; watched?: boolean; seed?: number; far?: number; side?: 1 | -1 } = {}) => {
  const side = o.side ?? 1;
  const p = near('plum', open(side), o.far ?? 40);
  for (const more = soon(); (p.x - seat('set', open(side), 'plum')[0] - 150) % STEP; more()) p.x += open(side);
  return { ...table(side, [p], { watched: o.watched ?? true, calm: o.calm, seed: o.seed }), p };
};

test('when nobody plays I go and hug the plum after 12 to 16 s, again after 90 s or more, and never a fourth time', () => {
  for (const side of [1, -1] as const) {
    const { w, me, robot, p } = quiet({ side });
    const [x, turned] = [p.x, turns(open(side))];
    const visits: [number, number][] = [];
    let waved = false;
    for (let t = 0; t < 600000; t += 10) {
      w.step(0.01);
      const on = visits.at(-1)?.[1] === -1;
      if (doing(me) === 'visit' && !on) visits.push([w.now, -1]);
      if (doing(me) !== 'visit' && on) {
        visits.at(-1)![1] = w.now;
        // The plum is where it was, turned for my side, with a blossom less, and the blossom is in my hair
        assert.equal(p.x, x);
        assert.equal(p.turned, turned);
        assert.ok(!p.ripe && wears(w, me));
        home(w, me, robot);
      }
      const look = (me as unknown as { look: { arms?: string[]; care?: unknown } | null }).look;
      if (doing(me) === 'visit' && look && !look.care && look.arms?.some((arm) => arm === 'in' || arm === 'far')) waved = true;
    }
    assert.equal(visits.length, 3);
    assert.ok(visits[0][0] >= 12000 && visits[0][0] <= 16000, `${visits[0][0]}`);
    for (let i = 1; i < 3; i++) assert.ok(visits[i][0] - visits[i - 1][1] >= 90000, `${visits[i][0] - visits[i - 1][1]}`);
    assert.ok(!waved, 'nobody to wave at');
  }
});

test('I only go when it can go right', () => {
  const never = (why: string, setup: (q: ReturnType<typeof quiet>) => void, o: Parameters<typeof quiet>[0] = {}, ms = 40000) => {
    const q = quiet(o);
    setup(q);
    run(q.w, ms, () => assert.ok(doing(q.me) !== 'visit', why));
  };
  never('calm', () => {}, { calm: true });
  never('nobody looks', () => {}, { watched: false });
  never('something in the claw', ({ w, robot }) => {
    w.press(robot.x + 20, FLOOR - 10);
    w.move(robot.x + 20, FLOOR - 20);
  });
  // It takes 14 s to come back
  never('the blossom is gone', ({ w, p }) => [p.pick(w), p.snap(w)], {}, 13000);
  never('in the way', ({ w }) => w.things.push(plant('bamboo', 125)));
  never('on the robot side', ({ p }) => (p.x = 150 + 33 + BESIDE + 40));
  never(
    'a blossom in my hair already',
    ({ w, p, me, fell }) => {
      shake(w, p, me, fell);
      done(w, me);
      p.drink!(w);
      run(w, 2000);
      assert.ok(wears(w, me) && p.ripe, `${wears(w, me)} ${p.ripe}`);
    },
    { far: GAP },
    14000,
  );
});

test('on a wide table I walk all the way over to the plum, from the other end of the footer', () => {
  // Where the footer puts everything at 768, 1280, 1440 and 1920 css pixels, with the props nudged so that the plum is whole steps away
  for (const [width, left, friends] of [[384, 18, 302], [640, 29, 543], [720, 69, 583], [960, 189, 703]] as const) {
    const plum = plant('plum', left + 133);
    const [me, robot] = [faith(friends), bot(friends + BESIDE)];
    const w = new World({ width, things: [plant('pine', left), plant('bamboo', left + 109), plum, robot, me], seed: 3 });
    w.watched = true;
    let [went, held] = [-1, false];
    for (let t = 0; t < 120000 && (went < 0 || me.out); t += 10) {
      w.step(0.01);
      if (went < 0 && doing(me) === 'visit') went = w.now;
      held ||= w.holder(plum) === me;
    }
    assert.ok(went >= 12000 && went <= 16000 && held, `${width}: ${went}`);
    assert.ok(wears(w, me) && plum.x === left + 133, `${width}`);
    home(w, me, robot);
  }
});

test('a touch at any moment of my visit and I come back, the plum on its column, and no blossom after it', () => {
  for (let ms = 0; ms < 11000; ms += 100) {
    const { w, me, robot, p } = quiet();
    const x = p.x;
    for (const more = soon(); !me.out; more()) w.step(0.01);
    run(w, ms);
    const ripe = p.ripe;
    w.press(5, FLOOR - 2);
    w.release();
    run(w, 8000);
    assert.ok(!me.out, `${ms}: home within 8 s`);
    assert.equal(p.x, x);
    assert.equal(p.ripe, ripe, `${ms}`);
    home(w, me, robot);
  }
});

test('lifted on my visit, the plum goes back on its column; the table changes size and it all ends at once', () => {
  for (let ms = 0; ms < 11000; ms += 500) {
    for (const what of ['lift', 'resize', 'calm'] as const) {
      const { w, me, robot, p } = quiet();
      const x = p.x;
      for (const more = soon(); !me.out; more()) w.step(0.01);
      run(w, ms);
      if (what === 'lift') {
        assert.ok(w.press(me.x + 20, FLOOR - 12));
        w.move(me.x + 20, 30);
        run(w, 200);
        assert.ok(!w.holder(p));
        w.release();
        run(w, 15000);
      } else if (what === 'resize') {
        // Wider, so that the table never has to start again
        w.resize(340);
        assert.ok(!me.out && w.tidy, `${ms}`);
      } else {
        w.calm = true;
        w.step(0.01);
        assert.ok(!me.out && w.tidy, `${ms}`);
      }
      run(w, 500);
      assert.equal(p.x, what === 'resize' ? x : x, `${what} ${ms}`);
      home(w, me, robot);
    }
  }
});

test('the plum taken away on my visit and held up on my way home: I still go home, and it lands where there is room, or the robot brings it to me', () => {
  for (let ms = 500; ms < 3000; ms += 250)
    for (const out of [10, 25, -20]) {
      const why = `${ms} ms, ${out} out`;
      const { w, me, robot, p } = quiet();
      const tray = robot as unknown as { load: Thing | null };
      for (const more = soon(); !me.out; more()) w.step(0.01);
      run(w, ms);
      assert.ok(w.press(p.x + 12, p.y - 4), why);
      w.move(p.x + 12, 30);
      w.move(me.x + out, 30);
      run(w, 1500);
      w.release();
      for (let t = 0; me.out || tray.load || w.tossed(p); t += 10) {
        assert.ok(t < 30000, why);
        w.step(0.01);
      }
      run(w, 600);
      home(w, me, robot, why);
    }
});

test('the robot watches me from where it is, and never changes sides', () => {
  for (let seed = 1; seed <= 300; seed++) {
    const { w, me, robot, p } = quiet({ seed });
    const pick = (n: number) => Math.floor(w.random() * n);
    let [visits, was, at] = [0, false, robot.x];
    for (let i = 0; i < 12; i++) {
      run(w, 1000 + pick(30000), () => {
        if (me.out && !was && doing(me) === 'visit') visits++;
        if (me.out && !was) at = robot.x;
        if (me.out) assert.equal(robot.x, at, `seed ${seed}`);
        assert.ok(middle(robot) > middle(me), `seed ${seed}`);
        was = me.out;
      });
      if (pick(3)) continue;
      w.press(pick(300), FLOOR - pick(40));
      w.release();
    }
    assert.ok(visits <= 3, `seed ${seed}: ${visits}`);
    done(w, me);
    assert.ok(!w.holder(p) && w.tidy, `seed ${seed}`);
  }
});

test('with motion turned off it all ends the same, only without the moving', () => {
  const end = (calm: boolean, kind: Kind, side: 1 | -1) => {
    const p = plant(kind, side > 0 ? 20 : 260);
    const { w, me } = table(side, [p], { calm });
    dropOn(w, p, me);
    done(w, me);
    return [p.x, p.turned, p.ripe, wears(w, me), me.x];
  };
  for (const kind of KINDS) for (const side of [1, -1] as const) assert.deepEqual(end(true, kind, side), end(false, kind, side), `${kind} ${side}`);
  const shaken = (calm: boolean) => {
    const p = near('plum', -1, GAP);
    const { w, me, fell } = table(1, [p], { calm, seed: 3 });
    p.tap('top', w);
    run(w, 6000);
    return [wears(w, me), petals(fell), p.ripe];
  };
  assert.deepEqual(shaken(true), shaken(false));
});

test('play with us and the plants for a long time: nothing is left in the arms of anybody, nothing overlaps, and we end up at home', () => {
  let resets = 0;
  for (let seed = 1; seed <= 300; seed++) {
    const width = [300, 420, 700][seed % 3];
    const x = width - SIZE.w - 8;
    const [me, robot] = [faith(x), bot(x + BESIDE)];
    const plants = [plant('pine', 4), plant('plum', 50), plant('bamboo', 100)];
    const w = new World({ width, things: [...plants, robot, me], seed, calm: seed % 9 === 0 });
    w.watched = seed % 2 === 0;
    const pick = (n: number) => Math.floor(w.random() * n);
    const where = () => `seed ${seed}: ${w.things.map((t) => `${t.kind} ${t.x}`)}`;
    const play = (ms: number) =>
      run(w, ms, () => {
        // At rest nothing overlaps
        if (!me.out && !w.holding && w.things.every((t) => t.y === FLOOR && !t.hidden && Number.isInteger(t.x))) assert.ok(w.tidy, where());
      });
    for (let i = 0; i < 12; i++) {
      const what = pick(6);
      const p = plants[pick(3)];
      if (what === 0) dropOn(w, p, me);
      else if (what === 1) for (let k = pick(8); k >= 0; k--) p.tap('top', w);
      else if (what === 2 && w.press(me.x + 20, me.y - 10)) {
        w.move(me.x + 20 + pick(80) - 40, 40);
        run(w, pick(600));
        w.release();
      } else if (what === 3) {
        w.resize(w.width + pick(40));
        // With things too close now, the page sets the table up again
        if (!w.tidy) break;
      }
      else if (what === 4 && w.press(p.x + p.w / 2, p.y - 4)) {
        w.move(p.x + 4, 40);
        w.move(pick(width), pick(80));
        run(w, pick(400));
        w.release();
      } else w.act(['faith', 'bot', 'pine', 'plum', 'bamboo'][pick(5)]);
      if (!pick(4)) w.step(0.05);
      play(pick(2) ? pick(5000) : pick(500));
    }
    if (!w.tidy) {
      resets++;
      continue;
    }
    play(40000);
    takeOff(w, robot);
    play(3000);
    // A blossom in my hair may still have to fall
    done(w, me);
    assert.ok(w.things.every((t) => !t.hidden && !t.busy && !w.holder(t) && !t.held), where());
    assert.ok(w.tidy, where());
    // Between two hellos, with nothing to do, and the robot not glad about anything of mine
    for (const more = soon(); me.out || w.now % 4400 < 3000 || me.feeling(w); more()) w.step(0.016);
    // Side by side, or as close as it can get when you put a plant in between
    const left = middle(robot) < middle(me);
    const mine = me.sprite(w).grid.px;
    const flower = mine.includes(index.o);
    if (!flower) assert.deepEqual(mine, meAs({ arms: left ? ['down', 'mid'] : ['mid', 'down'] }).px, where());
    assert.deepEqual(robot.sprite(w).grid.px, robotAs({ flip: left }).px, where());
  }
  assert.ok(resets < 100, `${resets} times the table started again`);
});

test('going up to a plant and back, it is never over my face from the side, nor over my eyes or mouth from the front, in any picture', () => {
  const g = new Grid(320, 97);
  // Every way I go over to a plant by myself, from wherever it stands: a visit, to enjoy it, and to comfort it when it is bare
  for (const job of ['visit', 'admire', 'comfort'] as const)
    for (const kind of job === 'visit' ? (['plum'] as const) : KINDS)
      for (const side of [1, -1] as const)
        for (let far = 0; far <= 70; far++) {
          const why = `${job} ${kind} robot ${side}, ${far} away`;
          const p = near(kind, open(side), far);
          const { w, me } = table(side, [p]);
          const mine = me as unknown as { visit(w: World, p: Plant): boolean; admire(w: World, p: Plant): boolean; flower: number };
          w.step(0.01);
          // With a blossom in my hair already I don't catch one when the plum is shaken bare, I go and comfort it
          if (job === 'comfort') {
            mine.flower = side;
            bare(w, p, me);
          } else if (!mine[job](w, p)) continue;
          let last: { now: unknown[]; shown?: Grid } = { now: [] };
          // Every picture lasts longer than a step of 20 ms
          for (let t = 0; me.out; t += 20) {
            assert.ok(t < 30000, why);
            w.step(0.02);
            // Only pictures that changed
            const { grid, dx, dy } = me.sprite(w);
            const [now, shown] = [[grid, dx, dy, me.x, p.x, p.y], p.sprite(w).grid];
            if (now.every((v, i) => v === last.now[i]) && shown.same(last.shown)) continue;
            last = { now, shown };
            // From the side all of my face, with my nose, at the front of it. From the front, my eyes and mouth.
            const { side: aside } = (me as unknown as { now(w: World): { side?: { half?: boolean; glance?: boolean } } }).now(w);
            const face = aside && !aside.half && !aside.glance ? [index.n, index.W, index.K, index.f, index.i, index.I, index.j] : [index.n, index.W, index.K, index.f];
            w.draw(g);
            for (let y = 11; y <= 22; y++)
              for (let x = 8; x <= 33; x++) {
                const v = grid.get(x - dx, y - ME.h - dy);
                if (face.includes(v)) assert.equal(g.get(me.x + x, me.y + y - ME.h), v, `${why}: over my face at ${t} ms`);
              }
          }
        }
});

test('a little short of a plant I go up to, it is still whole and in front of me, only my arm goes over it, and my hand comes down on it', () => {
  const g = new Grid(320, 97);
  for (const [job, kind] of [['admire', 'plum'], ['admire', 'pine'], ['comfort', 'pine'], ['comfort', 'bamboo'], ['comfort', 'plum']] as const)
    for (const side of [1, -1] as const) {
      /** From my hand to the plant when it comes down on it right beside it: 0 on it, 1 right beside it. */
      let beside = Infinity;
      for (let short = 0; short < STEP; short++) {
        const why = `${job} ${kind} robot ${side}, ${short} short`;
        const pose = job === 'comfort' ? 'comfort' : kind === 'plum' ? 'smell' : 'pet';
        const p = near(kind, open(side), 30);
        for (const more = soon(); Math.abs(p.x - seat(pose, open(side), kind, p.turned)[0] - 150) % STEP !== short; more()) p.x += open(side);
        const { w, me } = table(side, [p]);
        const mine = me as unknown as { admire(w: World, p: Plant): boolean; flower: number; look: { care?: { pose: Care; also?: Also } } | null };
        w.step(0.01);
        if (job === 'admire') assert.ok(mine.admire(w, p), why);
        else {
          mine.flower = side;
          bare(w, p, me);
        }
        const x = me.x;
        let [seen, far, heart, moved, last, stood, worried] = [false, 0, false, false, mine.look, x, false];
        for (let t = 0; me.out; t += 20) {
          assert.ok(t < 30000, why);
          w.step(0.02);
          heart ||= (w as unknown as { bubbles: Map<Thing, unknown> }).bubbles.has(me);
          moved ||= me.x !== x;
          // As far out as I go
          if (Math.abs(me.x - x) > Math.abs(stood - x)) stood = me.x;
          worried ||= mine.look?.care?.pose === 'worry' && me.x !== x;
          const care = mine.look?.care;
          const fresh = mine.look !== last;
          last = mine.look;
          if (care?.pose !== pose) continue;
          seen = true;
          // My arm is where I differ from me with both arms hanging, and my hand is its skin and the line around it
          const stand = stance(pose, open(side), care.also);
          const [arm, down] = [meAs(stand), meAs({ ...stand, arms: ['down', 'down'] })];
          w.draw(g);
          const [it, her] = [p.sprite(w), me.sprite(w)];
          const plant: [number, number][] = [];
          it.grid.px.forEach((v, i) => {
            const [x, y] = [p.x + it.dx + (i % it.grid.w), p.y + it.dy + Math.floor(i / it.grid.w)];
            if (v) plant.push([x, y]);
            const on = g.get(x, y);
            if (!v || on === v || on !== her.grid.get(x - me.x - her.dx, y - me.y - her.dy)) return;
            const at = (y - me.y + ME.h) * ME.w + x - me.x;
            assert.ok(arm.px[at] !== down.px[at], `${why}: I am over it at ${x - me.x}, ${y - me.y}`);
          });
          if (pose === 'smell' || care.also?.arms || !fresh) continue;
          // The moment my hand comes down: how far it is from it
          const hand = [...arm.px.keys()].filter((i) => arm.px[i] !== down.px[i] && (arm.px[i] === index.k || arm.px[i] === index.i));
          const off = hand.map((i) => Math.min(...plant.map(([x, y]) => Math.abs(x - me.x - (i % ME.w)) + Math.abs(y - me.y + ME.h - Math.floor(i / ME.w)))));
          far = Math.max(far, Math.min(...off));
        }
        if (!short) beside = far;
        assert.ok(far <= Math.max(1, beside), `${why}: my hand is ${far} from it`);
        // Close enough I always go and touch it. Where my hand wouldn't get to it, I still go as close as my last whole step takes me, and there
        // I only give a pine a heart, and worry beside a bare one until it grows, and give it a heart then.
        assert.ok(seen || short > 2, why);
        if (pose === 'smell' || seen) continue;
        const to = p.x - seat(pose, open(side), kind, p.turned)[0];
        assert.ok(heart && moved && (to - stood) * open(side) === short, `${why}: stood at ${stood}, ${to - stood} short`);
        if (job === 'comfort') assert.ok(worried, why);
      }
    }
});

test('I only go and hug the plum by myself from whole steps away, so that I put it down right where it stood', () => {
  for (const side of [1, -1] as const)
    for (let off = 0; off < 2 * STEP; off++) {
      const { w, me, robot, p } = quiet({ side });
      p.x += open(side) * off;
      const x = p.x;
      let went = false;
      run(w, 17000, () => (went ||= doing(me) === 'visit'));
      assert.equal(went, off % STEP === 0, `${side} ${off}`);
      done(w, me);
      assert.equal(p.x, x);
      if (went) assert.ok(!p.ripe && wears(w, me));
      home(w, me, robot);
    }
});

test('20 visits and 20 times over to enjoy a plant: each time I am back on my very own column, and nothing has to be put right', () => {
  /** How often it all had to end at once. */
  const ends = (me: Me) => {
    const it = me as unknown as { end(w: World): void; ended: number };
    const end = it.end.bind(it);
    it.ended = 0;
    it.end = (w) => (it.ended++, end(w));
    return () => it.ended;
  };
  for (let i = 0; i < 20; i++) {
    const side = i % 2 ? 1 : -1;
    const { w, me, robot } = quiet({ side, far: 10 + 5 * i });
    const [ended, at] = [ends(me), robot.x];
    run(w, 17000);
    assert.equal(doing(me), 'visit', `${i}`);
    done(w, me);
    assert.deepEqual([me.x, robot.x, ended()], [150, at, 0], `${i}`);
    assert.ok(wears(w, me));
  }
  const p = plant('pine', 4);
  const { w, me, robot } = table(1, [p]);
  const [ended, at] = [ends(me), robot.x];
  for (let i = 0; i < 20; i++) {
    // Put down on my open side, a little further each time
    assert.ok(w.press(p.x + p.w / 2, p.y - 4));
    w.move(p.x + 4, 50);
    w.move(150 + 8 - 20 - 2 * i - p.w / 2, 60);
    run(w, 100);
    w.release();
    run(w, 600);
    assert.equal(doing(me), 'admire', `${i}`);
    done(w, me);
    assert.deepEqual([me.x, robot.x, ended()], [150, at, 0], `${i}`);
    run(w, 20000);
  }
});

test('a plant let go on me while I still slide from a throw: I never get stuck, and I end on a whole column', () => {
  for (const kind of KINDS)
    for (const side of [1, -1] as const) {
      const p = plant(kind, side > 0 ? 40 : 260);
      const { w, me, robot } = table(side, [p], { width: 340 });
      run(w, 200);
      me.x += 0.3;
      (me as unknown as { slide: number }).slide = -20 * side;
      dropOn(w, p, me);
      run(w, 20000);
      assert.ok(!me.out && Number.isInteger(me.x) && w.tidy, `${kind} ${side}: ${me.x}`);
      home(w, me, robot);
    }
});

test('motion turned off or the table changing size in the middle of a hug: I stay where I fit, never on a plant', () => {
  for (const how of ['calm', 'resize'] as const) {
    const [pine, bamboo] = [plant('pine', 80), plant('bamboo', 262)];
    const { w, me, robot } = table(1, [pine, bamboo], { width: 340 });
    dropOn(w, pine, me);
    run(w, 300);
    // The robot is put down on the far side of the bamboo meanwhile
    assert.ok(w.press(robot.x + 20, FLOOR - 10));
    w.move(robot.x + 20, FLOOR - 30);
    w.move(310, FLOOR - 30);
    run(w, 100);
    w.release();
    run(w, 700);
    assert.equal(doing(me), 'hug', how);
    if (how === 'calm') w.calm = true;
    else w.resize(w.width + 2);
    w.step(0.01);
    assert.equal(me.x, how === 'calm' ? 150 : 152, how);
    run(w, 600);
    done(w, me);
    assert.ok(w.tidy, how);
  }
});

test('nothing can be put down where I am going to set a plant down', () => {
  for (const ms of [1200, 1500, 1800, 2100]) {
    const p = plant('pine', 20);
    const cup = plant('bamboo', 270);
    const { w, me } = table(1, [p, cup], { width: 340 });
    dropOn(w, p, me);
    run(w, ms);
    // Let go of the bamboo right where the pine is going, while I carry the pine out
    assert.ok(w.press(cup.x + 8, cup.y - 4));
    w.move(cup.x + 4, 40);
    w.move(130, 40);
    run(w, 100);
    w.release();
    done(w, me);
    run(w, 1000);
    assert.ok(w.tidy && !p.hidden && p.y === FLOOR, `${ms}: ${w.things.map((t) => `${t.kind} ${t.x}`)}`);
  }
});

test('stopped while I pull at the branch of the plum, it springs back and grows as before', () => {
  for (const how of ['calm', 'lift me', 'resize'] as const) {
    const p = plant('plum', 20);
    const { w, me } = table(1, [p]);
    dropOn(w, p, me);
    for (let t = 0; !(me as unknown as { job: { pulling?: boolean } | null }).job?.pulling; t += 10) {
      assert.ok(t < 15000, how);
      w.step(0.01);
    }
    if (how === 'calm') w.calm = true;
    else if (how === 'resize') w.resize(w.width + 4);
    else {
      assert.ok(w.press(me.x + 20, FLOOR - 14));
      w.move(me.x + 20, FLOOR - 40);
      run(w, 100);
      w.release();
    }
    run(w, 1000);
    w.calm = false;
    run(w, 60000);
    const fresh = plant('plum', p.x);
    fresh.turned = p.turned;
    assert.deepEqual(p.sprite(w).grid.px, fresh.sprite(w).grid.px, how);
  }
});
