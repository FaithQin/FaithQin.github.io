import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FRAMES, friends, me as meAs, ME, SIZE } from '../pixel/friends.ts';
import { Grid } from '../pixel/grid.ts';
import { index } from '../pixel/palette.ts';
import { robotTurned, seat } from '../pixel/robot-side.ts';
import { BOT, CLOSE, drive, offer, OPEN, RIDE, robot as robotAs, settle } from '../pixel/robot.ts';
import { sideA, turnedB } from '../pixel/side.ts';
import { sprite } from '../pixel/sprites.ts';
import { bot, faith } from './pals.ts';
import { plant } from './plants.ts';
import { teaSet } from './tea.ts';
import { soon } from './testing.ts';
import type { Thing } from './types.ts';
import { STEP, Walk } from './walk.ts';
import { FLOOR, GAP, HEIGHT, World } from './world.ts';

const BESIDE = 32;
const setup = (width = 300, home = width - SIZE.w - 8, more: { calm?: boolean; now?: number; seed?: number } = {}, others: Thing[] = []) => {
  const [me, robot] = [faith(home), bot(home + BESIDE)];
  return { w: new World({ width, things: [...others, robot, me], ...more }), me, robot, home };
};
const run = (w: World, ms: number, each?: () => void) => {
  for (let t = 0; t < ms; t += 10) {
    w.step(0.01);
    each?.();
  }
};
const picture = (w: World) => {
  const g = new Grid(w.width, HEIGHT);
  w.draw(g);
  return g.px;
};
const still = (w: World, x: number, f = 0) => new Grid(w.width, HEIGHT).stamp(friends(f), x, FLOOR - SIZE.h).px;
/** Pick something up and carry it so its left edge is at x. */
const carry = (w: World, thing: Thing, x: number, up = 20) => {
  // A plant by its pot
  const [px, py] = thing.w < 40 ? [thing.x + 12, thing.y - 6] : [thing.x + 20, thing.y - 22];
  assert.ok(w.press(px, py, 3));
  assert.equal(w.at(px, py, 3)!.thing, thing);
  w.move(px + 4, py - 4);
  w.move(px + x - thing.x + 4, py - up);
  assert.ok(thing.held);
};
const middle = ({ x, w, solid = [0, w] }: Thing) => x + (solid[0] + solid[1] - 1) / 2;
/** How far the second is to the right of the first. Less than 0 is to the left. */
const apart = (a: Thing, b: Thing) => middle(b) - middle(a);
/** Side by side, on the side it is on. */
const together = (w: World, me: Thing, robot: Thing) => {
  assert.equal(Math.abs(apart(me, robot)), BESIDE);
  assert.ok(w.tidy);
};
/** The side its antenna leans to. */
const leans = (g: Grid) => {
  const top = [...g.px.subarray(0, 8 * g.w).keys()].filter((i) => g.px[i]).map((i) => (i % g.w) - BOT.middle);
  return Math.sign(top.reduce((a, b) => a + b, 0));
};
/** How far it has turned: 0 is the front, 2 the side. */
const view = (robot: Thing) => (robot as unknown as { view: number }).view;
const onTable = (w: World, thing: Thing) => assert.ok(thing.x >= 2 && thing.x + thing.w <= w.width - 2, `${thing.kind} at ${thing.x}`);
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

test('together they are the picture in the footer, in every frame', () => {
  const { w, home } = setup();
  for (let t = 0; t < 4400 * 2; t += 88) {
    w.now = t + 1;
    const f = Math.floor(((t + 1) % 4400) / 176);
    assert.deepEqual(picture(w), still(w, home, f < FRAMES ? f : 0));
  }
});

test('with motion turned off nothing moves until somebody plays', () => {
  const { w, me, home } = setup(300, 200, { calm: true });
  run(w, 5000, () => assert.deepEqual(picture(w), still(w, home)));
  me.tap('head', w);
  assert.notDeepEqual(picture(w), still(w, home));
  run(w, 3000);
  assert.deepEqual(picture(w), still(w, home));
});

test('carry me off and the robot rolls over to my side', () => {
  for (const calm of [false, true]) {
    const { w, me, robot } = setup(300, undefined, { calm });
    const before = robot.x;
    carry(w, me, 40);
    run(w, 600);
    assert.equal(robot.x, before);
    w.release();
    let last = robot.x;
    run(w, 1200, () => assert.equal(robot.x, before));
    run(w, 9000, () => {
      assert.ok(robot.x <= last && last - robot.x < 1);
      last = robot.x;
      onTable(w, robot);
    });
    assert.equal(apart(me, robot), BESIDE);
    w.now = 4400 * 9 - 10;
    w.step(0.01);
    assert.deepEqual(picture(w), still(w, me.x));
  }
});

test('a small move needs no calling', () => {
  const { w, me, robot } = setup();
  carry(w, me, me.x - 10);
  w.release();
  const all = new Set<Thing>();
  run(w, 3500, () => view(robot) && all.add(robot));
  assert.ok(all.size);
  together(w, me, robot);
});

test('it rolls to the side of me it is on, and never goes past me', () => {
  for (const [home, to] of [[20, 320], [20, 150], [250, 40], [307, 2], [120, 200], [200, 100]]) {
    const { w, me, robot } = setup(400, home);
    carry(w, me, to);
    run(w, 300);
    w.release();
    for (const more = soon(); me.y < FLOOR; more()) w.step(0.01);
    const side = Math.sign(apart(me, robot));
    assert.equal(side, to > home ? -1 : 1);
    run(w, 12000, () => {
      onTable(w, robot);
      assert.ok(side * apart(me, robot) >= 31, `${apart(me, robot)} from me`);
    });
    together(w, me, robot);
    assert.equal(leans(robot.sprite(w).grid), side);
  }
});

test('the robot comes back from anywhere, to the side it was put on', () => {
  for (const x of [-50, 2, 20, 80, 190, 260, 400]) {
    const { w, me, robot } = setup(400, 160);
    carry(w, robot, x, 60);
    run(w, 300);
    w.release();
    const side = Math.sign(apart(me, robot));
    run(w, 11000, () => {
      onTable(w, robot);
      assert.equal(Math.sign(apart(me, robot)), side);
    });
    together(w, me, robot);
    assert.equal(robot.y, FLOOR);
  }
});

test('nobody ends up in front of me or behind me', () => {
  const { w, me, robot } = setup(300, 100);
  const { x } = robot;
  carry(w, robot, me.x - 8, 30);
  run(w, 300);
  w.release();
  // It is taken back, and it looks worried
  run(w, 200);
  const face = (g: Grid) => g.px.subarray(20 * g.w, 34 * g.w).join();
  assert.ok(robot.y < FLOOR);
  assert.ok([-2, -1, 0, 1, 2].some((look) => face(robotAs({ eyes: 'worried', look })) === face(robot.sprite(w).grid)));
  run(w, 3000);
  assert.equal(robot.x, x);
  carry(w, me, 120, 30);
  run(w, 300);
  w.release();
  const at = new Set<number>();
  run(w, 400, () => at.add(robot.x));
  run(w, 3000);
  assert.equal(me.x, 100);
  assert.deepEqual([...at], [x]);
  together(w, me, robot);
});

test('it parks short of a plant that stands next to me', () => {
  for (const [side, home, to] of [[1, 300, 60], [-1, 20, 120]]) {
    const pine = plant('pine', 100);
    const { w, me, robot } = setup(400, home, {}, [pine]);
    carry(w, me, to);
    w.release();
    run(w, 12000);
    assert.equal(Math.sign(apart(me, pine)), side);
    assert.equal(Math.sign(apart(pine, robot)), side);
    // As close as it gets
    assert.ok(w.tidy && !w.fits(robot, robot.x - side));
  }
});

test('take the plant away and the robot comes closer', () => {
  const pine = plant('pine', 140);
  const { w, me, robot } = setup(400, 300, {}, [pine]);
  carry(w, me, pine.x - me.w + 2);
  w.release();
  run(w, 12000);
  assert.ok(apart(me, robot) > BESIDE);
  const { x } = robot;
  carry(w, pine, 330);
  run(w, 1000, () => assert.equal(robot.x, x));
  w.release();
  run(w, 8000);
  together(w, me, robot);
});

test('something lands on its place while it is on its way', () => {
  const pine = plant('pine', 300);
  const { w, me, robot } = setup(400, 200, {}, [pine]);
  carry(w, me, 40);
  w.release();
  for (const more = soon(); view(robot) < 2; more()) w.step(0.01);
  run(w, 800);
  carry(w, pine, me.x + 45, 10);
  w.release();
  run(w, 12000);
  assert.ok(w.tidy);
  assert.ok(middle(robot) > pine.x + pine.w && !w.fits(robot, robot.x - 1));
  assert.equal(view(robot), 0);
});

test('pick me up again and it waits, then follows', () => {
  const { w, me, robot } = setup(400);
  carry(w, me, 60);
  w.release();
  run(w, 3600);
  assert.ok(apart(me, robot) > BESIDE + 20 && view(robot) === 2);
  carry(w, me, 20);
  run(w, 200);
  const stopped = robot.x;
  run(w, 800, () => assert.equal(robot.x, stopped));
  assert.equal(view(robot), 0);
  w.release();
  run(w, 12000);
  assert.equal(apart(me, robot), BESIDE);
});

test('pinch me in different places', () => {
  const { me, robot } = setup();
  const spots: [Thing, number, number, string][] = [
    [me, 20, 4, 'head'], [me, 9, 18, 'head'], [me, 15, 16, 'head'], [me, 20, 18, 'nose'], [me, 13, 19, 'left cheek'], [me, 27, 19, 'right cheek'],
    [me, 13, 28, 'hair'], [me, 5, 26, 'arm'], [me, 29, 36, 'arm'], [me, 20, 30, 'jacket'], [me, 17, 44, 'legs'], [me, 24, 51, 'legs'],
    [robot, 23, 5, 'light'], [robot, 21, 12, 'light'], [robot, 20, 15, 'tray'], [robot, 11, 18, 'tray'], [robot, 20, 26, 'face'], [robot, 4, 30, 'body'],
    [robot, 8, 18, 'body'], [robot, 20, 40, 'heart'], [robot, 25, 38, 'heart'], [robot, 5, 44, 'wheel'], [robot, 35, 41, 'wheel'],
  ];
  const { w } = setup();
  for (const [thing, x, y, name] of spots) {
    assert.ok(thing.sprite(w).grid.get(x, y), `${thing.kind} ${x},${y}`);
    assert.equal(thing.region!(x, y), name);
  }
});

test('every pinch does something else, then we go on waving', () => {
  const looks = new Set<string>();
  for (const [kind, regions] of [
    ['faith', ['head', 'left cheek', 'right cheek', 'nose', 'arm', 'jacket', 'legs']],
    ['bot', ['light', 'tray', 'face', 'body', 'heart', 'wheel']],
  ] as const)
    for (const region of regions) {
      const { w, home } = setup(300, undefined, { calm: true });
      const thing = w.find(kind)!;
      const { x } = thing;
      thing.tap(region, w);
      let film = '';
      run(w, 2200, () => {
        film += picture(w).join('');
        assert.ok(!thing.busy);
        assert.equal(thing.x, x);
      });
      looks.add(film);
      assert.deepEqual(picture(w), still(w, home));
    }
  assert.equal(looks.size, 13);
});

test('five pinches in four seconds and I have had enough, for a while', () => {
  const pinch = (gap: number) => {
    const { w, me } = setup(300, undefined, { calm: true });
    for (let i = 0; i < 5; i++) {
      me.tap('head', w);
      if (i < 4) run(w, gap);
    }
    const now = picture(w);
    me.tap('legs', w);
    const same = now.every((v, i) => v === picture(w)[i]);
    run(w, 3200);
    assert.deepEqual(picture(w), still(w, me.x));
    return same;
  };
  assert.ok(pinch(400));
  assert.ok(!pinch(1200));
});

test('nobody joins the hello halfway', () => {
  for (const at of [100, 500, 1000, 3000]) {
    const { w, me, robot, home } = setup(300, undefined, { now: at });
    me.tap('head', w);
    robot.tap('wheel', w);
    run(w, 1380);
    run(w, 4400 - w.now - 20, () => assert.deepEqual(picture(w), still(w, home)));
    run(w, 500);
    assert.deepEqual(picture(w), still(w, home, 2));
  }
});

test('both my eyes stay clear of my hair when I look aside', () => {
  const eyes = (g: Grid) => [...g.px.subarray(17 * ME.w + 12, 17 * ME.w + 29)].filter((v) => v === index.n).length;
  for (const look of [-2, -1, 0, 1, 2]) {
    assert.equal(eyes(meAs({ look })), 6);
    const row = meAs({ look }).px.subarray(17 * ME.w, 18 * ME.w);
    const [first, last] = [row.indexOf(index.n), row.lastIndexOf(index.n)];
    assert.ok(row[first - 1] === index.i && row[last + 1] === index.i, `${look}`);
  }
});

test('I stay turned to the robot while it is on its way, even when pinched', () => {
  const { w, me, robot } = setup(400);
  carry(w, me, 60);
  w.release();
  run(w, 3300);
  assert.equal(view(robot), 2);
  // The arm on that side is up
  const hand = (g: Grid, x: number) => g.px.some((v, i) => v && i % ME.w === x);
  const turned = (g: Grid) => hand(g, ME.w - 7) && !hand(g, 6);
  assert.ok(turned(me.sprite(w).grid));
  me.tap('head', w);
  run(w, 500, () => assert.ok(turned(me.sprite(w).grid)));
  run(w, 9000);
  assert.ok(!turned(me.sprite(w).grid));
});

test('I call the robot over with the hand on its side, and once it is close that hand comes down, never into its face', () => {
  for (const [home, to] of [[250, 60], [60, 250]]) {
    const { w, me, robot } = setup(400, home);
    carry(w, me, to);
    w.release();
    let [came, low] = [false, false];
    run(w, 12000, () => {
      const it = robot as unknown as { coming: boolean };
      if (!it.coming) return;
      came = true;
      // The hand away from the robot stays down
      const side = Math.sign(apart(me, robot));
      const { arms } = (me as unknown as { now(w: World): { arms: readonly [string, string] } }).now(w);
      assert.equal(arms[side > 0 ? 0 : 1], 'down');
      // and nothing of mine touches it
      const [a, b] = [me.sprite(w), robot.sprite(w)];
      const mine = [...a.grid.px.keys()].filter((i) => a.grid.px[i]).map((i) => [Math.round(me.x) + a.dx + (i % a.grid.w), Math.round(me.y) + a.dy + Math.floor(i / a.grid.w)]);
      b.grid.px.forEach((v, i) => {
        if (!v) return;
        const [x, y] = [Math.round(robot.x) + b.dx + (i % b.grid.w), Math.round(robot.y) + b.dy + Math.floor(i / b.grid.w)];
        assert.ok(mine.every(([mx, my]) => Math.abs(mx - x) + Math.abs(my - y) > 1), `touching at ${Math.abs(apart(me, robot))}`);
      });
      low ||= Math.abs(apart(me, robot)) < BESIDE + 20 && arms.every((arm) => arm === 'down');
    });
    assert.ok(came && low);
    together(w, me, robot);
  }
});

test('it turns before it rolls, and back to the front when it stands', () => {
  for (const [home, to] of [[300, 40], [20, 300], [100, 90]]) {
    const { w, me, robot } = setup(400, home);
    carry(w, me, to);
    w.release();
    const views: number[] = [];
    let [last, still] = [robot.x, 0];
    run(w, 14000, () => {
      if (view(robot) !== views[views.length - 1]) views.push(view(robot));
      const moves = robot.x !== last;
      still = moves || !view(robot) ? 0 : still + 1;
      last = robot.x;
      assert.ok(view(robot) === 2 || !moves, 'it only rolls on its side');
      assert.ok(still < 25, 'and it does not stand on its side for long');
    });
    assert.deepEqual(views, [0, 1, 2, 1, 0]);
    together(w, me, robot);
  }
});

test('turning keeps it in place, and the antenna always comes behind', () => {
  const ends = (g: Grid, from: number, to: number) => {
    const on = [...g.px.keys()].filter((i) => g.px[i] && i >= from * g.w && i < to * g.w).map((i) => i % g.w);
    return [Math.min(...on), Math.max(...on)];
  };
  for (const dir of [-1, 1] as const) {
    const front = robotAs({ flip: dir > 0 });
    for (const view of [1, 2] as const) {
      const g = robotTurned({ view, dir });
      // Its body, row by row
      for (let y = 20; y < 36; y++) assert.deepEqual(ends(g, y, y + 1), ends(front, y, y + 1));
      assert.equal(leans(g), -dir);
      assert.ok(g.px.findLastIndex(Boolean) / g.w > 49);
    }
  }
});

test('tea is for me, not for the robot', () => {
  const { w, me, robot, home } = setup(300, undefined, { calm: true });
  me.drink!(w);
  run(w, 800);
  const sip = picture(w);
  run(w, 400);
  assert.notDeepEqual(picture(w), sip);
  run(w, 2000);
  assert.deepEqual(picture(w), still(w, home));
  const { x } = robot;
  robot.drink!(w);
  run(w, 700);
  assert.ok(robot.sprite(w).dx > 0);
  run(w, 2000);
  assert.equal(robot.x, x);
  assert.deepEqual(picture(w), still(w, home));
});

test('whatever you do, we end up side by side on the table', () => {
  for (const width of [160, 300, 700]) {
    const { w, me, robot } = setup(width, undefined, { seed: width });
    const pick = (n: number) => Math.floor(w.random() * n);
    for (let i = 0; i < 60; i++) {
      const thing = w.things[pick(2)];
      if (pick(3)) {
        const [x, y] = [thing.x + 20, thing.y - 20];
        if (w.press(x, y, 4)) {
          w.move(pick(width), pick(90));
          run(w, pick(500));
          w.release();
        }
      } else if (pick(2)) thing.tap(thing.region!(pick(thing.w), pick(50)), w);
      else if (pick(2)) thing.drink!(w);
      else w.act(thing.kind);
      run(w, pick(2500), () => {
        onTable(w, me);
        onTable(w, robot);
      });
    }
    run(w, 14000);
    together(w, me, robot);
  }
});

test('a smaller window keeps us together', () => {
  for (const home of [250, 10]) {
    const { w, me, robot } = setup(400, home);
    w.resize(200);
    run(w, 8000);
    onTable(w, me);
    together(w, me, robot);
  }
  const { w, me, robot } = setup(400, 250);
  w.resize(200);
  run(w, 8000);
  together(w, me, robot);
});

/** Carry something to the right at this speed for a while, 20 rows up. */
const pull = (w: World, thing: Thing, speed: number, ms: number) => {
  const [px, py] = [thing.x + 20, thing.y - 22];
  w.press(px, py, 3);
  for (let t = 0; t <= ms; t += 10) {
    w.move(px + 4 + (speed * t) / 1000, py - 20);
    w.step(0.01);
  }
};
/** How far my hair reaches at my chin, to the left and to the right. */
const locks = (g: Grid) => {
  const row = [...g.px.subarray(23 * ME.w, 24 * ME.w)].map((v) => v === index.h || v === index.H);
  return [ME.middle - row.indexOf(true), row.lastIndexOf(true) - ME.middle];
};

test('my hair trails behind, swings past once and settles', () => {
  const { w, me } = setup(400, 20);
  const [left, right] = locks(me.sprite(w).grid);
  pull(w, me, 200, 400);
  const [behind, ahead] = locks(me.sprite(w).grid);
  assert.ok(behind > left && ahead < right);
  const sides: number[] = [];
  run(w, 1500, () => {
    const now = Math.sign(locks(me.sprite(w).grid)[1] - right);
    if (now !== sides[sides.length - 1]) sides.push(now);
  });
  assert.deepEqual(sides, [-1, 0, 1, 0]);
});

test('a plant that flies home from in front of me or the robot goes over our heads, but not one already above us or beside us, and never a cup', () => {
  const { w, me, robot } = setup();
  const p = plant('pine', 0);
  const cup = teaSet(false, 0).things.find((t) => t.kind === 'cup')!;
  for (const [pal, [left, right]] of [[me, [8, 33]], [robot, [2, 39]]] as const) {
    const { dy } = pal.sprite(w);
    const at = (t: Thing, x: number, foot: number) => ((t.x = pal.x + x), (t.y = foot), pal.tops!(w, t));
    // One column over my body, at either edge, and its foot a row below my top
    assert.equal(at(p, left - p.w + 1, FLOOR - 10), -dy, pal.kind);
    assert.equal(at(p, right - 1, pal.y + dy + 1), -dy, pal.kind);
    // Its foot at my top, or just beside my body
    assert.equal(at(p, left, pal.y + dy), 0, pal.kind);
    assert.equal(at(p, left - p.w, FLOOR - 10), 0, pal.kind);
    assert.equal(at(p, right, FLOOR - 10), 0, pal.kind);
    assert.equal(at(cup, left + 4, FLOOR - 10), 0, pal.kind);
  }
});

test('when I land my head stops first and my hair a moment later', () => {
  const { w, me } = setup(300, undefined, { calm: true });
  carry(w, me, me.x, 30);
  run(w, 400);
  w.release();
  for (const more = soon(); me.y < FLOOR; more()) w.step(0.01);
  const end = () => me.sprite(w).grid.px.findLastIndex((v) => v === index.h) / ME.w;
  const first = end();
  run(w, 100);
  assert.ok(end() > first + 1);
});

test('the light comes from the left, whichever way we are turned', () => {
  const middle = (g: Grid, letter: string) => {
    const at = [...g.px.keys()].filter((i) => g.px[i] === index[letter]).map((i) => i % g.w);
    return at.reduce((a, b) => a + b, 0) / at.length;
  };
  for (const g of [robotAs(), robotAs({ flip: true }), ...([-1, 1] as const).flatMap((dir) => ([1, 2] as const).map((view) => robotTurned({ view, dir })))]) {
    const lid = new Grid(g.w, 5).stamp(g, 0, -14);
    assert.ok(middle(g, 'W') < middle(g, 's') && middle(g, 'T') < middle(g, 't') && middle(lid, 'R') < middle(lid, 'r'));
  }
  // My hair always parts on the same side
  const { w, me } = setup(400);
  carry(w, me, 60);
  w.release();
  run(w, 12000, () => assert.ok(me.sprite(w).dx || !me.sprite(w).grid.get(23, 3) || me.sprite(w).grid.get(17, 3) !== index.n));
});

test('squashed is shorter and wider', () => {
  const size = (g: Grid) => {
    const on = [...g.px.keys()].filter((i) => g.px[i] && i < 40 * g.w);
    const across = on.map((i) => i % g.w);
    return { top: Math.floor(on[0] / g.w), w: Math.max(...across) - Math.min(...across) };
  };
  const [rest, one, two] = [0, 1, 2].map((squash) => size(robotAs({ squash })));
  assert.ok(rest.top < one.top && one.top < two.top);
  assert.ok(rest.w < one.w && one.w < two.w && two.w - rest.w < 5);
});

test('its wheel turns the way it rolls, and exactly as far', () => {
  for (const [width, home, to] of [[400, 300, 60], [400, 20, 300], [1200, 1100, 20]]) {
    const { w, me, robot } = setup(width, home);
    carry(w, me, to);
    w.release();
    const way = Math.sign(to - home);
    // The red window goes round like the hand of a clock
    const hour = () => {
      const { grid } = robot.sprite(w);
      const [cx, cy] = [BOT.middle - way * 3, 42];
      let [x, y] = [0, 0];
      for (let j = -4; j <= 4; j++)
        for (let i = -4; i <= 4; i++) if (grid.get(cx + i, cy + j) === index.r) [x, y] = [x + i, y + j];
      return Math.round((Math.atan2(x, -y) * 6) / Math.PI);
    };
    let [from, last, turned, steps] = [0, NaN, 0, 0];
    for (let t = 0; t < 16000; t += 1000 / 60) {
      w.step(1 / 60);
      if (view(robot) !== 2) {
        if (!steps) last = NaN;
        continue;
      }
      const now = hour();
      if (Number.isNaN(last)) from = robot.x;
      else {
        const by = ((((now - last + 6) % 12) + 12) % 12) - 6;
        // Never so fast that it seems to go backwards
        assert.ok(by * way >= 0 && Math.abs(by) <= 1, `${by}`);
        turned += by;
        if (by) steps++;
      }
      last = now;
    }
    assert.ok(Math.abs(turned - (robot.x - from) / 4) <= 1, `${turned} for ${robot.x - from}`);
    assert.ok(steps > 20);
    together(w, me, robot);
  }
});

test('thrown, we keep going for a bit, slower and slower, and stay on the table', () => {
  for (const [kind, speed] of [['faith', 200], ['bot', 200], ['faith', 900], ['bot', 900]] as const) {
    const { w, me, robot } = setup(400, 20);
    const thing = kind === 'bot' ? robot : me;
    pull(w, thing, speed, 300);
    w.release();
    for (const more = soon(); thing.y < FLOOR; more()) w.step(0.01);
    const { x } = thing;
    let [last, by] = [x, 9];
    run(w, 250, () => {
      onTable(w, thing);
      assert.ok(thing.x - last <= by + 0.51);
      [last, by] = [thing.x, thing.x - last];
    });
    if (speed === 200) assert.ok(thing.x > x + 3, kind);
    run(w, 12000);
    together(w, me, robot);
  }
});

test('a frame that takes no time changes nothing', () => {
  const { w, me, robot } = setup(400, 20);
  for (const thing of [me, robot]) {
    pull(w, thing, 200, 200);
    const before = picture(w);
    w.step(0);
    assert.deepEqual(picture(w), before);
    w.release();
    w.step(0);
    run(w, 9000);
    together(w, me, robot);
  }
});

test('the robot fits in its own picture in every pose, outline and all', () => {
  for (const flip of [false, true])
    for (const lean of [-1, 0, 1])
      for (const wag of [-3, 3])
        for (const [squash, lift] of [[0, 0], [1, 0], [2, 0], [0, 3]]) {
          const g = robotAs({ flip, lean, wag, squash, lift });
          for (let i = 0; i < g.px.length; i++) {
            const [x, y] = [i % g.w, Math.floor(i / g.w)];
            if (g.px[i] && (x === 0 || x === g.w - 1 || y === 0)) assert.equal(g.px[i], index.k);
          }
        }
});

test('and turned to the side too', () => {
  for (const dir of [-1, 1] as const)
    for (const view of [1, 2] as const)
      for (const lean of [-1, 0, 1] as const)
        for (const trail of [-2, 3])
          for (const [squash, lift] of [[0, 0], [1, 0], [0, 3]] as const) {
            const g = robotTurned({ dir, view, lean, trail, squash, lift, spin: 1 });
            assert.deepEqual([g.w, g.h], [BOT.w, BOT.h]);
            for (let i = 0; i < g.px.length; i++) {
              const [x, y] = [i % g.w, Math.floor(i / g.w)];
              if (g.px[i] && (x === 0 || x === g.w - 1 || y === 0)) assert.equal(g.px[i], index.k);
            }
          }
});

test('play with us, two plants and the tray for a while, and everything has its own place in the end', () => {
  for (let seed = 1; seed <= 300; seed++) {
    const width = [300, 420, 700][seed % 3];
    const tray = width > 400 ? { x: 80, grid: new Grid(70, 6).rect(0, 0, 70, 6, '5'), up: 6 } : undefined;
    const [me, robot] = [faith(width - SIZE.w - 8), bot(width - SIZE.w - 8 + BESIDE)];
    const things = [plant('pine', 4), plant('bamboo', 40), robot, me];
    const w = new World({ width, things, tray, seed });
    assert.ok(w.tidy);
    const pick = (n: number) => Math.floor(w.random() * n);
    const play = (ms: number) => {
      for (let t = 0; t < ms; t += 16) {
        w.step(0.016);
        const down = [me, robot].every((t) => !t.held && t.y === FLOOR);
        assert.ok(!down || Math.abs(apart(me, robot)) > 31, `seed ${seed}: ${apart(me, robot)} apart`);
      }
    };
    for (let i = 0; i < 10; i++) {
      const thing = things[pick(4)];
      const { grid, dx, dy } = thing.sprite(w);
      const [x, y] = [thing.x + dx + grid.w / 2, thing.y + dy + grid.h / 2];
      if (!pick(4)) thing.tap(thing.region?.(pick(grid.w), pick(grid.h)) ?? '', w);
      else if (w.press(x, y, 4)) {
        const [to, high, n] = [pick(width), pick(90), 1 + pick(20)];
        for (let k = 1; k <= n; k++) {
          w.move(x + ((to - x) * k) / n, y + ((high - y) * k) / n);
          w.step(0.016);
        }
        w.release();
      }
      play(pick(2) ? pick(4000) : pick(400));
    }
    play(16000);
    // What you took off the robot I may go and see
    takeOff(w, robot);
    for (let t = 0; t < 3000 || me.out; t += 500) {
      assert.ok(t < 30000, `seed ${seed}: never home`);
      play(500);
    }
    const where = `seed ${seed}: ${things.map((t) => `${t.kind} ${t.x}`)}`;
    assert.ok(w.tidy, where);
    // Between two hellos we both stand as we do at home, the other way around if it is on my left
    for (const more = soon(); w.now % 4400 < 3000; more()) w.step(0.016);
    const [mine, its] = [me.sprite(w), robot.sprite(w)];
    const left = apart(me, robot) < 0;
    assert.deepEqual(mine.grid.px, meAs({ arms: left ? ['down', 'mid'] : ['mid', 'down'] }).px, where);
    assert.deepEqual(its.grid.px, robotAs({ flip: left }).px, where);
  }
});

/** The middle of the tray and the row of its rim. */
const rim = (g: Grid) => {
  const last = [...g.px.keys()].findLast((i) => i < 22 * g.w && g.px[i] === index.d)!;
  const y = Math.floor(last / g.w);
  const first = [...Array(g.w).keys()].find((x) => g.get(x, y) === index.R)!;
  return [(first + (last % g.w)) / 2, y];
};

test('pinch the tray and it pops up and clicks back down, pinch the heart and it lights up', () => {
  const film = (region: string) => {
    const { w, me, robot, home } = setup(300, undefined, { calm: true });
    const { x } = robot;
    robot.tap(region, w);
    const seen: Grid[] = [];
    run(w, 1600, () => {
      const { grid, dx, dy } = robot.sprite(w);
      assert.deepEqual([robot.x, dx, dy, apart(me, robot)], [x, 0, -BOT.h, BESIDE]);
      seen.push(grid);
    });
    assert.deepEqual(picture(w), still(w, home));
    return seen;
  };
  const tray = film('tray').map((g) => rim(g)[1]);
  const rest = rim(robotAs())[1];
  assert.equal(tray[0], rest + 1); // it squats
  assert.equal(Math.min(...tray), rest - 8);
  assert.equal(tray[tray.length - 1], rest);
  // Twice, like a heartbeat
  const glow = film('heart').map((g) => g.px.filter((v, i) => i > 36 * g.w && v === index.X).length);
  assert.equal(glow.filter((n, i) => n > 10 && (glow[i - 1] ?? 0) <= 10).length, 2);
});

test('a plant or a cup stands in the middle of the tray, whatever the robot does', () => {
  const cup = Grid.from(`
kYyyyk
.kvvk.`);
  for (const [kind, thing] of [['plum', sprite('plum')], ['pine', sprite('pine')], ['bamboo', sprite('bamboo')], ['cup', cup]] as const) {
    const ride = RIDE[kind];
    const looks = [...settle(ride), ...offer(ride, 1), ...offer(ride, -1), ...[-1, 0, 1].map((sway) => [0, drive(ride, sway)] as const)].map(([, look]) => look);
    for (const look of looks)
      for (const lean of [-1, 0, 1] as const)
        for (const pose of [{ ...look, lean }, { ...look, lean, flip: true }, ...([1, 2] as const).flatMap((view) => ([-1, 1] as const).map((dir) => ({ ...look, eyes: 'happy', lean, view, dir }) as const))]) {
          const g = 'view' in pose ? robotTurned(pose) : robotAs(pose);
          const [middle, row] = rim(g);
          const [x, y] = seat(pose, thing);
          const foot = [...Array(thing.w).keys()].filter((i) => thing.get(i, thing.h - 1));
          assert.ok(Math.abs(x + (foot[0] + foot[foot.length - 1]) / 2 - middle) <= 0.5, kind);
          assert.equal(y + thing.h, row);
        }
  }
  // And nothing it does with the tray gets cut off
  for (const [, look] of [...OPEN, ...CLOSE])
    for (const flip of [false, true]) {
      const g = robotAs({ ...look, flip });
      assert.ok(g.px.every((v, i) => !v || v === index.k || (i >= g.w && i % g.w > 0 && i % g.w < g.w - 1)));
    }
});

test('when I end up on the other side of it, its antenna swings over', () => {
  const { w, me, robot } = setup(400, 160);
  const { x } = robot;
  carry(w, me, robot.x + BESIDE - 4);
  run(w, 600);
  w.release();
  run(w, 3500);
  assert.deepEqual([robot.x, apart(me, robot), view(robot)], [x, -BESIDE, 0]);
  assert.equal(leans(robot.sprite(w).grid), -1);
});

/** Us two with the robot on my left or right, and a pine on my other side, this far from me. Beside it is the usual distance away. */
const visit = (way: 1 | -1, far: number, more = {}) => {
  const [me, robot] = [faith(200), bot(200 - way * BESIDE)];
  const pine = plant('pine', way > 0 ? 200 + 33 + far : 200 + 8 - far - 24);
  return { w: new World({ width: 440, things: [pine, robot, me], ...more }), me, robot, pine, beside: way > 0 ? pine.x - 33 - GAP : pine.x + pine.w + GAP - 8 };
};
/** The table between me and it. */
const room = (me: Thing, pine: Thing) => Math.max(pine.x - me.x - 33, me.x + 8 - pine.x - pine.w);
/** Where I stop on my way from 200 to there: on my last whole step. */
const short = (to: number) => 200 + Math.sign(to - 200) * Math.floor(Math.abs(to - 200) / STEP) * STEP;
const arrive = (w: World, me: { out: boolean }, each?: () => void) => {
  for (let t = 0; me.out; t += 10) {
    assert.ok(t < 20000);
    w.step(0.01);
    each?.();
  }
};

test('I walk over to a plant, keep my distance, and walk back to the robot', () => {
  for (const way of [1, -1] as const)
    for (const far of [18, 25, 47, 90, 140]) {
      const { w, me, robot, pine, beside } = visit(way, far);
      const { x } = robot;
      const heard: boolean[] = [];
      assert.ok(me.go(w, beside, { what: pine, then: (there) => heard.push(there) }));
      let last = me.x;
      arrive(w, me, () => {
        assert.ok((me.x - last) * way >= 0, 'never backwards');
        last = me.x;
        assert.equal(robot.x, x, 'the robot waits');
        assert.ok(w.tidy);
      });
      assert.deepEqual([me.x, heard], [short(beside), [true]]);
      assert.ok(room(me, pine) >= GAP && room(me, pine) < GAP + STEP);
      assert.ok(me.go(w, 200, { what: pine }));
      arrive(w, me);
      assert.deepEqual([me.x, robot.x], [200, x]);
      run(w, 6000);
      together(w, me, robot);
    }
});

test('I turn before I walk, and to the front again when I stop', () => {
  for (const dir of [1, -1] as const) {
    const { w, me } = setup(400, 200, {}, []);
    w.things.splice(w.things.indexOf(w.find('bot')!), 1);
    me.go(w, 200 + dir * 30);
    const seen: Grid[] = [];
    arrive(w, me, () => {
      const { grid, dx, dy } = me.sprite(w);
      assert.deepEqual([dx, dy], [0, -ME.h]);
      if (grid !== seen[seen.length - 1]) seen.push(grid);
    });
    const down = { arms: ['down', 'down'] } as const;
    const turn = [meAs({ ...down, look: dir }), meAs({ ...down, look: 2 * dir }), turnedB(dir), sideA(dir)];
    const steps = [3, 4, 5, 6, 7, 0, 1, 2, 3, 4, 5, 6];
    const same = (a: Grid, b: Grid) => a.px.every((v, i) => v === b.px[i]);
    assert.ok([...turn, ...steps.map((f) => sideA(dir, f))].every((g, i) => same(g, seen[i])));
    // After three steps the other foot is in front. My hair still swings when I am back, so only the turn itself
    assert.ok(same(seen[16], sideA(dir, { near: 2, far: 0 })) && same(seen[17], turnedB(dir)));
  }
});

test('I stop on my last whole step and never go past where I was going, and less than a step away I stay where I am', () => {
  // Every way my left edge moves from one picture to the next is a step of the walk
  const walk = new Walk(1, 2);
  const strides = new Set([0]);
  for (const more = soon(); !walk.done; more()) strides.add(walk.advance(0.001));
  for (const way of [1, -1] as const)
    for (let far = 0; far <= 80; far++)
      for (const hurry of [false, true]) {
        const { w, me, robot } = visit(way, 120);
        const to = 200 + way * far;
        assert.equal(me.go(w, to, { hurry }), far >= STEP, `${way} ${far}`);
        let { x } = me;
        arrive(w, me, () => {
          assert.ok((to - me.x) * way >= 0, `${way} ${far}: past it`);
          assert.ok(strides.has((me.x - x) * way), `${way} ${far}: ${me.x - x}`);
          assert.equal(me.sprite(w).dy, -ME.h, 'never in the air');
          x = me.x;
        });
        assert.equal(me.x, short(to), `${way} ${far}`);
        assert.ok(me.go(w, 200) === (far >= STEP));
        arrive(w, me);
        run(w, 4000);
        assert.equal(me.x, 200);
        together(w, me, robot);
      }
});

test('I never laugh on a walk, and not when I arrive', () => {
  for (const hurry of [false, true]) {
    const { w, me, pine, beside } = visit(-1, 160);
    me.go(w, beside, { what: pine, hurry });
    let [open, happy, was] = [0, 0, false];
    const look = () => {
      const { grid } = me.sprite(w);
      const face = [...grid.px.subarray(15 * ME.w, 24 * ME.w)];
      open = Math.max(open, face.filter((v) => v === index.f).length);
      const now = face.filter((v) => v === index.W).length === 0;
      if (now && !was) happy++;
      was = now;
    };
    arrive(w, me, look);
    // Surprised is six dots at most, a laugh is nine
    assert.deepEqual([open, happy], hurry ? [6, 0] : [0, 1]);
  }
});

test('nobody walks through anything', () => {
  const { w, me, pine, beside } = visit(1, 90);
  const bamboo = plant('bamboo', 250);
  w.things.push(bamboo);
  assert.ok(!me.go(w, beside, { what: pine }));
  assert.ok(!me.go(w, -60) && !me.go(w, 200 - 60), 'the robot is there');
  bamboo.x = 380;
  // Off the table, or onto the tray
  assert.ok(!me.go(w, 420));
  w.tray = { x: 240, grid: new Grid(20, 6).rect(0, 0, 20, 6, '5'), up: 6 };
  assert.ok(!me.go(w, beside, { what: pine }) && !me.out);
  w.tray = undefined;
  assert.ok(me.go(w, beside, { what: pine }));
  assert.ok(!me.go(w, 200), 'one at a time');
});

test('something is put in my way, and I stop in front of it', () => {
  for (const way of [1, -1] as const)
    for (let ms = 0; ms < 2600; ms += 130) {
      const { w, me, pine, beside } = visit(way, 150);
      const bamboo = plant('bamboo', way > 0 ? 420 : 4);
      w.things.push(bamboo);
      let there: boolean | undefined;
      me.go(w, beside, { what: pine, then: (ok) => (there = ok) });
      carry(w, bamboo, way > 0 ? 290 : 134, 30);
      run(w, ms);
      w.release();
      arrive(w, me);
      run(w, 600);
      assert.ok(w.tidy, `${ms}`);
      assert.equal(there, me.x === short(beside));
      if (ms < 1000) assert.ok(!there);
    }
});

test('what I go to is taken away, and I stop after this step', () => {
  const { w, me, pine, beside } = visit(1, 120);
  let there: boolean | undefined;
  me.go(w, beside, { what: pine, then: (ok) => (there = ok) });
  run(w, 900);
  const { x } = me;
  carry(w, pine, pine.x + 10);
  arrive(w, me);
  assert.equal(there, false);
  assert.ok(me.x - x <= 10 && (me.x - 200) % 10 === 0);
  // Coming back from it is another matter
  w.release();
  run(w, 800);
  assert.ok(me.go(w, 200, { what: pine, then: (ok) => (there = ok) }));
  run(w, 300);
  carry(w, pine, pine.x + 10);
  arrive(w, me);
  assert.deepEqual([me.x, there], [200, true]);
});

test('taken away while I turn round at the end, I am not there either', () => {
  for (const way of [1, -1] as const)
    for (let ms = 0; ms < 240; ms += 40) {
      const { w, me, pine } = visit(way, 33);
      const to = 200 + way * 33;
      let there: boolean | undefined;
      assert.ok(me.go(w, to, { what: pine, then: (ok) => (there = ok) }));
      for (const more = soon(); me.x !== short(to); more()) w.step(0.01);
      run(w, ms);
      assert.ok(me.out);
      w.press(pine.x + 12, pine.y - 3);
      w.move(pine.x + 12, pine.y - 30);
      arrive(w, me);
      assert.equal(there, false, `${way} ${ms}`);
    }
});

test('the table gets narrower or wider while I walk, and I stop after this step', () => {
  for (const way of [1, -1] as const)
    for (const more of [-60, -20, 40])
      for (const ms of [100, 700, 1500, 2500]) {
        const { w, me, pine, beside } = visit(way, 140);
        // It keeps to the left side of the table and I keep to the right
        let there: boolean | undefined;
        me.go(w, beside, { what: pine, then: (ok) => (there = ok) });
        run(w, ms);
        w.resize(440 + way * more);
        assert.ok(w.tidy);
        const x = me.x;
        arrive(w, me);
        assert.ok(there === false && Math.abs(me.x - x) <= 10, `${way} ${more} ${ms}`);
        assert.ok(w.tidy);
      }
});

test('a plant I am right next to stays in front of me', () => {
  const { w, me } = visit(1, 40);
  const pine = w.find('pine')!;
  const whole = () => {
    const g = new Grid(w.width, HEIGHT);
    w.draw(g);
    const { grid, dx, dy } = pine.sprite(w);
    return grid.px.every((v, i) => !v || g.get(pine.x + dx + (i % grid.w), pine.y + dy + Math.floor(i / grid.w)) === v);
  };
  me.go(w, pine.x - 28, { what: pine });
  arrive(w, me, () => assert.ok(!me.out || whole()));
  me.go(w, 200, { what: pine });
  arrive(w, me, () => assert.ok(!me.out || whole()));
});

test('picked up on the way, I forget where I was going', () => {
  for (const ms of [100, 700, 1500]) {
    const { w, me, robot, pine, beside } = visit(1, 80);
    let heard = false;
    me.go(w, beside, { what: pine, then: () => (heard = true) });
    run(w, ms);
    carry(w, me, me.x + 10);
    assert.ok(!me.out);
    run(w, 300);
    w.release();
    run(w, 12000);
    assert.ok(!heard && w.tidy);
    assert.equal(Math.sign(apart(me, robot)), -1);
  }
});

test('on my way I have no time for pinches or tea', () => {
  const film = (bother: boolean) => {
    const { w, me, pine, beside } = visit(1, 90);
    me.go(w, beside, { what: pine });
    const seen: string[] = [];
    arrive(w, me, () => {
      if (bother && me.out) {
        me.tap('legs', w);
        me.play(w);
        me.drink(w);
      }
      if (me.out) seen.push(me.sprite(w).grid.px.join());
    });
    return seen;
  };
  assert.deepEqual(film(true), film(false));
  const { w, me, pine, beside } = visit(1, 90);
  const { things } = teaSet(true, 20);
  const cup = things.find((t) => t.kind === 'cup')!;
  w.things.push(...things);
  for (let i = 0; i < 2; i++) {
    w.act('teapot');
    run(w, 400);
  }
  assert.ok(cup.welcome!(w, me));
  me.go(w, beside, { what: pine });
  assert.ok(!cup.welcome!(w, me) && !cup.dropped!(w, me, [20, FLOOR]));
});

test('I may walk around as much as I like, and in the end we are side by side', () => {
  let all = 0;
  for (let seed = 1; seed <= 200; seed++) {
    const width = [300, 420, 700][seed % 3];
    const home = width - SIZE.w - 8;
    const [me, robot] = [faith(home), bot(home + BESIDE)];
    const things = [plant('pine', 4), plant('plum', 60), robot, me];
    const w = new World({ width, things: [...things], seed, calm: seed % 7 === 0 });
    const pick = (n: number) => Math.floor(w.random() * n);
    let walks = 0;
    const play = (ms: number) => {
      for (let t = 0; t < ms; t += 16) {
        w.step(0.016);
        const down = [me, robot].every((t) => !t.held && t.y === FLOOR);
        assert.ok(!down || Math.abs(apart(me, robot)) > 31, `seed ${seed}: ${apart(me, robot)} apart`);
      }
    };
    for (let i = 0; i < 14; i++) {
      const thing = things[pick(4)];
      if (pick(2)) {
        const what = things[pick(2)];
        if (me.go(w, pick(2) ? pick(width) : what.x + pick(20), { hurry: !pick(3), what: pick(2) ? what : undefined })) walks++;
      } else if (w.press(thing.x + thing.w / 2, thing.y - 8, 4)) {
        const [to, high] = [pick(width), pick(90)];
        for (let k = 1; k <= 8; k++) {
          w.move(thing.x + ((to - thing.x) * k) / 8, high);
          w.step(0.016);
        }
        w.release();
      }
      if (!pick(6)) w.step(0.05);
      play(pick(2) ? pick(4000) : pick(500));
    }
    // Long enough to walk across the table and for the robot to come after me
    play(30000);
    // What you took off the robot I may go and see
    takeOff(w, robot);
    for (let t = 0; t < 3000 || me.out; t += 500) {
      assert.ok(t < 30000, `seed ${seed}: never home`);
      play(500);
    }
    const where = `seed ${seed}: ${things.map((t) => `${t.kind} ${t.x}`)}`;
    assert.ok(!me.out, where);
    all += walks;
    // Right up to a plant I am closer to it than it should be, until I go home again
    assert.ok(Math.abs(apart(me, robot)) >= BESIDE, where);
    for (const more = soon(); w.now % 4400 < 3000; more()) w.step(0.016);
    const left = apart(me, robot) < 0;
    assert.deepEqual(me.sprite(w).grid.px, meAs({ arms: left ? ['down', 'mid'] : ['mid', 'down'] }).px, where);
    assert.deepEqual(robot.sprite(w).grid.px, robotAs({ flip: left }).px, where);
  }
  assert.ok(all > 200, `${all} walks`);
});
