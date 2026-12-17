// One letter per colour. Sprites are drawn with these letters, and "." is empty.
export const PALETTE: Record<string, string> = {
  k: '#3b2a22', // outline
  K: '#5d4334', // soft outline

  // wood
  1: '#f0c48c',
  2: '#d99f63',
  3: '#b97b46',
  4: '#8f5a33',
  5: '#6b4128',

  // leaves
  6: '#b9d477',
  7: '#82b04d',
  8: '#568a3c',
  9: '#3a6432',

  // printed plastic
  W: '#ffffff',
  w: '#f3eee6',
  s: '#d6cdc3',
  S: '#ada299',

  // servos
  b: '#2a2930',
  B: '#4a4955',
  n: '#17161b',

  // rack and gripper pads
  r: '#e8563a',
  R: '#ff8a63',
  d: '#b93a2a',
  f: '#7c2a24',
  F: '#5e1f1d',

  // marigold
  y: '#f6b73c',
  Y: '#ffdb83',
  o: '#d98a22',

  // tube cap, water
  c: '#2f62d9',
  C: '#6d9bf5',
  D: '#2146a3',
  g: '#dcebf0',
  G: '#b4d0da',
  t: '#5fb3b3',
  T: '#8fd3cc',
  q: '#3a8590',

  // inside the claw machine
  v: '#cfeae4',
  V: '#b9ddd6',
  u: '#97c6be',

  // clay
  a: '#e39a6e',
  A: '#f6c19b',
  e: '#b9683f',

  // hair and skin
  h: '#2b2226',
  H: '#54413f',
  i: '#f4cba8',
  I: '#dda07c',
  j: '#ef9a88',

  // paper
  p: '#fffaf0',
  P: '#efe4d0',
  m: '#d5c3a5',

  // the lab's toy
  L: '#d9cdf7',
  l: '#b7a5ea',
  z: '#8f7bcb',

  // the chick on the tea tray
  N: '#f5dc94',
  M: '#e6bf5e',
  O: '#c79a42',

  // plum blossom
  x: '#fbd3d8',
  X: '#ee93a6',
  U: '#bf4a68',
};

export const LETTERS = Object.keys(PALETTE);

/** Index into LETTERS plus one. Zero means empty. */
export const index: Record<string, number> = Object.fromEntries(
  LETTERS.map((letter, i) => [letter, i + 1]),
);

export const RGB: [number, number, number][] = [
  [0, 0, 0],
  ...LETTERS.map((letter): [number, number, number] => {
    const n = parseInt(PALETTE[letter].slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }),
];
