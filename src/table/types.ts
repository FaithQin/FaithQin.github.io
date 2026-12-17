import type { Grid } from '../pixel/grid.ts';
import type { World } from './world.ts';

/** What something looks like right now. Its top left corner goes at (x + dx, y + dy). */
export type Sprite = { grid: Grid; dx: number; dy: number };

/** Something on the table. x is its left edge, and y is the row it stands on, just below its last pixel. */
export interface Thing {
  kind: string;
  x: number;
  y: number;
  w: number;
  /** Rows a second, down. */
  vy: number;
  /** Columns a second, while it flies. Leave it out to drop straight down. */
  vx?: number;
  /** The columns it really takes up, from its left edge. Hands and petals can reach past them. Left out, all of it. */
  solid?: readonly [number, number];
  /** The columns I keep free from this one if it lands with its left edge here, when they are fewer than my solid ones. Otherwise nothing. */
  keeps?(w: World, what: Thing, x: number): readonly [number, number] | undefined;
  /** The kind of thing it stands close to. Everything else keeps its distance. */
  friend?: string;
  /** Where the claw holds it: columns from its left edge, rows above its foot. Left out, it holds on where you pressed. */
  grip?: readonly [number, number];
  /** How much of its fall it gives back when it lands, 0 to 1. Small hard things bounce a little. */
  bounce?: number;
  /** In the claw right now. */
  held: boolean;
  /** Drawn back to front: 1 plants, 2 tea, 4 robot, 5 me. Whatever is in the air goes in front. */
  layer: number;
  /** Which side of the table it keeps to when the window changes size. */
  anchor: 'left' | 'right';
  /** Tea things can stand on the tray. The rest only fit on the table. */
  lands: 'table' | 'any';
  /** Busy things can't be picked up or tapped, unless somebody else has them. */
  busy?: boolean;
  hidden?: boolean;

  /** Exactly what is drawn, and what you can grab. */
  sprite(w: World): Sprite;
  /** The name of the part at this pixel of the sprite. */
  region?(x: number, y: number): string;
  step?(dt: number, w: World): void;
  /** Pressed without moving: a pinch, a nudge, a shake. */
  tap(region: string, w: World): void;
  /** Just picked up. */
  lifted?(w: World): void;
  /** Every step while it is in the claw. */
  carried?(dt: number, w: World): void;
  /** In the claw: would it be taken here, or is it busy pouring? Then the spot below never turns red. */
  welcome?(w: World, on: Thing | null): boolean;
  /** Let go, with whatever it was let go on top of, and where it was picked up. True if that took care of it, so it should not fall. */
  dropped?(w: World, on: Thing | null, home: readonly [number, number]): boolean | void;
  /** Back on the table or the tray after you let go of it. */
  landed?(w: World): void;
  /** Is this, in the claw where it is now, over me, so that it would be mine if you let go? By where it is, not by what it touches. */
  over?(w: World, what: Thing): boolean;
  /** What I do when this is in the claw right above me, or nothing anymore. */
  eyed?(w: World, what: Thing | null): void;
  /** Would I take this, if it was let go here? */
  wants?(w: World, what: Thing): boolean;
  /** Then here it is, and that is where it was picked up. I have to lend it. */
  take?(w: World, what: Thing, home: readonly [number, number]): void;
  /** It was let go on me and isn't mine: I see that it goes somewhere by me instead of flying off. True if I did. */
  clear?(w: World, what: Thing, home: readonly [number, number]): boolean;
  /** Would I see to it like that, if it was let go here? */
  finds?(w: World, what: Thing): boolean;
  /** How high something that flies off from in front of me has to go to get over me. 0 if it isn't in front of me. */
  tops?(w: World, what: Thing): number;
  /** What I have in my hands at this pixel of my sprite, if anything. */
  part?(x: number, y: number): Thing | null;
  /** It's gone: somebody took it out of my hands, or I had to let go. Then I can say which column it should fall to. */
  lost?(w: World, what: Thing): number | void;
  /** Something happened to a plant, maybe at this pixel. True if I do something about it, so it doesn't have to. */
  saw?(w: World, from: Thing, did: News, at?: readonly [number, number]): boolean | void;
  /** Something small of mine that is up in the air on its own, in front of everything. Its corner is from my own x and y. */
  loose?(w: World): Sprite | null;
  /** The table is about to change size. */
  resized?(w: World): void;
  /** Somebody poured tea on it or handed it a cup. */
  drink?(w: World): void;
  /** Somebody has it to drink. It is in their hands for a moment, then it goes back to where it was picked up. */
  sipped?(w: World, home: readonly [number, number], by: Thing): void;
  /** Where I hold a cup I drink from: its left edge and the row under it. */
  mouth?(w: World): readonly [number, number];
  /** What its button does for people on a keyboard. Without it, the button taps. */
  play?(w: World): void;
}

/** A plant was put down, lost its last leaf, lost this blossom, or has something new again. */
export type News = 'put' | 'bare' | 'shook' | 'grew';

/** The tea tray. It stays put, and tea things stand on it, `up` rows above the table. */
export type Tray = { x: number; grid: Grid; up: number };

/**
 * Small loose pixels: a leaf that falls and withers, a drop of tea, a wisp of steam.
 * Needles are leaves too, but narrow, so they drop faster and straighter.
 */
export type Bit = {
  kind: 'leaf' | 'needle' | 'drop' | 'steam';
  /** A push sideways to start with, in columns a second. */
  vx?: number;
  vy?: number;
  x: number;
  y: number;
  /** One letter for steam and drops. For a leaf, its colours from fresh to withered. */
  letters: string;
  /** Pixels it covers, from its own spot. One pixel if left out. */
  shape?: readonly (readonly [number, number])[];
  /** Steam goes away after this many rows, and a drop when it gets to this row. */
  to?: number;
};
