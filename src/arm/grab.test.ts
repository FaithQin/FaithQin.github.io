// Grabbing has to look and feel like a real claw: the fingers catch what they close around and
// nothing else, the hand stays put while they close, and nothing moves a toy that nothing touches.
// Each test plays a few machines, alone and with a full pile, the way the page plays them.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Body, Distance, DistanceInput, DistanceOutput, SimplexCache, type Vec2Value } from 'planck';
import { CABINET, type Shell } from './cabinet.ts';
import { BIN, VIEW } from './claw.ts';
import { PadClaw as Claw } from './pad.ts';
import { HANDHELD, ways } from './handheld.ts';
import { PRIZES } from './prizes.ts';
import { TOYS } from './toys.ts';

const FRAME = 1 / 60;
const STEER = 110; // art pixels a second, as on the page
const WAYS = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] } as const;
const M = 1 / 20; // one metre of the physics engine, in mm
type Point = [number, number];
type Parts = { palm: Body; jaw: Body; toys: { kind: number; body: Body }[] };

/** A point of the picture, from millimetres. */
const pic = (x: number, z: number): Point => [VIEW.x + x * VIEW.scale, VIEW.y - z * VIEW.scale];
/** High over the far wall, with the chute under it. */
const CHUTE = pic(BIN.right + 10, 100);
/** Different piles: every toy, and the bin after some of them were won. */
const PILES: (number[] | undefined)[] = [
  undefined,
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
  [0, 2, 4, 6, 8, 10, 1, 3, 5, 7],
  [0, 1, 2, 3, 4, 5, 7, 8, 9, 10, 11],
  [1, 3, 5, 7, 9, 11, 0, 2],
];

/** The same toys fall back in the same places every run. */
function seed(n: number) {
  let a = n * 7919 + 1;
  Math.random = () => {
    a = (a * 1103515245 + 12345) % 2147483648;
    return a / 2147483648;
  };
}

const run = (claw: Claw, seconds: number, each?: () => void) => {
  for (let t = 0; t < seconds - 1e-9; t += FRAME) {
    claw.step(FRAME);
    each?.();
  }
};
/** Play on until done, for at most this long. Whether it got done. */
const until = (claw: Claw, done: () => boolean, seconds: number, each?: () => void) => {
  for (let t = 0; t < seconds; t += FRAME) {
    if (done()) return true;
    claw.step(FRAME);
    each?.();
  }
  return done();
};
/** The fingers have closed: on a toy, or on nothing. */
const decided = (claw: Claw) => claw.holding || claw.message === 'Just air';

/** A machine with these toys in it, or all of them, awake and ready. */
function machine(kinds?: number[], shell: Shell = HANDHELD, n = 1) {
  seed(n);
  const claw = new Claw(kinds, [], shell);
  claw.wake();
  until(claw, () => claw.phase === 'live', 5);
  run(claw, 0.5);
  return claw;
}

/** The palm with its fixed finger, the jaw, and the toys in the bin, as bodies of the physics. */
function parts(claw: Claw): Parts {
  const mine = new Set(claw.toys.map(({ body }) => body));
  const toys = claw.toys.filter(({ body }) => body.isActive() && !sensor(body)).map(({ kind, body }) => ({ kind, body }));
  const hand: Body[] = [];
  for (let b = claw.world.getBodyList(); b; b = b.getNext()) if (!b.isStatic() && !mine.has(b)) hand.push(b);
  // The arm drives the palm. The jaw only hangs on its hinge.
  const driven = (b: Body) => {
    for (let e = b.getJointList(); e; e = e.next) if (e.other?.isStatic()) return true;
    return false;
  };
  const count = (b: Body) => {
    let n = 0;
    for (let f = b.getFixtureList(); f; f = f.getNext()) n++;
    return n;
  };
  assert.equal(hand.length, 2, 'the hand is two bodies');
  const palm = hand.find(driven) ?? [...hand].sort((a, b) => count(b) - count(a))[0];
  const jaw = hand.find((b) => b !== palm)!;
  return { palm, jaw, toys };
}

function sensor(b: Body) {
  for (let f = b.getFixtureList(); f; f = f.getNext()) if (f.isSensor()) return true;
  return false;
}

const input = new DistanceInput();
const output = new DistanceOutput();
const cache = new SimplexCache();
/** How far apart two bodies are, in mm. */
function gap(a: Body, b: Body) {
  let best = Infinity;
  for (let f = a.getFixtureList(); f; f = f.getNext())
    for (let g = b.getFixtureList(); g; g = g.getNext()) {
      input.proxyA.set(f.getShape(), 0);
      input.proxyB.set(g.getShape(), 0);
      input.transformA.set(a.getTransform());
      input.transformB.set(b.getTransform());
      input.useRadii = true;
      cache.count = 0;
      Distance(output, cache, input);
      best = Math.min(best, output.distance / M);
    }
  return best;
}
/** In contact, or as good as: less than a millimetre apart. */
function touching(a: Body, b: Body) {
  for (let e = a.getContactList(); e; e = e.next) if (e.other === b && e.contact.isTouching()) return true;
  return gap(a, b) < 1;
}
/** Lying on the floor, a slope or a wall. */
function grounded(b: Body) {
  for (let e = b.getContactList(); e; e = e.next) if (e.other?.isStatic() && e.contact.isTouching()) return true;
  return false;
}
const where = (b: Body): Point => {
  const p = b.getPosition();
  return pic(p.x / M, p.y / M);
};
/** How wide a toy is in the bin, in art pixels. */
const width = (kind: number) => {
  const xs = TOYS[PRIZES[kind].toy].solid.flat().map(([u]) => u * 0.75);
  return Math.max(...xs) - Math.min(...xs);
};

/** Hold the pad toward a point of the picture until the fingertips get there. Whether they did. */
function steer(claw: Claw, [x, y]: Point, close = 2, seconds = 6, each?: () => void) {
  for (let t = 0; t < seconds; t += FRAME) {
    const [tx, ty] = claw.tip;
    if (Math.hypot(x - tx, y - ty) < close) return true;
    for (const way of ways((x - tx) * 20, (y - ty) * 20)) claw.nudge(WAYS[way][0] * STEER * FRAME, WAYS[way][1] * STEER * FRAME);
    claw.step(FRAME);
    each?.();
  }
  return false;
}

/** Hold the pad down until the hand stops on something, and then a moment longer, as a thumb does. */
function lower(claw: Claw, longer = 0, each?: () => void) {
  let last = claw.tip;
  let still = 0;
  for (let t = 0; t < 6 && still < 0.15; t += FRAME) {
    claw.nudge(0, STEER * FRAME);
    claw.step(FRAME);
    each?.();
    const [x, y] = claw.tip;
    still = Math.hypot(x - last[0], y - last[1]) < 0.05 ? still + FRAME : 0;
    last = [x, y];
  }
  for (let t = 0; t < longer; t += FRAME) {
    claw.nudge(0, STEER * FRAME);
    claw.step(FRAME);
    each?.();
  }
}

/** Steer over the toy, with the fingertips off pixels to its right. */
function above(claw: Claw, body: Body, off: number, each?: () => void) {
  const [x, y] = where(body);
  steer(claw, [x + off, Math.min(y - 45, 175)], 2, 6, each);
  run(claw, 0.2, each);
}

/** The same, then down on the pad until the hand stops. */
function over(claw: Claw, body: Body, off: number, longer = 0.1, each?: () => void) {
  above(claw, body, off, each);
  lower(claw, longer, each);
}

/** The mouse moves to a point of the picture, and the hand follows it there. */
function hover(claw: Claw, [x, y]: Point) {
  const [fx, fy] = claw.tip;
  for (let f = 1; f <= 24; f++) {
    claw.point(fx + ((x - fx) * f) / 24, fy + ((y - fy) * f) / 24);
    claw.step(FRAME);
  }
  run(claw, 0.8);
}

/** A click with the mouse, as the page sends it: down, a tenth of a second, up without moving. */
function click(claw: Claw, [x, y]: Point) {
  const again = claw.closed;
  claw.point(x, y);
  claw.press(x, y);
  run(claw, 0.1);
  claw.release(!again);
}

/** The highest toy in the bin. */
const highest = (p: Parts) => [...p.toys].sort((a, b) => b.body.getPosition().y - a.body.getPosition().y)[0];

/** A lone toy, carried to the middle of the floor and put down there, so the hand can reach all round it. */
function middle(kind: number) {
  const claw = machine([kind]);
  const { toys } = parts(claw);
  over(claw, toys[0].body, -4);
  claw.grip(true);
  until(claw, () => decided(claw), 2);
  assert.ok(claw.holding, `${PRIZES[kind].toy}: picked up to move it`);
  steer(claw, [claw.tip[0], 170], 4);
  steer(claw, pic(300, 40), 3);
  lower(claw);
  claw.grip(false);
  steer(claw, [claw.tip[0], 150], 4);
  run(claw, 1.5);
  return claw;
}

/**
 * Watches for pushes without contact while the claw plays: a force put on a toy that the hand is
 * not touching, or a toy touching nothing at all that does anything but fall. Also notes every toy
 * the hand touches, at every step of the physics.
 */
function watch(claw: Claw) {
  const { palm, jaw } = parts(claw);
  const toys = new Set(claw.toys.map(({ body }) => body));
  const seen = { pushes: 0, flights: 0, touched: new Set<Body>() };
  const near = (b: Body) => touching(b, palm) || touching(b, jaw);
  const check = (b: Body, f: Vec2Value) => {
    if (toys.has(b) && (f.x !== 0 || f.y !== 0) && !near(b)) seen.pushes++;
  };
  const proto = Body.prototype;
  const { applyForce, applyForceToCenter, applyLinearImpulse } = proto;
  proto.applyForce = function (this: Body, f: Vec2Value, point: Vec2Value, wake?: boolean) {
    check(this, f);
    applyForce.call(this, f, point, wake);
  };
  proto.applyForceToCenter = function (this: Body, f: Vec2Value, wake?: boolean) {
    check(this, f);
    applyForceToCenter.call(this, f, wake);
  };
  proto.applyLinearImpulse = function (this: Body, f: Vec2Value, point: Vec2Value, wake?: boolean) {
    check(this, f);
    applyLinearImpulse.call(this, f, point, wake);
  };
  // A toy in the air with nothing touching it only falls: its speed changes by gravity and nothing else.
  const { world } = claw;
  const step = world.step;
  world.step = (dt: number, velocity?: number, position?: number) => {
    const before = [...toys].filter((b) => b.isActive() && b.isAwake() && !sensor(b)).map((b) => ({ b, v: { ...b.getLinearVelocity() } }));
    step.call(world, dt, velocity, position);
    for (const b of toys)
      for (let e = b.getContactList(); e; e = e.next) if ((e.other === palm || e.other === jaw) && e.contact.isTouching()) seen.touched.add(b);
    const g = world.getGravity();
    for (const { b, v } of before) {
      if (!b.isAwake() || b.getJointList() || sensor(b)) continue;
      let free = true;
      for (let e = b.getContactList(); e && free; e = e.next) if (e.contact.isTouching()) free = false;
      if (!free) continue;
      const now = b.getLinearVelocity();
      // Leave out the fastest, which the claw slows down.
      if (Math.hypot(v.x, v.y) / M > 800 || Math.abs(v.x) / M > 110 || v.y / M > 340) continue;
      const damp = 1 + dt * b.getLinearDamping();
      const x = v.x / damp;
      const y = (v.y + dt * b.getGravityScale() * g.y) / damp;
      if (Math.hypot(now.x - x, now.y - y) / M > 1) seen.flights++;
    }
  };
  return {
    seen,
    stop() {
      Object.assign(proto, { applyForce, applyForceToCenter, applyLinearImpulse });
      world.step = step;
    },
  };
}

/** Close the fingers with the button and wait until they have. How far the hand rose meanwhile, in px. */
function grab(claw: Claw, seconds = 2, each?: () => void) {
  const y = claw.tip[1];
  let rise = 0;
  claw.grip(true);
  until(claw, () => decided(claw), seconds, () => {
    rise = Math.max(rise, y - claw.tip[1]);
    each?.();
  });
  return rise;
}

/**
 * Lift what the hand holds straight up and carry it over the chute, checking the toy all the way.
 * How many frames it touched only one finger, and how many neither.
 */
function carry(claw: Claw, p: Parts) {
  const held = p.toys.find(({ kind }) => kind === claw.last)!.body;
  const seen = { one: 0, none: 0, frames: 0 };
  const check = () => {
    if (!claw.holding) return;
    seen.frames++;
    const a = touching(held, p.palm);
    const b = touching(held, p.jaw);
    if (!a && !b) seen.none++;
    else if (!a || !b) seen.one++;
  };
  check();
  steer(claw, [claw.tip[0], claw.tip[1] - 60], 4, 3, check);
  steer(claw, CHUTE, 6, 6, check);
  return seen;
}

test('lined up over a toy, the fingers close around it and catch it: alone, and on top of a pile', () => {
  const missed: string[] = [];
  for (let kind = 0; kind < PRIZES.length; kind++) {
    const claw = machine([kind]);
    over(claw, parts(claw).toys[0].body, kind % 2 ? -4 : -8);
    grab(claw);
    if (!claw.holding || claw.last !== kind) missed.push(`${PRIZES[kind].toy} alone: ${claw.message}`);
  }
  assert.deepEqual(missed, []);
  // In a full pile it takes a few goes, but the toy on top is there for the taking.
  let tries = 0;
  let got = 0;
  for (const off of [-6, -3, 0])
    for (const [i, pile] of PILES.entries()) {
      const claw = machine(pile, HANDHELD, i);
      over(claw, highest(parts(claw)).body, off);
      grab(claw);
      tries++;
      if (claw.holding) got++;
    }
  assert.ok(got >= tries / 3, `the top of the pile: ${got} of ${tries} caught`);
});

test('a near miss closes on air: the toy is not caught, not lifted, and never pulled in without a touch', () => {
  const wrong: string[] = [];
  for (let kind = 0; kind < PRIZES.length; kind++)
    for (const side of ['fixed', 'jaw'] as const) {
      // The fixed finger comes down on it, or the open jaw just past it. On the pad, or with the mouse.
      if (side === 'jaw' && kind % 2) continue;
      const mouse = kind % 3 === 0;
      const claw = side === 'fixed' ? machine([kind], mouse ? CABINET : HANDHELD) : middle(kind);
      const p = parts(claw);
      const toy = p.toys[0].body;
      const off = side === 'fixed' ? width(kind) / 2 + 18 : -(width(kind) / 2 + 32);
      const name = `${PRIZES[kind].toy}, ${side} side${mouse ? ', mouse' : ''}`;
      const watching = watch(claw);
      try {
        const start = where(toy);
        let touched = false;
        let held = false;
        let early = 0;
        const look = () => {
          held ||= claw.holding;
          touched ||= watching.seen.touched.has(toy) || touching(toy, p.palm) || touching(toy, p.jaw);
          if (touched) return;
          // Until the hand touches it, it does not move toward the fingers, or up.
          const [x, y] = where(toy);
          const [tx, ty] = claw.tip;
          early = Math.max(early, start[1] - y, Math.hypot(start[0] - tx, start[1] - ty) - Math.hypot(x - tx, y - ty));
        };
        if (mouse) {
          // Straight down onto it from above, as fast as the hand goes, and grab where it stops.
          const [x, y] = where(toy);
          hover(claw, [x + off, y - 45]);
          claw.point(x + off, y + 4);
          until(claw, () => Math.abs(claw.tip[1] - y - 4) < 1, 1.5, look);
          run(claw, 0.3, look);
        } else over(claw, toy, off, 0.1, look);
        grab(claw, 2, look);
        if (claw.message !== 'Just air') wrong.push(`${name}: ${claw.holding ? 'caught it' : `said "${claw.message}"`}`);
        if (!claw.holding) claw.grip(false);
        steer(claw, [claw.tip[0], claw.tip[1] - 50], 4, 3, look);
        run(claw, 0.5, look);
        if (held) wrong.push(`${name}: held it`);
        if (early > 2) wrong.push(`${name}: it moved ${early.toFixed(1)} px toward the fingers or up before anything touched it`);
        // Pushed up the slope is fine. Off the floor is not.
        const up = start[1] - where(toy)[1];
        if (up > 2 && !grounded(toy)) wrong.push(`${name}: it came up ${up.toFixed(1)} px with the hand`);
        const { pushes, flights } = watching.seen;
        if (pushes || flights) wrong.push(`${name}: pushed without a touch (${pushes} forces, ${flights} steps in the air)`);
      } finally {
        watching.stop();
      }
    }
  assert.deepEqual(wrong, []);
});

test('a caught toy is pressed between both fingers the whole time it is carried', () => {
  const loose: string[] = [];
  let carried = 0;
  const check = (claw: Claw, p: Parts, name: string) => {
    if (!claw.holding) return;
    carried++;
    const kind = PRIZES[claw.last!].toy;
    const { one, none, frames } = carry(claw, p);
    if (none) loose.push(`${name}: the ${kind} touched neither finger for ${none} of ${frames} frames`);
    if (one > 2) loose.push(`${name}: the ${kind} touched only one finger for ${one} of ${frames} frames`);
  };
  for (const kind of [0, 3, 6, 9]) {
    const claw = machine([kind]);
    const p = parts(claw);
    over(claw, p.toys[0].body, -6);
    grab(claw);
    check(claw, p, `${PRIZES[kind].toy} alone`);
  }
  // Pad grabs all over the piles, wherever the hand comes to rest.
  for (const [i, pile] of PILES.slice(0, 4).entries())
    for (const x of [228, 254, 280]) {
      const claw = machine(pile, HANDHELD, i);
      const p = parts(claw);
      steer(claw, [x, 160]);
      lower(claw, 0.1);
      grab(claw);
      check(claw, p, `pile ${i}, pad at ${x}`);
    }
  // And clicks on the toys near the top.
  for (const [i, pile] of PILES.slice(0, 3).entries())
    for (const n of [0, 1]) {
      const claw = machine(pile, CABINET, i);
      const p = parts(claw);
      const { kind, body } = [...p.toys].sort((a, b) => b.body.getPosition().y - a.body.getPosition().y)[n];
      click(claw, where(body));
      until(claw, () => decided(claw), 4);
      check(claw, p, `pile ${i}, click on the ${PRIZES[kind].toy}`);
    }
  assert.deepEqual(loose, []);
  assert.ok(carried >= 10, `only ${carried} catches to check`);
});

test('closing the fingers never lifts the hand, and nothing goes down the chute that the hand did not hold', () => {
  const wrong: string[] = [];
  for (const [i, pile] of PILES.slice(0, 4).entries())
    for (const x of [222, 258, 282, 300]) {
      const claw = machine(pile, HANDHELD, i);
      steer(claw, [x, 160]);
      lower(claw, 0.1);
      const held = new Set<number>();
      const note = () => {
        if (claw.holding && claw.last !== null) held.add(claw.last);
      };
      const rise = grab(claw, 2, note);
      const name = `pile ${i}, pad at ${x}`;
      if (rise > 2) wrong.push(`${name}: the hand rose ${rise.toFixed(1)} px while the fingers closed`);
      // Open again after a miss. Either way, straight up out of the pile, and wait.
      if (!claw.holding) claw.grip(false);
      steer(claw, [claw.tip[0], 150], 4, 3, note);
      run(claw, 0.8, note);
      const sneaked = claw.news.filter((kind) => !held.has(kind));
      if (sneaked.length) wrong.push(`${name}: the ${sneaked.map((kind) => PRIZES[kind].toy).join(' and ')} went down the chute without being held`);
    }
  assert.deepEqual(wrong, []);
});

test('a click on a toy is one try, and nothing goes down the chute that the hand did not hold', () => {
  const wrong: string[] = [];
  for (const [i, pile] of PILES.slice(0, 4).entries())
    for (const n of [0, 3, 6, 9]) {
      const claw = machine(pile, CABINET, i);
      const { kind, body } = parts(claw).toys[n];
      const held = new Set<number>();
      const note = () => {
        if (claw.holding && claw.last !== null) held.add(claw.last);
      };
      click(claw, where(body));
      run(claw, 2.5, note);
      const sneaked = claw.news.filter((k) => !held.has(k));
      if (sneaked.length) wrong.push(`pile ${i}, click on the ${PRIZES[kind].toy}: the ${sneaked.map((k) => PRIZES[k].toy).join(' and ')} went down the chute without being held`);
    }
  assert.deepEqual(wrong, []);
});

test('a click on empty space closes the hand on air, and the very next click on a toy goes and gets it', () => {
  let got = 0;
  for (const [kind, air] of [[0, pic(330, 40)], [5, pic(360, 20)], [10, pic(300, 80)]] as const) {
    const claw = machine([kind], CABINET);
    const name = PRIZES[kind].toy;
    hover(claw, air);
    click(claw, air);
    assert.ok(until(claw, () => claw.message === 'Just air', 2), `${name}: closed on air`);
    assert.ok(!claw.holding);
    const toy = claw.toyAt(0, 0, 999)!;
    hover(claw, toy);
    click(claw, toy);
    // The click is not swallowed: the hand goes for the toy and closes on it.
    assert.ok(claw.closed, `${name}: the next click started a grab`);
    let fresh = claw.message !== 'Just air';
    assert.ok(until(claw, () => fresh && decided(claw), 4, () => (fresh ||= claw.message !== 'Just air')), `${name}: the fingers closed again`);
    if (claw.holding && claw.last === kind) got++;
  }
  assert.ok(got >= 2, `got the toy ${got} times out of 3`);
});

test('on the pad, Grab closes the fingers at once, right where the hand stopped', () => {
  const wrong: string[] = [];
  const tries: [string, () => Claw, (claw: Claw, p: Parts) => void][] = [];
  for (const kind of [1, 8]) tries.push([`${PRIZES[kind].toy} alone`, () => machine([kind]), (claw, p) => above(claw, p.toys[0].body, -6)]);
  for (const [i, pile] of PILES.slice(0, 4).entries())
    for (const x of [234, 256]) tries.push([`pile ${i}, pad at ${x}`, () => machine(pile, HANDHELD, i), (claw) => steer(claw, [x, 160])]);
  for (const [name, start, go] of tries)
    for (const longer of [0.1, 0.5]) {
      const claw = start();
      const p = parts(claw);
      go(claw, p);
      // Down until it stops, then the thumb stays down a little too long.
      lower(claw, longer);
      const [x, y] = claw.tip;
      const jaw = claw.pose.jaw;
      const pressing = p.toys.some(({ body }) => touching(body, p.jaw));
      let moved = 0;
      const look = () => (moved = Math.max(moved, Math.hypot(claw.tip[0] - x, claw.tip[1] - y)));
      claw.grip(true);
      run(claw, 6 * FRAME, look);
      const label = `${name}, held down ${longer} s longer`;
      if (!decided(claw) && claw.pose.jaw > jaw - 0.02 && !pressing) wrong.push(`${label}: the jaw had not started closing after 6 frames`);
      if (!until(claw, () => decided(claw), 2, look)) wrong.push(`${label}: the fingers never closed`);
      // And once they have, the hand stays put until it is told to move.
      run(claw, 0.4, look);
      if (moved > 2) wrong.push(`${label}: the hand moved ${moved.toFixed(1)} px`);
    }
  assert.deepEqual(wrong, []);
});

test('a toy let go over the chute is won, and the sign never says "Dropped it!" first', () => {
  const wrong: string[] = [];
  let wins = 0;
  const letGo = (claw: Claw, name: string, open: () => void) => {
    const said = new Set<string>();
    const won = claw.won;
    open();
    said.add(claw.message);
    until(claw, () => claw.won > won, 3, () => said.add(claw.message));
    if (claw.won > won) wins++;
    if (claw.won > won && said.has('Dropped it!')) wrong.push(`${name}: "Dropped it!" before the win`);
  };
  // Every toy on its own: up, over the glass, and let go.
  for (const kind of PRIZES.keys()) {
    const claw = machine([kind]);
    over(claw, highest(parts(claw)).body, kind % 2 ? -4 : -8);
    grab(claw);
    if (!steer(claw, CHUTE, 6) || !claw.holding) wrong.push(`${PRIZES[kind].toy}: lost on the way`);
    else letGo(claw, PRIZES[kind].toy, () => claw.grip(false));
  }
  assert.deepEqual(wrong, []);
  assert.equal(wins, PRIZES.length);
});

test('nothing pushes a toy that nothing touches, while the hand moves through the pile or above it', () => {
  const wrong: string[] = [];
  for (const [i, pile] of PILES.slice(0, 3).entries())
    for (const deep of [0, 16])
      for (const how of ['pad', 'mouse'] as const) {
        const claw = machine(pile, HANDHELD, i);
        steer(claw, [214, 170], 3);
        claw.point(206, 200 + deep);
        run(claw, 1);
        const watching = watch(claw);
        try {
          if (how === 'pad')
            for (let t = 0; t < 2; t += FRAME) {
              claw.nudge(STEER * FRAME, 0);
              claw.step(FRAME);
            }
          else {
            claw.point(316, 200 + deep);
            run(claw, 1.5);
          }
        } finally {
          watching.stop();
        }
        const { pushes, flights } = watching.seen;
        if (pushes || flights) wrong.push(`pile ${i}, ${how} across ${deep} px deep: ${pushes} forces on toys the hand was not touching, ${flights} steps of toys in the air doing more than fall`);
      }
  // Just above the pile without touching it, nothing in the pile moves at all.
  for (const [i, pile] of PILES.slice(0, 3).entries()) {
    const claw = machine(pile, HANDHELD, i);
    const p = parts(claw);
    run(claw, 1.5);
    // The fingertips 20 mm or so over the top of the pile.
    let top = -Infinity;
    for (const { body } of p.toys) for (let f = body.getFixtureList(); f; f = f.getNext()) top = Math.max(top, f.getAABB(0).upperBound.y / M);
    const y = pic(0, top + 28)[1];
    steer(claw, [214, y], 3);
    run(claw, 0.5);
    const start = p.toys.map(({ body }) => where(body));
    let touched = false;
    const look = () => (touched ||= p.toys.some(({ body }) => gap(body, p.palm) < 2 || gap(body, p.jaw) < 2));
    steer(claw, [306, y], 3, 6, look);
    run(claw, 0.5, look);
    assert.ok(!touched, `pile ${i}: the hand stayed clear of the pile`);
    p.toys.forEach(({ kind, body }, j) => {
      const [x, y] = where(body);
      const moved = Math.hypot(x - start[j][0], y - start[j][1]);
      if (moved > 0.5) wrong.push(`pile ${i}: the ${PRIZES[kind].toy} moved ${moved.toFixed(2)} px with nothing touching it`);
    });
  }
  assert.deepEqual(wrong, []);
});

test('after a grab by the right glass, leaning right only leans: the hand does not jump up or cross the glass by itself', () => {
  for (const xs of [0.4, 0.55, 0.7, 0.85]) for (const down of [1.3, 1.6]) {
    const claw = new Claw(undefined, [], HANDHELD);
    const push = (seconds: number, dx: number, dy: number, each = () => {}) => {
      for (let t = 0; t < seconds; t += 1 / 60) {
        if (dx || dy) claw.nudge((dx * 110) / 60, (dy * 110) / 60);
        claw.step(1 / 60);
        each();
      }
    };
    claw.wake();
    push(1.7, 0, 0);
    push(xs, 1, 0);
    push(down, 0, 1);
    push(0.8, 1, 0);
    const start = claw.tip[1];
    let top = start;
    let right = 0;
    const look = () => {
      top = Math.min(top, claw.tip[1]);
      right = Math.max(right, claw.tip[0]);
    };
    claw.grip(true);
    push(1.4, 0, 0, look);
    assert.ok(start - top < 5, `hands off, it stays put: ${(start - top).toFixed(1)} px`);
    push(1.2, 1, 0, look);
    assert.ok(start - top < 12, `leaning right, it did not jump: ${(start - top).toFixed(1)} px`);
    assert.ok(right < pic(BIN.right + 4, 0)[0], 'it did not go over the glass');
  }
});
