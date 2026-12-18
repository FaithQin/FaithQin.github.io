import assert from 'node:assert/strict';
import { test } from 'node:test';
import { soon } from '../table/testing.ts';
import { BIN, Claw, VIEW } from './claw.ts';
import { HANDHELD, ways } from './handheld.ts';

const STEER = 110; // art pixels a second, as on the page
const FRAME = 1 / 60;
const WAYS = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] } as const;
/** As far right as the hand goes, high over the wall: the chute is under it. */
const CHUTE: [number, number] = [VIEW.x + (BIN.right + 10) * VIEW.scale, VIEW.y - 100 * VIEW.scale];

/** Hold the pad toward a point of the picture, as a thumb would, until the claw gets there. */
function steer(claw: Claw, [x, y]: [number, number], close = 6) {
  const going = soon(1200);
  for (;;) {
    const [tx, ty] = claw.tip;
    if (Math.hypot(x - tx, y - ty) < close) return;
    going();
    for (const way of ways(x - tx, y - ty)) claw.nudge(WAYS[way][0] * STEER * FRAME, WAYS[way][1] * STEER * FRAME);
    claw.step(FRAME);
  }
}

const wait = (claw: Claw, done: () => boolean, most = 900) => {
  const going = soon(most);
  while (!done()) {
    going();
    claw.step(FRAME);
  }
};

/** The toy nearest the top of the pile, as a point of the picture. */
function topToy(claw: Claw): [number, number] {
  for (let y = 120; y < 260; y += 2)
    for (let x = 196; x < 320; x += 2) {
      const toy = claw.toyAt(x, y, 0);
      if (toy) return toy;
    }
  throw new Error('no toys');
}

test('on the handheld, steer to a toy with the pad, grab it, carry it over the chute and let go: a prize', () => {
  const claw = new Claw(undefined, [], HANDHELD);
  claw.wake();
  wait(claw, () => claw.phase === 'live');
  const tries = soon(4);
  while (!claw.holding) {
    tries();
    const [x, y] = topToy(claw);
    steer(claw, [x, y - 4]);
    claw.grip(true);
    wait(claw, () => claw.holding || claw.message === 'Just air', 600);
    if (!claw.holding) claw.grip(false);
  }
  steer(claw, CHUTE, 10);
  assert.ok(claw.holding, 'still holding it over the chute');
  claw.grip(false);
  wait(claw, () => claw.won > 0, 600);
  assert.equal(claw.won, 1);
  assert.notEqual(claw.prize, null);
});
