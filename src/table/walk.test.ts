import assert from 'node:assert/strict';
import { test } from 'node:test';
import { me, ME } from '../pixel/friends.ts';
import type { Grid } from '../pixel/grid.ts';
import { index } from '../pixel/palette.ts';
import { arms, bob, feet, sideA, STEPS, turnedB, type Dir, type Step } from '../pixel/side.ts';
import { soon } from './testing.ts';
import { route, STEP, Walk } from './walk.ts';

const SIDES = [-1, 1] as const;
/** Every frame of a walk: the drawing, where I am, how many ms it stays and my face. */
const film = (dir: Dir, steps: number, hurry = false, dt = 0.001) => {
  const walk = new Walk(dir, steps, hurry);
  const frames: { frame: number; x: number; ms: number; face: ReturnType<Walk['face']> }[] = [];
  let x = 0;
  for (const more = soon(); !walk.done; more()) {
    const before = walk.frame;
    x += walk.advance(dt);
    const { frame } = walk;
    if (frame === null) break;
    if (frame !== before) frames.push({ frame, x, ms: 0, face: walk.face() });
    frames[frames.length - 1].ms += dt * 1000;
  }
  return { frames, x, walk };
};
/** The columns of the table my shoes are on. */
const soles = (dir: Dir, frame: Step, x: number) => {
  const g = sideA(dir, frame);
  return new Set([...Array(g.w).keys()].filter((i) => g.get(i, g.h - 1)).map((i) => i + x));
};

test('the shoe I stand on stays where it is, in both directions', () => {
  for (const dir of SIDES) {
    const { frames, x } = film(dir, 6);
    const ground = [soles(dir, null, 0), ...frames.map((f) => soles(dir, f.frame, f.x)), soles(dir, null, x)];
    // From when my heel comes down to when only my toes are left, the middle of it is always on these columns
    for (let i = 2; i + 4 < ground.length; i += 4) {
      const stays = [...ground[i]].filter((at) => ground.slice(i, i + 5).every((on) => on.has(at)));
      assert.ok(stays.length >= 3, `${dir} step ${i}: ${stays}`);
      assert.ok(Math.max(...stays) - Math.min(...stays) === stays.length - 1);
    }
    // And I set off and stop on it
    for (const i of [0, ground.length - 2]) assert.ok([...ground[i]].filter((at) => ground[i + 1].has(at)).length >= 5);
  }
});

test('every step is as long as the last one, and I only stop after a whole one', () => {
  assert.equal(STEP, 10);
  for (const dir of SIDES)
    for (const dt of [0.001, 1 / 60, 0.05, 0.4]) {
      for (let steps = 1; steps < 7; steps++) assert.equal(film(dir, steps, false, dt).x, dir * steps * STEP);
      const walk = new Walk(dir, 9);
      let x = walk.advance(0);
      assert.equal(x, 0);
      for (let t = 0; t < 1000; t += dt * 1000) x += walk.advance(dt);
      assert.equal(Math.abs(x + walk.ahead) % STEP, 0);
      const stop = x + walk.ahead;
      walk.stop();
      for (const more = soon(); !walk.done; more()) x += walk.advance(dt);
      assert.equal(x, stop);
    }
  const { frames } = film(1, 4);
  assert.deepEqual(frames.map((f) => f.frame), [3, 4, 5, 6, 7, 0, 1, 2, 3, 4, 5, 6, 7, 0, 1, 2]);
});

test('in a hurry I take the same steps, only quicker', () => {
  const [slow, fast] = [film(1, 5), film(1, 5, true)];
  assert.deepEqual(fast.frames.map((f) => [f.frame, f.x]), slow.frames.map((f) => [f.frame, f.x]));
  fast.frames.slice(1).forEach((f, i) => assert.ok(Math.abs(f.ms - slow.frames[i + 1].ms * 0.7) < 2));
});

test('on a long walk I get happy once, with my mouth closed', () => {
  const happy = ({ frames }: ReturnType<typeof film>) => frames.filter((f) => f.face.eyes === 'happy');
  for (const steps of [1, 4, 7]) assert.equal(happy(film(1, steps)).length, 0);
  assert.equal(happy(film(1, 20, true)).length, 0);
  for (const steps of [8, 9, 30]) {
    const walk = film(1, steps);
    const { frames } = walk;
    const some = happy(walk);
    assert.equal(some.length, 16);
    const from = frames.indexOf(some[0]);
    assert.deepEqual(frames.slice(from, from + 16), some);
    assert.equal(Number(some[0].frame) % 4, 0, 'it starts when my heel comes down');
    assert.ok(some.every((f) => f.face.blush) && from > 4 && from + 16 < frames.length - 4);
    const ms = some.reduce((sum, f) => sum + f.ms, 0);
    assert.ok(ms > 1400 && ms < 1600);
    assert.ok(frames.every((f) => f.face.mouth === undefined));
  }
  const mouths = film(1, 5, true).frames.map((f) => f.face.mouth);
  assert.deepEqual([...new Set(mouths)], ['oh', 'pout']);
});

test('the way somewhere is in whole steps, and not even one step is no way at all', () => {
  for (const dir of SIDES)
    for (let far = 0; far <= 140; far++) assert.deepEqual(route(100, 100 + dir * far), far < STEP ? null : { dir, steps: Math.floor(far / STEP) });
});

test('I stop on my last whole step, every stop is a whole number of steps out, and a shoe that is down never slides', () => {
  for (const dir of SIDES)
    for (let steps = 1; steps <= 14; steps++)
      for (const hurry of [false, true])
        for (const dt of [0.001, 1 / 60, 1 / 20]) {
          const walk = new Walk(dir, steps, hurry);
          assert.deepEqual(walk.stops, Array.from({ length: steps }, (_, i) => dir * (i + 1) * STEP));
          let x = 0;
          let last: { step: Step; x: number } = { step: null, x: 0 };
          for (const more = soon(); !walk.done; more()) {
            x += walk.advance(dt);
            const step = walk.frame ?? walk.stand;
            const [was, now] = [feet(last.step), feet(step)];
            // Never both feet off the table, and a shoe down in both pictures is on the same column
            assert.ok(!now.near.up || !now.far.up);
            for (const s of ['near', 'far'] as const)
              if (!was[s].up && !now[s].up) assert.equal(x + now[s].at * dir, last.x + was[s].at * dir, `${dir} ${steps} ${dt}`);
            last = { step, x };
          }
          assert.equal(x, dir * steps * STEP);
        }
});

test('after a whole step I stand the way my feet came down', () => {
  for (const dir of SIDES)
    for (const steps of [1, 2, 3, 4]) {
      const { frames, walk } = film(dir, steps);
      const last = frames.at(-1)!.frame as number;
      // The shoe I stood on last is where it was
      const stood = feet(last).near.up ? 'far' : 'near';
      assert.equal(feet(walk.stand)[stood].at, feet(last)[stood].at);
      assert.deepEqual(walk.stand, steps % 2 ? { near: 2, far: 0 } : { near: 0, far: 2 });
    }
});

test('from the side my arms are as long as when they hang, and my head is as big', () => {
  /** From the shoulder to the tip of the hand. */
  const reach = ({ px, w }: Grid) => {
    const on = [...px.keys()].filter((i) => px[i]).map((i) => [i % w, Math.floor(i / w)]);
    const [x, y] = on[1];
    return 1 + Math.max(...on.map(([i, j]) => Math.hypot(i - x, j - y)));
  };
  const hair = (g: Grid) => [...g.px.subarray(0, 10 * ME.w)].map(Boolean);
  for (const dir of SIDES)
    for (let step = 0; step < STEPS; step++) {
      for (const arm of arms(dir, step)) assert.ok(!arm || reach(arm) <= 13.1, `${dir} ${step}: ${arm && reach(arm)}`);
      if (!bob(step)) assert.deepEqual(hair(sideA(dir, step)), hair(me()));
    }
});

test('the light comes from the left, whichever way I walk', () => {
  for (const dir of SIDES)
    for (const g of [turnedB(dir), sideA(dir), ...Array.from({ length: STEPS }, (_, step) => sideA(dir, step))]) {
      // The glint in my eye, and the light edge of my jeans
      for (let i = 15 * g.w; i < 20 * g.w; i++) if (g.px[i] === index.W) assert.ok(g.px[i + 1] === index.n && g.px[i - 1] !== index.n);
      const jeans = g.px.subarray(42 * g.w, 43 * g.w);
      assert.ok(jeans.indexOf(index.C) < jeans.lastIndexOf(index.c));
    }
});
