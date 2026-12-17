import type { Grid } from './grid.ts';
import { LETTERS, PALETTE } from './palette.ts';

/** One SVG path per colour. mono draws everything in the current text colour. */
export function toPaths(grid: Grid, mono = false): [fill: string, d: string][] {
  const paths = new Map<string, string>();
  for (let y = 0; y < grid.h; y++)
    for (let x = 0; x < grid.w; ) {
      const v = grid.get(x, y);
      let run = 1;
      while (x + run < grid.w && grid.get(x + run, y) === v) run++;
      if (v) {
        const fill = mono ? 'currentColor' : PALETTE[LETTERS[v - 1]];
        paths.set(fill, (paths.get(fill) ?? '') + `M${x} ${y}h${run}v1h-${run}z`);
      }
      x += run;
    }
  return [...paths];
}
