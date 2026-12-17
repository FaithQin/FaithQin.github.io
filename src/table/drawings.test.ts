import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import * as care from '../pixel/care.ts';
import type { Grid } from '../pixel/grid.ts';
import * as side from '../pixel/side.ts';
import { sprite } from '../pixel/sprites.ts';

/**
 * Every picture of me walking and looking after my plants, and where everything goes, as one fingerprint.
 * These are the drawings I picked, so changing the code around them must not change a single pixel.
 */
export function album(s: typeof side, c: typeof care): string {
  const hash = createHash('sha256');
  const add = (what: Grid | null | number | string | object) =>
    hash.update(what && typeof what === 'object' && 'px' in what ? `${what.w}x${what.h}:${Buffer.from(what.px).toString('base64')}` : JSON.stringify(what));
  const kinds = ['pine', 'bamboo', 'plum'] as const;
  const plants = kinds.flatMap((kind) => [{ kind, grid: sprite(kind) }, s.around({ kind, grid: sprite(kind) })]);
  for (const plant of plants) add(plant.grid);
  [s.CLIP, s.BLOSSOM, s.BLOSSOM_SIDE, s.UNDER, s.WORN, s.TIMES, s.START, s.STEPS].forEach(add);
  const faces = [{}, { eyes: 'happy', blush: true }, { mouth: 'oh' }, { mouth: 'pout' }, { eyes: 'shut' }, { flower: true }, { flower: -1 }, { flower: 1 }] as const;
  const loads = [...kinds, true, ...plants] as const;
  for (const dir of [-1, 1] as const)
    for (const step of [null, 0, 1, 2, 3, 4, 5, 6, 7]) {
      add([s.bob(step), step === null ? null : s.feet(step)]);
      for (const pose of [...faces, ...loads.flatMap((carry) => [{ carry }, { carry, flower: -dir as -1 | 1 }, { carry, eyes: 'happy', blush: true }])] as side.WalkPose[]) {
        add(s.sideA(dir, step, pose));
        s.arms(dir, step, pose).forEach(add);
        if (step === null) add(s.turnedB(dir, pose));
      }
    }
  for (const name of ['hug', 'pluck', 'lose', 'smell', 'pet', 'proud', 'worry', 'comfort', 'cheer'] as const)
    for (const [ms, pose, also] of c.REELS[name] as care.Reel)
      for (const at of [-1, 1] as const)
        for (const plant of name === 'pluck' || name === 'lose' ? plants.slice(4) : plants) {
          add([name, ms, pose, c.stance(pose, at, also), c.armsOf(pose, at, plant.kind)?.map((limb) => limb.x)]);
          const { grid, dx, dy } = c.caring(pose, at, plant, also);
          add([grid, dx, dy]);
          if (!c.isHeld(pose) && !c.isClose(pose) && !c.isPick(pose)) continue;
          add(c.seat(pose, at, plant.kind, plant.turned));
        }
  const plum = plants[4];
  const spots = [[42, 24], [49, 20], [39, 25], [56, 24], [10, -30], [30, -20], [50, 5], [-8, -10], [70, 0], [20, 30]] as const;
  for (const from of spots) {
    const flight = c.flight(from);
    add([flight, c.astray(from), c.falling(from, 300)]);
    for (const air of [undefined, { armsUp: false, still: false }, { armsUp: true, still: true }])
      for (const at of [-1, 1] as const)
        for (const [ms, pose, also = {}] of c.caught(from, air)) {
          const { grid, dx, dy } = c.caring(pose, at, plum, { ...also, blossom: at });
          add([ms, grid, dx, dy]);
          const loose = c.adrift(pose, at, also);
          if (loose) add([loose.grid, loose.dx, loose.dy]);
        }
  }
  for (let ms = 0; ms <= c.LOSE; ms += 20) add(c.losing(ms));
  for (const at of [-1, 1] as const) {
    add(c.wearing({}, at));
    add(c.wearing({ arms: ['up', 'up'], eyes: 'happy', mouth: 'laugh', squash: 2 }, at));
    add([c.catcher(20, 32 * at), c.catcher(-20, 32 * at), c.catcher(20, 40 * at), c.seen([30, 40], at)]);
  }
  return hash.digest('hex');
}

test('every drawing of me walking and with my plants stays the same, to the pixel', () => {
  assert.equal(album(side, care), '2094b3a6363286aed504470508949230bfccb5cbfb9a4c242df51c3c50f0d30a');
});
