import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { png } from '../../scripts/png.ts';
import { Grid } from '../pixel/grid.ts';
import { CABINET, HEIGHT, WIDTH } from './cabinet.ts';
import { Claw } from './claw.ts';

const sha = (bytes: Uint8Array | Uint8ClampedArray) => createHash('sha256').update(bytes).digest('hex');

// The machine as it was drawn before it could turn into a handheld (main at bdfefa6).
// The cabinet on a computer must not change by a single pixel.
const MACHINE = '5103b4741546733fda2690a5466955e6ee60f80b102e7bf65039147f8ff99f54';
const STILL = '37bb4c61ae3b0a592e9ee96118ae6984ea2c16e570e7961326bcde29a0564b5b';

const machine = (claw = new Claw()) => {
  const g = new Grid(WIDTH, HEIGHT);
  claw.draw(g);
  return g;
};

test('the cabinet is drawn exactly as before', () => {
  const g = machine();
  assert.equal(sha(g.toRGBA()), MACHINE);
  assert.ok(machine(new Claw(undefined, [], CABINET)).same(g));
  // Drawn again into the same grid, nothing is left over.
  const claw = new Claw();
  claw.draw(g);
  assert.equal(sha(g.toRGBA()), MACHINE);
});

test('npm run art leaves the still of the machine as it is', () => {
  const file = readFileSync(new URL('../../public/art/claw.png', import.meta.url));
  assert.equal(sha(file), STILL);
  assert.equal(sha(png(machine())), STILL);
});
