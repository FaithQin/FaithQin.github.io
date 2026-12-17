import { Grid } from './grid.ts';
import { sprite } from './sprites.ts';

/** Cards crop these to the middle, so the story sits there and the edges are extra. */
export const SCENE = { w: 400, h: 168 };

const panel = (g: Grid, x: number, y: number, w: number, h: number, fill: string, light: string, dark: string) =>
  g.rect(x + 1, y, w - 2, h, 'k').rect(x, y + 1, w, h - 2, 'k').rect(x + 1, y + 1, w - 2, h - 2, fill)
    .rect(x + 1, y + 1, w - 2, 1, light).rect(x + 1, y + h - 2, w - 2, 1, dark);

/** Two flat colours meeting in a few rows of checks. */
const blend = (g: Grid, y: number, letter: string) => {
  for (let j = 0; j < 4; j++)
    for (let x = 0; x < g.w; x++) if ((x + j) % (j < 2 ? 4 : 2) === 0) g.set(x, y - 4 + j, letter);
};

const DIGITS: Record<string, string> = {
  1: '.k.kk..k..k.kkk', 2: 'kk...k.k.k..kkk', 3: 'kk...k.k...kkk.', 4: 'k.kk.kkkk..k..k', 5: 'kkkk..kk...kkk.', 6: '.kkk..kkkk.kkkk',
  C: '.kkk..k..k...kk', O: 'kkkk.kk.kk.kkkk',
};
const glyph = (g: Grid, ch: string, x: number, y: number, letter: string) =>
  [...DIGITS[ch]].forEach((c, i) => c === 'k' && g.set(x + (i % 3), y + Math.floor(i / 3), letter));

const badge = (g: Grid, n: string, x: number, y: number) => {
  g.disc(x, y, 6, 'k').disc(x, y, 5, 'Y');
  glyph(g, n, x - 1, y - 2, 'k');
};

/** The six numbered circles in a row, for the list under the picture. */
export function badges(): Grid {
  const g = new Grid(6 * 13, 13);
  for (let i = 0; i < 6; i++) badge(g, String(i + 1), i * 13 + 6, 6);
  return g;
}

/** How the farm system works, from the side: a reel on a float, cages over a charged mesh, and the anode in its rocks. */
export function how(): Grid {
  const g = new Grid(SCENE.w, SCENE.h);
  g.rect(0, 0, 400, 48, 'g').rect(0, 0, 400, 22, 'p');
  blend(g, 22, 'g');
  g.disc(262, 22, 8, 'Y').disc(262, 22, 5, 'y');
  for (const [x, y, w] of [[118, 14, 26], [44, 12, 34], [318, 14, 30]])
    g.rect(x, y, w, 3, 'W').rect(x + 5, y - 2, w - 13, 2, 'W').rect(x + 3, y + 3, w - 9, 1, 'W');
  // Far shore
  for (let x = 0; x < 400; x++) {
    const h = 6 + Math.round(2.4 * Math.sin(x / 17) + 1.6 * Math.sin(x / 7.3));
    g.rect(x, 48 - h, 1, h, '7').set(x, 48 - h, '6').rect(x, 46, 1, 2, '8');
  }
  // Water, paler down by the mesh where it's less acidic
  g.rect(0, 48, 400, 22, 'T').rect(0, 70, 400, 34, 't').rect(0, 104, 400, 64, 'q');
  blend(g, 70, 't');
  blend(g, 104, 'q');
  for (let x = 0; x < 400; x++) g.set(x, 48 + (x % 14 < 7 ? 0 : 1), 'W');
  for (const [x, y, w] of [[116, 56, 10], [266, 57, 12], [30, 57, 13], [70, 62, 9], [322, 58, 12], [362, 53, 10]])
    g.rect(x, y, w, 1, 'g').rect(x + 3, y + 2, w - 6, 1, 'g');

  // Riverbed
  const bed = (x: number) => 154 + Math.round(1.3 * Math.sin(x / 25) + 0.8 * Math.sin(x / 9));
  for (let x = 0; x < 400; x++) {
    const top = bed(x);
    g.rect(x, top, 1, 168 - top, 'P').set(x, top, 'm').set(x, top + 1, 'p');
    if ((x * 7) % 23 === 0) g.set(x, top + 6, 'm').set(x + 1, top + 6, 'm');
  }
  for (const [x, h] of [[8, 24], [14, 15], [386, 20], [393, 26]])
    for (let i = 0; i < h; i++) g.rect(x + Math.round(Math.sin(i / 4 + x)), 156 - i, 2, 1, i > h - 6 ? '7' : '8');

  // Float, with the power box and the reel
  panel(g, 150, 42, 100, 10, '2', '1', '4');
  for (let x = 160; x < 246; x += 10) g.rect(x, 43, 1, 8, '3');
  for (const x of [156, 235]) panel(g, x, 51, 9, 5, 'c', 'C', 'D');
  g.disc(178, 28, 13, 'k').disc(178, 28, 12, '2').disc(178, 28, 9, '3');
  for (let i = 0; i < 6; i++) {
    const [u, v] = [Math.cos((i * Math.PI) / 3), Math.sin((i * Math.PI) / 3)];
    panel(g, Math.round(176 + u * 8), Math.round(26 + v * 8), 5, 5, 'B', 'S', 'b');
  }
  g.disc(178, 28, 2, 'k').set(177, 27, '1').line(170, 42, 178, 29, 'k').line(186, 42, 178, 29, 'k');
  panel(g, 214, 27, 18, 15, 'y', 'Y', 'o');
  g.poly([[225, 29], [219, 35], [222, 35], [220, 40], [227, 33], [223.5, 33]], 'k');

  // The rope off the reel, down to the cages
  for (let y = 41; y < 113; y++) g.set(165 + Math.round(((y - 41) / 72) ** 2 * 5), y, 'y');

  // Mesh on short legs just off the bottom, with limestone growing on it
  for (const [from, to] of [[18, 207], [240, 384]]) {
    for (let x = from + 8; x < to; x += 28) g.rect(x, 144, 3, bed(x) - 144, 'k').rect(x + 1, 144, 1, bed(x) - 144, 'S');
    g.rect(from, 139, to - from, 6, 'k').rect(from + 1, 140, to - from - 2, 4, 'S');
    for (let x = from + 2; x < to - 2; x += 4) g.rect(x, 141, 2, 2, 'B');
    for (let x = from + 1; x < to - 4; x += 5) {
      const s = (x * 13) % 7;
      g.rect(x, 138 - (s > 3 ? 1 : 0), 5, 2, 'W').set(x + 1 + (s % 3), 137 - (s > 4 ? 1 : 0), 'w').set(x + 4, 139, 's');
    }
  }
  // Cages in a row right above it
  for (const x of [34, 77, 120, 163, 246, 289, 332]) {
    panel(g, x, 112, 38, 23, 'q', 't', 'q');
    for (let i = 0; i < 5; i++) {
      const ox = x + 3 + i * 6.6;
      const oy = 125 + (i % 2) * 2;
      g.poly([[ox, oy + 4], [ox + 1, oy + 1], [ox + 4, oy - 1], [ox + 8, oy + 2], [ox + 8, oy + 5], [ox + 4, oy + 7]], 'K');
      g.poly([[ox + 1, oy + 4], [ox + 2, oy + 1], [ox + 4, oy], [ox + 7, oy + 2], [ox + 7, oy + 5], [ox + 4, oy + 6]], i % 3 ? 's' : 'm');
      g.rect(ox + 2, oy + 2, 3, 1, 'p');
    }
    for (let i = 4; i < 36; i += 5) g.rect(x + i, 113, 1, 10, 'S');
    g.rect(x + 1, 117, 36, 1, 'S');
    if (x !== 34 && x !== 246) g.rect(x - 5, 115, 5, 1, 'y');
  }

  // The anode, a thin rod standing in a small heap of crushed rock
  g.rect(222, 130, 3, 22, 'k').rect(223, 131, 1, 20, 'W');
  for (const [x, y, w, h, c] of [[214, 151, 6, 5, 'S'], [219, 152, 5, 4, 's'], [223, 151, 6, 5, 'S'], [228, 152, 5, 4, 's'], [217, 147, 6, 5, 's'], [224, 147, 6, 5, 'S']] as [number, number, number, number, string][])
    g.rect(x + 1, y, w - 2, h, 'k').rect(x, y + 1, w, h - 2, 'k').rect(x + 1, y + 1, w - 2, h - 2, c).set(x + 1, y + 1, 'W');

  // Wires from the power box: a dark one to each side of the mesh, and a red one to the anode
  const wire = (x0: number, x1: number, end: number, letter: string) => {
    let last = x0;
    for (let y = 42; y <= end; y++) {
      const u = (y - 42) / (end - 42);
      const x = Math.round(x0 + (x1 - x0) * u * u);
      g.rect(Math.min(last, x), y, Math.abs(x - last) + 1, 1, letter);
      last = x;
    }
  };
  wire(218, 204, 138, 'k');
  wire(228, 242, 138, 'k');
  wire(223, 223, 130, 'r');

  // Carbon dioxide in the water, heading for the mesh
  for (const [x, y] of [[134, 78], [245, 78], [56, 80], [330, 76]]) {
    glyph(g, 'C', x, y, 'W');
    glyph(g, 'O', x + 4, y, 'W');
    glyph(g, '2', x + 8, y + 2, 'W');
    g.rect(x + 4, y + 11, 1, 11, 'W').rect(x + 2, y + 19, 5, 1, 'W').rect(x + 3, y + 20, 3, 1, 'W');
  }

  // Numbers for the list under the picture
  for (const [n, x, y] of [['1', 241, 28], ['2', 262, 149], ['3', 150, 149], ['4', 262, 106], ['5', 239, 157], ['6', 155, 24]] as [string, number, number][]) badge(g, n, x, y);
  return g;
}

/** A phone full of reminders on a desk in the morning. */
export function desk(): Grid {
  const g = new Grid(SCENE.w, SCENE.h);
  g.rect(0, 0, 400, 136, 'P');
  for (let j = 0; j < 9; j++) for (let x = (j % 2) * 10; x < 400; x += 20) g.rect(x, 6 + j * 15, 2, 1, 'm');

  // Window
  panel(g, 240, 24, 56, 62, '2', '1', '3');
  g.rect(244, 28, 48, 52, 'g').rect(244, 62, 48, 18, '6').rect(244, 69, 48, 11, '7');
  for (let x = 244; x < 292; x++) {
    const h = 1 + Math.round(1.6 + 1.6 * Math.sin(x / 6));
    g.rect(x, 62 - h, 1, h, '6');
  }
  g.disc(279, 41, 6, 'Y').disc(279, 41, 4, 'y').rect(250, 38, 13, 2, 'W').rect(253, 36, 6, 2, 'W');
  g.rect(267, 28, 2, 52, '2').rect(244, 53, 48, 2, '2');
  panel(g, 235, 85, 66, 6, '1', 'Y', '2');

  // List pinned to the wall
  panel(g, 118, 22, 44, 70, 'p', 'W', 'P');
  g.rect(136, 18, 8, 8, 'k').rect(137, 19, 6, 6, 'r').rect(137, 19, 3, 2, 'R').rect(123, 30, 20, 2, 'K');
  for (let i = 0; i < 5; i++) {
    const y = 38 + i * 10;
    panel(g, 123, y, 8, 8, i < 3 ? '6' : 'W', i < 3 ? '6' : 'W', i < 3 ? '7' : 's');
    if (i < 3) g.line(125, y + 4, 126, y + 5, '9').line(126, y + 5, 128, y + 2, '9');
    g.rect(135, y + 3, [20, 15, 22, 13, 18][i], 2, i < 3 ? 'm' : 'S');
  }

  // Shelves, past the edges of a card
  for (const x of [22, 322]) panel(g, x, 70, 56, 6, '2', '1', '3');
  g.stamp(sprite('plum'), 27, 35).stamp(sprite('bowl'), 55, 62);
  for (const [x, h, c, l] of [[328, 22, 'c', 'C'], [335, 19, 'y', 'Y'], [342, 24, 'r', 'R'], [349, 20, 't', 'T']] as [number, number, string, string][])
    panel(g, x, 71 - h, 8, h, c, l, c).rect(x + 2, 75 - h, 4, 1, 'p');
  g.stamp(sprite('sprout'), 357, 48);

  // Desk
  g.rect(0, 136, 400, 1, 'k').rect(0, 137, 400, 3, '1').rect(0, 140, 400, 28, '2').rect(0, 150, 400, 1, '3').rect(0, 161, 400, 1, '3');
  for (const x of [24, 78, 132, 190, 244, 300, 352]) g.rect(x, 144, 18, 1, '3').rect(x + 26, 155, 12, 1, '3');

  // Phone
  g.rect(170, 12, 60, 128, 'k').rect(168, 14, 64, 124, 'k').rect(170, 14, 60, 124, 'b').rect(171, 14, 58, 1, 'B');
  g.rect(173, 22, 54, 108, 'W').rect(192, 17, 16, 2, 'S').rect(193, 133, 14, 2, 'B');
  g.rect(173, 22, 54, 14, '8').rect(173, 35, 54, 1, '9').disc(182, 29, 4, 'y').set(180, 28, 'k').set(184, 28, 'k').rect(181, 31, 3, 1, 'k');
  g.rect(190, 26, 18, 2, 'p').rect(190, 30, 11, 1, '6');
  const bubble = (x: number, y: number, w: number, lines: number, fill: string, text: string) => {
    const h = lines * 4 + 4;
    g.rect(x + 1, y, w - 2, h, fill).rect(x, y + 1, w, h - 2, fill);
    for (let i = 0; i < lines; i++) g.rect(x + 4, y + 3 + i * 4, i === lines - 1 && lines > 1 ? w - 17 : w - 8, 1, text);
  };
  bubble(176, 40, 38, 3, 'P', 'K');
  bubble(190, 59, 34, 1, '7', 'p');
  bubble(176, 70, 42, 2, 'P', 'K');
  bubble(186, 85, 38, 2, '7', 'p');
  bubble(176, 100, 34, 2, 'P', 'K');
  panel(g, 176, 116, 48, 10, 'p', 'W', 'P').rect(180, 120, 14, 1, 'm').rect(214, 118, 8, 6, '8');

  g.stamp(sprite('mug'), 250, 124).stamp(sprite('sprout'), 124, 115);
  return g;
}

/** A plank that repeats sideways. */
export function bench(): Grid {
  const g = new Grid(96, 20);
  g.rect(0, 0, 96, 20, '3').rect(0, 0, 96, 1, 'k').rect(0, 1, 96, 2, '1').rect(0, 3, 96, 1, '2');
  g.rect(0, 4, 96, 1, '5').rect(0, 5, 96, 12, '3').rect(0, 5, 96, 1, '2').rect(0, 11, 96, 1, '4').rect(0, 17, 96, 2, '4');
  g.rect(0, 19, 96, 1, 'k');
  for (const [x, y, w] of [[6, 7, 14], [30, 9, 9], [58, 8, 16], [80, 7, 8], [12, 14, 10], [40, 13, 18], [70, 15, 12]])
    g.rect(x, y, w, 1, '4').rect(x + 2, y - 1, w - 5, 1, '2');
  for (const x of [24, 88]) g.rect(x, 5, 1, 6, '5').rect(x + 1, 5, 1, 6, '2');
  g.rect(52, 12, 1, 5, '5').rect(53, 12, 1, 5, '2');
  for (const [x, y] of [[21, 7], [27, 7], [85, 7], [91, 7], [49, 14], [56, 14]]) g.set(x, y, 'k').set(x, y - 1, '1');
  return g;
}
