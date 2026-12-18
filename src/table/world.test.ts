import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Grid } from '../pixel/grid.ts';
import { FINGER } from './mount.ts';
import { bot, faith } from './pals.ts';
import { plant } from './plants.ts';
import { teaSet } from './tea.ts';
import type { Thing } from './types.ts';
import { soon } from './testing.ts';
import { FLOOR, HEIGHT, World } from './world.ts';

const block = (kind: string, x: number, more: Partial<Thing> = {}) => {
  const log: string[] = [];
  const grid = new Grid(6, 8).rect(0, 0, 6, 8, 'k');
  const thing: Thing = {
    kind, x, y: FLOOR, w: 6, vy: 0, held: false, layer: 2, anchor: 'left', lands: 'table',
    sprite: () => ({ grid, dx: 0, dy: -8 }),
    tap: () => void log.push('tap'),
    lifted: () => void log.push('lifted'),
    landed: () => void log.push('landed'),
    ...more,
  };
  return { thing, log };
};
const run = (w: World, ms: number) => {
  for (let t = 0; t < ms; t += 16) w.step(0.016);
};

test('a press that stays put is a tap, and one that moves picks the thing up', () => {
  const a = block('a', 20);
  const w = new World({ width: 200, things: [a.thing] });
  assert.ok(w.press(22, FLOOR - 4));
  w.move(23, FLOOR - 4);
  w.release();
  assert.deepEqual(a.log, ['tap']);
  w.press(22, FLOOR - 4);
  w.move(60, 40);
  assert.equal(w.holding, a.thing);
  w.release();
  run(w, 1000);
  assert.deepEqual(a.log, ['tap', 'lifted', 'landed']);
  assert.equal(a.thing.y, FLOOR);
  assert.equal(Math.round(a.thing.x), 58);
});

test('nothing leaves the table or goes through it', () => {
  const a = block('a', 20);
  const w = new World({ width: 200, things: [a.thing] });
  w.press(22, FLOOR - 4);
  for (const [x, y] of [[-500, -500], [900, 900], [900, -500]]) {
    w.move(x, y);
    assert.ok(a.thing.x >= 2 && a.thing.x + a.thing.w <= 198);
    assert.ok(a.thing.y - 8 >= 0 && a.thing.y <= FLOOR);
  }
});

test('tea things land on the tray, the rest on the table', () => {
  const cup = block('cup', 100, { lands: 'any' });
  const pot = block('pot', 130);
  const tray = { x: 40, grid: new Grid(50, 6).rect(0, 0, 50, 6, '5'), up: 6 };
  const w = new World({ width: 200, things: [cup.thing, pot.thing], tray });
  for (const { thing } of [cup, pot]) {
    w.press(thing.x + 2, FLOOR - 4);
    w.move(60, 30);
    w.release();
    run(w, 1000);
  }
  assert.equal(cup.thing.y, FLOOR - 6);
  assert.equal(pot.thing.y, FLOOR);
});

test('what is dropped on something is offered to it first', () => {
  const me = block('me', 100, { layer: 5 });
  let got: Thing | null = null;
  const cup = block('cup', 20, { dropped: (_w, on) => ((got = on), true) });
  const w = new World({ width: 200, things: [cup.thing, me.thing] });
  w.press(22, FLOOR - 4);
  w.move(104, FLOOR - 4);
  w.release();
  assert.equal(got, me.thing);
});

test('the nearest thing wins for a finger, and the front one when they overlap', () => {
  const a = block('a', 20);
  const b = block('b', 30);
  const c = block('c', 30, { layer: 5 });
  const w = new World({ width: 200, things: [a.thing, b.thing, c.thing] });
  assert.equal(w.at(27, FLOOR - 3, 6)!.thing, a.thing);
  assert.equal(w.at(32, FLOOR - 3)!.thing, c.thing);
  assert.equal(w.at(80, FLOOR - 3, 6), null);
});

test('a finger can grab a box around what is drawn, as far as a finger reaches, but never past the picture', () => {
  const a = block('a', 20);
  const edge = block('edge', 2);
  // Only the middle of this one is drawn
  const dot = block('dot', 60, { sprite: () => ({ grid: new Grid(10, 10).rect(4, 4, 2, 2, 'k'), dx: 0, dy: -10 }) });
  const w = new World({ width: 200, things: [a.thing, edge.thing, dot.thing] });
  assert.deepEqual(w.grips(6), [
    [14, FLOOR - 14, 18, HEIGHT - FLOOR + 14],
    [0, FLOOR - 14, 14, HEIGHT - FLOOR + 14],
    [58, FLOOR - 12, 14, 14],
  ]);
  assert.deepEqual(w.grips()[0], [20, FLOOR - 8, 6, 8]);
  // Not what is in the claw already, nor what is hidden
  w.press(22, FLOOR - 4);
  w.move(100, 40);
  edge.thing.hidden = true;
  assert.deepEqual(w.grips(6), [[58, FLOOR - 12, 14, 14]]);
});

test('on the phone table, wherever a finger picks something up, the page knows not to scroll there', () => {
  // The table at 390 px wide, as the page lays it out: the little tray, the plum, and me with the robot.
  const lay = () => {
    const set = teaSet(true, 12);
    const me = faith(113);
    const w = new World({ width: 195, things: [...set.things, plant('plum', 62), bot(145), me], tray: set.tray, seed: 5 });
    w.watched = true;
    return { w, me, cup: set.things.find((t) => t.kind === 'cup')!, pot: set.things.find((t) => t.kind === 'teapot')! };
  };
  const check = (w: World, when: string) => {
    const boxes = w.grips(FINGER);
    const inside = (x: number, y: number) => boxes.some(([l, t, bw, bh]) => x >= l && x < l + bw && y >= t && y < t + bh);
    let pressed = 0;
    for (let y = 0; y < HEIGHT; y++)
      for (let x = 0; x < w.width; x++) {
        if (!w.press(x + 0.5, y + 0.5, FINGER)) continue;
        w.release(false);
        pressed++;
        assert.ok(inside(x, y), `${when}: a press at ${x},${y} picks something up outside every box`);
      }
    assert.ok(pressed > 500, when);
  };
  const run = (w: World, ms: number) => {
    for (let t = 0; t < ms; t += 16) w.step(0.016);
  };
  // Standing still, and later, when the robot and I have moved about
  for (const ms of [0, 3000, 9000]) {
    const { w } = lay();
    run(w, ms);
    check(w, `after ${ms} ms`);
  }
  // The pot pouring, with its tea in the air
  {
    const { w, pot, cup } = lay();
    w.press(pot.x + 7, pot.y - 10, FINGER);
    w.move(cup.x - 4, cup.y - 30);
    run(w, 700);
    w.release();
    check(w, 'after pouring');
  }
  // A full cup in my hands
  {
    const { w, me, cup } = lay();
    for (let i = 0; i < 2; i++) w.act('teapot');
    run(w, 400);
    w.press(cup.x + 3, cup.y - 3, FINGER);
    w.move(me.x + 20, cup.y - 4);
    w.move(me.x + 20, FLOOR - 30);
    w.release();
    run(w, 300);
    assert.ok(w.holder(cup), 'I took the cup');
    check(w, 'with a cup in my hands');
  }
});

test('picking something up stops what it was doing', () => {
  const a = block('a', 20);
  const w = new World({ width: 200, things: [a.thing] });
  let ran = 0;
  w.script(a.thing, [[0, () => ran++], [100, () => ran++], [1000, () => ran++]]);
  run(w, 200);
  w.press(22, FLOOR - 4);
  w.move(60, 40);
  run(w, 2000);
  assert.equal(ran, 2);
});

test('a leaf falls, lies there, withers and is gone', () => {
  const w = new World({ width: 200, things: [] });
  const g = new Grid(200, HEIGHT);
  const left = () => (w.draw(g), new Set(g.px.filter(Boolean)).size);
  w.spawn({ kind: 'leaf', x: 50, y: 60, letters: 'xXUm' });
  run(w, 6000);
  assert.equal(left(), 1);
  const fresh = Math.max(...g.px);
  run(w, 7000);
  assert.equal(left(), 1);
  assert.notEqual(Math.max(...g.px), fresh);
  run(w, 9000);
  assert.equal(left(), 0);
});

test('the claw takes a teapot by the lid', () => {
  const pot = block('pot', 20, { grip: [3, 8] });
  const w = new World({ width: 200, things: [pot.thing] });
  w.press(24, FLOOR - 1);
  w.move(100, 50);
  assert.deepEqual([pot.thing.x, pot.thing.y], [97, 58]);
});

test('what you throw flies on and lands further along', () => {
  const a = block('a', 20);
  const w = new World({ width: 400, things: [a.thing] });
  w.press(22, FLOOR - 4);
  for (let x = 22; x <= 120; x += 4) {
    w.move(x, 40);
    w.step(0.016);
  }
  const let_go = a.thing.x;
  w.release();
  run(w, 1500);
  assert.ok(a.thing.x > let_go + 10, `${a.thing.x} from ${let_go}`);
  assert.equal(a.thing.y, FLOOR);
});

test('something held still long enough drops straight down', () => {
  const a = block('a', 20, { bounce: 0.3 });
  const w = new World({ width: 400, things: [a.thing] });
  w.press(22, FLOOR - 4);
  w.move(120, 40);
  run(w, 800);
  const x = a.thing.x;
  w.release();
  run(w, 1500);
  assert.ok(Math.abs(a.thing.x - x) < 1);
  assert.equal(a.log.filter((l) => l === 'landed').length, 1);
});

test('a leaf drifts to the side and back, and a needle drops almost straight', () => {
  const g = new Grid(200, HEIGHT);
  for (const [kind, least, most] of [['leaf', 3, 12], ['needle', 0, 1]] as const) {
    const w = new World({ width: 200, things: [] });
    w.spawn({ kind, x: 100, y: 45, letters: 'xXUm' });
    const xs: number[] = [];
    for (let t = 0; t < 3200; t += 16) {
      w.step(0.016);
      w.draw(g);
      const i = g.px.findIndex(Boolean);
      if (i >= 0) xs.push(i % 200);
    }
    const spread = Math.max(...xs) - Math.min(...xs);
    assert.ok(spread >= least && spread <= most, `${kind} spread ${spread}`);
  }
});

const drop = (w: World, thing: Thing, x: number, y = 40) => {
  w.press(thing.x + 2, thing.y - 4);
  w.move(x + 2, y);
  run(w, 600);
  w.release();
  run(w, 1600);
};

test('a thing let go on top of another flies back to where it was', () => {
  const a = block('a', 20);
  const b = block('b', 100, { w: 40, sprite: () => ({ grid: new Grid(40, 8).rect(0, 0, 40, 8, 'k'), dx: 0, dy: -8 }) });
  const w = new World({ width: 200, things: [a.thing, b.thing] });
  drop(w, a.thing, 117);
  assert.deepEqual([a.thing.x, a.thing.y], [20, FLOOR]);
  assert.deepEqual(a.log, ['lifted', 'landed']);
});

test('flying back from in front of something, it only goes up over it if that says how high', () => {
  for (const tall of [0, 40]) {
    const a = block('a', 20);
    const wide = { w: 40, sprite: () => ({ grid: new Grid(40, 8).rect(0, 0, 40, 8, 'k'), dx: 0, dy: -8 }) };
    const b = block('b', 100, tall ? { ...wide, tops: () => tall } : wide);
    const w = new World({ width: 200, things: [a.thing, b.thing] });
    w.press(a.thing.x + 2, a.thing.y - 4);
    w.move(119, FLOOR - 14);
    run(w, 600);
    const from = a.thing.y;
    w.release();
    let high = from;
    for (const more = soon(200); a.thing.y !== FLOOR || a.thing.x !== 20; more()) {
      w.step(0.01);
      high = Math.min(high, a.thing.y);
    }
    if (tall) assert.ok(from - high > 30, `up ${from - high}`);
    else assert.ok(from - high <= 14, `up ${from - high}`);
  }
});

test('a near miss slides over to the free spot next to it', () => {
  const a = block('a', 20);
  const b = block('b', 100);
  const w = new World({ width: 200, things: [a.thing, b.thing] });
  drop(w, a.thing, 103);
  assert.equal(a.thing.x, 113); // its width, and the gap everything keeps
  drop(w, a.thing, 97, FLOOR - 4);
  assert.equal(a.thing.x, 87);
});

test('nothing but tea things goes on the tray, and those keep clear of its edge and of each other', () => {
  const cup = block('cup', 20, { lands: 'any' });
  const other = block('cup', 70, { lands: 'any', y: FLOOR - 6 });
  const pot = block('pot', 150);
  const tray = { x: 60, grid: new Grid(60, 6).rect(0, 0, 60, 6, '5'), up: 6 };
  const w = new World({ width: 200, things: [cup.thing, other.thing, pot.thing], tray });
  drop(w, pot.thing, 88);
  assert.equal(pot.thing.x, 150);
  drop(w, cup.thing, 72);
  assert.deepEqual([cup.thing.x, cup.thing.y], [77, FLOOR - 6]);
  drop(w, cup.thing, 118);
  assert.equal(cup.thing.x, 114);
  assert.ok(w.tidy);
});

test('friends stand close, the rest keep their distance', () => {
  const a = block('a', 100, { friend: 'b' });
  const b = block('b', 20);
  const c = block('c', 60);
  const w = new World({ width: 200, things: [a.thing, b.thing, c.thing] });
  drop(w, b.thing, 107);
  assert.equal(b.thing.x, 107);
  drop(w, c.thing, 116);
  assert.equal(c.thing.x, 120);
});

test('whatever you do, nothing ends up overlapping', () => {
  for (let seed = 1; seed < 200; seed++) {
    const tray = { x: 50, grid: new Grid(50, 6).rect(0, 0, 50, 6, '5'), up: 6 };
    const things = [
      block('cup', 60, { lands: 'any', y: FLOOR - 6, bounce: 0.3 }), block('cup', 80, { lands: 'any', y: FLOOR - 6 }),
      block('a', 10), block('b', 120), block('c', 160),
    ].map((b) => b.thing);
    const w = new World({ width: 200, things, tray, seed });
    for (let i = 0; i < 25; i++) {
      const t = things[Math.floor(w.random() * things.length)];
      w.press(t.x + 2, t.y - 4);
      const to = w.random() * 200;
      for (let s = 1; s <= 6; s++) {
        w.move(t.x + (to - t.x) * (s / 6), 30 + w.random() * 60);
        w.step(0.016);
      }
      w.release();
      run(w, w.random() < 0.5 ? 1500 : 60);
    }
    run(w, 2000);
    assert.ok(w.tidy, `seed ${seed}: ${things.map((t) => Math.round(t.x))}`);
  }
});

test('a wider window keeps me on the right and the plants on the left', () => {
  const a = block('a', 20);
  const b = block('b', 150, { anchor: 'right' });
  const w = new World({ width: 200, things: [a.thing, b.thing] });
  w.resize(300);
  assert.deepEqual([a.thing.x, b.thing.x], [20, 250]);
  w.resize(60);
  assert.ok(b.thing.x + 6 <= 58 && b.thing.x >= 2);
});

/** Somebody who takes whatever is let go on them, and holds it over their head. Their sprite is them and what they hold. */
const taker = (x: number) => {
  const log: string[] = [];
  let load: Thing | null = null;
  const me: Thing = {
    kind: 'taker', x, y: FLOOR, w: 6, vy: 0, held: false, layer: 5, anchor: 'right', lands: 'table',
    sprite(w) {
      const grid = new Grid(6, 18).rect(0, 10, 6, 8, 'n');
      if (load) grid.stamp(load.sprite(w).grid, 0, 0);
      return { grid, dx: 0, dy: -18 };
    },
    tap: () => void log.push('tap'),
    part: (_, y) => (y < 8 ? load : null),
    wants: () => !load,
    take(w, what, home) {
      load = what;
      w.lend(what, me, home);
    },
    lost: (_, what) => void (log.push(`lost ${what.kind}`), (load = null)),
    eyed: (_, what) => void log.push(what ? `sees ${what.kind}` : 'nothing'),
    step: () => load && ([load.x, load.y] = [me.x, me.y - 10]),
  };
  return { me, log, has: () => load };
};
/** It goes to whoever wants it. */
const gift = (kind: string, x: number, more: Partial<Thing> = {}) => {
  const it = block(kind, x, {
    ...more,
    dropped(w, on, home) {
      if (!on?.wants?.(w, it.thing)) return;
      on.take!(w, it.thing, home);
      return true;
    },
  });
  return it;
};
const give = (w: World, thing: Thing, to: Thing) => {
  w.press(thing.x + 2, thing.y - 4);
  w.move(to.x + 2, FLOOR - 6);
  w.step(0.016);
  w.release();
};
const alone = (w: World, thing: Thing) => assert.deepEqual([w.holder(thing), !!thing.hidden, !!thing.busy], [null, false, false]);
const lentOut = () => {
  const [a, b, t] = [gift('a', 20), block('b', 150), taker(100)];
  const w = new World({ width: 200, things: [a.thing, b.thing, t.me] });
  give(w, a.thing, t.me);
  run(w, 300);
  return { w, a, b, ...t };
};

test('what somebody takes stays with them, and is out of the way', () => {
  const { w, a, b, me, log, has } = lentOut();
  assert.equal(has(), a.thing);
  assert.equal(w.holder(a.thing), me);
  assert.deepEqual(log, ['sees a', 'nothing']);
  run(w, 1000);
  assert.deepEqual([a.thing.x, a.thing.y, a.log.join()], [100, FLOOR - 10, 'lifted']);
  // It doesn't take up any room, and it is only there once
  assert.ok(w.tidy && w.fits(b.thing, 20));
  const g = new Grid(200, HEIGHT);
  w.draw(g);
  assert.equal(g.px.filter(Boolean).length, 3 * 48);
  w.act('a');
  assert.deepEqual(a.log, ['lifted']);
});

test('a press on it is for the thing, not for who holds it', () => {
  const { w, a, me, log, has } = lentOut();
  assert.equal(w.at(102, FLOOR - 14)!.thing, a.thing);
  assert.equal(w.at(102, FLOOR - 4)!.thing, me);
  w.press(102, FLOOR - 14);
  w.release();
  assert.deepEqual(a.log, ['lifted', 'tap']);
  assert.equal(w.holder(a.thing), me);
  // And you can take it back
  w.press(102, FLOOR - 14);
  w.move(60, 50);
  assert.equal(w.holding, a.thing);
  assert.equal(log.at(-1), 'lost a');
  assert.equal(has(), null);
  alone(w, a.thing);
  w.release();
  run(w, 1500);
  assert.equal(a.thing.y, FLOOR);
  assert.ok(w.tidy);
});

test('when they are picked up or the window changes size, it ends up on the table', () => {
  for (const what of ['lift', 'resize', 'drop', 'back'] as const)
    for (const calm of [false, true]) {
      const { w, a, me, log, has } = lentOut();
      w.calm = calm;
      if (what === 'lift') {
        w.press(102, FLOOR - 4);
        w.move(60, 40);
      } else if (what === 'resize') {
        w.resize(160);
        assert.equal(a.thing.y, FLOOR);
        assert.ok(w.tidy);
      } else if (what === 'drop') w.drop(a.thing);
      else {
        // They put it down themselves
        const { x } = a.thing;
        w.back(a.thing);
        me.lost!(w, a.thing);
        [a.thing.x, a.thing.y] = [w.nearest(a.thing, x, 60)!, FLOOR];
      }
      alone(w, a.thing);
      assert.equal(has(), null);
      assert.equal(log.filter((l) => l === 'lost a').length, 1);
      w.release();
      run(w, 2000);
      assert.equal(a.thing.y, FLOOR);
      assert.ok(w.tidy, what);
    }
});

test('with no room next to them it goes back to where it was picked up', () => {
  const [a, t] = [gift('a', 20), taker(100)];
  const around = [78, 91, 109, 122].map((x) => block('b', x, { friend: 'taker' }).thing);
  const w = new World({ width: 200, things: [a.thing, ...around, t.me] });
  give(w, a.thing, t.me);
  run(w, 200);
  w.drop(a.thing);
  run(w, 1500);
  alone(w, a.thing);
  assert.deepEqual([a.thing.x, a.thing.y], [20, FLOOR]);
});

test('there is always a place left for what somebody holds', () => {
  // b is narrower, so a doesn't fit where b was, and everything else is full
  const [a, b, t] = [gift('a', 8), block('b', 36, { solid: [1, 5] }), taker(61)];
  const w = new World({ width: 75, things: [a.thing, b.thing, block('c', 24).thing, block('d', 48).thing, t.me] });
  assert.ok(w.tidy);
  give(w, a.thing, t.me);
  run(w, 300);
  w.press(38, FLOOR - 4);
  w.move(10, FLOOR - 10);
  w.release();
  run(w, 1500);
  assert.deepEqual([b.thing.x, b.thing.y], [36, FLOOR]);
  w.drop(a.thing);
  run(w, 1500);
  assert.deepEqual([a.thing.x, a.thing.y], [8, FLOOR]);
  assert.ok(w.tidy);
});

test('what falls out of their hands leaves them a place to come back to', () => {
  const [a, t] = [gift('a', 4), taker(30)];
  t.me.w = 14;
  const w = new World({ width: 66, things: [a.thing, block('c', 17).thing, block('d', 51).thing, t.me] });
  assert.ok(w.tidy);
  give(w, a.thing, t.me);
  run(w, 300);
  w.press(32, FLOOR - 4);
  w.move(22, 30);
  run(w, 800);
  assert.deepEqual([a.thing.x, a.thing.y], [4, FLOOR]);
  w.release();
  run(w, 1500);
  assert.equal(t.me.x, 30);
  assert.ok(w.tidy);
});

test('when its place on the tray is taken, it flies to the table and comes down on it', () => {
  const [a, b, t] = [gift('a', 41, { lands: 'any' }), block('b', 150, { lands: 'any' }), taker(100)];
  const around = [78, 91, 109, 122].map((x) => block('c', x, { friend: 'taker' }).thing);
  const tray = { x: 40, grid: new Grid(13, 6).rect(0, 0, 13, 6, '5'), up: 6 };
  const w = new World({ width: 200, things: [a.thing, block('d', 47, { lands: 'any' }).thing, b.thing, ...around, t.me], tray });
  give(w, a.thing, t.me);
  run(w, 300);
  w.press(152, FLOOR - 4);
  w.move(43, FLOOR - 20);
  w.release();
  run(w, 1000);
  assert.equal(b.thing.y, FLOOR - 6);
  w.drop(a.thing);
  let { y } = a.thing;
  for (let i = 0; i < 100; i++) {
    w.step(0.016);
    assert.ok(Math.abs(a.thing.y - y) < 5, `${y} to ${a.thing.y}`);
    y = a.thing.y;
  }
  assert.deepEqual([a.thing.y, a.log.at(-1)], [FLOOR, 'landed']);
  assert.ok(w.tidy);
});

test('they can hand it on', () => {
  const { w, a, b, has } = lentOut();
  w.lend(a.thing, b.thing, [20, FLOOR]);
  assert.equal(w.holder(a.thing), b.thing);
  // Now it falls when the other one goes
  w.press(152, FLOOR - 4);
  w.move(170, 40);
  alone(w, a.thing);
  assert.ok(has());
});

test('you only see what hangs over you, and only once', () => {
  const [a, t, b] = [gift('a', 20), taker(100), taker(140)];
  const w = new World({ width: 200, things: [a.thing, t.me, b.me] });
  w.press(22, FLOOR - 4);
  for (const x of [60, 100, 102, 140, 170]) {
    w.move(x + 2, FLOOR - 5);
    run(w, 100);
  }
  assert.deepEqual(t.log, ['sees a', 'nothing']);
  assert.deepEqual(b.log, ['sees a', 'nothing']);
  w.move(102, FLOOR - 5);
  run(w, 50);
  w.release();
  assert.deepEqual(t.log.slice(2), ['sees a', 'nothing']);
});

test('everybody hears the news but the one it is about', () => {
  const heard: string[] = [];
  const ear = (kind: string, answer?: boolean) =>
    block(kind, 0, { saw: (_, from, did, at) => (heard.push(`${kind}: ${from.kind} ${did} ${at ?? ''}`), answer) }).thing;
  const [a, b, c] = [ear('a', true), ear('b', true), ear('c')];
  const w = new World({ width: 200, things: [a, b, c] });
  assert.equal(w.tell(a, 'shook', [3, 4]), true);
  assert.equal(new World({ width: 200, things: [a, c] }).tell(a, 'put'), false);
  assert.deepEqual(heard, ['b: a shook 3,4', 'c: a shook 3,4', 'c: a put ']);
});

test('free is free: nothing there, nothing on its way there, no tray and not past the end', () => {
  const [a, b] = [block('a', 40), block('b', 120)];
  const tray = { x: 60, grid: new Grid(30, 6).rect(0, 0, 30, 6, '5'), up: 6 };
  const w = new World({ width: 200, things: [a.thing, b.thing], tray });
  assert.deepEqual([[10, 40], [46, 60], [90, 120], [126, 190]].map(([from, to]) => w.free(from, to)), [true, true, true, true]);
  assert.deepEqual([[10, 41], [45, 60], [50, 61], [89, 95], [100, 130]].map(([from, to]) => w.free(from, to)), [false, false, false, false, false]);
  assert.ok(w.free(10, 60, a.thing));
  w.press(122, FLOOR - 4);
  w.move(162, 40);
  assert.ok(w.free(91, 198) && !w.free(91, 199) && !w.free(1, 20));
  run(w, 300);
  w.release();
  w.step(0.016);
  assert.ok(b.thing.y < FLOOR && !w.free(150, 170));
});

test('whatever you do with them and what they hold, nothing gets lost', () => {
  for (let seed = 1; seed <= 300; seed++) {
    const [t, s] = [taker(90), taker(140)];
    const things = [gift('a', 10), gift('b', 30), gift('c', 60)].map((g) => g.thing);
    const all = [...things, t.me, s.me];
    const w = new World({ width: 200, things: [...all], seed, calm: seed % 5 === 0 });
    const pick = (n: number) => Math.floor(w.random() * n);
    // When the new size has no room for how things stand, the page puts everything back at the start
    let room = true;
    const resize = () => (w.resize(170 + pick(60)), (room = w.tidy));
    for (let i = 0; i < 25 && room; i++) {
      const it = all[pick(5)];
      const way = pick(8);
      if (way === 0) resize();
      else if (way === 1) w.drop(it);
      else if (w.press(it.x + 2, it.y - 4)) {
        const onto = all[pick(5)];
        for (let k = 1; k <= 5; k++) {
          const x = pick(2) ? onto.x + 2 : pick(200);
          w.move(k < 5 ? pick(200) : x, k < 5 ? pick(90) : onto.y - 4);
          w.step(0.016);
        }
        w.release();
        if (way === 2) resize();
      }
      run(w, pick(2) ? 1500 : pick(300));
      for (const thing of things) {
        const holder = w.holder(thing);
        assert.equal(!!thing.hidden, !!holder, `seed ${seed}`);
        assert.equal(!!thing.busy, !!holder);
        assert.equal([t, s].filter((o) => o.has() === thing).length, holder ? 1 : 0);
      }
    }
    for (const thing of things) w.drop(thing);
    run(w, 2500);
    for (const thing of all) {
      alone(w, thing);
      assert.equal(thing.y, FLOOR);
    }
    assert.ok(!room || w.tidy, `seed ${seed}: ${all.map((t) => `${t.kind} ${t.x}`)}`);
  }
});
