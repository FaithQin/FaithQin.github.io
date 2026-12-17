import { feet, START, STEPS, TIMES, type Dir, type Stand, type WalkPose } from '../pixel/side.ts';

// How I get somewhere on my own two feet. Nothing about the table in here.
const HURRY = 0.7; // of the usual time
const LONG = 8; // steps, and somewhere on the way I am just happy
const HAPPY = [3, 6]; // from this step to that one
const SHOCK = 2; // steps with my mouth open when I hurry

/** How far I go when this frame starts: as far as the shoe I stand on moves back in the drawing. So on the table it stays put. */
const stride = (frame: number) => {
  const shoe = (frame + STEPS - 1) % STEPS < STEPS / 2 ? 'near' : 'far';
  return feet(frame - 1)[shoe].at - feet(frame)[shoe].at;
};
const FRAMES = TIMES.length; // in a step
/** One step. */
export const STEP = TIMES.reduce((sum, _, frame) => sum + stride(frame), 0);

/** The way from one column to another: which way, and how many whole steps. Null if it isn't even one, and then I stay where I am. */
export function route(from: number, to: number): { dir: Dir; steps: number } | null {
  const steps = Math.floor(Math.round(Math.abs(to - from)) / STEP);
  return steps ? { dir: to > from ? 1 : -1, steps } : null;
}

/** A picture, how long it stays, how far I go when it starts, and whether I could stand still after it. */
type Frame = { step: number; ms: number; by: number; stop: boolean };

/** Whole steps only. I can stop after any of them, and the last one is as close as I get. */
export class Walk {
  readonly dir: Dir;
  done: boolean;
  private frames: Frame[] = [];
  private readonly hurry: boolean;
  private readonly long: boolean;
  /** How many frames so far, and ms left of this one. */
  private n = 0;
  private left = 0;

  constructor(dir: Dir, steps: number, hurry = false) {
    this.dir = dir;
    this.hurry = hurry;
    this.long = steps >= LONG;
    for (let i = 0; i < steps * FRAMES; i++) {
      const step = (START + i) % STEPS;
      this.frames.push({ step, ms: TIMES[step % FRAMES], by: stride(step), stop: i % FRAMES === FRAMES - 1 });
    }
    this.done = !this.frames.length;
  }

  /** How I stand after this many frames: the shoe I stood on stays, and the other one comes down 2 in front of it. */
  private ending(n: number): Stand {
    const last = this.frames[n - 1]?.step ?? null;
    return last !== null && last % STEPS >= STEPS / 2 ? { near: 2, far: 0 } : { near: 0, far: 2 };
  }

  /** The drawing. Null is standing. */
  get frame() {
    return this.n && !this.done ? this.frames[this.n - 1].step : null;
  }

  /** How I stand when I have stopped. */
  get stand() {
    return this.ending(this.n);
  }

  /** How far it is from here to the next place I could stand still. */
  get next() {
    let far = 0;
    for (const { by, stop } of this.frames.slice(this.n)) {
      far += by;
      if (stop) break;
    }
    return far * this.dir;
  }

  /** How far it still is to where I could stop. Nothing if I could stop right here. */
  get ahead() {
    return this.n && !this.frames[this.n - 1].stop ? this.next : 0;
  }

  /** Every place on the way where I could stop, from where I set off. */
  get stops() {
    let far = 0;
    return this.frames.flatMap(({ by, stop }) => ((far += by), stop ? [far * this.dir] : []));
  }

  /** Only to the end of this step. */
  stop() {
    let i = this.n;
    if (i && !this.frames[i - 1].stop) while (!this.frames[i++].stop);
    this.frames.length = i;
  }

  /** On I go. Gives back how many columns. */
  advance(dt: number) {
    let far = 0;
    this.left -= dt * 1000;
    while (this.left < 0 && !(this.done = this.n === this.frames.length)) {
      const { ms, by } = this.frames[this.n++];
      this.left += ms * (this.hurry ? HURRY : 1);
      far += by * this.dir;
    }
    return far;
  }

  face(): Pick<WalkPose, 'mouth' | 'eyes' | 'blush'> {
    // A step starts when my heel comes down
    const step = Math.floor((this.n + 2) / FRAMES);
    if (this.hurry) return { mouth: step > SHOCK ? 'pout' : 'oh' };
    return this.long && step >= HAPPY[0] && step <= HAPPY[1] ? { eyes: 'happy', blush: true } : {};
  }
}
