import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Grid } from '../pixel/grid.ts';
import { index } from '../pixel/palette.ts';
import { sprite } from '../pixel/sprites.ts';
import { plant } from './plants.ts';
import { soon } from './testing.ts';
import type { Bit, Thing } from './types.ts';
import { FLOOR, HEIGHT, World } from './world.ts';

const KINDS = ['pine', 'bamboo', 'plum'] as const;
type Kind = (typeof KINDS)[number];

/** One plant on an empty table, with everything that falls off it. */
function table(kind: Kind, o: { calm?: boolean; seed?: number } = {}) {
  const thing = plant(kind, 40);
  const w = new World({ width: 120, things: [thing], ...o });
  const fell: Bit[] = [];
  const spawn = w.spawn.bind(w);
  w.spawn = (bit) => (fell.push(bit), spawn(bit));
  const run = (ms: number) => {
    for (let t = 0; t < ms; t += 10) w.step(0.01);
  };
  const look = () => thing.sprite(w).grid;
  const same = () => assert.deepEqual(look().px, rest(kind).px);
  const tap = (times = 1, every = 300) => {
    for (let i = 0; i < times; i++) {
      thing.tap('top', w);
      run(every);
    }
  };
  const count = (letters: string) => look().px.filter((v) => [...letters].some((l) => v === index[l])).length;
  // How far the wood is off to the side in a row that never loses anything on that side
  const off = ([y, end]: Row) => edge(look(), y, end) - edge(rest(kind), y, end);
  const lean = () => off(WOOD[kind][0]);
  return { thing, w, fell, run, look, same, tap, count, off, lean };
}

/** Today's drawing, with the room the plant keeps around it. */
function rest(kind: Kind): Grid {
  const art = sprite(kind);
  return new Grid(art.w + 4, art.h + 1).stamp(art, 2, 1);
}

type Row = readonly [y: number, end: 'left' | 'right'];
/** From the tip down */
const WOOD: Record<Kind, readonly Row[]> = {
  pine: [[6, 'left'], [14, 'right'], [16, 'right']],
  bamboo: [[5, 'left'], [11, 'left']],
  plum: [[0, 'left'], [14, 'right']],
};
/** The first or last pixel of a row */
function edge(g: Grid, y: number, end: Row[1]): number {
  const row = [...Array(g.w).keys()].filter((x) => g.get(x, y + 1));
  return end === 'left' ? row[0] : row.at(-1)!;
}

/** How many separate pieces a drawing is in. Corners count as touching. */
function pieces(g: Grid): number {
  const seen = new Set<number>();
  let n = 0;
  g.px.forEach((v, i) => {
    if (!v || seen.has(i)) return;
    n++;
    const todo = [i];
    seen.add(i);
    for (let at = todo.pop(); at !== undefined; at = todo.pop())
      for (const dy of [-1, 0, 1])
        for (const dx of [-1, 0, 1]) {
          const [x, y] = [(at % g.w) + dx, Math.floor(at / g.w) + dy];
          if (!g.get(x, y) || seen.has(y * g.w + x)) continue;
          seen.add(y * g.w + x);
          todo.push(y * g.w + x);
        }
  });
  return n;
}

for (const kind of KINDS) {
  test(`${kind}: at rest it is today's drawing`, () => {
    const { thing, w, run, same } = table(kind);
    const art = sprite(kind);
    const [drawn, today] = [new Grid(120, HEIGHT), new Grid(120, HEIGHT).stamp(art, 40, FLOOR - art.h)];
    w.draw(drawn);
    assert.deepEqual(drawn.px, today.px);
    run(5000);
    same();
    assert.equal(thing.w, art.w);
  });

  test(`${kind}: a tap bends it, and the tip goes furthest and last`, () => {
    const { thing, w, run, look, off } = table(kind);
    const art = sprite(kind);
    const foot = { pine: 17, bamboo: 13, plum: 15 }[kind];
    const path = WOOD[kind].map(() => [] as number[]);
    thing.tap('top', w);
    for (let t = 0; t < 1000; t += 10) {
      WOOD[kind].forEach((row, i) => path[i].push(off(row)));
      for (let y = foot; y < art.h; y++)
        for (let x = kind === 'pine' ? 8 : 9; x < (kind === 'bamboo' ? art.w : 14); x++) assert.equal(look().get(x + 2, y + 1), art.get(x, y));
      assert.equal(pieces(look()), 1);
      run(10);
    }
    const [tip] = path;
    const starts = path.map((p) => p.findIndex((d) => d !== 0));
    starts.slice(1).forEach((start) => assert.ok(start > 0 && start < starts[0]));
    path.slice(1).forEach((p) => assert.equal(Math.max(...p), 1));
    const steps = tip.filter((d, i) => d !== tip[i - 1]);
    assert.deepEqual(steps, [0, 1, 2, 1, 0, -1, 0, 1, 0]);
    // It stays at the far end longer than it takes to get there
    assert.ok(tip.filter((d) => d === 2).length >= 2 * tip.slice(0, tip.indexOf(2)).filter((d) => d === 1).length);
    assert.ok(tip.lastIndexOf(1) < 75, 'and it is over soon');
  });

  test(`${kind}: the pot only nudges it`, () => {
    const { thing, w, fell, run, same } = table(kind);
    w.press(thing.x + 10, FLOOR - 3);
    w.release();
    run(100);
    assert.notDeepEqual(thing.sprite(w).grid.px, rest(kind).px);
    run(600);
    same();
    assert.equal(fell.length, 0);
    assert.equal(thing.region!(5, 3), 'top');
    assert.equal(thing.region!(5, thing.sprite(w).grid.h - 3), 'pot');
  });

  test(`${kind}: nothing ever floats in the air`, () => {
    for (let seed = 1; seed < 25; seed++) {
      const { w, look, thing } = table(kind, { seed: seed * 7919 });
      const watch = (ms: number) => {
        for (let t = 0; t < ms; t += 10) {
          w.step(0.01);
          assert.equal(pieces(look()), 1);
        }
      };
      for (let i = 0; i < 12; i++) {
        thing.tap('top', w);
        watch(90 + w.random() * 300);
        if (i % 4 === seed % 4) watch(seed * 250);
      }
      watch((seed % 5) * 6000);
      thing.drink!(w);
      watch(2500);
      w.press(thing.x + 10, FLOOR - 3);
      for (let i = 0; i < 120; i++) {
        w.move(60 + 12 * Math.sin(i / (2 + (seed % 5))), 60);
        watch(10);
      }
      w.release();
      watch(1500);
    }
  });

  test(`${kind}: shaking it about in the claw sheds, and carrying it doesn't`, () => {
    const sheds = (path: (s: number) => number) => {
      const { thing, w, fell } = table(kind);
      const when: number[] = [];
      w.press(thing.x + 10, FLOOR - 3);
      for (let i = 0; i < 90; i++) {
        const n = fell.length;
        w.move(60 + path(i / 60), 60);
        w.step(1 / 60);
        if (fell.length > n) when.push(w.now);
      }
      return when;
    };
    assert.deepEqual(sheds((s) => s * 25), []);
    assert.deepEqual(sheds((s) => 25 * Math.sin(s * 6)), []);
    assert.ok(sheds((s) => 12 * Math.sin(s * 25)).length >= 3);
  });

  test(`${kind}: the top trails in the claw, and swings past when it stops`, () => {
    for (const way of [1, -1]) {
      const { thing, w, run, same, lean } = table(kind);
      const seen: number[] = [];
      w.press(thing.x + 10, FLOOR - 3);
      for (let i = 0; i < 90; i++) {
        if (i < 18) w.move(thing.x + 10 + way * 2, 60);
        w.step(1 / 60);
        if (i === 17) assert.equal(lean(), -2 * way);
        if (i > 17 && seen.at(-1) !== lean()) seen.push(lean());
      }
      assert.equal(Math.max(...seen.map((d) => d * way)), 1);
      assert.equal(lean(), 0);
      run(300);
      same();
    }
  });

  test(`${kind}: thrown, the top still trails, and the arms dip when it lands`, () => {
    const { thing, w, look, lean, same, run } = table(kind);
    w.press(thing.x + 10, FLOOR - 3);
    for (let i = 0; i < 12; i++) {
      w.move(50 + i * 2, 50);
      w.step(1 / 60);
    }
    w.release();
    w.step(1 / 60);
    assert.equal(lean(), -2);
    for (const more = soon(); thing.y < FLOOR; more()) w.step(1 / 60);
    const before = look();
    run(150);
    assert.notDeepEqual(look().px, before.px);
    run(1200);
    same();
  });

  test(`${kind}: a frame that takes no time changes nothing`, () => {
    const { thing, w, lean } = table(kind);
    w.press(thing.x + 10, FLOOR - 3);
    w.move(60, 60);
    w.step(0);
    for (let i = 0; i < 20; i++) {
      w.move(60 + i, 60);
      w.step(1 / 60);
    }
    assert.ok(lean() < 0);
  });

  test(`${kind}: comes back upright after a trip`, () => {
    const { thing, w, fell, run, same } = table(kind);
    w.press(thing.x + 10, FLOOR - 3);
    for (let i = 0; i < 20; i++) {
      w.move(50 + i * 2, 60);
      w.step(1 / 60);
    }
    assert.notDeepEqual(thing.sprite(w).grid.px, rest(kind).px);
    w.release();
    run(1500);
    same();
    assert.equal(thing.y, FLOOR);
    assert.equal(fell.length, 0);
  });

  test(`${kind}: calm means no swaying and nothing half grown`, () => {
    const { thing, w, fell, run, look } = table(kind, { calm: true });
    const looks = new Set([look().px.join()]);
    thing.tap('top', w);
    for (let i = 0; i < 300; i++) {
      looks.add(look().px.join());
      run(100);
    }
    assert.ok(fell.length > 0);
    assert.equal(looks.size, 2);
    assert.deepEqual(look().px, rest(kind).px);
  });

  test(`${kind}: what comes off drifts the way the branch snaps back, and dries out quietly`, () => {
    const { thing, w, fell, run, lean } = table(kind);
    thing.tap('top', w);
    for (const more = soon(); !fell.length; more()) run(10);
    assert.ok(lean() > 0, 'it comes off at the far end');
    run(300);
    for (const { kind: what, vx, letters, shape } of fell) {
      assert.equal(what, kind === 'pine' ? 'needle' : 'leaf');
      assert.ok(vx! <= 0 && vx! > -30);
      assert.match(letters, /^[^oU]*3/);
      // From the side it is one line
      const edge = shape!.slice(0, Math.ceil(shape!.length / 2));
      assert.equal(new Set(edge.map(([x]) => x)).size, edge.length);
    }
  });
}

/** The same plant twice, as it is and turned round, and what is the mirror image of what. */
const twins = (kind: Kind, o: { calm?: boolean; seed?: number } = {}) => {
  const [one, two] = [table(kind, o), table(kind, o)];
  two.thing.turned = true;
  const each = (go: (t: typeof one, way: 1 | -1) => void) => (go(one, 1), go(two, -1));
  const mirrored = () => {
    const [a, b] = [one.look(), two.look()];
    for (let y = 0; y < a.h; y++) {
      const [left, right] = [a, b].map((g) => [...g.px.subarray(y * g.w, (y + 1) * g.w)]);
      assert.deepEqual(right.map(Boolean).reverse(), left.map(Boolean), `row ${y}`);
      // Every colour as often as before
      assert.deepEqual(right.sort(), left.sort(), `row ${y}`);
    }
  };
  return { one, two, each, mirrored };
};
const hold = ({ thing, w }: ReturnType<typeof table>) => {
  w.press(thing.x + thing.w / 2, FLOOR - 3);
  w.move(thing.x + thing.w / 2, 60);
};

for (const kind of KINDS) {
  test(`${kind}: turned round it is its own mirror image, at rest, bare, half grown and bent`, () => {
    const { one, two, each, mirrored } = twins(kind);
    mirrored();
    assert.equal(two.thing.w, one.thing.w);
    each((t) => t.tap(9, 250));
    each((t) => t.run(1500));
    mirrored();
    for (let i = 0; i < 12; i++) {
      each((t) => t.run(2100));
      mirrored();
    }
    // To the left and to the right, it trails the same way
    each(hold);
    for (let i = 0; i < 60; i++) {
      each((t, way) => {
        t.w.move(40 + t.thing.w / 2 + way * 20 * Math.sin(i / 8), 60);
        t.w.step(1 / 60);
      });
      mirrored();
    }
  });

  test(`${kind}: turned round it bends the way it goes, and the light still comes from the left`, () => {
    for (const way of [1, -1]) {
      const { one, two, each } = twins(kind);
      const lean = ({ look }: typeof one, still: Grid) => Math.sign(edge(look(), kind === 'plum' ? 0 : 5, 'left') - edge(still, kind === 'plum' ? 0 : 5, 'left'));
      const still = [one.look(), two.look()];
      each(hold);
      for (let i = 0; i < 15; i++)
        each((t) => {
          t.w.move(40 + t.thing.w / 2 + way * i * 2, 60);
          t.w.step(1 / 60);
        });
      assert.deepEqual([lean(one, still[0]), lean(two, still[1])], [-way, -way]);
    }
    const { two, one } = twins(kind);
    // Its pot is the one from the front, wherever that stands now
    const pot = (g: Grid) => {
      const rows = [...Array(5).keys()].map((i) => [...g.px.subarray((g.h - 1 - i) * g.w, (g.h - i) * g.w)]);
      return rows.map((row) => row.slice(row.findIndex(Boolean), row.findLastIndex(Boolean) + 1));
    };
    assert.deepEqual(pot(two.look()), pot(one.look()));
    // A trunk and a stalk are light on the left, all the way up
    const [light, dark, from, to] = { pine: ['5', 'K', 17, 20], bamboo: ['6', '7', 15, 17], plum: ['5', 'k', 17, 19] }[kind] as [string, string, number, number];
    for (const g of [one.look(), two.look()])
      for (let y = from + 1; y < to; y++) {
        const row = g.px.subarray(y * g.w, (y + 1) * g.w);
        assert.ok(!row.includes(index[light]) || row.indexOf(index[light]) < row.indexOf(index[dark]), `row ${y}`);
      }
  });

  test(`${kind}: turned round it sheds from its other side`, () => {
    const { one, two, each } = twins(kind, { calm: true });
    each((t) => t.tap(9, 100));
    each((t) => t.run(500));
    assert.ok(one.fell.length > 4);
    assert.deepEqual(two.fell.map(({ x, y }) => [x, y]), one.fell.map(({ x, y }) => [80 + one.thing.w - 1 - x, y]));
  });

  test(`${kind}: in somebody's arms it wobbles, grows and loses nothing`, () => {
    const { thing, w, fell, run, look, same, tap } = table(kind);
    const her: Thing = { ...plant('pine', 90), kind: 'her' };
    w.things.push(her);
    w.lend(thing, her, [40, FLOOR]);
    tap(1, 100);
    assert.notDeepEqual(look().px, rest(kind).px);
    run(1500);
    tap(5, 300);
    run(1500);
    assert.equal(fell.length, 0);
    same();
    w.back(thing);
    tap(1, 500);
    assert.ok(fell.length);
    w.lend(thing, her, [40, FLOOR]);
    run(40000);
    same();
  });

  test(`${kind}: everybody hears when it is put down, bare, and when something grows again`, () => {
    const { thing, w, run, tap } = table(kind);
    const heard: string[] = [];
    w.things.push({ ...plant('pine', 90), kind: 'her', saw: (_, from, did) => void heard.push(`${from.kind} ${did}`) });
    w.press(thing.x + 10, FLOOR - 3);
    w.move(thing.x + 10, 60);
    w.release();
    run(1000);
    assert.deepEqual(heard, [`${kind} put`]);
    tap(10, 250);
    const last = () => heard.filter((h) => !h.endsWith('shook'));
    assert.deepEqual(last(), [`${kind} put`, `${kind} bare`]);
    run(60000);
    assert.deepEqual(last(), [`${kind} put`, `${kind} bare`, `${kind} grew`]);
    tap(10, 250);
    assert.equal(last().at(-1), `${kind} bare`);
  });

  test(`${kind}: let go over somebody who wants it, it is theirs, and the shade never turns red`, () => {
    for (const wants of [true, false]) {
      const { thing, w, run } = table(kind);
      let got: readonly number[] = [];
      const her: Thing = { ...plant('bamboo', 80), kind: 'her', wants: () => wants, take: (_, what, home) => w.lend(what, her, (got = home)) };
      w.things.push(her);
      w.press(thing.x + 10, FLOOR - 3);
      w.move(92, FLOOR - 10);
      run(400);
      const g = new Grid(120, HEIGHT);
      w.draw(g);
      assert.equal(g.px.some((v, i) => i > (FLOOR + 1) * 120 && v === index.r), !wants);
      w.release();
      assert.equal(w.holder(thing), wants ? her : null);
      assert.deepEqual(got, wants ? [40, FLOOR] : []);
      run(1500);
      assert.equal(thing.x, wants ? 92 - 10 : 40);
    }
  });
}

test('plum: somebody can catch a blossom, and then no petals fall', () => {
  for (const turned of [false, true]) {
    const { thing, w, fell, run, tap, count, look } = table('plum');
    thing.turned = turned;
    const spots: (readonly [number, number])[] = [];
    let wants = true;
    w.things.push({ ...plant('pine', 90), kind: 'her', saw: (_, _from, did, at) => did === 'shook' && wants && !!spots.push(at!) });
    const centres = () => [...look().px.keys()].filter((i) => look().px[i] === index.o || look().px[i] === index.Y).length;
    const full = centres();
    tap(1, 400);
    assert.deepEqual([fell.length, spots.length], [0, 1]);
    assert.ok(centres() < full);
    // It was right there
    const [x, y] = spots[0];
    assert.ok(x > thing.x && x < thing.x + thing.w && y > thing.y - 34 && y < thing.y - 18);
    wants = false;
    tap(1, 400);
    assert.deepEqual([fell.length, spots.length], [5, 1]);
    run(30000);
    assert.equal(centres(), full);
    assert.ok(count('x') > 0);
  }
});

test('plum: a blossom per shake, five petals each, until only buds are left', () => {
  const { w, fell, run, same, tap, thing, count } = table('plum');
  for (let i = 1; i <= 4; i++) {
    tap(1, 400);
    assert.equal(fell.length, i * 5);
  }
  tap();
  assert.equal(fell.length, 20);
  const letters = () => ['x', 'Y', 'X', 'U'].map(count);
  run(500);
  assert.deepEqual(letters(), [0, 0, 4, 16]);

  run(6500); // 8 s after the first one fell
  run(1200);
  assert.deepEqual(letters().slice(0, 3), [0, 0, 8]);
  run(7000);
  same();

  tap(4);
  thing.drink!(w);
  const full = [300, 250, 250, 900].map((ms) => (run(ms), count('x')));
  full.reduce((less, more) => (assert.ok(more > less), more), 0);
  same();
});

test('bamboo: a leaf per shake, then clean stalks, then small leaves', () => {
  const { fell, run, look, same, tap } = table('bamboo');
  const size = () => look().px.filter(Boolean).length;
  const all = size();
  tap(7);
  assert.equal(fell.length, 5);
  run(500);
  const bare = size();
  run(9200);
  const small = size();
  assert.ok(bare < small && small < all);
  run(5500);
  same();
});

test('pine: one tap still leaves it green, and six or seven quick ones leave only wood', () => {
  const { fell, run, same, tap, count } = table('pine');
  const all = count('6789');
  tap(1, 800);
  assert.ok(fell.length >= 3 && fell.length <= 6);
  assert.ok(count('6789') > all * 0.85);
  run(14000);
  same();

  let [taps, green] = [0, all];
  for (const more = soon(); count('6789'); more()) {
    const n = fell.length;
    tap(1, 250);
    taps++;
    assert.ok(fell.length > n, 'every tap drops needles');
    assert.ok(count('6789') < green, 'and thins the pads');
    green = count('6789');
  }
  assert.ok(taps >= 6 && taps <= 8, `${taps} taps`);
  const before = fell.length;
  tap(2, 500);
  assert.ok(fell.length - before < 8, 'and then there is nothing left to lose');
});

test('pine: slow taps thin it too, pad by pad', () => {
  const { tap, count } = table('pine');
  tap(9, 800);
  assert.equal(count('6789'), 0);
});

test('pine: candles, then tufts, then full pads, one pad after the other', () => {
  const { thing, w, run, look, tap, count } = table('pine');
  tap(7, 250);
  run(5500);
  assert.equal(count('6789'), 0, 'bare for a good while');
  // How green each pad is: the low one, the top and the one on the right
  const pads = () =>
    [[0, 10, 8, 7], [3, -1, 12, 7], [15, 6, 9, 7]].map(([x, y, pw, ph]) => {
      let n = 0;
      for (let j = y; j < y + ph; j++) for (let i = x; i < x + pw; i++) if ([...'6789'].some((l) => look().get(i + 2, j + 1) === index[l])) n++;
      return n;
    });
  const seen = [0, 1, 2].map(() => [0]);
  const first: number[] = [];
  for (let t = 0; t < 32000; t += 100) {
    pads().forEach((n, i) => {
      if (n === seen[i].at(-1)) return;
      if (seen[i].length === 1) first.push(t);
      seen[i].push(n);
    });
    run(100);
  }
  for (const sizes of seen) {
    assert.equal(sizes.length, 5);
    sizes.reduce((less, more) => (assert.ok(more > less), more));
  }
  first.slice(1).forEach((t, i) => assert.ok(t - first[i] >= 1000));

  // Tea, and it is all back in no time
  tap(7, 250);
  run(500);
  assert.equal(count('6789'), 0);
  thing.drink!(w);
  run(2500);
  assert.deepEqual(pads(), seen.map((sizes) => sizes.at(-1)));
});

test('pine: a cone once it has all grown back, and never more than two', () => {
  const { run, look, same, tap } = table('pine');
  const extra = () => look().px.filter((v, i) => v !== rest('pine').px[i]).length;
  tap(3);
  run(20000);
  same();
  const sizes = [0, 0, 0].map(() => {
    tap(8, 250);
    run(40000);
    return extra();
  });
  assert.deepEqual(sizes, [6, 12, 12]);
});
