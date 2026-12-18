// Draws the still images in public/. Run with `npm run art` after changing a sprite or the arm.
import { mkdirSync, writeFileSync } from 'node:fs';
import { Claw, HEIGHT, WIDTH } from '../src/arm/claw.ts';
import { HANDHELD } from '../src/arm/handheld.ts';
import { FRAMES, friends, SIZE } from '../src/pixel/friends.ts';
import { Grid } from '../src/pixel/grid.ts';
import { badges, bench, desk, how } from '../src/pixel/scenes.ts';
import { png } from './png.ts';

const out = new URL('../public/', import.meta.url);
const save = (name: string, grid: Grid, scale = 1) => writeFileSync(new URL(name, out), png(grid, scale));
mkdirSync(new URL('art/', out), { recursive: true });

// What you see before the script loads, or with motion turned off.
const machine = new Grid(WIDTH, HEIGHT);
new Claw().draw(machine);
save('art/claw.png', machine);
// The same on a phone, as a handheld.
const handheld = new Grid(WIDTH, HANDHELD.height);
new Claw(undefined, [], HANDHELD).draw(handheld);
save('art/console.png', handheld);

// Footer: every frame of the wave, side by side.
const strip = new Grid(SIZE.w * FRAMES, SIZE.h);
for (let i = 0; i < FRAMES; i++) strip.stamp(friends(i), i * SIZE.w, 0);
save('art/friends.png', strip);

save('art/bench.png', bench());
save('art/how.png', how());
save('art/numbers.png', badges());
save('art/desk.png', desk());

// Site icon: the little robot's face.
const face = Grid.from(`
.......kk.......
......kYyk......
.......kk.......
.....kkkkkk.....
...kkWWWWWWkk...
..kWWWWWWWWwwk..
.kWWqqqqqqqqwsk.
.kWqvvvvvvvvqsk.
.kWqvkkvvkkvqsk.
.kWqvkkvvkkvqsk.
.kWqvvvvvvvvqsk.
.kWqRvvkkvvRqsk.
.kwwqqqqqqqqssk.
..kwTTTTTTttsk..
...kkssssssSk...
.....kkkkkkk....`);
save('favicon-32.png', face, 2);
const icon = new Grid(20, 20).rect(0, 0, 20, 20, 'Y').rect(0, 18, 20, 2, 'y');
save('apple-touch-icon.png', icon.stamp(face, 2, 2), 9);
