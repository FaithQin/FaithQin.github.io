import assert from 'node:assert/strict';
import { test } from 'node:test';
import { seat, turns } from '../pixel/care.ts';
import { me as meAs, ME, SIZE } from '../pixel/friends.ts';
import { Grid } from '../pixel/grid.ts';
import { LETTERS } from '../pixel/palette.ts';
import { seat as onTray } from '../pixel/robot-side.ts';
import { BOT } from '../pixel/robot.ts';
import { bot, faith } from './pals.ts';
import { plant } from './plants.ts';
import { teaSet } from './tea.ts';
import type { Thing } from './types.ts';
import { EDGE, FLOOR, HEIGHT, World } from './world.ts';

// The robot brings me what you put on its tray: a plant it throws up to my hand, or a cup it holds out to me.
const BESIDE = 32;
const HAND = 35;
const KINDS = ['pine', 'bamboo', 'plum'] as const;
type Kind = (typeof KINDS)[number];
type Me = ReturnType<typeof faith>;
type Robot = Thing & { load: Thing | null };
const letter = (v: number) => (v ? LETTERS[v - 1] : '.');

/** Me with my left edge at 150 or there, the robot on my right (1) or left (-1), and more things. */
const table = (side: 1 | -1, more: Thing[] = [], o: { width?: number; calm?: boolean; tray?: ReturnType<typeof teaSet>['tray']; at?: number } = {}) => {
  const at = o.at ?? 150;
  const me = faith(at);
  const robot = bot(at + side * BESIDE) as Robot;
  const w = new World({ width: o.width ?? 320, things: [...more, robot, me], calm: o.calm, tray: o.tray });
  return { w, me, robot };
};
const run = (w: World, ms: number, each?: () => void, dt = 1 / 60) => {
  for (let t = 0; t < ms; t += dt * 1000) {
    w.step(dt);
    each?.();
  }
};
const middle = ({ x, w, solid = [0, w] }: Thing) => x + (solid[0] + solid[1] - 1) / 2;
/** Pick it up, hold its foot just over the robot's tray for a moment, and let go. False if it can't be picked up. */
const load = (w: World, thing: Thing, robot: Thing, hold = 300) => {
  const [x, y] = [thing.x + Math.floor(thing.w / 2), thing.y - 3];
  if (!w.press(x, y)) return false;
  w.move(x + 4, y - 10);
  const [dx, dy] = [x + 4 - thing.x, y - 10 - thing.y];
  w.move(middle(robot) - thing.w / 2 + dx, FLOOR - 38 + dy);
  run(w, hold);
  w.release();
  return true;
};
/** A plant this far into shedding: full, or bare. Shaken somewhere else, so that nobody here worries about it. */
const grown = (kind: Kind, bare: boolean, turned: boolean, x: number) => {
  const p = plant(kind, x);
  p.turned = turned;
  if (bare) {
    const w = new World({ width: 400, things: [p] });
    for (let i = 0; i < 12; i++) {
      p.tap('top', w);
      run(w, 200);
    }
    run(w, 1500);
    p.x = x;
  }
  return p;
};
/** Where a plant is: on the tray, thrown to me, in my arms, on the table, or falling on its own. Exactly one of them. */
const where = (w: World, p: Thing, me: Me, robot: Thing) => {
  const free = !p.hidden && !p.held && !w.tossed(p);
  const places = [w.holder(p) === robot, w.tossed(p), w.holder(p) === me, free && p.y === w.surface(p), free && p.y !== w.surface(p)];
  assert.equal(places.filter(Boolean).length, 1, `${p.kind} at ${p.x},${p.y}: ${places}`);
  return ['tray', 'air', 'arms', 'table', 'fall'][places.indexOf(true)];
};
/** Its pixels where they are on the table. */
const pixels = (w: World, thing: Thing) => {
  const { grid, dx, dy } = thing.sprite(w);
  const out: [number, number, number][] = [];
  grid.px.forEach((v, i) => v && out.push([Math.round(thing.x) + dx + (i % grid.w), Math.round(thing.y) + dy + Math.floor(i / grid.w), v]));
  return out;
};
/** Nobody busy, nothing lent but a load the robot can't bring me, nothing in the air, nothing too close. */
const settled = (w: World, me: Me, robot: Robot, why: string) => {
  const all = `${why}: ${w.things.map((t) => `${t.kind} ${Math.round(t.x)}`)}`;
  assert.ok(!me.out && w.tidy, all);
  assert.ok(w.things.every((t) => t === robot.load || (!t.hidden && !t.busy && !w.holder(t) && !t.held && !w.tossed(t))), `nothing lent or hidden: ${all}`);
  assert.ok(w.things.every((t) => t.y === w.surface(t) || t === robot.load), `nothing in the air: ${all}`);
};
const until = (w: World, ready: () => boolean, most = 30000, each?: () => void, why = '') => {
  for (let t = 0; !ready(); t += 16) {
    assert.ok(t < most, `never ${why}`);
    w.step(0.016);
    each?.();
  }
};

test('a plant on its tray rides along in the middle of it, slowly and steadily, and it parks on its own side', () => {
  for (const side of [1, -1] as const)
    for (const kind of KINDS) {
      const p = plant(kind, side > 0 ? 20 : 260);
      const { w, me, robot } = table(side, [p], { width: 420, at: 180 });
      // Loaded further away, and I call it over
      robot.x += side * 90;
      assert.ok(load(w, p, robot));
      let [last, rode, moved] = [robot.x, 0, 0];
      // All the way until it throws it to me
      until(w, () => !robot.load, 20000, () => {
        if (!robot.load) return;
        const shown = p.sprite(w).grid;
        const foot = [...Array(shown.w).keys()].filter((i) => shown.get(i, shown.h - 1));
        const centre = p.x + p.sprite(w).dx + (foot[0] + foot[foot.length - 1]) / 2;
        // The tray sways a pixel when it starts and stops
        assert.ok(Math.abs(centre - (Math.round(robot.x) + BOT.middle)) <= 1.5, `${kind} ${side}: ${centre} on ${robot.x}`);
        assert.equal(robot.y, FLOOR);
        const pose = (robot as unknown as { now(w: World): { lean?: number; lift?: number } }).now(w);
        assert.ok(!pose.lean && !pose.lift, `${kind} ${side}: no jumping or leaning with a load`);
        const speed = Math.abs(robot.x - last) / 0.016;
        assert.ok(speed <= 30.01, `${kind} ${side}: ${speed} px/s`);
        moved += Math.abs(robot.x - last);
        last = robot.x;
        rode++;
      });
      assert.ok(rode && moved > 60, `${kind} ${side}: it came over with it`);
      assert.equal(Math.sign(middle(robot) - middle(me)), side);
    }
});

test('it throws a plant up onto my hand: from the tray in one go, high but in the picture, gently, never over my eyes or mouth', () => {
  for (const kind of KINDS)
    for (const side of [1, -1] as const)
      for (const turned of [false, true])
        for (const bare of [false, true])
          for (const dt of [1 / 60, 1 / 20]) {
            const why = `${kind} robot ${side > 0 ? 'right' : 'left'} ${turned ? 'turned' : 'as is'} ${bare ? 'bare' : 'full'} ${Math.round(1 / dt)} fps`;
            const p = grown(kind, bare, turned, side > 0 ? 20 : 270);
            const { w, me, robot } = table(side, [p]);
            const open = -side as 1 | -1;
            assert.ok(load(w, p, robot));
            const h = p.sprite(w).grid.h;
            const [, sy] = onTray({ tray: 8, load: true }, p.sprite(w).grid);
            const launch = BOT.h - sy - h;
            let before: { at: string; x: number; y: number; turned: boolean } | null = null;
            let [high, flips, caught] = [0, 0, false];
            const g = new Grid(w.width, HEIGHT);
            run(w, 6000, () => {
              const at = where(w, p, me, robot);
              assert.notEqual(at, 'fall', why);
              const now = { at, x: p.x, y: p.y, turned: p.turned };
              assert.ok(p.x >= EDGE && p.x + p.w <= w.width - EDGE, `${why}: on the table's width`);
              if (at === 'air') {
                const { dy } = p.sprite(w);
                assert.ok(Math.round(p.y) + dy >= 0, `${why}: in the picture`);
                high = Math.max(high, FLOOR - p.y);
                if (before?.at === 'tray') {
                  // The first picture in the air goes on from the last one on the tray
                  assert.ok(FLOOR - p.y >= FLOOR - before.y && before.y - p.y <= 210 * dt + 2 && Math.abs(p.x - before.x) <= 125 * dt + 1, why);
                }
                if (before?.at === 'air') {
                  assert.ok((before.y - p.y) / dt <= 210, `${why}: up at ${(before.y - p.y) / dt}`);
                  assert.ok(Math.abs(p.x - before.x) / dt <= 125, `${why}: over at ${(p.x - before.x) / dt}`);
                }
                // In front of both of us, and never over my eyes or mouth. The pine and the bamboo don't touch my face at all.
                w.draw(g);
                const mine = me.sprite(w);
                for (const [x, y, v] of pixels(w, p)) {
                  assert.equal(g.get(x, y), v, `${why}: in front`);
                  const [mx, my] = [x - me.x - mine.dx, y - me.y - mine.dy];
                  const under = letter(mine.grid.get(mx, my));
                  const [fx, fy] = [x - me.x, y - (FLOOR - ME.h)];
                  const face = fx >= 12 && fx <= 28 && fy >= 11 && fy <= 22;
                  assert.ok(!(face && 'nWf'.includes(under)), `${why}: over my eye or mouth`);
                  if (kind !== 'plum') assert.ok(!'ijI'.includes(under), `${why}: over my face`);
                }
              }
              // It lands on my raised hand, right under its foot, for a picture
              if (before?.at === 'air' && at === 'arms') {
                caught = true;
                assert.deepEqual([before.x, before.y], [me.x + seat('catch', open, kind)[0], FLOOR - HAND], why);
              }
              if (at === 'air' && p.y === FLOOR - HAND) {
                const shown = p.sprite(w).grid;
                const foot = [...Array(shown.w).keys()].filter((i) => shown.get(i, shown.h - 1)).map((i) => p.x + p.sprite(w).dx + i);
                const mine = me.sprite(w);
                const hand = [...Array(mine.grid.w).keys()]
                  .map((i) => me.x + mine.dx + i)
                  .filter((x) => mine.grid.get(x - me.x - mine.dx, FLOOR - HAND - me.y - mine.dy) && (open < 0 ? x < me.x + 8 : x > me.x + 32));
                assert.ok(hand.length && hand.every((x) => x >= foot[0] && x <= foot[foot.length - 1]), `${why}: my hand is under it`);
              }
              if (before && before.turned !== p.turned) {
                flips++;
                assert.ok(before.at === 'air' && at === 'arms', `${why}: it turns as I catch it`);
              }
              before = now;
            }, dt);
            assert.ok(caught, why);
            assert.ok(flips <= 1 && p.turned === turns(open), why);
            assert.ok(Math.abs(high - Math.min(launch + 24, FLOOR - h)) <= 1, `${why}: up to ${high}`);
            run(w, 8000, undefined, dt);
            settled(w, me, robot, why);
            assert.equal(Math.sign(middle(p) - middle(me)), open);
          }
});

test('a cup it holds out on its tray, slid out to my hand, and I bring it to me and drink', () => {
  for (const side of [1, -1] as const) {
    const set = teaSet(true, side > 0 ? 10 : 230);
    const cup = set.things.find((t) => t.kind === 'cup')!;
    const { w, me, robot } = table(side, set.things, { tray: set.tray });
    w.act('teapot');
    run(w, 400);
    assert.ok(cup.welcome!(w, robot));
    assert.ok(load(w, cup, robot));
    const g = new Grid(w.width, HEIGHT);
    let [reached, drank, back] = [false, false, false];
    run(w, 3000, () => {
      // Always on the tray or in my hands, until it goes back empty
      back ||= drank && !cup.hidden;
      assert.ok(w.holder(cup) === robot || cup.hidden || back, `${side}: the cup is somewhere`);
      const mine = me.sprite(w).grid;
      const up = meAs({ arms: side > 0 ? ['down', 'up'] : ['up', 'down'], eyes: 'happy', look: side });
      if (w.holder(cup) === robot && mine.px.every((v, i) => v === up.px[i])) {
        reached = true;
        // No room between my hand and the cup on a row they share
        w.draw(g);
        const cols = pixels(w, cup);
        const hand = [...mine.px.keys()].filter((i) => mine.px[i] !== meAs({ arms: ['down', 'down'], eyes: 'happy', look: side }).px[i] && 'ik'.includes(letter(mine.px[i])));
        const rows = new Set(hand.map((i) => Math.floor(i / mine.w) + FLOOR - ME.h));
        const gap = Math.min(...cols.filter(([, y]) => rows.has(y)).map(([x, y]) => Math.min(...hand.filter((i) => Math.floor(i / mine.w) + FLOOR - ME.h === y).map((i) => Math.abs(me.x + (i % mine.w) - x) - 1))));
        assert.equal(gap, 0, `${side}: ${gap} columns between my hand and the cup`);
      }
      drank ||= mine.px.some((v) => letter(v) === 'v');
    });
    assert.ok(reached && drank, `${side}: I took it and drank`);
    run(w, 4000);
    settled(w, me, robot, `cup ${side}`);
    assert.deepEqual([cup.x, cup.y], [side > 0 ? 37 : 257, FLOOR - set.tray.up]);
  }
});

test('after I drink, the cup flies home from my mouth: it never falls to the table first', () => {
  for (const how of ['dropped on me', 'from the tray'] as const)
    for (const side of [1, -1] as const) {
      const why = `${how} ${side}`;
      const set = teaSet(true, side > 0 ? 10 : 230);
      const cup = set.things.find((t) => t.kind === 'cup')!;
      const { w, me, robot } = table(side, set.things, { tray: set.tray });
      const home = [cup.x, cup.y];
      w.act('teapot');
      run(w, 400);
      if (how === 'from the tray') {
        assert.ok(load(w, cup, robot));
        until(w, () => w.holder(cup) === me, 10000, undefined, why);
      } else {
        const [x, y] = pixels(w, cup)[0];
        assert.ok(w.press(x, y));
        w.move(x, y - 20);
        w.move(me.x + 20, FLOOR - 30);
        run(w, 200);
        w.release();
        assert.equal(w.holder(cup), me, why);
      }
      // In my hands, not moving, until it flies back, and that starts at my mouth
      const [x, y] = [cup.x, cup.y];
      until(w, () => !cup.hidden, 2000, () => cup.hidden && assert.deepEqual([w.holder(cup), cup.x, cup.y], [me, x, y], why), why);
      assert.deepEqual([cup.x, cup.y], [me.x + 17, FLOOR - ME.h + 26], why);
      // Only a little up on its way, not over the top of my head
      const each = () => {
        assert.ok(cup.y < FLOOR - set.tray.up || cup.x === home[0], `${why}: on the table at ${cup.x}`);
        assert.ok(cup.y >= y - 14, `${why}: ${y - cup.y} rows above my mouth`);
      };
      until(w, () => cup.x === home[0] && cup.y === home[1], 2000, each, why);
      run(w, 1000);
      settled(w, me, robot, why);
    }
});

test('whatever happens in the middle of handing it over, everything ends up on the table or still on the tray, and we are at home', () => {
  const bother = ['lift me', 'lift it', 'drag the load', 'resize', 'drop on me', 'drop on it', 'pinch'] as const;
  let n = 0;
  for (const what of ['pine', 'plum', 'cup'] as const)
    for (let ms = 0; ms <= (what === 'cup' ? 1100 : 1600); ms += 50) {
      const side = n++ % 2 ? 1 : -1;
      const how = bother[n % bother.length];
      // The tea, another plant and this one, all on my open side and out of my way
      const set = teaSet(true, side > 0 ? 4 : 354);
      const cup = set.things.find((t) => t.kind === 'cup')!;
      const other = plant('bamboo', side > 0 ? 54 : 330);
      const p = what === 'cup' ? cup : plant(what, side > 0 ? 80 : 300);
      const { w, me, robot } = table(side, [...set.things, other, ...(what === 'cup' ? [] : [p])], { tray: set.tray, width: 400, at: 180 });
      const why = `${what} ${side} ${how} at ${ms}`;
      if (what === 'cup') {
        w.act('teapot');
        run(w, 400);
      }
      assert.ok(load(w, p, robot));
      // From the moment it starts to hand it over
      until(w, () => (robot as unknown as { giving: boolean }).giving, 12000);
      // A cup is hidden while I drink it
      const seen = () => (!p.hidden || w.holder(p) ? where(w, p, me, robot) : 'mine');
      run(w, ms, seen);
      /** Pick up what is here, hold it up there for a moment, and let go. */
      const lift = (x: number, y: number, to: number) => {
        if (!w.press(x, y)) return;
        w.move(x + 4, y - 12);
        w.move(to, 30);
        run(w, 200);
        w.release();
      };
      if (how === 'lift me') lift(me.x + 20, me.y - 10, me.x + 20);
      if (how === 'lift it') lift(robot.x + 20, robot.y - 30, robot.x + 20);
      if (how === 'drag the load' && w.holder(p) === robot) {
        const [x, y] = pixels(w, p)[0];
        lift(x, y, side > 0 ? 40 : 300);
      }
      if (how === 'resize') w.resize(w.width + 30);
      if (how === 'drop on me' || how === 'drop on it') {
        const on = how === 'drop on me' ? me : robot;
        if (w.press(other.x + 8, other.y - 4)) {
          w.move(other.x + 12, other.y - 14);
          w.move(middle(on), FLOOR - 40);
          run(w, 100);
          w.release();
        }
      }
      if (how === 'pinch') {
        me.tap('nose', w);
        robot.tap('tray', w);
        if (w.holder(p) === robot) {
          const [x, y] = pixels(w, p)[0];
          if (w.press(x, y)) w.release();
        }
      }
      run(w, 20000, seen);
      if (!w.tidy && how === 'resize') continue;
      settled(w, me, robot, why);
      assert.ok(!(robot as unknown as { giving: boolean }).giving, why);
      // Side by side, unless what fell off the robot when you lifted it is in between now
      const between = w.things.some((t) => t !== me && t !== robot && (middle(t) - middle(me)) * (middle(t) - middle(robot)) < 0);
      assert.ok(Math.abs(middle(robot) - middle(me)) === BESIDE || between, why);
    }
});

test('lifted while it is on its way to me, it comes down on the table by itself', () => {
  for (const side of [1, -1] as const) {
    const p = plant('pine', side > 0 ? 20 : 260);
    const { w, me, robot } = table(side, [p]);
    assert.ok(load(w, p, robot));
    until(w, () => w.tossed(p));
    run(w, 100);
    assert.ok(w.press(me.x + 20, me.y - 10));
    w.move(me.x + 24, 40);
    until(w, () => !w.tossed(p));
    assert.ok(!w.holder(p));
    run(w, 600);
    w.release();
    run(w, 12000);
    settled(w, me, robot, `pine ${side}`);
  }
});

test('when it cannot throw it to me, it never ducks: the plant rides on as its hat, and it asks again later or when you pinch it', () => {
  const cases = {
    // A plant right where I would hold it
    'no room': (side: 1 | -1) => [plant('bamboo', side > 0 ? 150 + 8 - 7 - 17 - 2 : 150 + 33 + 9)],
    // Its place beside me is taken, so it stands further out
    'further out': (side: 1 | -1) => [plant('bamboo', side > 0 ? 150 + 33 + 8 : 150 + 8 - 8 - 17)],
    // I stand at the end of the table
    'end of the table': () => [],
  };
  for (const [name, more] of Object.entries(cases))
    for (const side of [1, -1] as const) {
      const why = `${name} ${side}`;
      const p = plant('pine', side > 0 ? 300 : 4);
      const at = name === 'end of the table' ? (side > 0 ? 4 : 340 - ME.w - 4) : 150;
      const things = more(side);
      const { w, me, robot } = table(side, [p, ...things], { width: 340, at });
      if (name === 'further out') robot.x += side * 30;
      run(w, 300);
      assert.ok(load(w, p, robot));
      const squat = (robot as unknown as { now(w: World): { squash?: number } }).now;
      let ducked = false;
      run(w, 7000, () => {
        assert.equal(w.holder(p), robot, why);
        ducked ||= (squat.call(robot, w).squash ?? 0) > 1;
      });
      assert.ok(!ducked && !me.out, `${why}: it never ducks`);
      if (name === 'end of the table') continue;
      // Make room. Then it asks again after a while, or at once when you pinch it
      const [block] = things;
      assert.ok(w.press(block.x + 8, block.y - 4));
      w.move(block.x + 10, block.y - 16);
      w.move(side > 0 ? 40 : 300, 30);
      run(w, 100);
      w.release();
      run(w, 500);
      if (name === 'no room') {
        const [x, y] = pixels(w, p).find(([px, py]) => w.at(px, py)?.thing === p)!;
        assert.ok(w.press(x, y));
        w.release();
      }
      until(w, () => w.tossed(p), name === 'no room' ? 3000 : 10000, undefined, `${why}: asked again`);
      run(w, 12000);
      settled(w, me, robot, why);
    }
});

test('with motion turned off nothing flies: it ends just as it would have, and a cup I drink', () => {
  const end = (calm: boolean, kind: Kind, side: 1 | -1) => {
    const p = plant(kind, side > 0 ? 20 : 270);
    const { w, me, robot } = table(side, [p], { calm });
    assert.ok(load(w, p, robot));
    run(w, 14000, () => assert.ok(!w.tossed(p) || !calm, 'nothing in the air'));
    const flower = me.sprite(w).grid.px.some((v) => letter(v) === 'o');
    return [p.x, p.turned, me.x, robot.x, flower];
  };
  for (const kind of KINDS) for (const side of [1, -1] as const) assert.deepEqual(end(true, kind, side), end(false, kind, side), `${kind} ${side}`);
  // A full cup on it, and I drink it right away
  const set = teaSet(true, 10);
  const cup = set.things.find((t) => t.kind === 'cup')!;
  const { w, me, robot } = table(1, set.things, { tray: set.tray, calm: true });
  w.act('teapot');
  run(w, 400);
  assert.ok(load(w, cup, robot));
  run(w, 100);
  assert.ok(cup.hidden && !robot.load);
  run(w, 3000);
  settled(w, me, robot, 'calm cup');
  // When I can't take it, it stays there, still, until you pinch it
  const p = plant('pine', 260);
  const busy = table(1, [p, plant('bamboo', 150 + 8 - 7 - 17 - 2)], { calm: true });
  assert.ok(load(busy.w, p, busy.robot));
  run(busy.w, 100);
  const still = busy.robot.sprite(busy.w).grid.px.join();
  run(busy.w, 9000, () => assert.equal(busy.robot.sprite(busy.w).grid.px.join(), still));
  assert.equal(busy.robot.load, p);
  const [x, y] = pixels(busy.w, p)[0];
  assert.ok(busy.w.press(x, y));
  busy.w.release();
  run(busy.w, 100);
  assert.equal(busy.robot.load, p, 'still no room for it');
});

test('play with all of it for a long time: what it carries gets to me if it can, nothing is left in the arms of anybody, and we end up at home', () => {
  // How often it threw me a plant, and held out a cup to me
  let [resets, thrown, cups] = [0, 0, 0];
  for (let seed = 1; seed <= 200; seed++) {
    const width = [320, 440, 700][seed % 3];
    const x = width - SIZE.w - 8;
    const [me, robot] = [faith(x), bot(x + BESIDE) as Robot];
    const set = teaSet(true, 4);
    const plants = [plant('pine', 56), plant('plum', 96), plant('bamboo', 136)];
    const w = new World({ width, things: [...set.things, ...plants, robot, me], tray: set.tray, seed, calm: seed % 9 === 0 });
    w.watched = seed % 2 === 0;
    const pick = (n: number) => Math.floor(w.random() * n);
    const why = () => `seed ${seed}: ${w.things.map((t) => `${t.kind} ${Math.round(t.x)}`)}`;
    let [flying, reaching] = [0, false];
    const play = (ms: number) =>
      run(w, ms, () => {
        for (const t of [...plants, ...set.things]) if (!t.hidden || w.holder(t)) assert.ok(!w.holder(t) || w.holder(t) === me || w.holder(t) === robot, why());
        if (!me.out && !w.holding && w.things.every((t) => t.y === FLOOR && !t.hidden && Number.isInteger(t.x))) assert.ok(w.tidy, why());
        const now = plants.filter((t) => w.tossed(t)).length;
        thrown += Math.max(0, now - flying);
        flying = now;
        const held = !!robot.load && robot.load.kind === 'cup' && me.expects(robot.load);
        cups += +(held && !reaching);
        reaching = held;
      });
    for (let i = 0; i < 14; i++) {
      const what = pick(8);
      const p = [...plants, ...set.things][pick(plants.length + set.things.length)];
      if (what === 0) load(w, p, robot, pick(400));
      else if (what === 1 && w.press(p.x + p.w / 2, p.y - 3)) {
        w.move(p.x + 4, 40);
        w.move(middle(me), FLOOR - 36);
        run(w, pick(400));
        w.release();
      } else if (what === 2) for (let k = pick(6); k >= 0; k--) plants[pick(3)].tap('top', w);
      else if (what === 3 && w.press(...([me, robot][pick(2)] === me ? [me.x + 20, me.y - 10] : [robot.x + 20, robot.y - 30]) as [number, number])) {
        w.move(pick(width), 40);
        run(w, pick(500));
        w.release();
      } else if (what === 4) {
        w.resize(w.width + pick(40));
        if (!w.tidy) break;
      } else if (what === 5 && w.press(p.x + p.w / 2, p.y - 3)) {
        w.move(p.x + 4, 40);
        w.move(pick(width), pick(80));
        run(w, pick(400));
        w.release();
      } else w.act(['faith', 'bot', 'pine', 'plum', 'bamboo', 'teapot'][pick(6)]);
      if (!pick(4)) w.step(0.05);
      play(pick(2) ? pick(5000) : pick(500));
    }
    if (!w.tidy) {
      resets++;
      continue;
    }
    play(40000);
    until(w, () => !me.out, 40000);
    // A plant or a cup still on its tray: it couldn't bring it to me. With motion off it waits for you to pinch it.
    if (robot.load && !w.calm) assert.ok(Math.abs(middle(robot) - middle(me)) !== BESIDE || !me.wants(w, robot.load), `it could have brought it: ${why()}`);
    settled(w, me, robot, why());
  }
  assert.ok(resets < 70, `${resets} times the table started again`);
  assert.ok(thrown >= 40 && cups >= 3, `${thrown} plants and ${cups} cups`);
});

test('held still anywhere over its tray, the tray stays up the whole time, and it takes it when you let go', () => {
  for (const kind of KINDS)
    for (const up of [40, 44, 48, 52, 56, 60]) {
      const p = plant(kind, 20);
      const { w, robot } = table(1, [p]);
      assert.ok(w.press(p.x + Math.floor(p.w / 2), p.y - 3));
      w.move(p.x + Math.floor(p.w / 2), p.y - 30);
      w.move(middle(robot) + 1, FLOOR - up - 3);
      run(w, 600);
      const open = () => (robot as unknown as { open: boolean }).open;
      assert.ok(open(), `${kind} ${up}: the tray is up`);
      run(w, 1500, () => assert.ok(open(), `${kind} ${up}: it stays up`));
      w.release();
      assert.equal(robot.load, p, `${kind} ${up}`);
    }
});
