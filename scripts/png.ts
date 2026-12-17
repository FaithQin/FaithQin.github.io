import { deflateSync, crc32 } from 'node:zlib';
import type { Grid } from '../src/pixel/grid.ts';

const chunk = (type: string, data: Buffer) => {
  const body = Buffer.concat([Buffer.from(type), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
};

/** Encode a Grid as a PNG, each art pixel `scale` pixels wide. */
export function png(grid: Grid, scale = 1): Buffer {
  const rgba = grid.toRGBA();
  const w = grid.w * scale;
  const h = grid.h * scale;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const from = (Math.floor(y / scale) * grid.w + Math.floor(x / scale)) * 4;
      const to = y * (w * 4 + 1) + 1 + x * 4;
      for (let c = 0; c < 4; c++) raw[to + c] = rgba[from + c];
    }
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0);
  head.writeUInt32BE(h, 4);
  head.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', head),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
