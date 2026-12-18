import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Grid } from '../pixel/grid.ts';
import { PALETTE } from '../pixel/palette.ts';
import { BASE, CABINET, GLASS, HEIGHT, KEYS, WIDTH, type Box } from './cabinet.ts';
import { Claw } from './claw.ts';
import { BODY, HANDHELD, PAD, PHONE, SCREEN, STRIP, ways } from './handheld.ts';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const draw = (claw: Claw, h: number) => {
  const g = new Grid(WIDTH, h);
  claw.draw(g);
  return g;
};
const same = (a: Grid, b: Grid, { left, top, right, bottom }: { left: number; top: number; right: number; bottom: number }) => {
  for (let y = top; y < bottom; y++) for (let x = left; x < right; x++) if (a.get(x, y) !== b.get(x, y)) return false;
  return true;
};

test('the pad steers nowhere in the middle, one way straight out and two on the diagonals', () => {
  for (const [dx, dy] of [[0, 0], [9, 0], [-6, 7], [0, -9.9]]) assert.deepEqual(ways(dx, dy), [], `${dx},${dy}`);
  assert.deepEqual(ways(30, 0), ['right']);
  assert.deepEqual(ways(-30, 0), ['left']);
  assert.deepEqual(ways(0, -30), ['up']);
  assert.deepEqual(ways(0, 30), ['down']);
  assert.deepEqual(ways(30, -30), ['right', 'up']);
  assert.deepEqual(ways(-30, -30), ['left', 'up']);
  assert.deepEqual(ways(-30, 30), ['left', 'down']);
  assert.deepEqual(ways(30, 30), ['right', 'down']);
  // 45° each: a thumb a little off straight still goes straight.
  assert.deepEqual(ways(40, -16), ['right']);
  assert.deepEqual(ways(40, -17), ['right', 'up']);
  assert.deepEqual(ways(-12, 44), ['down']);
  // The middle of each key steers its own way.
  for (const way of ['left', 'up', 'down', 'right'] as const) {
    const { x, y, w, h } = HANDHELD.keys[way];
    assert.deepEqual(ways(x + w / 2 - PAD.x, y + h / 2 - PAD.y), [way]);
  }
});

test('the keys are big enough for thumbs, apart, and on the body under the screen', () => {
  const boxes = Object.entries(HANDHELD.keys) as [string, Box][];
  for (const [key, { w, h }] of boxes) assert.ok(w >= 44 && h >= 44, key);
  assert.equal(HANDHELD.keys.grab.w, 76);
  assert.equal(HANDHELD.keys.grab.h, 76);
  for (const [a, p] of boxes)
    for (const [b, q] of boxes)
      if (a < b) assert.ok(p.x + p.w <= q.x || q.x + q.w <= p.x || p.y + p.h <= q.y || q.y + q.h <= p.y, `${a} and ${b}`);
  const face = HANDHELD.front();
  for (const [key, { x, y, w, h }] of boxes) {
    assert.ok(y > SCREEN.bottom + 10 && x > 4 && x + w < WIDTH - 4 && y + h <= HANDHELD.height - 12, key);
    // Nothing see-through under a key: it sits in the body.
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) assert.ok(face.get(i, j), `${key} at ${i},${j}`);
  }
});

test('the screen is the glass and the base under it, just where the cabinet has them', () => {
  assert.deepEqual(SCREEN, { left: GLASS.left, top: GLASS.top, right: GLASS.right, bottom: GLASS.bottom + BASE });
  assert.equal(HANDHELD.height, 485);
  // The frame goes all the way round it.
  const face = HANDHELD.front();
  const frame = (x: number, y: number) => 'bBn'.includes(Object.keys(PALETTE)[face.get(x, y) - 1]);
  for (let x = SCREEN.left - 1; x <= SCREEN.right; x++) assert.ok(frame(x, SCREEN.top - 1) && frame(x, SCREEN.bottom), `${x}`);
  for (let y = SCREEN.top - 1; y <= SCREEN.bottom; y++) assert.ok(frame(SCREEN.left - 1, y) && frame(SCREEN.right, y), `${y}`);
  // The game looks the same through the glass, door and prize included.
  const claw = new Claw();
  const cabinet = draw(claw, HEIGHT);
  claw.dress(HANDHELD);
  const handheld = draw(claw, HANDHELD.height);
  assert.ok(same(cabinet, handheld, GLASS));
  const d = KEYS.door;
  assert.ok(same(cabinet, handheld, { left: d.x, top: d.y, right: d.x + d.w, bottom: d.y + d.h }));
  // The sign sits where the cabinet's keys are.
  assert.equal(STRIP.x, KEYS.left.x);
  assert.equal(STRIP.y, KEYS.left.y);
  assert.equal(STRIP.x + STRIP.w, KEYS.grab.x + KEYS.grab.w);
  // Nothing inside the machine shows above the handheld.
  claw.wake();
  for (let i = 0; i < 300; i++) claw.step(1 / 60);
  const g = draw(claw, HANDHELD.height);
  for (let i = 0; i < WIDTH * BODY.top; i++) assert.equal(g.px[i], 0);
});

test('it turns into the handheld and back without a pixel left over', () => {
  const claw = new Claw(undefined, [], HANDHELD);
  const tall = new Grid(WIDTH, HANDHELD.height);
  claw.draw(tall);
  assert.ok(tall.same(draw(new Claw(undefined, [], HANDHELD), HANDHELD.height)));
  claw.dress(CABINET);
  assert.ok(draw(claw, HEIGHT).same(draw(new Claw(), HEIGHT)));
  // A taller grid keeps nothing of the handheld below the machine.
  claw.draw(tall);
  for (let i = WIDTH * HEIGHT; i < tall.px.length; i++) assert.equal(tall.px[i], 0);
});

test('every colour on the handheld is in the palette', () => {
  const source = read('./handheld.ts');
  const letters = new Set([...source.matchAll(/'(.)'/g)].map(([, letter]) => letter));
  for (const [, art] of source.matchAll(/Grid\.from\(`([^`]*)`\)/g)) for (const letter of art.replace(/\s/g, '')) letters.add(letter);
  letters.delete('.');
  assert.ok(letters.size > 10);
  for (const letter of letters) assert.ok(letter in PALETTE, letter);
});

test('the page uses the same query, and puts the pad and the sign where they are drawn', () => {
  const page = read('../components/ClawMachine.astro');
  assert.equal(page.match(/@media \(pointer[^{]*\{/g)?.length, 1);
  assert.ok(page.includes(`@media ${PHONE} {`));
  assert.ok(page.includes('<source media={PHONE} srcset="/art/console.png"'));
  const { left, up, down, right } = HANDHELD.keys;
  const block = page.slice(page.indexOf(`@media ${PHONE}`));
  const rule = (selector: string) => block.slice(block.indexOf(`${selector} {`)).split('}')[0];
  const at = (css: string, prop: string) => Number(css.match(new RegExp(`${prop}: calc\\((\\d+) \\* var\\(--art\\)\\)`))?.[1]);
  const pad = rule('.keys::before');
  assert.equal(at(pad, 'left'), left.x);
  assert.equal(at(pad, 'top'), up.y);
  assert.equal(at(pad, 'width'), right.x + right.w - left.x);
  assert.equal(at(pad, 'height'), down.y + down.h - up.y);
  const sign = rule('.sign,\n    .start');
  // Full size on a phone, and smaller only when the machine is.
  assert.ok(sign.includes('font-size: min(13px, calc(13 * var(--art)));'));
  assert.equal(at(sign, 'left'), STRIP.x + 1);
  assert.equal(at(sign, 'top'), STRIP.y + 1);
  assert.equal(at(sign, 'width'), STRIP.w - 2);
  assert.equal(at(sign, 'height'), STRIP.h - 2);
});
