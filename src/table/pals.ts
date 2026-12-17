import { adrift, astray, catcher, caught, caring, drifting, flight, isClose, isHeld, isPick, LOSE, losing, pats, seat, seen, turns, wearing, type Also, type Care, type Close, type Flight, type Held, type Reel as Beats } from '../pixel/care.ts';
import { ME, me, waving, type Arm, type MePose } from '../pixel/friends.ts';
import { Grid } from '../pixel/grid.ts';
import { index } from '../pixel/palette.ts';
import { robotTurned, seat as onTray, type TurnPose } from '../pixel/robot-side.ts';
import { BOT, CLOSE, drive, FRAMES, hello, offer, OPEN, RIDE, riding, robot, settle, toss, type RobotPose } from '../pixel/robot.ts';
import { ABOVE, BLOSSOM, bob, carried, ROOM, sideA, turnedB, WORN, type Dir, type Stand, type Step, type WalkPose } from '../pixel/side.ts';
import { admire, awaiting, beaming, cheer, hug, LETTING_GO, lose, PLUCKING, reaching, visit, worry, type Act, type Cue } from './jobs.ts';
import type { Plant } from './plants.ts';
import type { News, Sprite, Thing } from './types.ts';
import { route, STEP, Walk } from './walk.ts';
import { EDGE, FLOOR, GAP, NUDGE, type World } from './world.ts';

// Mini me and the robot. It always wants to stand next to me.
const LOOP = 4400; // ms from one hello to the next
const FRAME = 176;
const BESIDE = 32; // from the middle of me to the middle of the robot
const NEAR = 14; // closer than this it comes by itself. Further away I have to call it.
const SHUFFLE = 4; // and for this little it doesn't even turn
const SLOW = 45; // columns a second on a short trip
const FAST = 120; // and on a long one
const PINCHES = 5; // this many
const PATIENCE = 4000; // in this many ms, and I have had enough

/** A pose, with everything moved this far right and up. */
type Look<P> = Partial<P> & { dx?: number; up?: number };
/** How long each look lasts, and something to do when it starts. */
type Reel<P> = (readonly [ms: number, look: Look<P>, start?: () => void])[];

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * Something that hangs or sticks out, on a spring. It stays behind when the rest moves, swings past once and settles.
 * It never gets further than `most`. With less air it only feels starting and stopping.
 */
function loose(stiff: number, drag: number, most: number, air = 1) {
  let [at, speed] = [0, 0];
  const it = {
    /** In whole pixels, and steady when it is in between two. */
    at: 0,
    follow(moved: number, dt: number) {
      at = clamp(at - moved + speed * dt, -most, most);
      if (dt > 0) speed -= (at * stiff + (speed - (moved / dt) * (1 - air)) * drag) * dt;
      if (Math.abs(at - it.at) > 0.7) it.at = Math.round(at);
    },
    /** Give it a push to the right. */
    push(by: number) {
      at = clamp(at + by, -most, most);
      it.at = Math.round(at);
    },
  };
  return it;
}

/** Draw every pose only once. */
function once<P>(draw: (pose: P) => Grid) {
  const seen = new Map<string, Grid>();
  return (pose: P) => {
    const key = JSON.stringify(pose);
    let grid = seen.get(key);
    if (!grid) seen.set(key, (grid = draw(pose)));
    return grid;
  };
}
const drawMe = once(({ flower, ...pose }: Partial<MePose> & { flower?: Dir }) => (flower ? wearing(pose, flower) : me(pose)));
const drawRobot = once(robot);
const drawTurned = once(robotTurned);

/** Me from the side: halfway there, standing, or in a frame of the walk. With a plant in my arms, or not. */
type Side = Omit<WalkPose, 'carry'> & { dir: Dir; half?: boolean; step?: Step; carry?: true };
/** How I look while I turn. */
type Face = Pick<Side, 'mouth' | 'carry' | 'glance'>;
const drawSide = once(({ dir, half, step, ...pose }: Side) => (half ? turnedB(dir, pose) : sideA(dir, step, pose)));

abstract class Pal<P> implements Thing {
  abstract kind: string;
  abstract w: number;
  abstract readonly layer: number;
  /** My body, or the robot's, without what sticks out. */
  protected abstract readonly body: readonly [number, number];
  /** We stand close together. */
  abstract readonly friend: string;
  readonly anchor = 'right';
  readonly lands = 'table';
  x: number;
  y = FLOOR;
  vy = 0;
  vx = 0;
  held = false;
  /** What I am doing instead of standing around. */
  look: Look<P> | null = null;
  /** Busy with something until then. */
  protected free = 0;
  private last: readonly [number, number] | null = null;
  /** The speed left over from a throw, and how fast the table takes it away. */
  protected slide = 0;
  protected abstract brake: number;

  constructor(x: number) {
    this.x = x;
  }

  abstract sprite(w: World): Sprite;
  abstract tap(region: string, w: World): void;

  get solid() {
    return this.body;
  }

  up(w: World) {
    return this.held || this.y < w.surface(this);
  }

  /** On the way back, because there was no room. It is not falling then. */
  protected returning(w: World) {
    return this.up(w) && !this.held && !this.vy;
  }

  play(w: World) {
    this.tap('', w);
  }

  /** Where I am, from my left edge: my body. */
  protected get across(): readonly [number, number] {
    return this.body;
  }

  /** A plant that flies off from in front of me goes over the top of me, the way it would over anything else in its way. */
  tops(w: World, what: Thing) {
    const { dy } = this.sprite(w);
    const [from, to] = this.across;
    const front = what.x < this.x + to && what.x + what.w > this.x + from;
    return isPlant(what) && front && what.y > this.y + dy ? -dy : 0;
  }

  /** The column in the middle of the body. */
  get middle() {
    return this.x + (this.body[0] + this.body[1] - 1) / 2;
  }

  /** Which frame of the hello it is. We say it together, and never join in halfway. */
  protected beat(w: World) {
    const t = w.now % LOOP;
    const f = w.calm || w.now - t < this.free ? 0 : Math.floor(t / FRAME);
    return f < FRAMES ? f : 0;
  }

  lifted(_: World) {
    this.look = null;
  }

  /** Keep going for a bit after a throw, but not into anything. */
  protected skid(dt: number, w: World) {
    if (this.up(w)) this.slide = this.held ? 0 : this.vx;
    else if (this.slide) {
      const x = this.x + this.slide * dt;
      // Unless it is in front of something already, then it can only go on
      const free = w.fits(this, Math.round(x)) || !w.fits(this, Math.round(this.x));
      if (free) this.x = x;
      w.clamp(this);
      this.slide = free ? Math.sign(this.slide) * Math.max(0, Math.abs(this.slide) - this.brake * dt) : 0;
      if (!this.slide) this.x = Math.round(this.x);
    }
  }

  /** How far I moved since the last step. */
  protected moved(x: number, y: number) {
    const by = [x - (this.last?.[0] ?? x), y - (this.last?.[1] ?? y)] as const;
    this.last = [x, y];
    return by;
  }

  /** Go through these looks, then back to normal. */
  protected show(w: World, reel: Reel<P>, then?: () => void) {
    const start = ([, look, also]: Reel<P>[number]) => {
      this.look = look;
      also?.();
    };
    start(reel[0]);
    w.script(this, [
      ...reel.slice(1).map((next, i): [number, () => void] => [reel[i][0], () => start(next)]),
      [reel[reel.length - 1][0], () => {
        this.look = null;
        then?.();
      }],
    ]);
  }

  /** Move a little, but not off the table. */
  protected room(w: World, dx = 0) {
    const x = Math.round(this.x);
    return dx && clamp(dx, EDGE - x, w.width - EDGE - this.w - x);
  }
}

const JOY = { arms: ['up', 'up'], eyes: 'happy', mouth: 'laugh' } as const;
const GIGGLE = { eyes: 'happy', mouth: 'laugh' } as const;
const both = (arm: Arm) => ({ arms: [arm, arm] as const });
/** Up quickly, a moment in the air, down, and a soft landing. */
const jump = (high: number): Reel<MePose> => [
  [30, { ...JOY, up: Math.ceil(high / 2) }],
  [40, { ...JOY, up: high - 1, feet: [1, 0] }],
  [110, { ...JOY, up: high, feet: [2, 0] }],
  [60, { ...JOY, up: high - 1, feet: [1, 0] }],
  [50, { ...JOY, up: Math.ceil(high / 2) }],
  [30, { ...JOY, up: 1 }],
  [110, { ...JOY, squash: 2 }],
  [70, { ...GIGGLE, squash: 1 }],
  [220, { eyes: 'happy' }],
];

const TURN = 60; // ms for each bit of a turn
/**
 * From the front to the side: I look that way first, then my body follows. Backwards it brings me to the front again, from how I stand.
 * A plant in my arms is at my side already, and when I am looking that way already my eyes are there, so then it is only the last two.
 */
const turning = (dir: Dir, face: Face, stand: Stand | null = null, looking = false): Reel<Mine> => [
  ...(face.carry || looking ? [] : [1, 2]).map((far) => [TURN, { ...both('down'), ...face, look: far * dir }] as const),
  ...[true, false].map((half) => [TURN, { ...both('down'), side: { dir, half, ...face, ...(!half && stand && { step: stand }) } }] as const),
];

/** Me looking after a plant: the pose, and what else. */
type Caring = { pose: Care; also?: Also };
type Mine = MePose & { side: Side; care: Caring };
/** Where I am going, and how far that still is. */
type Trip = { walk: Walk; left: number; hurry?: boolean; carry?: boolean; what?: Thing; off?: number; then?: (there: boolean) => void };
/** What I am doing for a plant, and what is still to come. */
type Job = {
  kind: 'hug' | 'visit' | 'admire' | 'worry' | 'catch' | 'lose' | 'cheer' | 'given';
  plant: Plant | null;
  /** What the robot is bringing me, or a cup on its way down to my hand. */
  gift?: Thing;
  /** The side of me it is on. */
  side: Dir;
  acts: Act[];
  /** It is in my arms. */
  held: boolean;
  /** Where I set off from. */
  from: number;
  /** I went of my own accord, at this time. Anything you do from then on and I come back. */
  since?: number;
  /** On my way home already. */
  home?: boolean;
  /** Something came up on it again. */
  grew?: boolean;
  /** I have its blossom in my fingers, and I still pull at its branch. */
  picked?: boolean;
  pulling?: boolean;
  /** Where I am going to put it down: its left edge. Nothing else goes there meanwhile. The one I went to get goes back where it stood. */
  put?: number;
  /** Where a loose blossom is now. */
  free?: Also['free'];
  /** I have just looked that way. */
  looked?: Dir;
  /** Where I was when I last didn't get where I was going. */
  stuck?: number;
};

const KEEP = 20000; // ms a blossom stays in my hair
const OUT = 60; // as far as I carry a plant to find room for it
const ADMIRE = 80; // as far as I walk to see one
const WORRY = 120; // or to comfort one
const AGAIN = 20000; // ms before I go and see the same plant again
const ROW = 10000; // ms in which the third hug is a short one
const APART = 8000; // ms between two walks over to something
const VISITS = 3; // on my own, at most, while you are here
const FIRST = [12000, 16000] as const; // ms of quiet before the first one
const LATER = [90000, 150000] as const; // and before the next
const AFTER = 20000; // and never sooner than this after you did something
const HELD = ['catch', 'hug', 'lower', 'slide', 'set'] as const; // every way I hold a plant in my arms
const HAND = 35; // rows from the table up to my hand when both are up
const LANDS = 100; // ms a plant or a cup stays on my raised hand, so that you see it land
const CATCH = 0.18; // s it takes at least to get to me when you let go of it over me
export const LIFT = 10; // rows below my raised hand that I still lift it up to it
const PUSH = 160; // columns a second at which a plant I can't take goes over to where it lands instead
const OFF = 2; // columns further out than I hold it, where a plant falls into my arm
const BRING = 120; // ms to bring a cup from the robot's tray to me
const PALM = 1; // the left edge of a cup on my raised left hand, from my own. On my right it is as far in from my right edge.
const ASIDE = 0.5; // the share of its way down in which a cup I reach for goes over to my hand
const PASS = 160; // columns a second, the fastest it goes over
const HOPS = 7; // rows: let go closer than this over the table, something hops up about this far on its way to where it lands
const CUP = [17, 26] as const; // where a cup I drink from stands in my picture
// A blossom falls apart into five petals
const PETALS = [[3, 0], [0, 2], [5, 2], [1, 5], [4, 5]] as const;
const NONE = { kind: 'plum', grid: new Grid(1, 1), turned: false } as const;
/** How I let go of a plant: the hand next to it down, the other one up. */
const LET_GO = ['down', 'mid'] as const;
/** Where a blossom that slips out of my hair ends up. */
const LOSE_END = losing(LOSE);

const isPlant = (thing: Thing | null): thing is Plant => !!thing && 'turned' in thing;

class Faith extends Pal<Mine> {
  kind = 'faith';
  w = ME.w;
  protected readonly body = [8, 33] as const;
  readonly friend = 'bot';
  /** Which side the robot is on, -1 left or 1 right, and how far. */
  private side = 1;
  private off = 0;
  private since = 0;
  private pinches: number[] = [];
  private sulking = 0;
  /** The arm that was up a moment ago, -1 left or 1 right, and until when both are down before I use the other one. */
  private arm = -1;
  private swap = 0;
  /** My hair trails longer than my legs do, and its ends go up and down after my head. */
  private dangle = loose(150, 9, 2.4);
  private hair = loose(90, 7, 2.4);
  private ends = loose(300, 14, 2.4);
  protected brake = 2600;
  private trip: Trip | null = null;
  private job: Job | null = null;
  /** A plum blossom in my hair, on my left or right, and since when. */
  private flower: Dir | 0 = 0;
  private worn = 0;
  /** A blossom nobody catches: how it falls, from when, and from where I stood then. */
  private astray: { flight: Flight; at: number; x: number; y: number; side: Dir } | null = null;
  /** When my last hugs ended, when I last went to see each plant, and the bare ones I know about. */
  private hugs: number[] = [];
  private seen = new Map<Thing, number>();
  private worried = new Set<Thing>();
  /** A bare plant that waits until I am done, and one I hope comes back. */
  private queued: Plant | null = null;
  private hoping: Plant | null = null;
  /** When I last walked over to something. */
  private walked = -Infinity;
  /** My own visits: how many, when the last one ended, and how much quiet the next one needs. */
  private visits = 0;
  private rested = -Infinity;
  private wait = 0;
  /** How I feel, for the robot to see, until then. */
  private mood: { look: Look<RobotPose>; until: number } | null = null;
  /** The last picture with a plant in it: what it was of, and where the plant is in it. */
  private drawn: { key: string; sprite: Sprite; load: { grid: Grid; x: number; y: number } | null } | null = null;
  /** Thinking about where I could go, not about my way home. */
  private alone = false;
  /** Thinking only about the rest of me, without the hand I keep up for a cup. */
  private bare = false;
  /** When the table last changed size. */
  private changed = -Infinity;

  /** What I go up to, or stand right next to without holding or touching it, stays in front of me, all of it. */
  get layer() {
    const plant = this.job?.held || this.look?.care ? null : this.job?.plant;
    const close = plant && plant.x < this.x + this.body[1] && plant.x + plant.w > this.x + this.body[0];
    return this.trip?.what || close ? 0 : 5;
  }

  /** Nearly at the plant I go to: my face turns to you, so that it doesn't go into its branches. */
  private get glancing() {
    const { trip } = this;
    return !!trip && !trip.carry && trip.off !== undefined && Math.abs(trip.left) <= STEP;
  }

  /** Away on my own two feet, or busy with a plant. The robot waits and watches. */
  get out() {
    return !!this.trip || !!this.job;
  }

  /**
   * With the place for my next step, the plant in my arms or the room for one on its way to me, my raised hand with a cup coming down to it,
   * and my way home, so that nothing can land there.
   */
  get solid() {
    const ahead = this.trip?.walk.ahead ?? 0;
    const { job } = this;
    const plant = job?.plant;
    const held = job?.held && plant ? ([plant.x - this.x, plant.x + plant.w - this.x] as const) : null;
    const load = plant ? (held ?? (job.kind === 'given' ? this.hold(plant) : null)) : this.palmed;
    let [from, to] = load ? [Math.min(this.body[0], load[0]), Math.max(this.body[1], load[1])] : this.body;
    [from, to] = [from + Math.min(0, ahead), to + Math.max(0, ahead)];
    if (!job || this.alone) return [from, to] as const;
    const home = job.from - this.x;
    [from, to] = [Math.min(from, this.body[0] + home), Math.max(to, this.body[1] + home)];
    // And where it is going to stand
    if (job.put === undefined || !job.plant) return [from, to] as const;
    return [Math.min(from, job.put - this.x), Math.max(to, job.put + job.plant.w - this.x)] as const;
  }

  /** My body, and the plant in my arms if I hold one. */
  protected get across(): readonly [number, number] {
    const plant = this.job?.held && this.job.plant;
    if (!plant) return this.body;
    return [Math.min(this.body[0], plant.x - this.x), Math.max(this.body[1], plant.x + plant.w - this.x)];
  }

  /** Whether I would fit somewhere else, with only my own body, my next step and the plant in my arms. */
  private fits(w: World, x: number, what?: Thing) {
    this.alone = true;
    const fits = w.fits(this, x, what);
    this.alone = false;
    return fits;
  }

  /** The side away from the robot. Plants are only ever on that side of me. */
  private get open(): Dir {
    return this.side > 0 ? -1 : 1;
  }

  private robot(w: World) {
    const found = w.find('bot');
    return found instanceof Robot ? found : null;
  }

  /** Nothing else on my mind: not busy, on my feet, in a good mood, and the robot isn't on its way. */
  spare(w: World) {
    return !this.out && !this.up(w) && !this.slide && w.now >= this.sulking && !this.robot(w)?.coming;
  }

  /** The side my busy arm is on. I wave with the one away from the robot, but when it is on its way I turn to it. */
  private facing(w: World) {
    const robot = this.robot(w);
    return robot?.coming && robot.away(w) ? this.side : -this.side;
  }

  /** Standing with one arm doing something, on this side. */
  private stand(arm: Arm, side: number): Partial<MePose> {
    return { arms: side > 0 ? ['down', arm] : [arm, 'down'] };
  }

  private now(w: World): Look<Mine> {
    if (this.up(w)) {
      const t = w.now - this.since;
      const swing = this.dangle.at;
      const back = this.returning(w);
      const kick = w.calm ? 0 : Math.floor(t / (back ? 90 : 200)) % 2;
      const feet = kick ? ([0, 2] as const) : ([2, 0] as const);
      // Hey, where are we going?
      if (back) return { ...both('out'), mouth: 'oh', feet, swing };
      if (t < 350) return { ...both('out'), mouth: 'oh', swing };
      return { ...JOY, eyes: this.held ? 'open' : 'happy', feet, swing };
    }
    const facing = this.facing(w);
    if (this.look) return { ...this.stand('mid', facing), ...this.look };
    if (this.trip) {
      const { walk, carry } = this.trip;
      return { side: { dir: walk.dir, step: walk.frame, ...walk.face(), ...(carry && { carry: true }), ...(this.glancing && { glance: true }) }, squash: bob(walk.frame) };
    }
    // Is that for me?
    if (this.spare(w) && this.offered(w)) return { care: this.ready };
    // Tea! Up goes my hand for it.
    const held = w.holding;
    if (held?.kind === 'cup' && w.over === this && this.handUp(w, held)) return this.raised(this.open);
    const robot = this.robot(w);
    if (robot?.away(w)) {
      if (!robot.coming) return { ...this.stand('mid', facing), look: this.side };
      // Come here! Once it is close I only watch, with my hand down, so that it isn't in its face.
      if (this.off < BESIDE + 20) return { ...both('down'), look: 2 * this.side };
      const t = Math.floor(w.now / 170) % 8;
      const arm = w.calm ? 'mid' : t < 5 && t % 2 === 0 ? 'out' : 'in';
      return { ...this.stand(arm, facing), look: 2 * this.side };
    }
    const { arms, eyes } = waving(this.beat(w));
    return { ...this.stand(arms[0], facing), eyes };
  }

  sprite(w: World): Sprite {
    const { dx, up = 0, side, care, ...pose } = this.now(w);
    const flower = this.flower || undefined;
    if (care) return this.caring(w, care);
    if (side?.carry && this.job?.held) return this.carrying(w, { ...side, flower });
    if (side) return { grid: drawSide({ ...side, carry: undefined, flower }), dx: 0, dy: -ME.h };
    if (w.now < this.swap) pose.arms = both('down').arms;
    const { grid, dy } = this.standing(pose);
    return { grid, dx: this.room(w, dx), dy: dy - up };
  }

  /** Me on my feet in this pose, with my hair and my blossom as they are. */
  private standing(pose: Partial<MePose>): Sprite {
    const hair = [this.hair.at, Math.max(-1, -this.ends.at)] as const;
    return { grid: drawMe({ ...pose, hair, flower: this.flower || undefined }), dx: 0, dy: -ME.h };
  }

  /** My hand up on this side for what comes to me there, and I look at it. */
  private raised(side: Dir): Look<Mine> {
    return { ...this.stand('up', side), eyes: 'happy', look: side };
  }

  /**
   * Is the plant where this pose has it, so that I draw it? Then how much further out it stands: nothing, or less than a step next to one
   * I went up to, because I stop on my last whole step. If not, it draws itself.
   */
  private seated(plant: Plant, pose: Care) {
    if (this.job?.held) return 0;
    if (!isHeld(pose) && !isClose(pose) && !isPick(pose)) return null;
    const { side } = this.job!;
    const out = (plant.x - this.x - seat(pose, side, plant.kind, plant.turned)[0]) * side;
    return !plant.held && !plant.hidden && plant.y === FLOOR && (out === 0 || (isClose(pose) && out > 0 && out < STEP)) ? out : null;
  }

  /**
   * The same picture as last time, if nothing about it changed, the plant in it neither. Where the plant is in it is from its corner,
   * and from where its seat has it in the picture.
   */
  private keep(key: string, draw: () => Sprite, load?: Sprite & { at: readonly [number, number] }): Sprite {
    const was = this.drawn;
    if (was?.key === key && (!load || load.grid.same(was.load?.grid))) return was.sprite;
    const sprite = draw();
    const at = load && { grid: load.grid, x: load.at[0] + load.dx - sprite.dx, y: load.at[1] + load.dy - sprite.dy };
    this.drawn = { key, sprite, load: at ?? null };
    return sprite;
  }

  /** Me with the plant in one of the poses for it. */
  private caring(w: World, { pose, also = {} }: Caring): Sprite {
    const { plant, side } = this.job ?? { plant: null, side: this.open };
    const out = plant && !also.apart ? this.seated(plant, pose) : null;
    const shown = plant && out !== null ? plant.sprite(w) : null;
    const load = shown && plant ? { kind: plant.kind, grid: shown.grid, turned: isClose(pose) ? plant.turned : turns(side) } : NONE;
    const all = { ...also, apart: out === null, ...(out && { out }), ...(this.flower && { blossom: this.flower }) };
    const key = JSON.stringify([pose, side, all, load.kind, load.turned, !!shown]);
    const draw = () => caring(pose, side, load, all);
    if (!shown || !plant || out === null) return this.keep(key, draw);
    // Where it is in the picture: it stands where my seat for this pose has it, or that much further out
    const [x, y] = seat(pose as Held, side, plant.kind, plant.turned);
    return this.keep(key, draw, { ...shown, at: [x + side * out, y - ME.h] });
  }

  /** Walking or turning with a plant in my arms. */
  private carrying(w: World, { dir, half, step, ...face }: Side): Sprite {
    const plant = this.job!.plant!;
    const shown = plant.sprite(w);
    const carry = { kind: plant.kind, grid: shown.grid, turned: plant.turned };
    const key = JSON.stringify([dir, half, step, face, carry.kind, carry.turned]);
    const [x, y] = carried(dir, plant.kind, !!half, step);
    const draw = () => ({ grid: half ? turnedB(dir, { ...face, carry }) : sideA(dir, step, { ...face, carry }), dx: -ROOM, dy: -ME.h - ABOVE });
    return this.keep(key, draw, { ...shown, at: [x, y - ME.h] });
  }

  /** What is the plant in my picture. */
  part(x: number, y: number) {
    const load = this.drawn?.load;
    return load && this.job?.plant && load.grid.get(x - load.x, y - load.y) ? this.job.plant : null;
  }

  /** A blossom up in the air on its own. */
  loose(w: World): Sprite | null {
    if (this.astray) {
      const { flight, at, x, y, side } = this.astray;
      const shown = adrift('see', side, { free: drifting(flight, w.now - at), aloft: true })!;
      return { ...shown, dx: shown.dx + x - Math.round(this.x), dy: shown.dy + y - Math.round(this.y) };
    }
    const care = this.look?.care;
    return care?.also?.aloft && this.job ? adrift(care.pose, this.job.side, care.also) : null;
  }

  region(x: number, y: number) {
    const side = x - ME.middle;
    if (Math.abs(side) > 12) return 'arm';
    if (y >= 40) return 'legs';
    if (y >= 24 && y < 34 && Math.abs(side) > 4 && Math.abs(side) < 9) return 'hair';
    if (y >= 24) return Math.abs(side) > 6 ? 'arm' : 'jacket';
    if (y < 15 || Math.abs(side) > 10) return 'head';
    if (Math.abs(side) <= 3) return 'nose';
    return y < 17 ? 'head' : side < 0 ? 'left cheek' : 'right cheek';
  }

  tap(region: string, w: World) {
    if (w.now < this.sulking || this.out || this.up(w)) return;
    this.pinches = [...this.pinches.filter((t) => w.now - t < PATIENCE), w.now];
    if (this.pinches.length >= PINCHES) return this.sulk(w);
    this.show(w, this.answer(region));
  }

  /** My button tickles me, as it says. */
  play(w: World) {
    if (w.now >= this.sulking && !this.out && !this.up(w)) this.show(w, this.answer('arm'));
  }

  /** How far it is from me, between us. */
  private far(thing: Thing) {
    return Math.abs(thing.x + thing.w / 2 - this.middle);
  }

  private answer(region: string): Reel<MePose> {
    const side = region === 'left cheek' ? -1 : 1;
    switch (region) {
      case 'left cheek':
      case 'right cheek':
        return [
          [90, { pull: side }],
          [450, { pull: 2 * side, wink: side }],
          [80, { pull: side, wink: side }],
          [500, { wink: side, blush: true }],
        ];
      case 'nose':
        return [
          [500, { eyes: 'cross' }],
          [150, { eyes: 'shut', mouth: 'oh' }],
          [260, { eyes: 'shut', mouth: 'oh', nod: -1 }],
          [220, { ...both('in'), eyes: 'tight', mouth: 'oh', nod: 3, squash: 2 }],
          [80, { eyes: 'tight', mouth: 'pout', nod: 1, squash: 1 }],
          [550, { blush: true }],
        ];
      case 'legs':
        return [
          [50, { ...both('down'), eyes: 'happy', squash: 1 }],
          [120, { ...both('down'), eyes: 'happy', squash: 2 }],
          ...jump(8),
        ];
      case 'jacket':
        return [1, -1, 1, -1, 1, -1, 0].map((dx) => [dx ? 80 : 260, { ...GIGGLE, ...both('down'), dx }] as const);
      case 'arm':
        return (['mid', 'in', 'mid', 'far', 'mid', 'in', 'mid', 'far'] as const).map((arm) => [110, { ...both(arm), eyes: 'happy' }] as const);
      default:
        return [1, 0, 1, 0, 1, 0].map((nod, i) => [i < 5 ? 110 : 260, { ...GIGGLE, nod }] as const);
    }
  }

  /** Enough pinching. */
  private sulk(w: World) {
    this.pinches = [];
    this.sulking = w.now + 2000;
    const hmph = { fold: true, eyes: 'shut', mouth: 'pout', blush: true } as const;
    const look = 2 * this.facing(w);
    this.show(w, [
      [120, { ...hmph, squash: 1 }],
      [1580, { ...hmph, look }],
      [300, { fold: true, mouth: 'pout', look }],
      [800, { eyes: 'happy', blush: true }, () => w.say(this, 'heart', 780)],
    ]);
  }

  /**
   * A cup whenever I am not busy. A plant if I am free and there is room for it on my open side, to hold it and then to put it down.
   * What the robot brings me, as long as I am on my feet.
   */
  wants(w: World, what: Thing) {
    const mine = this.expects(what);
    if (what.kind === 'cup') return !this.out || mine;
    if (!isPlant(what) || this.low(what) || (mine ? this.up(w) : !this.spare(w))) return false;
    const [from, to] = this.hold(what);
    return w.free(this.x + from - GAP, this.x + to + GAP, this, what) && this.outward(w, what, this.open, this.x, true) !== null;
  }

  /** Where a plant is when I hold it on my open side, from my left edge, whatever I do with it. */
  private hold(plant: Plant) {
    const xs = HELD.map((pose) => seat(pose, this.open, plant.kind)[0]);
    return [Math.min(...xs), Math.max(...xs) + plant.w] as const;
  }

  /** The robot brings me this. I look over, and get my hands ready for it. A plant comes to my open side, a cup from the robot's. */
  expect(w: World, gift: Thing) {
    const plant = isPlant(gift) ? gift : null;
    this.begin(w, { kind: 'given', plant, gift, side: plant ? this.open : (-this.open as Dir), acts: plant ? awaiting : reaching });
  }

  /** Arms up for a plant. With the robot right beside me only the one on my open side, so that the other one isn't over it. */
  private get ready(): Caring {
    return { pose: 'ready', ...(this.off <= BESIDE + 8 && { also: { arms: ['up', 'down'] } }) };
  }

  /** Am I ready for this, from the robot? */
  expects(what: Thing) {
    return this.job?.kind === 'given' && this.job.gift === what;
  }

  /** Is it in my arms? */
  has(what: Thing) {
    return !!this.job?.held && this.job.plant === what;
  }

  /** Where a plant thrown to me lands: on my hand on the open side, in the column I catch it in. */
  hand(plant: Plant) {
    return [this.x + seat('catch', this.open, plant.kind)[0], FLOOR - HAND] as const;
  }

  /**
   * It is in my arms now, or a cup in my hands. It came from there. A plant you let go over me or beside me, or a full cup high over me,
   * falls the last bit first. A full cup right over my head, or where it touches me, is mine at once.
   */
  take(w: World, what: Thing, home: readonly [number, number]) {
    if (what.kind === 'cup') {
      // Let go high over me, it comes down into my hand first
      if (!w.calm && !this.expects(what) && this.handUp(w, what)) return this.reachFor(w, what, home);
      // From the robot's tray or my raised hand I bring it to me first
      const handed = this.expects(what);
      if (handed) this.job!.acts = [];
      what.sipped?.(w, home, this);
      return this.sip(w, handed);
    }
    if (!isPlant(what)) return;
    const side = this.open;
    if (!w.calm && !this.expects(what)) return this.await(w, what, home);
    w.lend(what, this, home);
    what.turned = turns(side);
    if (w.calm) return this.still(w, what, side);
    // The third in a row is a short one
    this.begin(w, { kind: 'hug', plant: what, side, held: true, acts: hug(this.hugs.filter((t) => w.now - t < ROW).length >= 2) });
  }

  /**
   * My hand goes up, and it falls aside onto it, as when the robot throws me one, and never past my face. Let go lower, it falls to where I
   * catch it. Only then is it mine, and turned round if it has to.
   */
  private await(w: World, plant: Plant, home: readonly [number, number]) {
    const { pose, also } = this.ready;
    this.begin(w, { kind: 'given', plant, gift: plant, side: this.open, acts: [{ reel: [[2000, pose, also]] }] });
    const [x, y] = seat('catch', this.open, plant.kind);
    const hand = this.hand(plant);
    const high = plant.y <= hand[1] + LIFT;
    // Lower down it comes to my arm a little further out, round the wrong way still, so that it stays off my eye
    const to = high ? hand : ([this.x + x + OFF * this.open, FLOOR - ME.h + y] as const);
    w.toss(plant, to, Math.min(plant.y, to[1]), home, () => this.arrived(w, plant, home), { aside: 1, stay: high ? LANDS : 0, least: CATCH });
  }

  /** It got to me. If I can't take it anymore, it goes on falling. */
  private arrived(w: World, what: Thing, home: readonly [number, number]) {
    if (this.expects(what) && this.wants(w, what)) return this.take(w, what, home);
    this.lost(w, what);
    w.place(what, home);
  }

  /**
   * A full cup let go high over me: my hand goes up on my open side, and down it comes onto it. It goes over to that side first and then
   * down, so that it is past my head before it is low enough to touch it. It is never faster sideways than PASS. Only then is it mine.
   */
  private reachFor(w: World, cup: Thing, home: readonly [number, number]) {
    this.begin(w, { kind: 'given', plant: null, gift: cup, side: this.open, acts: [{ reach: 2000 }] });
    const to = this.palm(cup);
    // It is fastest sideways right as it starts, three times as fast as on average
    const least = (3 * Math.abs(to[0] - cup.x)) / (ASIDE * PASS);
    w.toss(cup, to, cup.y, home, () => this.arrived(w, cup, home), { aside: ASIDE, stay: LANDS, least });
  }

  /** Where a cup stands on my raised hand on my open side: its left edge and the row under it. */
  private palm(cup: Thing) {
    const x = Math.round(this.x);
    return [this.open < 0 ? x + PALM : x + ME.w - PALM - cup.w, FLOOR - HAND] as const;
  }

  /** My raised hand on my open side while a cup comes down to it, and the cup on it, from my left edge. Nothing else lands there meanwhile. */
  private get palmed(): readonly [number, number] | null {
    const { job } = this;
    const cup = job?.kind === 'given' && !job.plant && job.side === this.open ? job.gift : null;
    if (!cup || this.bare) return null;
    const left = this.palm(cup)[0] - this.x;
    return [left, left + cup.w];
  }

  /**
   * That room is for what would pass my raised hand or land against it. Something let go with none of me in its way, all the way over and
   * down to where it lands, only keeps clear of the rest of me. Under my raised arm it can still go down beside me.
   */
  keeps(w: World, what: Thing, x: number) {
    if (!this.palmed || what instanceof Pal || this.inWay(w, what, x)) return undefined;
    this.bare = true;
    const { solid } = this;
    this.bare = false;
    return solid;
  }

  /**
   * Is any of me, my hand up for the cup, in the box it goes through from where it is down to the table with its left edge here? Let go
   * just over the table, it hops up a little first.
   */
  private inWay(w: World, what: Thing, x: number) {
    const { grid, dx, dy } = what.sprite(w);
    const floor = w.surface(what, x);
    const hop = floor - what.y < HOPS ? HOPS : 0;
    const [from, to] = [Math.floor(Math.min(what.x, x)) + dx, Math.ceil(Math.max(what.x, x)) + dx + grid.w];
    const me = this.standing(this.raised(this.open));
    const [left, top] = [Math.round(this.x) + me.dx, Math.round(this.y) + me.dy];
    const [high, low] = [Math.max(Math.floor(what.y) + dy - hop, top), Math.min(floor, top + me.grid.h)];
    for (let i = Math.max(from, left); i < Math.min(to, left + me.grid.w); i++)
      for (let j = high; j < low; j++) if (me.grid.get(i - left, j - top)) return true;
    return false;
  }

  /** With motion turned off it is where it would end up, the plum has given me a blossom, and I am happy about it. */
  private still(w: World, plant: Plant, side: Dir) {
    w.back(plant);
    // There is room for it out there, or I wouldn't have taken it
    [plant.x, plant.y] = [this.outward(w, plant, side, this.x)! + seat('set', side, plant.kind)[0], FLOOR];
    if (plant.ripe && !this.flower) {
      plant.pick(w);
      plant.snap(w);
      this.wear(w, side);
    }
    this.glad(w, 1200);
  }

  /** Happy, with a heart. */
  private glad(w: World, ms: number) {
    w.say(this, 'heart', ms);
    this.show(w, [[ms, { eyes: 'happy', blush: true }]]);
  }

  /** Somebody took it out of my arms, I had to let go of it, or the robot won't bring it after all. I watch where it goes and go home. */
  lost(w: World, what: Thing) {
    const { job } = this;
    if (job?.plant !== what && job?.gift !== what) return;
    // Picked up myself, I let it go where I was going to put it, or out of my way, so that I can come back to my place
    const { plant, side, put } = job;
    const lifted = job.held && this.held && plant;
    const out = lifted && put === undefined ? this.outward(w, plant, side, this.x) : null;
    const to = lifted ? (put ?? (out === null ? undefined : out + seat('set', side, plant.kind)[0])) : undefined;
    this.unpull(w, job);
    [job.held, job.put] = [false, undefined];
    job.acts = [{ look: 350 }, { walk: 'home' }];
    this.trip?.walk.stop();
    if (!this.trip) this.cut(w);
    return to;
  }

  /** Stop whatever I am showing. */
  private cut(w: World) {
    w.script(this, []);
    this.look = null;
  }

  /** What happens to a plant. */
  saw(w: World, from: Thing, did: News, at?: readonly [number, number]) {
    // What lands while the table changes size is the table's doing, and I am about to be moved along with the robot
    if (!isPlant(from) || w.now === this.changed) return;
    if (did === 'shook' && at) return this.catches(w, from, at);
    if (did === 'bare') this.fret(w, from);
    else if (did === 'grew') this.relieved(w, from);
    else if (did === 'put') this.notice(w, from);
  }

  /** The plum is shaken next to me, or in the claw above me, and a blossom comes off. If it is mine, I catch it and it stays whole. */
  private catches(w: World, plum: Plant, [x, y]: readonly [number, number]) {
    const offered = this.offered(w) === plum;
    if (this.flower || this.astray || !this.spare(w) || (this.look && !offered) || w.holder(plum)) return false;
    const robot = this.robot(w);
    const side = catcher(x - this.middle, robot ? robot.middle - this.middle : 0);
    const from = seen([x - this.x, y - (FLOOR - ME.h)], side);
    const air = plum.held ? { armsUp: offered, still: offered } : undefined;
    if (!flight(from)) return false;
    if (w.calm) {
      this.wear(w, side);
      return true;
    }
    // On the table I wave with the hand I caught it with, because the other one would be over the robot
    const reel = caught(from, air).map(([ms, pose, also]): Beats[number] => {
      const [near, other] = also?.arms ?? LET_GO;
      return air || pose !== 'let go' ? [ms, pose, also] : [ms, pose, { ...also, arms: [other, near] }];
    });
    this.begin(w, { kind: 'catch', plant: plum, side, acts: [{ reel }] });
    return true;
  }

  /** In my hair it goes, on this side. */
  private wear(w: World, side: Dir) {
    this.flower = side;
    this.worn = w.now;
  }

  /** It has nothing left! I go over and comfort it, if I can. */
  private fret(w: World, plant: Plant) {
    if (this.worried.has(plant)) return;
    if (!this.spare(w)) return void (this.queued = plant);
    this.worried.add(plant);
    this.hoping = plant;
    const side = this.sideOf(plant);
    if (w.calm) {
      // Within reach as it is, it still helps
      if (plant.x - seat('comfort', side, plant.kind, plant.turned)[0] === this.x) plant.cheer(w);
      return this.show(w, [[1100, { care: { pose: 'worry' } }]]);
    }
    const near = side === this.open && this.reaches(w, plant, 'comfort', WORRY);
    this.begin(w, { kind: 'worry', plant, side, acts: worry(near, near && this.touches(w, plant, 'comfort')) });
  }

  /** Something came up again. */
  private relieved(w: World, plant: Plant) {
    this.worried.delete(plant);
    if (this.queued === plant) this.queued = null;
    if (this.job?.plant === plant) this.job.grew = true;
    else if (this.hoping === plant && this.spare(w) && !this.look && !w.calm) this.begin(w, { kind: 'cheer', plant, side: this.sideOf(plant), acts: cheer });
    if (this.hoping === plant) this.hoping = null;
  }

  /** Something was put down. I go and enjoy it, or at least look. */
  private notice(w: World, plant: Plant) {
    if (!this.spare(w) || this.look || this.far(plant) > WORRY) return;
    if (this.admire(w, plant)) return;
    this.show(w, [[350, { ...both('down'), look: 2 * this.sideOf(plant), ...(w.calm && { eyes: 'happy' }) }]]);
  }

  /** Over to it, each in its own way: once in a while, on my side, not too far, and with nothing in between. */
  private admire(w: World, plant: Plant) {
    const side = this.sideOf(plant);
    if (w.calm || side !== this.open || w.now - (this.seen.get(plant) ?? -Infinity) < AGAIN) return false;
    const pose = plant.kind === 'plum' ? 'smell' : plant.kind === 'pine' ? 'pet' : 'near';
    if (!this.reaches(w, plant, pose, ADMIRE)) return false;
    const pat = plant.kind === 'pine' && this.touches(w, plant, 'pet');
    // Hands on hips right beside the robot, and my elbow would touch it. Or a pine I can't pat, less than a step away, and I would only bump into it.
    // I beam at it from here.
    const gap = side > 0 ? plant.x - this.x - this.body[1] : this.x + this.body[0] - plant.x - plant.w;
    const bamboo = plant.kind === 'bamboo' && !route(this.x, this.where(pose, plant, side)) && this.off <= BESIDE;
    const tight = bamboo || (plant.kind === 'pine' && !pat && gap < GAP + STEP);
    this.seen.set(plant, w.now);
    this.begin(w, { kind: 'admire', plant, side, acts: tight ? beaming : admire(plant.kind, pat) });
    return true;
  }

  /**
   * Over to the plum all by myself, however far it is along the table, for a hug, and back.
   * Only from a whole number of steps away, so that I set it down right where it stood.
   */
  private visit(w: World, plant: Plant) {
    const side = this.sideOf(plant);
    if (side !== this.open || (this.where('set', plant, side) - this.x) % STEP || !this.reaches(w, plant, 'set', w.width)) return false;
    this.begin(w, { kind: 'visit', plant, side, put: plant.x, acts: visit, since: w.now });
    this.visits++;
    return true;
  }

  /** The side of me it is on. */
  private sideOf(thing: Thing): Dir {
    return thing.x + thing.w / 2 < this.middle ? -1 : 1;
  }

  /** Can I walk to where this pose needs me, no further than this, now, and not too soon after the last time? */
  private reaches(w: World, plant: Plant, pose: Close | 'set' | 'near', most: number) {
    if (w.now - this.walked < APART) return false;
    const to = this.where(pose, plant, this.open);
    return Math.abs(to - this.x) <= most && (!route(this.x, to) || !!this.way(w, to, plant));
  }

  /** Does my hand come down on it from my last whole step on the way there? */
  private touches(w: World, plant: Plant, pose: 'pet' | 'comfort') {
    const short = Math.abs(this.where(pose, plant, this.open) - this.x) % STEP;
    return pats(pose, this.open, { kind: plant.kind, grid: plant.sprite(w, true).grid, turned: plant.turned }, short);
  }

  /** Now and then, when nobody plays with the table, I go and give the plum a hug. */
  private idle(w: World) {
    // Not in the middle of a hello either
    if (w.calm || !w.watched || this.visits >= VISITS || !this.spare(w) || this.look || this.flower || this.astray || this.beat(w)) return;
    const robot = this.robot(w);
    if (!robot || robot.look || robot.load || robot.away(w)) return;
    this.wait ||= this.pause(w, FIRST);
    const quiet = Math.min(w.quiet, w.now - this.rested);
    if (quiet < (w.touched > -Infinity ? Math.max(this.wait, AFTER) : this.wait)) return;
    const plum = w.things.find((t): t is Plant => isPlant(t) && t.kind === 'plum' && t.ripe && !t.held && !t.hidden && t.y === FLOOR);
    if (plum && this.visit(w, plum)) this.wait = this.pause(w, LATER);
  }

  /** Somewhere in between. */
  private pause(w: World, [least, most]: readonly [number, number]) {
    return least + w.random() * (most - least);
  }

  lifted(w: World) {
    const { job } = this;
    if (job) this.unpull(w, job);
    super.lifted(w);
    this.trip = null;
    this.job = null;
    this.since = w.now;
    this.sulking = 0;
    // A blossom on its way to my hand or my hair, in my fingers, or in my hair, falls
    if (job?.free && !this.flower) this.fall(w, job.side, job.free);
    else if (this.flower) this.fall(w, this.flower, WORN[1]);
    this.flower = 0;
  }

  /** A blossom falls to the table on its own, from here on my right, or on my left for -1. */
  private fall(w: World, side: Dir, [x, y]: readonly [number, number, boolean?]) {
    this.astray = { flight: astray([x, y]), at: w.now, x: Math.round(this.x), y: Math.round(this.y), side };
  }

  /** It falls apart into five petals, with its top left corner here on the table. */
  private petals(w: World, x: number, y: number) {
    for (const [i, j] of PETALS) w.spawn({ kind: 'leaf', x: x + i, y: Math.min(y + j, FLOOR - 1), letters: 'xXI3', shape: [[0, 0], [1, 0]] });
  }

  /** Where a loose blossom on this side of me is on the table. */
  private spot(side: Dir, [x, y]: readonly [number, number, boolean?], from = this.x): [number, number] {
    return [from + (side < 0 ? ME.w - BLOSSOM.w - x : x), FLOOR - ME.h + y];
  }

  /** The table is about to change size: whatever I was doing is done, right now. */
  resized(w: World) {
    this.changed = w.now;
    this.end(w);
    if (this.astray) this.petals(w, ...this.spot(this.astray.side, drifting(this.astray.flight, Infinity), this.astray.x));
    this.astray = null;
  }

  /** It all ends at once, the way it would have: the plant on the table, the blossom in my hair, and me back where I set off from. */
  private end(w: World) {
    const { job } = this;
    if (!job) return;
    this.job = null;
    this.trip = null;
    this.cut(w);
    const { plant } = job;
    this.unpull(w, job);
    // The plant where I was going to put it, if it still fits there. With no place kept for it yet, where I would have walked it out to.
    const out = plant && job.held && job.put === undefined ? this.outward(w, plant, job.side, this.x) : null;
    const put = job.put ?? (plant && out !== null ? out + seat('set', job.side, plant.kind)[0] : undefined);
    if (plant && job.held && put !== undefined && w.fits(plant, put, this)) {
      w.back(plant);
      [plant.x, plant.y] = [put, FLOOR];
    } else if (plant && job.held) w.drop(plant);
    if (job.kind === 'catch' || (job.picked && !this.flower)) this.wear(w, job.side);
    if (job.kind === 'lose') this.petals(w, ...this.spot(job.side, LOSE_END));
    if (job.since !== undefined) this.rested = w.now;
    // Only where I fit, and never past the robot. If it was moved meanwhile, it comes to me as always.
    const home = job.from;
    if (this.x === home && w.fits(this, home)) return;
    const far = [...Array(OUT + 1).keys()].find((d) => w.fits(this, home - this.side * d));
    if (far !== undefined) this.x = home - this.side * far;
  }

  /** If I still pull at the plum's branch, I let go of it. */
  private unpull(w: World, job: Job) {
    if (job.pulling) job.plant?.snap(w);
    job.pulling = false;
  }

  drink(w: World) {
    if (!this.out) this.sip(w, false);
  }

  /** The cup at my mouth, where my picture has it. */
  mouth(): readonly [number, number] {
    return [Math.round(this.x) + CUP[0], Math.round(this.y) - ME.h + CUP[1]];
  }

  /**
   * Tea! From the robot's tray or my raised hand I bring it to me with that hand first, and sip a little less, so the cup goes back as I
   * finish.
   */
  private sip(w: World, handed: boolean) {
    if (this.up(w)) return;
    this.sulking = 0;
    const sip = { ...both('sip'), cup: true, mouth: 'none' } as const;
    const hand = this.job?.side ?? -this.open;
    this.show(w, [
      ...(handed ? [[BRING, { ...this.stand('sip', hand), cup: true, eyes: 'happy', look: hand }] as const] : []),
      [140, sip],
      [handed ? 760 - BRING : 760, { ...sip, eyes: 'shut', blush: true }],
      [900, { eyes: 'happy', blush: true }, () => w.say(this, 'heart', 880)],
    ]);
  }

  /**
   * A plant over me, or beside me on my open side, unless it is too low for me to catch. A full cup over me and clear of me, at any height,
   * while nothing else is on my mind. Lower down, a cup is mine where it touches me.
   */
  over(w: World, what: Thing): boolean {
    if (what.kind === 'cup') return this.handUp(w, what) || this.atop(w, what);
    return isPlant(what) && !this.up(w) && !this.low(what) && this.covers(what);
  }

  /** A full cup I would like now. Not while I am busy or in the middle of something. */
  private thirsty(w: World, cup: Thing) {
    return this.spare(w) && !this.look && !!cup.welcome?.(w, this);
  }

  /** A full cup high enough over me to get past my head to my raised hand on my open side. Up goes that hand for it. */
  private handUp(w: World, cup: Thing) {
    return this.thirsty(w, cup) && this.overhead(cup) && this.above(w, cup, this.palm(cup)[0], this.standing(this.raised(this.open)));
  }

  /** A full cup over me and clear of me in its own columns, but too close to my head to get past it to my hand. I take it from there. */
  private atop(w: World, cup: Thing) {
    return this.thirsty(w, cup) && this.overhead(cup) && this.above(w, cup, cup.x, this.sprite(w), 0);
  }

  /** Its middle is over my body, or over the column right beside it on either side. The robot never stands that close. */
  private overhead(what: Thing) {
    const middle = what.x + what.w / 2;
    return middle > this.x + this.body[0] - 1 && middle < this.x + this.body[1] + 1;
  }

  /** Its middle is over me, or over where I hold one on my open side. */
  private covers(plant: Plant) {
    const middle = plant.x + plant.w / 2;
    const [from, to] = this.hold(plant);
    return (middle >= this.x + this.body[0] && middle <= this.x + this.body[1]) || (middle >= this.x + from - GAP && middle <= this.x + to + GAP);
  }

  /** More than a little lower than where it comes into my arm. I can't catch it there: it would have to float up to me. */
  private low(plant: Plant) {
    return plant.y > FLOOR - ME.h + seat('catch', this.open, plant.kind)[1] + LIFT;
  }

  /**
   * A plant let go on me that I can't take, because I am busy or it is too low: it doesn't just fly off. While I am busy, high enough on the
   * robot's half it falls onto its tray, and the robot brings it to me when I am done. Otherwise it goes down onto the table beside me on my
   * open side, past where the plant in my arms is going. Beside me with room right under it, it just falls. Only if there is no room for
   * any of that does it do what anything else does. True if it went to the tray or the table.
   */
  clear(w: World, what: Thing, home: readonly [number, number]) {
    const to = this.instead(w, what);
    if (!to) return false;
    const { at, robot, put } = to;
    // The plant in my arms goes down where I kept room for it, right beside me, and this one beyond it
    if (put !== undefined && this.job) this.job.put = put;
    const done = () => (robot?.wants(w, what) ? robot.take(w, what, home) : w.place(what, home));
    // With motion turned off it is there at once
    if (w.calm) {
      [what.x, what.y] = at;
      done();
      return true;
    }
    // It never goes up, it only falls, and over to the side first. Onto the tray, the robot gets it ready right away.
    const least = Math.abs(at[0] - what.x) / PUSH;
    w.toss(what, at, what.y, home, done, { aside: 1, least });
    robot?.catching(w, what);
    return true;
  }

  /** If you let go of it here, would it go somewhere by me although I can't take it? Then the spot under it isn't red. */
  finds(w: World, what: Thing) {
    return !!this.instead(w, what);
  }

  /**
   * Where a plant I can't take goes when it is let go on me: onto the robot's tray or the table beside me, and the robot if it is the tray.
   * If it is the table while I hold one, also where I am going to put that one down.
   */
  private instead(w: World, what: Thing) {
    if (!isPlant(what) || this.up(w) || this.wants(w, what) || !this.covers(what)) return null;
    const { open } = this;
    const middle = what.x + what.w / 2;
    const body = middle >= this.x + this.body[0] && middle <= this.x + this.body[1];
    // Where the plant in my arms is going to stand: nothing else lands there
    const bound = this.bound(w);
    const away = (x: number) => !bound || (open > 0 ? x >= bound[1] + GAP : x + what.w <= bound[0] - GAP);
    // Beside me, with room right under it, it just falls
    const under = Math.round(what.x);
    if (!body && w.fits(what, under) && away(under)) return null;
    // The robot only keeps it for me if I am busy now and can take it later. With no room beside me it would keep it for ever.
    const robot = this.robot(w);
    const up = !this.spare(w) && robot && !robot.away(w) && robot.wants(w, what) ? robot.seat(w, what) : null;
    const tray = up && what.y <= up[1] ? { at: up, robot, put: undefined } : null;
    // Just outside whatever I take up on my open side, and past where the plant in my arms goes, with nothing in between
    const [from, to] = this.solid;
    const near = open > 0 ? Math.max(this.x + to, bound?.[1] ?? -Infinity) : Math.min(this.x + from, bound?.[0] ?? Infinity);
    const edge = open > 0 ? near + GAP : near - GAP - what.w;
    let x: number | null = null;
    for (let d = 0; d <= NUDGE && x === null; d++) if (w.fits(what, edge + open * d)) x = edge + open * d;
    const clear = x !== null && (open > 0 ? w.free(this.x + to, x + what.w, this, what) : w.free(x, this.x + from, this, what));
    const table = clear ? { at: [x!, w.surface(what, x!)] as const, robot: null, put: bound?.[0] } : null;
    // With a plant in my arms, from in front of me it only goes to the table over the top of us, never through us. Otherwise it flies home.
    const way = !table || !body || !this.job?.held || this.above(w, what, table.at[0]);
    // On the robot's half the tray comes first, on mine the table. With no way over to it, on mine not the tray either: that is past my head.
    if ((middle - this.middle) * open < 0) return tray ?? (way ? table : null);
    return table ? (way ? table : null) : tray;
  }

  /**
   * Is its foot above every pixel of my picture, the plant in my arms too, in all the columns it crosses on its way over to this left edge?
   * Or of this picture of me, the one I will be in by then. With this many rows to spare.
   */
  private above(w: World, what: Thing, to: number, { grid, dx, dy } = this.sprite(w), spare = 2) {
    const [left, top] = [Math.round(this.x) + dx, Math.round(this.y) + dy];
    const [from, end] = [Math.floor(Math.min(what.x, to)) - left, Math.ceil(Math.max(what.x, to) + what.w) - left];
    for (let i = Math.max(0, from); i < Math.min(grid.w, end); i++) {
      let j = 0;
      while (j < grid.h && !grid.get(i, j)) j++;
      // Two by default, so that it doesn't brush us as it starts to fall on its way over
      if (j < grid.h && what.y + spare > top + j) return false;
    }
    return true;
  }

  /** A plant in the claw right over me that I would take. Then my arms go up. */
  private offered(w: World) {
    const what = w.holding;
    return what && w.over === this && isPlant(what) && this.wants(w, what) ? what : null;
  }

  landed(w: World) {
    this.x = Math.round(this.x);
    this.show(w, [[140, { ...both('out'), eyes: 'shut', squash: 2 }], ...jump(5)]);
  }

  step(dt: number, w: World) {
    this.skid(dt, w);
    this.walk(dt, w);
    this.tend(w);
    this.blossom(w);
    this.idle(w);
    const { dx, up = 0, squash = 0, nod = 0, arms = both('down').arms } = this.now(w);
    const [x, y] = this.moved(this.x + this.room(w, dx), this.y + squash + nod - up);
    this.dangle.follow(x, dt);
    this.hair.follow(x, dt);
    this.ends.follow(y, dt);
    const arm = Number(arms[1] !== 'down') - Number(arms[0] !== 'down');
    if (arm && arm !== this.arm) this.swap = w.now + 70;
    if (arm) this.arm = arm;
    const robot = this.robot(w);
    if (!robot) return;
    const off = robot.middle - this.middle;
    this.off = Math.abs(off);
    if (this.off > 6) this.side = Math.sign(off);
    if (this.look || this.out || this.up(w) || robot.away(w)) this.free = w.now;
    if (!this.look && !this.out && !this.up(w) && robot.waiting(w)) this.call(w, robot);
  }

  /** Keep my job going, with the plant where I hold it. */
  private tend(w: World) {
    const { job } = this;
    if (!job) return;
    if (w.calm) return this.end(w);
    // You did something while I was out on my own
    if (job.since !== undefined && w.touched >= job.since && !job.home) {
      job.since = Infinity;
      this.interrupt(w);
    }
    if (!this.look && !this.trip) this.next(w);
    const plant = this.job?.held && this.job.plant;
    if (!plant) return;
    const { side, care } = this.now(w);
    const at = side?.carry ? carried(side.dir, plant.kind, !!side.half, side.step) : care && (isHeld(care.pose) || isPick(care.pose)) ? seat(care.pose, job.side, plant.kind) : null;
    // It sways with me
    if (at) [plant.x, plant.y] = [this.x + at[0] + (care?.also?.sway ?? 0), FLOOR - ME.h + at[1]];
  }

  /** The blossom in my hair has had its time, and one that fell on its own lands. */
  private blossom(w: World) {
    const { astray: fell } = this;
    if (fell && w.now - fell.at >= fell.flight.long) {
      this.petals(w, ...this.spot(fell.side, drifting(fell.flight, Infinity), fell.x));
      this.astray = null;
    }
    if (!this.flower || w.now - this.worn < KEEP || !this.spare(w) || this.look) return;
    const side = this.flower;
    this.flower = 0;
    if (w.calm) this.petals(w, ...this.spot(side, LOSE_END));
    else this.begin(w, { kind: 'lose', plant: null, side, acts: lose });
  }

  private begin(w: World, job: Pick<Job, 'kind' | 'plant' | 'side' | 'acts'> & Partial<Job>) {
    this.cut(w);
    this.job = { held: false, from: Math.round(this.x), ...job, acts: [...job.acts] };
    this.next(w);
  }

  /** On with the next thing to do. */
  private next(w: World): void {
    const job = this.job!;
    const act = job.acts.shift();
    if (!act) return this.done(w);
    if ('cue' in act) {
      this.cue(w, act.cue);
      if (this.job) this.next(w);
      return;
    }
    if ('pluck' in act) {
      const plum = job.plant;
      job.acts.unshift(...(plum?.ripe && !this.flower && this.seated(plum, 'see') === 0 ? PLUCKING : LETTING_GO));
      return this.next(w);
    }
    if ('look' in act) {
      job.looked = job.plant ? this.sideOf(job.plant) : job.side;
      return this.show(w, [[act.look, { ...both('down'), look: 2 * job.looked }]]);
    }
    if ('reach' in act) return this.show(w, [[act.reach, this.raised(job.side)]]);
    if ('wave' in act) {
      if (job.plant) this.robot(w)?.waved(w, job.plant);
      return this.show(w, Array.from({ length: 4 * act.wave }, (_, i) => [160, { ...this.stand((['in', 'mid', 'far', 'mid'] as const)[i % 4], this.open), eyes: 'happy' }] as const));
    }
    if ('reel' in act) {
      if (act.again && job.grew) return this.next(w);
      if (act.again) job.acts.unshift(act);
      return this.show(w, act.reel.map(([ms, pose, also]) => [ms, { care: { pose, also } }, () => {
        if (also?.free) job.free = also.free;
        this.cue(w, also?.cue);
      }] as const));
    }
    this.stroll(w, act.walk, act.hurry);
  }

  /** On my way somewhere for the job. */
  private stroll(w: World, walk: Close | 'set' | 'near' | 'out' | 'home', hurry?: boolean) {
    const job = this.job!;
    const { plant } = job;
    if (walk === 'home') job.home = true;
    const to = walk === 'home' ? this.homeward(w, plant) : walk === 'out' ? plant && this.kept(w, plant, job) : plant && this.where(walk, plant, job.side);
    // No room anywhere for it: it goes where it can
    if (to === null || !plant) return walk === 'out' && plant ? w.drop(plant) : this.next(w);
    // Not even a step away: close enough
    if (!route(this.x, to)) return this.next(w);
    if (walk === 'out') job.put = to + seat('set', job.side, plant.kind)[0];
    // On my way home, one you hold up in the claw isn't anything I go by
    const what = walk === 'out' || w.holder(plant) || (walk === 'home' && plant.held) ? undefined : plant;
    if (walk !== 'home' && walk !== 'out') this.walked = w.now;
    const looked = job.looked;
    job.looked = undefined;
    if (!this.go(w, to, { hurry, what, looked, carry: walk === 'out', then: (there) => there || this.stuck(w, walk) })) this.stuck(w, walk);
  }

  /** I didn't get there. Home then, and if that is where I couldn't go, as close as I can. */
  private stuck(w: World, walk: string) {
    const { job } = this;
    if (!job) return;
    const { stuck } = job;
    job.stuck = this.x;
    // Home again from where I am now, unless I didn't get anywhere
    if (walk === 'home') job.acts = stuck === this.x ? [] : [{ walk: 'home' }];
    else if (walk === 'out' && job.held && job.plant) w.drop(job.plant);
    else job.acts = [{ look: 350 }, { walk: 'home' }];
  }

  /**
   * Back where I set off from, beside the robot. Something put in my way, or there, and I go as close as I can with room around me, in whole steps.
   * The robot only moves when you move it, and the table only changes size when I am home again (see end()), so where I set off from stays right.
   */
  private homeward(w: World, plant: Plant | null) {
    const { from } = this.job!;
    const [what, me] = [plant ?? undefined, Math.round(this.x)];
    for (let x = from; x !== me; x += Math.sign(me - from)) if ((x - me) % STEP === 0 && this.fits(w, x) && this.way(w, x, what)) return x;
    return this.x;
  }

  /** Where I stand for a pose: right next to it, or the usual distance away. */
  private where(pose: Close | 'set' | 'near', plant: Plant, side: Dir) {
    if (pose !== 'near') return plant.x - seat(pose, side, plant.kind, plant.turned)[0];
    return side > 0 ? plant.x - this.body[1] - GAP : plant.x + plant.w + GAP - this.body[0];
  }

  /** Where I stand to put down the plant in my arms: where I already kept room for it, if it still fits there, or out with it. */
  private kept(w: World, plant: Plant, job: Job) {
    const [x] = seat('set', job.side, plant.kind);
    if (job.put !== undefined && (job.put - x - this.x) % STEP === 0 && w.fits(plant, job.put, this)) return job.put - x;
    return this.outward(w, plant, job.side, this.x);
  }

  /** Where the plant in my arms, or the one on its way to me, is going to stand when I put it down: from its left edge to its right edge. */
  private bound(w: World): readonly [number, number] | null {
    const { job } = this;
    const plant = job?.plant;
    if (!job || !plant || !(job.held || (job.kind === 'given' && job.gift === plant))) return null;
    if (job.put !== undefined) return [job.put, job.put + plant.w];
    const out = this.outward(w, plant, job.side, this.x, true);
    if (out === null) return null;
    const left = out + seat('set', job.side, plant.kind)[0];
    return [left, left + plant.w];
  }

  /**
   * Out with it from here, step by step, until it can stand there and still be at least the usual distance from me when I'm home.
   * If I can, a few steps further, with nothing in between: then I can still catch any other plant on the table, and put that one down too.
   */
  private outward(w: World, plant: Plant, side: Dir, home: number, near = false) {
    const [x] = seat('set', side, plant.kind);
    const keep = near ? 0 : this.spared(w, plant, side);
    let first: number | null = null;
    for (let far = STEP; far <= OUT; far += STEP) {
      const left = this.x + side * far + x;
      const room = side > 0 ? left - home - this.body[1] : home + this.body[0] - left - plant.w;
      if (room < GAP || !w.fits(plant, left, this)) continue;
      first ??= this.x + side * far;
      if (near || room < keep) continue;
      const clear = side > 0 ? w.free(home + this.body[1], left + plant.w, this, plant) : w.free(left, home + this.body[0], this, plant);
      if (clear) return this.x + side * far;
    }
    return first;
  }

  /** The room I need beside me on this side to catch any of the other plants and to put it down: from my edge to its far side, and the usual distance. */
  private spared(w: World, plant: Plant, side: Dir) {
    const edge = side > 0 ? this.body[1] : -this.body[0];
    let most = 0;
    for (const other of w.things) {
      if (!isPlant(other) || other === plant) continue;
      const xs = HELD.map((pose) => side * seat(pose, side, other.kind)[0]);
      const held = Math.max(...xs) + (side > 0 ? other.w : 0) - edge;
      // Where I would put it down, a whole number of steps out
      const set = side * seat('set', side, other.kind)[0] + (side > 0 ? 0 : -other.w) - edge;
      const far = Math.max(STEP, Math.ceil((GAP - set) / STEP) * STEP);
      most = Math.max(most, held, far + set + other.w);
    }
    return most && most + GAP;
  }

  /** Something happens in the middle of what I do. */
  private cue(w: World, cue?: Cue | Also['cue']) {
    const { job } = this;
    const plant = job?.plant;
    if (!job || !cue) return;
    if (cue === 'heart') {
      w.say(this, 'heart', 880);
      return this.feel(w, { eyes: 'happy' }, 880);
    }
    if (cue === 'smile') return this.feel(w, { eyes: 'happy', blush: true }, 900);
    if (cue === 'gasp') return this.feel(w, { eyes: 'worried' }, 400);
    if (cue === 'blink') return this.feel(w, { eyes: 'happy' }, 400);
    if (cue === 'wear') return this.wear(w, job.side);
    if (cue === 'petals') return job.free && this.petals(w, ...this.spot(job.side, job.free));
    if (!plant) return;
    switch (cue) {
      case 'take':
        job.held = true;
        return w.lend(plant, this, [plant.x, FLOOR]);
      case 'turn':
        plant.turned = turns(job.side);
        return;
      case 'put': {
        // Where my hand puts it, unless something got there after all. Then I let it go, and it finds its own place.
        const at = this.x + seat('set', job.side, plant.kind)[0];
        job.put = undefined;
        if (!w.fits(plant, at, this)) return w.drop(plant);
        job.held = false;
        w.back(plant);
        [plant.x, plant.y] = [at, FLOOR];
        return;
      }
      case 'pat':
        return plant.tap('pot', w);
      case 'sniff':
        return this.sniff(w, plant);
      case 'cheer':
        return plant.cheer(w);
      case 'pick':
        job.picked = job.pulling = true;
        return plant.pick(w);
      case 'snap':
        return this.unpull(w, job);
    }
  }

  /** I breathe in, and two petals come off the blossoms at my nose. */
  private sniff(w: World, plant: Plant) {
    const { grid, dx, dy } = plant.sprite(w);
    const nose = [this.middle + this.job!.side * 8, FLOOR - ME.h + 20];
    const petals = [...grid.px.keys()]
      .filter((i) => grid.px[i] === index.x)
      .map((i) => [plant.x + dx + (i % grid.w), plant.y + dy + Math.floor(i / grid.w)])
      .sort((a, b) => Math.hypot(a[0] - nose[0], a[1] - nose[1]) - Math.hypot(b[0] - nose[0], b[1] - nose[1]));
    for (const [x, y] of petals.slice(0, 2)) w.spawn({ kind: 'leaf', x, y, vx: this.job!.side * 10, letters: 'xXI3', shape: [[0, 0], [1, 0]] });
  }

  /** How I feel shows on the robot. */
  private feel(w: World, look: Look<RobotPose>, ms: number) {
    this.mood = { look, until: w.now + ms };
  }

  /** What the robot sees on me right now. */
  feeling(w: World) {
    return this.mood && w.now < this.mood.until ? this.mood.look : null;
  }

  /** You did something while I was out on my own. What can wait does, and I go home. */
  private interrupt(w: World) {
    const job = this.job!;
    if (job.held) {
      job.acts = job.acts.filter((act) => !act.skip);
      return;
    }
    if (job.picked && !this.flower) this.wear(w, job.side);
    this.unpull(w, job);
    job.acts = [{ look: 350 }, { walk: 'home' }, { cue: 'blink' }];
    if (this.trip) this.trip.walk.stop();
    else this.cut(w);
  }

  private done(w: World) {
    const { job } = this;
    this.job = null;
    this.robot(w)?.freed(w);
    if (job?.kind === 'hug') this.hugs = [...this.hugs.filter((t) => w.now - t < ROW), w.now];
    if (job?.since !== undefined) this.rested = w.now;
    const { queued } = this;
    this.queued = null;
    if (queued) this.fret(w, queued);
  }

  /**
   * I walk towards this column for my left edge, as far as whole steps take me, and turn back to the front. `what` I go to or come from isn't in my way.
   * False if I can't go now, it isn't even a step, or something stands in between. `then` hears if I got there, unless I was picked up.
   */
  go(w: World, to: number, o: { hurry?: boolean; carry?: boolean; what?: Thing; looked?: Dir; then?: Trip['then'] } = {}) {
    const { hurry, carry, what, looked, then } = o;
    const walk = this.trip || this.slide || this.up(w) ? null : this.way(w, to, what, hurry);
    if (!walk) return false;
    // Where my last step ends, and how far it is from there, if it is in front of me
    const end = this.x + walk.stops.at(-1)!;
    const off = what && (what.x - this.x) * walk.dir > 0 ? what.x - end : undefined;
    this.trip = { walk, left: end - this.x, hurry, carry, what, off, then };
    this.show(w, turning(walk.dir, { ...(hurry && { mouth: 'oh' }), ...(carry && { carry: true }) }, null, looked === walk.dir));
    return true;
  }

  /** The walk from here to there, if every place I could stop on the way is free. */
  private way(w: World, to: number, what?: Thing, hurry = false) {
    const way = route(this.x, to);
    const walk = way && new Walk(way.dir, way.steps, hurry);
    return walk && walk.stops.every((far) => this.fits(w, this.x + far, what)) ? walk : null;
  }

  /** What I go to was taken away, or the table changed size and one of us moved along. */
  private gone({ what, off, left }: Trip) {
    return !!what && off !== undefined && (what.held || what.hidden || what.x - this.x - left !== off);
  }

  /** One foot before the other. */
  private walk(dt: number, w: World) {
    const { trip } = this;
    if (!trip || this.look) return;
    const { walk, what } = trip;
    const gone = this.gone(trip);
    // Where I could stop, I still can
    if (!walk.ahead && (gone || !this.fits(w, this.x + walk.next, what))) walk.stop();
    const by = walk.advance(dt);
    this.x += by;
    trip.left -= by;
    if (!walk.done) return;
    const there = !gone && Math.abs(trip.left) < 0.5;
    const face = { ...(trip.hurry && { mouth: 'pout' as const }), ...(trip.carry && { carry: true as const }), ...(this.glancing && { glance: true }) };
    this.show(w, turning(walk.dir, face, walk.stand).toReversed(), () => {
      this.trip = null;
      trip.then?.(there && !this.gone(trip));
    });
  }

  private call(w: World, robot: Robot) {
    const { side } = this;
    const here = (arm: Arm): Look<MePose> => ({ ...this.stand(arm, side), look: 2 * side });
    this.show(w, [
      [260, { look: side }],
      [160, here('in')],
      [170, here('out')],
      [170, here('in')],
      [170, here('out'), () => robot.come(w)],
    ]);
  }

  /** The robot is back at my side. */
  met(w: World) {
    if (this.look || this.out || this.up(w)) return;
    this.show(w, (['mid', 'in', 'mid', 'far'] as const).map((arm) => [140, { ...this.stand(arm, -this.side), ...GIGGLE }] as const));
  }
}

const LIGHTS = ['r', 'X', 'y', 'T', 'C', 'l', 'r', 'Y'];

// In ms: it squats before it turns, and then it is halfway round for a moment. It comes down on its wheels and leans back
// before it rolls. When it has stopped it stands for a moment before it turns back.
const SQUAT = 90;
const HALF = 80;
const LAND = 70;
const LEAN = 80;
const STAND = 130;

/** A quick jump. */
const leap = (look: Look<RobotPose>): Reel<RobotPose> => [
  [50, { ...look, squash: 1 }],
  [40, { ...look, lift: 2 }],
  [90, { ...look, lift: 3 }],
  [50, { ...look, lift: 1 }],
  [80, { ...look, squash: 1 }],
];
/** And a happy one. */
const HOP: Reel<RobotPose> = [
  [120, { eyes: 'happy', squash: 1 }],
  [40, { eyes: 'happy', light: 'y', lift: 2 }],
  [120, { eyes: 'happy', light: 'o', lift: 3 }],
  [60, { eyes: 'happy', light: 'o', lift: 2 }],
  [40, { eyes: 'happy', light: 'y', lift: 1 }],
  [100, { eyes: 'happy', squash: 2 }],
  [90, { eyes: 'happy', squash: 1 }],
  [140, { eyes: 'happy' }],
];

const SURPRISED = { eyes: 'startled', aside: 3 } as const;
const SMITTEN = { eyes: 'happy', blush: true } as const;
/** Pinch the tray and it pops up, all by itself. What is that on its head? Then it clicks back down. */
const POP: Reel<RobotPose> = [
  [70, { eyes: 'shut', tray: -1, squash: 1, trail: -1 }],
  [40, { ...SURPRISED, tray: 4, aside: 2, light: 'y' }],
  [130, { ...SURPRISED, tray: 8, light: 'o' }],
  [60, { ...SURPRISED, tray: 5, light: 'o' }],
  [160, { ...SURPRISED, tray: 6, light: 'y' }],
  [420, { tray: 6, aside: 3, gaze: 2, light: 'y' }],
  [50, { tray: 3, aside: 2, gaze: 1 }],
  [40, { tray: 1, aside: 1 }],
  [110, { eyes: 'shut', tray: -1, squash: 1, trail: -1 }],
  [350, SMITTEN],
];
/** Pinch its heart and that lights up, twice, like a heartbeat. It looks down at it and goes all shy. */
const SHY: Reel<RobotPose> = [
  [90, { gaze: -1, glow: 1 }],
  [190, { gaze: -1, glow: 2, light: 'X' }],
  [120, { gaze: -1, glow: 1, blush: true }],
  [360, { ...SMITTEN, glow: 2, light: 'X', squash: 1 }],
  [140, { ...SMITTEN, glow: 1 }],
  [350, SMITTEN],
];

/** Back down when what it was going to take is gone. */
const DOWN = POP.slice(6, 9);
const CAREFUL = 30; // columns a second, the fastest it drives with something on its tray
const ASK = 8000; // ms before it asks me again to take what it carries
const BUSY = 6000; // ms it waits for me when I am busy, before it thinks I can't
const SOON = 400; // ms after I am done that it brings me what it has
const RISE = 24; // rows above the tray, at most, that it throws a plant
const SLIDE = 3; // columns a cup slides out to the rim of the tray
const TRAY = 20; // the row under its tray, from the top of its picture

class Robot extends Pal<RobotPose> {
  kind = 'bot';
  w = BOT.w;
  layer = 4;
  protected readonly body = [2, 39] as const;
  readonly friend = 'faith';
  /** Its antenna leans to the left. */
  flip = false;
  /** On its way to me. */
  coming = false;
  /** What stands on its tray. */
  load: Thing | null = null;
  /** 0 from the front, 1 halfway round, 2 turned to the side it drives to. */
  private view: 0 | 1 | 2 = 0;
  /** Which side that is. */
  private way: -1 | 1 = 1;
  /** When it goes on with the turn, or with what comes after it. */
  private next = 0;
  /** How far it has to go, and if it turns for that. */
  private trip = 0;
  private turns = false;
  private speed = 0;
  /** Its body leans back when it speeds up (-1) and forward when it brakes (1). */
  private lean: -1 | 0 | 1 = 0;
  private hearts = false;
  /** The tip of the antenna, sideways and up and down. */
  private tip = loose(90, 8, 3, 0.2);
  private bob = loose(300, 14, 2.4);
  protected brake = 700;
  /** Where its load was picked up, when it last asked me to take it, and since when it waits for me to be free. */
  private home: readonly [number, number] = [0, 0];
  private asked = -Infinity;
  private waits = 0;
  /** Handing it to me right now. */
  private giving = false;
  /** What it last gave me, and if its tray was up for that a moment ago. */
  private gave: Thing | null = null;
  private high = false;
  /** Its tray is up for something you hold over it. */
  private open = false;
  /** How far a cup has slid out along the tray, to the right. */
  private rim = 0;
  /** Where it parked last time it looked, and when. */
  private parks: { now: number; me: number; it: number; x: number | null } | null = null;
  /** Where its load is in its picture, and how far its own picture is from the corner of that. */
  private drawn: { grid: Grid; x: number; y: number; pad: readonly [number, number] } | null = null;

  private her(w: World) {
    const found = w.find('faith');
    return found instanceof Faith ? found : null;
  }

  /** The side of me it is on. It never goes past me, so it stays there. */
  private side(her: Faith) {
    return this.middle < her.middle ? -1 : 1;
  }

  /**
   * Where it parks: right next to me, or the first free place further out. Nowhere if there is none, or something stands in the way.
   * Worked out once a picture, because that means looking along the table.
   */
  private spot(her: Faith, w: World) {
    const was = this.parks;
    if (was?.now === w.now && was.me === her.x && was.it === this.x) return was.x;
    const side = this.side(her);
    const beside = Math.round(her.middle + side * BESIDE - this.middle + this.x);
    const [from, to] = this.body;
    let x = beside;
    while (x > 0 && x < w.width && !w.fits(this, x)) x += side;
    const spot = x > 0 && x < w.width && w.free(Math.min(x, this.x) + from, Math.max(x, this.x) + to, this, her) ? x : null;
    this.parks = { now: w.now, me: her.x, it: this.x, x: spot };
    return spot;
  }

  private far(w: World) {
    const her = this.her(w);
    return her ? Math.abs((this.spot(her, w) ?? this.x) - this.x) : 0;
  }

  /** Which way to look to see me. */
  private seek(w: World) {
    const her = this.her(w);
    return her ? clamp(Math.round((her.middle - this.middle) / 24), -2, 2) : 0;
  }

  /** Not where it belongs. */
  away(w: World) {
    return this.up(w) || this.view > 0 || (this.coming && this.turns) || this.far(w) > NEAR;
  }

  /** Too far away, and not doing anything about it. */
  waiting(w: World) {
    return !this.coming && !this.look && !this.view && !this.up(w) && !w.holding && this.far(w) > NEAR;
  }

  come(w: World) {
    if (!this.waiting(w)) return;
    this.go(w);
    // With something on its tray it doesn't jump, it only looks glad
    if (this.load) return this.show(w, [[300, { eyes: 'happy' }]]);
    w.say(this, 'bang');
    this.show(w, [...leap({ eyes: 'startled' }), [130, { eyes: 'happy', light: 'y' }]]);
  }

  private go(w: World) {
    this.coming = true;
    this.next = w.now + SQUAT;
  }

  /** How far up the tray stays under this. It only takes plants and cups. */
  private ride(load: Thing) {
    return RIDE[load.kind as keyof typeof RIDE];
  }

  /** Handing me something, or watching me with what it gave me, from the first look to my last wave. */
  private handing(her: Faith | null) {
    return this.giving || (!!this.gave && !!her?.out);
  }

  /** Its tray is still up for the plant it threw me: on its way, or in my arms. */
  private proud(w: World, her: Faith | null) {
    return !!this.gave && !!her && (w.tossed(this.gave) || her.has(this.gave));
  }

  /** Where its tray is when it isn't doing anything with it: up for what you hold over it or for me, or under what it carries. */
  private lid(w: World, her: Faith | null): Partial<RobotPose> {
    if (this.load) return riding(this.ride(this.load));
    return this.open || this.proud(w, her) ? { tray: 6, aside: 3 } : {};
  }

  private now(w: World): Look<RobotPose> {
    const { flip } = this;
    if (this.up(w)) {
      return {
        flip,
        eyes: this.held || this.returning(w) ? 'worried' : 'startled',
        look: this.seek(w),
      };
    }
    const her = this.her(w);
    const lid = this.lid(w, her);
    // With a load it doesn't lean, its tray sways
    const lean = this.way * this.lean;
    const base: Look<RobotPose> = this.speed ? { flip, look: this.way, ...lid, ...(this.load ? { sway: lean } : { lean }) } : { flip, ...lid };
    if (this.look) return { ...base, ...this.look };
    if (this.speed) return this.load ? { ...base, eyes: 'careful', gaze: 1 } : base;
    if (this.coming && this.turns) return { ...base, look: this.way, eyes: 'happy', squash: this.load ? 0 : 1 };
    if (her?.up(w)) return { ...base, look: this.seek(w), gaze: 1 };
    if (this.open) return { ...base, gaze: 2 };
    if (this.proud(w, her)) return { ...base, eyes: 'happy', blush: true, look: 2 * Math.sign(her!.middle - this.middle) };
    // It feels what I feel
    const feels = her?.feeling(w);
    if (her?.out || this.far(w) > NEAR) return { ...base, look: this.seek(w), ...feels };
    if (feels) return { ...base, ...feels };
    const f = this.beat(w);
    // With something on its head it says hello without the jump
    return f ? { ...base, ...hello(f), ...(this.load && { lift: 0, squash: 0 }) } : base;
  }

  /** The same, once it has turned. From there you can't see everything it does. */
  private aside(w: World): Partial<TurnPose> {
    const { view, way: dir, load } = this;
    const rolls = this.speed || this.slide;
    // About to go: it turns in the air, lands on its wheels and leans back. Not with something on its tray.
    const ready = this.coming && !rolls && !load;
    const landing = ready && view === 2 && w.now < this.next - LEAN;
    const {
      light = 'Y',
      eyes = this.lean > 0 && !this.slide ? 'happy' : 'open', // almost there!
      lift = ready && view === 1 ? 1 : 0,
      squash = landing ? 1 : 0,
    } = this.look ?? {};
    return {
      ...(load && drive(this.ride(load), dir * this.lean)),
      view: view || 1,
      dir,
      light,
      eyes: load ? 'careful' : eyes === 'happy' || eyes === 'shut' ? eyes : 'open',
      lean: load ? 0 : ready ? (view === 2 && !landing ? -1 : 0) : this.lean,
      trail: clamp(-dir * this.tip.at, -2, 3),
      lift,
      squash: squash ? 1 : 0,
      spin: (Math.floor(Math.round(this.x) / 4) * dir) % 12,
    };
  }

  /** Where the tread is. It stays put on the table while the wheels roll over it, and in the air they just spin. */
  private tread(w: World, dx?: number) {
    if (this.up(w)) return w.calm ? 0 : 1 + (Math.floor(w.now / 40) % 8);
    if (dx === undefined && !this.speed) return 0;
    return 1 + ((Math.round(this.x) + this.room(w, dx)) % 8);
  }

  /** Just the robot, in the pose it is in. */
  private picture(w: World): Sprite & { pose: Partial<RobotPose> | Partial<TurnPose> } {
    if (this.view) {
      const pose = this.aside(w);
      return { grid: drawTurned(pose), dx: 0, dy: -BOT.h, pose };
    }
    const { dx, up = 0, ...pose } = this.now(w);
    // The antenna comes after the rest, unless it has something to say
    const { wag = this.tip.at, lift = 0, trail = clamp(-this.bob.at, -1, 3 - lift) } = pose;
    const full = { ...pose, wag, trail, roll: this.tread(w, dx) };
    return { grid: drawRobot(full), dx: this.room(w, dx), dy: -BOT.h - up, pose: full };
  }

  /** With what it carries in the middle of its tray, on top. */
  sprite(w: World): Sprite {
    const { grid, dx, dy, pose } = this.picture(w);
    this.drawn = null;
    if (!this.load) return { grid, dx, dy };
    const load = this.load.sprite(w).grid;
    const [sx, y] = onTray(pose, load);
    const x = sx + this.rim;
    const [left, top] = [Math.min(0, x), Math.min(0, y)];
    const out = new Grid(Math.max(grid.w, x + load.w) - left, Math.max(grid.h, y + load.h) - top);
    out.stamp(grid, -left, -top).stamp(load, x - left, y - top);
    this.drawn = { grid: load, x: x - left, y: y - top, pad: [-left, -top] };
    return { grid: out, dx: dx + left, dy: dy + top };
  }

  /** What it carries goes where its picture has it. */
  private carry(w: World) {
    const { load } = this;
    if (!load) return;
    const { dx, dy } = this.sprite(w);
    const shown = load.sprite(w);
    [load.x, load.y] = [Math.round(this.x) + dx + this.drawn!.x - shown.dx, Math.round(this.y) + dy + this.drawn!.y - shown.dy];
  }

  part(x: number, y: number) {
    const d = this.drawn;
    return d && this.load && d.grid.get(x - d.x, y - d.y) ? this.load : null;
  }

  region(x: number, y: number) {
    const [px, py] = this.drawn?.pad ?? [0, 0];
    const side = Math.abs(x - px - BOT.middle);
    y -= py;
    if (y <= 12) return 'light';
    if (y <= 19 && side <= 10) return 'tray';
    if (y >= 37 && y <= 43 && side <= 6) return 'heart';
    if (y >= 38 && side >= 9) return 'wheel';
    return y >= 20 && y <= 33 && side <= 12 ? 'face' : 'body';
  }

  tap(region: string, w: World) {
    if (this.up(w) || this.handing(this.her(w))) return;
    // Pinched with something on its head it only blinks, so that nothing falls off. Pinched through the plant, it asks me again.
    if (this.load) {
      if (region === 'load') this.asked = -Infinity;
      return this.show(w, [[300, SMITTEN]]);
    }
    // On the road it only jumps
    if (this.view || this.coming) return this.show(w, HOP);
    const out = this.flip ? -1 : 1; // away from me
    switch (region) {
      case 'light':
        return this.show(w, [3, -3, 2, -2, 2, -1, 1, 0].map((wag, i) => [100, { light: LIGHTS[i], wag, trail: wag ? -1 : 0, eyes: 'happy' }] as const));
      case 'face':
        this.hearts = !this.hearts;
        return this.show(w, [[1000, { eyes: this.hearts ? 'heart' : 'star', blush: true }], [250, SMITTEN]]);
      case 'wheel':
        // Rocks back, dashes off and rolls home
        return this.show(w, [
          ...[[60, 0], [130, -1]].map(([ms, dx]) => [ms, { dx: dx * out, lean: -out, look: out, squash: 1 }] as const),
          ...[[30, 1, -1], [30, 3, -1], [40, 5, 0], [50, 6, 1], [180, 7, 1]].map(([ms, dx, lean]) => [ms, { dx: dx * out, lean: lean * out, look: out }] as const),
          ...[[80, 7, 0], [70, 6, 1], [50, 5, 1], [50, 3, 0], [60, 1, -1], [120, 0, -1]].map(([ms, dx, lean]) => [ms, { dx: dx * out, lean: lean * out }] as const),
        ]);
      case 'tray':
        return this.show(w, POP);
      case 'heart':
        return this.show(w, SHY);
      default:
        return this.show(w, HOP);
    }
  }

  /** I am done with what I was doing: what it carries it brings me soon. */
  freed(w: World) {
    if (this.load) [this.asked, this.waits] = [Math.min(this.asked, w.now + SOON - ASK), 0];
  }

  /** Its button: with something on its tray, it brings it to me now if I can take it. */
  play(w: World) {
    if (this.load) this.asked = -Infinity;
    else this.tap('', w);
  }

  /** Tea! On its tray, gladly. In its circuits, no thank you. */
  drink(w: World) {
    if (this.up(w) || this.handing(this.her(w))) return;
    // Not with something on its head, though
    if (this.load) return this.show(w, [[700, { eyes: 'worried', light: 'r' }]]);
    const out = this.flip ? -1 : 1;
    w.say(this, 'bang', 900);
    this.show(w, [
      [90, { eyes: 'startled', light: 'r', lift: 1 }],
      [360, { eyes: 'startled', light: 'r' }],
      ...[1, 3, 4].map((dx) => [50, { eyes: 'worried', light: 'r', dx: dx * out, lean: -out }] as const),
      ...[-2, 2, -2, 2, 0].map((look) => [120, { eyes: 'worried', light: 'o', dx: 4 * out, look, wag: -look }] as const),
      ...[3, 1, 0].map((dx) => [90, { dx: dx * out }] as const),
    ]);
  }

  /** A plant or a full cup, unless it is giving me something already, or is on its way. */
  wants(w: World, what: Thing) {
    const her = this.her(w);
    return (isPlant(what) || what.kind === 'cup') && !!her && !this.load && !this.handing(her) && !this.up(w) && !this.view && !this.coming;
  }

  /** Something comes down onto its tray: up it pops at once, as far as it rides, with the antenna out of the way, so it lands on the tray and never in its head. */
  catching(w: World, what: Thing) {
    if (w.calm || this.up(w)) return;
    this.show(w, [[40, { tray: 4, aside: 2, gaze: 1, light: 'y' }], [1000, { ...riding(this.ride(what)), gaze: 2 }]]);
  }

  /** Where something would be once it is on its tray, from where the robot stands now. */
  seat(w: World, what: Thing) {
    const shown = what.sprite(w);
    const [x, y] = onTray(riding(this.ride(what)), shown.grid);
    return [Math.round(this.x) + x - shown.dx, Math.round(this.y) - BOT.h + y - shown.dy] as const;
  }

  /** A plant or a cup anywhere above its tray. A cup that is over me as well is mine. */
  over(w: World, what: Thing): boolean {
    const middle = what.x + what.w / 2;
    const above = what.y <= this.y - BOT.h + TRAY && middle >= this.x + this.body[0] && middle <= this.x + this.body[1];
    if (!(isPlant(what) || what.kind === 'cup') || this.up(w) || !above) return false;
    return what.kind !== 'cup' || !this.her(w)?.over(w, what);
  }

  /** You hold something over it that it would take: up goes its tray. When that is gone, down it goes again. */
  eyed(w: World, what: Thing | null) {
    const open = !!what && this.wants(w, what) && !!what.welcome?.(w, this);
    if (open === this.open) return;
    this.open = open;
    if (!w.calm) this.show(w, open ? OPEN : DOWN);
  }

  /** Now it is on its tray. It sinks under it and comes back up, and soon brings it to me. */
  take(w: World, what: Thing, home: readonly [number, number]) {
    w.lend(what, this, home);
    [this.load, this.home, this.asked, this.open] = [what, home, -Infinity, false];
    this.carry(w);
    if (!w.calm) this.show(w, settle(this.ride(what)));
  }

  /** You took it off its tray, or it had to let go of it. So light: the tray clicks back, and a happy jump. Lifted, it slides off away from me. */
  lost(w: World, what: Thing) {
    if (what !== this.load) return;
    this.load = null;
    this.rim = 0;
    const her = this.her(w);
    if (this.giving) her?.lost(w, what);
    this.giving = false;
    if (!this.up(w) && !w.calm) this.show(w, [...CLOSE, ...HOP]);
    if (this.held && her) return this.side(her) > 0 ? this.x + this.body[1] + GAP : this.x + this.body[0] - GAP - what.w;
  }

  /** I wave at you, with the plant it threw me on the table: it jumps for joy. */
  waved(w: World, what: Thing) {
    if (what !== this.gave) return;
    this.gave = null;
    if (!this.up(w)) this.show(w, HOP);
  }

  /** The table is about to change size: what is on its tray goes on the table, and it stops whatever it does with it. */
  resized(w: World) {
    const { load } = this;
    this.load = this.gave = null;
    this.quit(w);
    if (load) w.drop(load);
  }

  /** It stops handing anything over, right now. */
  private quit(w: World) {
    [this.giving, this.open, this.rim] = [false, false, 0];
    w.script(this, []);
    this.look = null;
  }

  /** With something on its tray beside me, it brings it over when I can take it, waits a little while I'm busy, and asks again later. */
  private serve(w: World) {
    const { load } = this;
    const her = this.her(w);
    if (!load || !her) return;
    if (w.calm) {
      // No ride and no throw: I take it from there right away, or it stays there until you take it off or pinch it
      if (this.giving) this.quit(w);
      if (this.asked > -Infinity || this.up(w)) return;
      this.asked = w.now;
      if (her.wants(w, load)) this.give(w, her, load);
      return;
    }
    if (this.giving || this.look || this.up(w) || this.coming || this.view || this.speed || this.slide || this.far(w) > NEAR) return;
    const beside = Math.abs(this.middle - her.middle) === BESIDE;
    // As soon as I can take it, it brings it, without waiting to ask again
    if (w.now - this.asked < (beside && her.wants(w, load) ? SOON : ASK)) return;
    if (beside && !her.spare(w)) {
      // Only busy: it waits a while
      this.waits ||= w.now;
      if (w.now - this.waits < BUSY) return;
    } else if (beside && her.wants(w, load)) return this.deliver(w, her, load);
    this.waits = 0;
    this.asked = w.now;
    this.show(w, this.hat(her));
  }

  /** It can't bring it to me now: it looks at me, then at you, and keeps it on its head. */
  private hat(her: Faith): Reel<RobotPose> {
    return [[500, { look: 2 * Math.sign(her.middle - this.middle) }], [700, { eyes: 'happy' }]];
  }

  /**
   * It hands it to me: it looks at me while I look over and get ready. A plant it throws: it looks up at it, ducks, and the tray springs up.
   * A cup it holds out on its tray, slid out to me, and the cup slides to the rim for my hand. Each time something new happens, it checks
   * that I can still take it.
   */
  private deliver(w: World, her: Faith, load: Thing) {
    this.giving = true;
    [this.asked, this.waits] = [w.now, 0];
    const to = Math.sign(her.middle - this.middle) as Dir;
    const ok = (then?: () => void) => () => (her.expects(load) && her.wants(w, load) ? then?.() : this.cancel(w, her, load));
    const eyes = { look: 2 * to, blush: true };
    const start = (ms: number): Reel<RobotPose> => [[150, eyes], [ms, eyes, () => (her.wants(w, load) ? her.expect(w, load) : this.cancel(w, her, load))]];
    if (isPlant(load)) {
      const [look, duck, spring, ...after] = toss(this.ride(load));
      return this.show(w, [
        ...start(300),
        look,
        [...duck, ok()],
        spring,
        ...after.map(([ms, pose], i) => [ms, { ...pose, look: 2 * to }, i ? undefined : ok(() => this.launch(w, her, load))] as const),
      ]);
    }
    // The tray slides out to me like a drawer, a pixel further when it is on my right, and the cup slides on to the rim, right by my hand.
    // It holds still while my hand goes up, the weight is off as I take the cup, and it watches me drink.
    const [o1, o2, [, held]] = offer(this.ride(load), to, to < 0 ? 8 : 7);
    this.show(w, [
      ...start(250),
      o1,
      o2,
      ...Array.from({ length: SLIDE }, (_, i) => [80 / SLIDE, held, () => (this.rim = (i + 1) * to)] as const),
      [220, held],
      [1020, { ...held, tray: 2, load: false }, ok(() => this.give(w, her, load))],
      ...CLOSE,
      ...HOP,
    ]);
  }

  /** I can't take it after all: the tray eases back up under it, and it keeps it for now. */
  private cancel(w: World, her: Faith, load: Thing) {
    this.giving = false;
    this.rim = 0;
    this.asked = w.now;
    her.lost(w, load);
    this.show(w, [[90, { squash: 1, tray: this.ride(load) - 1 }], ...this.hat(her)]);
  }

  /** From its tray into my hands. */
  private give(w: World, her: Faith, load: Thing) {
    w.back(load);
    this.load = null;
    this.gave = load;
    this.giving = false;
    this.rim = 0;
    her.take(w, load, this.home);
    if (w.calm) this.show(w, [[1200, SMITTEN]]);
  }

  /** Up it goes, off the tray, over and down onto my hand. If I can't catch it, it lands where it can, and the robot is sorry. */
  private launch(w: World, her: Faith, plant: Plant) {
    this.carry(w);
    const { home } = this;
    w.back(plant);
    this.load = null;
    this.gave = plant;
    w.toss(plant, her.hand(plant), Math.max(plant.y - RISE, -plant.sprite(w).dy), home, () => {
      this.giving = false;
      if (her.expects(plant) && her.wants(w, plant)) return her.take(w, plant, home);
      her.lost(w, plant);
      w.place(plant, home);
      this.gave = null;
      if (!this.up(w)) this.show(w, [[400, { eyes: 'worried', tray: 6, aside: 3 }], ...CLOSE]);
    }, { stay: LANDS });
  }

  /** I have put the plant it threw me down, or lost it: its tray clicks back. */
  private shut(w: World) {
    const high = this.proud(w, this.her(w));
    if (this.high && !high && !this.up(w) && !this.look) this.show(w, CLOSE);
    this.high = high;
  }

  lifted(w: World) {
    super.lifted(w);
    this.coming = false;
    this.speed = 0;
    this.view = 0;
    this.gave = null;
    this.quit(w);
  }

  landed(w: World) {
    this.x = Math.round(this.x);
    // Thrown, it comes down on its wheels and rolls on
    let roll = 0;
    if (Math.abs(this.slide) < 40) this.slide = 0;
    else {
      roll = (1000 * Math.abs(this.slide)) / this.brake + STAND + HALF;
      this.way = this.slide < 0 ? -1 : 1;
      this.view = 1;
      this.next = w.now + HALF;
    }
    const her = this.her(w);
    const thump: Reel<RobotPose> = [[130, { eyes: 'shut', squash: 2 }], [50, { eyes: 'shut', lift: 1 }], [90, { squash: 1 }]];
    if (!her || this.far(w) <= NEAR) return this.show(w, thump);
    // Where is she? There!
    const there = { look: -this.side(her), eyes: 'happy', light: 'y' } as const;
    this.show(w, [
      ...thump,
      [Math.max(0, roll - 270), {}],
      [320, { look: -2 }],
      [320, { look: 2 }],
      ...leap(there),
      [150, there],
    ], () => this.go(w));
  }

  step(dt: number, w: World) {
    this.drive(dt, w);
    this.point(w);
    this.serve(w);
    this.shut(w);
    this.carry(w);
    const { dx, up = 0, lift = 0, squash = 0 }: Look<RobotPose> = this.view ? this.aside(w) : this.now(w);
    const [x, y] = this.moved(this.x + this.room(w, dx), this.y + squash - lift - up);
    this.tip.follow(x, dt);
    this.bob.follow(y, dt);
  }

  /** Its antenna leans away from me, or back when it drives. When that changes it swings over to the other side. */
  private point(w: World) {
    const her = this.her(w);
    const off = her ? this.middle - her.middle : 0;
    const flip = this.view ? this.way > 0 : Math.abs(off) > 6 ? off < 0 : this.flip;
    if (flip !== this.flip) this.tip.push(flip ? 3 : -3);
    this.flip = flip;
  }

  /** Turn to the side or back to the front, a bit at a time. True when that is done. */
  private turn(to: 0 | 2, w: World) {
    if (w.now < this.next) return false;
    if (this.view === to) return true;
    this.view = this.view === 1 ? to : 1;
    this.next = w.now + (this.view === 1 ? HALF : this.view && this.coming ? LAND + LEAN : 0);
    return false;
  }

  private drive(dt: number, w: World) {
    const { slide } = this;
    this.skid(dt, w);
    const her = this.her(w);
    // In the air, or on my way
    const gone = !!her && (her.up(w) || her.out);
    if (!her || this.look || this.coming || this.view || this.up(w) || gone || this.far(w) > NEAR) this.free = w.now;
    if (!her) return;
    if (this.up(w)) return;
    if (this.slide) {
      this.lean = 1;
      this.turn(2, w);
      return;
    }
    if (slide) this.stop(w);

    // While I am gone it only needs to know where to stop if it is on its way
    const spot = this.coming || !gone ? this.spot(her, w) : null;
    const left = (spot ?? this.x) - this.x;
    if (this.coming && (gone || spot === null || ((this.view || this.speed) && left * this.way < 0))) {
      // I am gone again, or something landed on its place or in its way. It brakes and thinks again.
      if (this.view === 2) this.slide = this.way * this.speed;
      this.stop(w);
      if (this.slide) return;
    }
    if (!this.coming) {
      // Let me get there first
      if (gone && !this.view) this.next = w.now + STAND;
      if (!this.turn(0, w) || this.look || her.look || w.holding) return;
      if (!left || Math.abs(left) > NEAR) return;
      this.go(w);
    }
    if (!this.view && !this.speed) {
      if (this.look) this.next = w.now + SQUAT;
      this.trip = Math.abs(left);
      this.turns = this.trip > SHUFFLE;
      this.way = left > 0 ? 1 : -1;
    }
    if (!this.turn(this.turns ? 2 : 0, w)) return;

    // Faster on long trips, carefully with something on its tray, and gently into place
    const before = this.speed;
    const most = this.load ? CAREFUL : clamp(this.trip / 4, SLOW, FAST);
    this.speed = Math.min(most, before + 160 * dt, 8 + Math.sqrt(300 * Math.abs(left)));
    this.lean = Math.sign(before - this.speed) as -1 | 0 | 1;
    const by = Math.min(Math.abs(left), this.speed * dt);
    this.x += this.way * by;
    if (by < Math.abs(left)) return;
    this.x = spot!;
    this.stop(w);
    if (!this.turns) return;
    // Back to the front, and a happy jump if it was away. Not with something on its tray.
    const back: Reel<RobotPose> = [[STAND + HALF, { eyes: 'happy' }]];
    this.show(w, this.trip > NEAR ? [...back, [0, {}, () => her.met(w)], ...(this.load ? [] : HOP)] : back);
  }

  private stop(w: World) {
    this.coming = false;
    this.speed = 0;
    this.lean = 0;
    this.next = w.now + STAND;
    if (!this.slide) this.x = Math.round(this.x);
  }
}

export const faith = (x: number) => new Faith(x);
/** x is the left edge of its picture, the way it is drawn next to me. */
export const bot = (x: number): Thing => new Robot(x);
