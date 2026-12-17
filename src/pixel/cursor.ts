import { Grid } from './grid.ts';

/** Where the pointer is inside the drawing, in art pixels: just between the fingertips. */
export const TIP = { x: 4, y: 4 };
export const SIZE = 22;

/** A small robot gripper reaching up and to the left. open: 0 is shut, 1 is wide. */
export function gripper(open: number): Grid {
  // u runs back from the fingertips along the hand, v runs across it.
  const diagonal = (u: number, v: number): [number, number] => [
    TIP.x + 0.5 + (u + v) * Math.SQRT1_2,
    TIP.y + 0.5 + (u - v) * Math.SQRT1_2,
  ];
  const swing = (hinge: number, way: 1 | -1) => (u: number, v: number) => {
    const a = open * 0.42 * way;
    const du = u - 11;
    const dv = v * way - hinge;
    return diagonal(11 + du * Math.cos(a) + dv * Math.sin(a), hinge - du * Math.sin(a) + dv * Math.cos(a));
  };
  const g = new Grid(SIZE, SIZE);
  const part = (points: [number, number][], letter: string, also?: [[number, number][], string]) => {
    const layer = new Grid(SIZE, SIZE).poly(points, letter);
    if (also) layer.poly(...also);
    g.stampOutlined(layer, 0, 0, 'k');
  };
  part([diagonal(14, -2.2), diagonal(22, -2.2), diagonal(22, 2.2), diagonal(14, 2.2)], 'b');
  for (const way of [-1, 1] as const) {
    const at = swing(3 * way, way);
    part([at(-0.5, 0.2), at(-0.5, 1.6), at(8, 5), at(13, 5), at(13, 0.6), at(7, 1.6)], way < 0 ? 'W' : 's', [
      [at(0, -0.4), at(0, 0.9), at(8, 2.4), at(8, 0.8)],
      'r',
    ]);
  }
  part([diagonal(11, -4.4), diagonal(15.5, -4.4), diagonal(15.5, 4.4), diagonal(11, 4.4)], 'w', [
    [diagonal(12, 0), diagonal(15, 0), diagonal(15, 3.4), diagonal(12, 3.4)],
    'b',
  ]);
  return g;
}
