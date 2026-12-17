import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Grid } from '../pixel/grid.ts';
import { index } from '../pixel/palette.ts';
import { sprite } from '../pixel/sprites.ts';
import { teaSet } from './tea.ts';
import type { Thing } from './types.ts';
import { FLOOR, HEIGHT, World } from './world.ts';

const X = 60;
const TRAY = FLOOR - 6; // what the tea things stand on

function table({ small = false, calm = false, guests = [] as Thing[] } = {}) {
  const { tray, things } = teaSet(small, X);
  return new World({ width: 260, things: [...guests, ...things], tray, calm });
}
const run = (w: World, ms: number) => {
  for (let t = 0; t < ms; t += 10) w.step(0.01);
};
const paint = (w: World) => {
  const g = new Grid(w.width, HEIGHT);
  w.draw(g);
  return g;
};
const all = (w: World, kind: string) => w.things.filter((t) => t.kind === kind).sort((a, b) => a.x - b.x);
const isTea = (v: number) => v === index.Y || v === index.y || v === index.o;
const full = (w: World, cup: Thing) => cup.sprite(w).grid.get(1, 0) === index.Y;
const fulls = (w: World) => all(w, 'cup').map((cup) => full(w, cup));
/** Rows of tea in the upright pitcher. */
const left = (w: World) => {
  const { grid } = w.find('pitcher')!.sprite(w);
  return [...Array(grid.h).keys()].filter((j) => [...Array(grid.w).keys()].some((i) => isTea(grid.get(i, j)))).length;
};

/** Pick something up and hold it with its bottom left corner here. */
function hold(w: World, t: Thing, x: number, y: number) {
  const { grid, dx, dy } = t.sprite(w);
  // The claw takes it by the top.
  const [toX, toY] = [x + t.grip![0], y - t.grip![1]];
  for (let i = 0; i < grid.px.length; i++) {
    const [px, py] = [t.x + dx + (i % grid.w), t.y + dy + Math.floor(i / grid.w)];
    if (w.at(px, py)?.thing !== t) continue;
    assert.ok(w.press(px, py));
    w.move(px, py - 9);
    w.move(toX, toY);
    assert.equal(w.holding, t);
    return (x: number, y: number) => w.move(toX + x, toY + y);
  }
  throw new Error(`no ${t.kind} to pick up`);
}

/** Somebody who likes tea. */
function guest(x: number, more: Partial<Thing> = {}) {
  const grid = new Grid(24, 30).rect(0, 0, 24, 30, 'w');
  const t = {
    kind: 'guest', x, y: FLOOR, w: 24, vy: 0, held: false, layer: 5, anchor: 'right' as const, lands: 'table' as const, sips: 0,
    sprite: () => ({ grid, dx: 0, dy: -30 }),
    tap() {},
    drink() {
      t.sips++;
    },
    ...more,
  };
  return t;
}

test('at home it is exactly the drawing', () => {
  for (const small of [false, true]) {
    const art = sprite(small ? 'traylet' : 'tray');
    const want = new Grid(260, HEIGHT).stamp(art, X, FLOOR - art.h);
    for (const calm of [false, true]) assert.deepEqual(paint(table({ small, calm })).px, want.px);
    // Only the steam moves.
    const w = table({ small });
    run(w, 3000);
    const now = paint(w);
    const from = (small ? 0 : FLOOR - art.h + 4) * 260;
    assert.deepEqual(now.px.slice(from), want.px.slice(from));
  }
});

test('with less motion nothing moves by itself', () => {
  const w = table({ calm: true });
  const before = paint(w);
  w.act('teapot');
  run(w, 3000);
  const after = paint(w);
  assert.notDeepEqual(after.px, before.px);
  run(w, 2000);
  assert.deepEqual(paint(w).px, after.px);
});

test('the pieces and the tray stand on their own', () => {
  const { tray, things } = teaSet(false, X);
  assert.deepEqual(things.map((t) => t.kind), ['teapet', 'teapot', 'pitcher', 'cup', 'cup', 'cup']);
  assert.deepEqual(teaSet(true, X).things.map((t) => t.kind), ['teapet', 'teapot', 'cup', 'cup']);
  for (let i = 0; i < tray.grid.w; i++) assert.ok(tray.grid.get(i, 0));
  for (const t of things) assert.equal(t.w, t.sprite(new World({ width: 1, things: [] })).grid.w);
});

test('the pitcher fills cups until it is empty, and the pot fills the pitcher', () => {
  const w = table();
  const cups = all(w, 'cup');
  const pitcher = w.find('pitcher')!;
  assert.equal(left(w), 4);
  for (const [i, cup] of cups.entries()) {
    hold(w, pitcher, cup.x - 8, TRAY - 16);
    run(w, 600);
    assert.equal(full(w, cup), false);
    run(w, 700);
    assert.equal(full(w, cup), true);
    w.move(20, 40);
    w.release();
    run(w, 900);
    assert.equal(left(w), 3 - i);
  }
  // Nobody needs any more.
  hold(w, pitcher, cups[0].x - 8, TRAY - 16);
  run(w, 1500);
  assert.equal(left(w), 1);
  w.release();
  run(w, 500);
  hold(w, pitcher, X + 27, TRAY - 5);
  w.release();
  run(w, 500);

  const pot = w.find('teapot')!;
  hold(w, pot, pitcher.x - 10, TRAY - 16);
  run(w, 1400);
  assert.equal(left(w), 4);
});

test('the pot does not pour into cups when there is a pitcher', () => {
  const w = table();
  hold(w, w.find('teapot')!, X + 34, TRAY - 18);
  run(w, 2000);
  assert.deepEqual(fulls(w), [false, false, false]);
});

test('on phones the pot pours into cups, to either side', () => {
  for (const at of [-12, 4]) {
    const w = table({ small: true });
    const cup = all(w, 'cup')[at < 0 ? 0 : 1];
    const pot = w.find('teapot')!;
    const upright = pot.sprite(w).grid;
    hold(w, pot, cup.x + at, TRAY - 16);
    run(w, 600);
    // The stream ends inside the cup.
    const { grid, dx, dy } = pot.sprite(w);
    const stream = [...Array(grid.w).keys()].find((i) => isTea(grid.get(i, grid.h - 1)))!;
    assert.equal(pot.y + dy + grid.h - 1, cup.y - 5);
    assert.ok(pot.x + dx + stream > cup.x && pot.x + dx + stream < cup.x + cup.w - 1);
    run(w, 600);
    assert.equal(full(w, cup), true);
    w.release();
    run(w, 1000);
    assert.deepEqual(pot.sprite(w).grid.px, upright.px);
    assert.equal(pot.y, w.surface(pot));
  }
});

test('passing by does not spill', () => {
  const w = table();
  const move = hold(w, w.find('pitcher')!, X + 20, TRAY - 14);
  for (let i = 0; i < 40; i++) {
    move(i, 0);
    run(w, 10);
  }
  assert.equal(left(w), 4);
  assert.deepEqual(fulls(w), [false, false, false]);
});

test('one drink for each pour', () => {
  const she = guest(180);
  const w = table({ guests: [she] });
  const move = hold(w, w.find('pitcher')!, 175, FLOOR - 40);
  run(w, 600);
  assert.equal(she.sips, 0);
  run(w, 3000);
  assert.equal(she.sips, 1);
  assert.equal(left(w), 3);
  move(-60, 0);
  run(w, 200);
  move(0, 0);
  run(w, 1200);
  assert.equal(she.sips, 2);
  // Not while she is busy.
  move(-60, 0);
  run(w, 200);
  Object.assign(she, { busy: true });
  move(0, 0);
  run(w, 1200);
  assert.equal(she.sips, 2);
});

test('two who stand close together get one drink each', () => {
  const [she, robot] = [guest(180), guest(192)];
  const w = table({ guests: [she, robot] });
  hold(w, w.find('teapot')!, 184, FLOOR - 40);
  run(w, 6000);
  assert.deepEqual([she.sips, robot.sips], [1, 1]);
});

test('no drink for tea that would land on the table', () => {
  // Wide at the shoulders, with thin legs
  const grid = new Grid(24, 30).rect(0, 0, 24, 10, 'w').rect(10, 10, 4, 20, 'w');
  const she = guest(180, { sprite: () => ({ grid, dx: 0, dy: -30 }) });
  const w = table({ guests: [she] });
  hold(w, w.find('teapot')!, 171, FLOOR - 8);
  run(w, 2000);
  assert.equal(she.sips, 0);
});

test('off the tray the tea things stand in front', () => {
  const she = guest(180);
  for (const kind of ['teapet', 'teapot', 'pitcher', 'cup']) {
    const w = table({ guests: [she] });
    const t = all(w, kind)[0];
    const home = t.x;
    hold(w, t, 185, FLOOR - 3);
    w.release();
    run(w, 500);
    const { grid, dx, dy } = t.sprite(w);
    assert.equal(w.at(t.x + dx + grid.w / 2, t.y + dy + grid.h / 2)?.thing, t);
    hold(w, t, home, TRAY - 3);
    w.release();
    run(w, 500);
    assert.equal(t.layer, 2);
  }
});

test('a full cup is drunk and comes back empty', () => {
  const [she, robot] = [guest(180), guest(206, { drink: undefined })];
  const w = table({ guests: [she, robot] });
  w.act('teapot');
  run(w, 500);
  const cup = all(w, 'cup')[0];
  assert.ok(full(w, cup));
  const home = [cup.x, cup.y];
  hold(w, cup, 195, FLOOR - 15);
  w.release();
  assert.equal(she.sips, 1);
  assert.ok(cup.hidden && cup.busy);
  run(w, 850);
  assert.ok(cup.hidden);
  run(w, 100);
  assert.ok(!cup.hidden && !cup.busy && !full(w, cup));
  assert.ok(cup.y < FLOOR);
  run(w, 800);
  // Back in its place on the tray
  assert.deepEqual([cup.x, cup.y], home);

  // An empty one goes straight back.
  hold(w, cup, 190, FLOOR - 15);
  w.release();
  assert.ok(!cup.hidden);
  run(w, 800);
  assert.equal(she.sips, 1);
  assert.deepEqual([cup.x, cup.y], home);
});

test('the chick likes tea and dries in ten seconds', () => {
  const w = table();
  const chick = w.find('teapet')!;
  const dry = chick.sprite(w).grid;
  hold(w, w.find('teapot')!, chick.x + 5, TRAY - 18);
  run(w, 1400);
  const wet = chick.sprite(w).grid;
  assert.notDeepEqual(wet.px, dry.px);
  assert.deepEqual(wet.px.map((v) => +!!v), dry.px.map((v) => +!!v));
  run(w, 8000);
  assert.equal(chick.sprite(w).grid, wet);
  run(w, 2000);
  assert.equal(chick.sprite(w).grid, dry);
});

test('taps are small', () => {
  const w = table();
  run(w, 500);
  for (const kind of ['teapet', 'teapot', 'cup']) {
    const t = all(w, kind)[0];
    const { grid, dy } = t.sprite(w);
    t.tap('', w);
    run(w, 30);
    assert.equal(t.sprite(w).dy, dy - 1);
    run(w, 400);
    assert.equal(t.sprite(w).dy, dy);
    assert.equal(t.sprite(w).grid, grid);
  }
});

test('a cup steams for twenty seconds and stays full', () => {
  const w = table({ small: true });
  w.act('teapot');
  run(w, 1500);
  const steam = () => {
    let n = 0;
    for (let t = 0; t < 2000; t += 50) {
      run(w, 50);
      n += paint(w).px.slice(0, (TRAY - 5) * 260).filter((v) => v === index.m).length;
    }
    return n;
  };
  assert.ok(steam() > 10);
  run(w, 18000);
  assert.equal(steam(), 0);
  assert.deepEqual(fulls(w), [true, false]);
});

test('the button fills one cup at a time, then empties them', () => {
  const w = table();
  const places = w.things.map((t) => t.x);
  for (const want of [[true, false, false], [true, true, false], [true, true, true], [false, false, false]]) {
    w.act('teapot');
    run(w, 400);
    assert.deepEqual(fulls(w), want);
    assert.equal(left(w), 3);
  }
  // Pressed quickly, it still counts.
  for (let i = 0; i < 3; i++) w.act('teapot');
  run(w, 400);
  assert.deepEqual(fulls(w), [true, true, true]);
  assert.deepEqual(w.things.map((t) => t.x), places);
  // So does picking up the pot right after.
  w.act('teapot');
  run(w, 400);
  w.act('teapot');
  hold(w, w.find('teapot')!, X + 11, TRAY - 5);
  run(w, 400);
  w.release();
  assert.deepEqual(fulls(w), [true, false, false]);
  assert.equal(left(w), 3);
});

/** Where the tea from the teapot is in the air. The pot itself has none of these colours. */
const inAir = (w: World) => {
  const pot = w.find('teapot')!;
  const { grid, dx, dy } = pot.sprite(w);
  const at: [number, number][] = [];
  grid.px.forEach((v, i) => isTea(v) && at.push([Math.round(pot.x) + dx + (i % grid.w), Math.round(pot.y) + dy + Math.floor(i / grid.w)]));
  return at;
};

test('tea falls inside the cup, even with a shaky hand', () => {
  for (const at of [-12, 4]) {
    const w = table({ small: true });
    const cup = all(w, 'cup')[at < 0 ? 0 : 1];
    const move = hold(w, w.find('teapot')!, cup.x + at, TRAY - 18);
    let [longest, started, landed] = [0, 0, 0];
    for (let t = 0; t < 1200; t += 10) {
      move(Math.sin(t / 40) * 2, Math.cos(t / 70) * 2);
      run(w, 10);
      const tea = inAir(w);
      if (tea.length) started ||= t;
      for (const [x, y] of tea) {
        if (y < cup.y - 5) continue;
        assert.equal(y, cup.y - 5);
        assert.ok(x > cup.x && x < cup.x + cup.w - 1);
        landed ||= t;
      }
      // A few rows more each time, not all at once
      assert.ok(tea.length < longest + 6);
      longest = tea.length;
    }
    assert.ok(landed - started > 80);
    assert.ok(full(w, cup));
  }
});

test('the last of the tea falls in', () => {
  const w = table({ small: true });
  const cup = all(w, 'cup')[0];
  hold(w, w.find('teapot')!, cup.x - 12, TRAY - 18);
  run(w, 600);
  const top = Math.min(...inAir(w).map(([, y]) => y));
  w.release();
  run(w, 60);
  const rest = inAir(w).map(([, y]) => y);
  assert.ok(Math.min(...rest) > top && Math.max(...rest) === cup.y - 5);
  run(w, 400);
  assert.equal(inAir(w).length, 0);
});

test('tea goes into the pitcher behind its rim, down to the tea', () => {
  const w = table();
  const pitcher = w.find('pitcher')!;
  for (const cup of all(w, 'cup')) {
    w.act('teapot');
    run(w, 300);
    assert.ok(full(w, cup));
  }
  hold(w, pitcher, X + 72, TRAY - 18);
  run(w, 3000);
  hold(w, w.find('teapot')!, pitcher.x - 12, TRAY - 20);
  const rim = pitcher.y - 8;
  const levels = new Set<number>();
  for (let t = 0; t < 1600; t += 10) {
    run(w, 10);
    levels.add(left(w));
    for (const [x, y] of inAir(w)) {
      assert.notEqual(y, rim);
      if (y > rim) assert.ok(x > pitcher.x + 2 && x < pitcher.x + 7 && y < pitcher.y - 1);
    }
  }
  assert.ok(levels.size > 1 && levels.has(4));
});

test('a cup fills bit by bit', () => {
  const w = table({ small: true });
  const cup = all(w, 'cup')[0];
  hold(w, w.find('teapot')!, cup.x - 12, TRAY - 18);
  const seen = new Set<number>();
  for (let t = 0; t < 1200; t += 10) {
    run(w, 10);
    seen.add([...cup.sprite(w).grid.px].filter(isTea).length);
  }
  assert.deepEqual([...seen], [0, 2, 4]);
});

test('tea in the glass stays level, and the less there is the further it tips', () => {
  const w = table();
  const pitcher = w.find('pitcher')!;
  const waits: number[] = [];
  for (const cup of all(w, 'cup')) {
    hold(w, pitcher, cup.x - 8, TRAY - 18);
    let wait = 0;
    for (let t = 0; t < 1600; t += 10) {
      run(w, 10);
      const { grid } = pitcher.sprite(w);
      let low = false; // below the surface
      for (let y = 0; y < Math.min(9, grid.h); y++) {
        const row = [...Array(grid.w).keys()].map((x) => grid.get(x, y));
        if (row.filter(isTea).length > 2) low = true;
        else if (low) assert.ok(!row.includes(index.G));
      }
      if (cup.sprite(w).grid.px.some(isTea)) wait ||= t;
    }
    waits.push(wait);
    hold(w, pitcher, X + 10, TRAY - 25);
    run(w, 500);
  }
  assert.ok(waits[0] < waits[1] && waits[1] < waits[2]);
});

test('tilted, the pots are as big as upright', () => {
  for (const kind of ['teapot', 'pitcher']) {
    const w = table({ small: kind === 'teapot' });
    const t = w.find(kind)!;
    const size = () => {
      const { grid } = t.sprite(w);
      return [...grid.px].filter((v) => v && v !== index.m && (kind === 'pitcher' || !isTea(v))).length;
    };
    run(w, 50);
    const upright = size();
    const cup = all(w, 'cup')[0];
    for (const at of [cup.x - t.w + 2, cup.x + 5]) {
      hold(w, t, at, TRAY - 18);
      // Until the tea is on its way
      for (let ms = 0; ms < 330; ms += 10) {
        run(w, 10);
        assert.ok(Math.abs(size() - upright) < upright * 0.2);
      }
      w.release();
      run(w, 600);
    }
  }
});

test('a pot that poured to the left turns round, it does not flip', () => {
  const w = table({ small: true });
  const pot = w.find('teapot')!;
  const upright = pot.sprite(w).grid;
  hold(w, pot, all(w, 'cup')[1].x + 4, TRAY - 18);
  run(w, 700);
  w.release();
  let front = 0;
  for (let t = 0; t < 600 && pot.sprite(w).grid !== upright; t += 10) {
    const { grid, dx } = pot.sprite(w);
    // Neither the handle nor the spout sticks out.
    const clay = (x: number) => [...Array(11).keys()].some((y) => grid.get(x - dx, y) === index.k);
    if (!clay(1) && !clay(13)) front += 10;
    run(w, 10);
  }
  assert.ok(front >= 30);
  assert.equal(pot.sprite(w).grid, upright);
});

test('steam is never on the glass', () => {
  for (const [byX, byY] of [[0, -60], [80, -50], [-30, -20]]) {
    const w = table();
    const pitcher = w.find('pitcher')!;
    run(w, 2000);
    const move = hold(w, pitcher, pitcher.x, pitcher.y - 4);
    for (let t = 0; t <= 40; t++) {
      move((byX * t) / 40, (byY * t) / 40);
      run(w, 10);
      const now = paint(w);
      const { grid, dx, dy } = pitcher.sprite(w);
      grid.px.forEach((v, i) => {
        const x = Math.round(pitcher.x) + dx + (i % grid.w);
        const y = Math.round(pitcher.y) + dy + Math.floor(i / grid.w);
        if (v) assert.equal(now.get(x, y), v);
      });
    }
  }
});

test('a dropped cup hops once, and a pot hardly', () => {
  const hops = (kind: string) => {
    const w = table();
    const t = all(w, kind)[0];
    hold(w, t, t.x, TRAY - 30);
    run(w, 50);
    w.release();
    let [high, down] = [0, false];
    for (let ms = 0; ms < 900; ms += 10) {
      run(w, 10);
      if (t.y > TRAY - 1) down = true;
      if (down) high = Math.max(high, TRAY - t.y);
    }
    assert.equal(t.y, TRAY);
    return high;
  };
  const cup = hops('cup');
  assert.ok(cup > 1 && cup < 3);
  for (const kind of ['teapot', 'pitcher', 'teapet']) assert.ok(hops(kind) < cup);
});
