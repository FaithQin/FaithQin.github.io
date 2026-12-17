import { index, RGB } from './palette.ts';

/** A small indexed-colour bitmap. Every drawing on the site goes through this. */
export class Grid {
  readonly w: number;
  readonly h: number;
  readonly px: Uint8Array;

  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.px = new Uint8Array(w * h);
  }

  static from(art: string): Grid {
    const rows = art.replace(/^\n|\n\s*$/g, '').split('\n').map((row) => row.trim());
    const grid = new Grid(Math.max(...rows.map((r) => r.length)), rows.length);
    rows.forEach((row, y) => [...row].forEach((ch, x) => ch !== '.' && grid.set(x, y, ch)));
    return grid;
  }

  clear() {
    this.px.fill(0);
  }

  /** Every pixel the same as in that one. */
  same(other?: Grid | null): boolean {
    if (!other || other.w !== this.w || other.h !== this.h) return false;
    for (let i = 0; i < this.px.length; i++) if (this.px[i] !== other.px[i]) return false;
    return true;
  }

  get(x: number, y: number): number {
    return x < 0 || y < 0 || x >= this.w || y >= this.h ? 0 : this.px[y * this.w + x];
  }

  put(x: number, y: number, value: number) {
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.px[y * this.w + x] = value;
  }

  set(x: number, y: number, letter: string) {
    this.put(Math.round(x), Math.round(y), index[letter] ?? 0);
    return this;
  }

  rect(x: number, y: number, w: number, h: number, letter: string) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, letter);
    return this;
  }

  disc(cx: number, cy: number, r: number, letter: string) {
    for (let y = Math.floor(cy - r); y <= cy + r; y++)
      for (let x = Math.floor(cx - r); x <= cx + r; x++)
        if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r + r * 0.4) this.set(x, y, letter);
    return this;
  }

  line(x0: number, y0: number, x1: number, y1: number, letter: string) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= n; i++) this.set(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, letter);
    return this;
  }

  /** Fill a polygon. A pixel is in when its centre is. */
  poly(points: readonly (readonly [number, number])[], letter: string, each?: (i: number) => void) {
    const value = index[letter] ?? 0;
    let top = Infinity;
    let bottom = -Infinity;
    for (const [, y] of points) {
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
    for (let y = Math.max(0, Math.floor(top)); y <= Math.min(this.h - 1, bottom); y++) {
      const cuts: number[] = [];
      points.forEach(([x0, y0], i) => {
        const [x1, y1] = points[(i + 1) % points.length];
        if (y0 > y + 0.5 !== y1 > y + 0.5) cuts.push(x0 + ((y + 0.5 - y0) * (x1 - x0)) / (y1 - y0));
      });
      cuts.sort((m, n) => m - n);
      for (let i = 0; i + 1 < cuts.length; i += 2)
        for (let x = Math.max(0, Math.ceil(cuts[i] - 0.5)); x + 0.5 < cuts[i + 1] && x < this.w; x++) {
          this.px[y * this.w + x] = value;
          each?.(y * this.w + x);
        }
    }
    return this;
  }

  stamp(src: Grid, x: number, y: number) {
    x = Math.round(x);
    y = Math.round(y);
    for (let j = 0; j < src.h; j++)
      for (let i = 0; i < src.w; i++) {
        const v = src.px[j * src.w + i];
        if (v) this.put(x + i, y + j, v);
      }
    return this;
  }

  /**
   * Stamp src rotated by angle (radians, y down) so that its pivot lands on (x, y),
   * with a one-pixel outline drawn after the rotation so it stays even at any angle.
   */
  stampRotated(
    src: Grid,
    pivotX: number,
    pivotY: number,
    x: number,
    y: number,
    angle: number,
    options: { outline?: string; remap?: Map<number, number> } = {},
  ) {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const reach = Math.ceil(Math.hypot(src.w, src.h)) + 1;
    const x0 = Math.floor(x - reach);
    const y0 = Math.floor(y - reach);
    const size = reach * 2 + 2;
    const layer = new Grid(size, size);
    for (let j = 0; j < size; j++)
      for (let i = 0; i < size; i++) {
        const dx = x0 + i - x;
        const dy = y0 + j - y;
        const u = Math.round(dx * cos + dy * sin + pivotX);
        const v = Math.round(-dx * sin + dy * cos + pivotY);
        const value = src.get(u, v);
        if (value) layer.px[j * size + i] = options.remap?.get(value) ?? value;
      }
    this.stampOutlined(layer, x0, y0, options.outline ?? 'k');
  }

  stampOutlined(src: Grid, x: number, y: number, outline: string) {
    const edge = index[outline];
    for (let j = -1; j <= src.h; j++)
      for (let i = -1; i <= src.w; i++) {
        if (src.get(i, j)) continue;
        if (src.get(i - 1, j) || src.get(i + 1, j) || src.get(i, j - 1) || src.get(i, j + 1))
          this.put(x + i, y + j, edge);
      }
    this.stamp(src, x, y);
  }

  toRGBA(target?: Uint8ClampedArray): Uint8ClampedArray {
    const out = target ?? new Uint8ClampedArray(this.w * this.h * 4);
    for (let i = 0; i < this.px.length; i++) {
      const v = this.px[i];
      const [r, g, b] = RGB[v];
      out[i * 4] = r;
      out[i * 4 + 1] = g;
      out[i * 4 + 2] = b;
      out[i * 4 + 3] = v ? 255 : 0;
    }
    return out;
  }
}
