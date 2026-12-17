// A claw machine with an SO-101 inside. You steer the hand and work the gripper.
// Everything in the bin is a solid body in a physics engine, the fingers included: they shove
// toys aside as they dig, and stop when something will not give.
// Distances are millimetres, z up, with the arm's base at zero.
import { MotorJoint, Polygon, RevoluteJoint, RopeJoint, Settings, Vec2, World, type Body } from 'planck';
import { Grid } from '../pixel/grid.ts';
import { backdrop, front, KEYS, walls, type Key } from './cabinet.ts';
import { PRIZES } from './prizes.ts';
import { drawArm, GRIP, HINGE, JAW_SHUT, joints, REACH, REST, SHOULDER, solve, TIP, wristPose, type Pose } from './so101.ts';
import { drawToy, TOYS } from './toys.ts';

export const WIDTH = 370;
export const HEIGHT = 305;
export const VIEW = { x: 58, y: 214, scale: 0.68 };

type Point = [number, number];

// From left to right: a shelf the arm stands on, a low wall, the toys, another wall, the chute.
export const BIN = { left: 196, right: 388, floor: -62 };
export const CHUTE = { left: 392, right: 443 };
export const RIM = 74; // how high the two walls are
/** The floor slopes up to the walls, so toys roll to where the fingers can get around them. */
export const SLOPES: Point[][] = [
  [[196, -62], [196, -36], [240, -62]],
  [[388, -62], [388, -36], [344, -62]],
];
const SIZE = 0.75; // toys in the bin are a little smaller than on the shelf, so there is room to dig

const REACH_X = [206, 400] as const; // past the glass on the left, so it is the glass that stops the hand
const REACH_Z = [-46, 104] as const;
const START = { x: 246, z: 102 }; // where the hand goes when it wakes up
const OPEN = 0.6;
const WIDEST = 1.05;
const DOWN = -Math.PI / 2;
const TILT = 0.42; // how far, in radians
/** The solid parts of the hand: the palm with the fixed finger, measured from the wrist, and the jaw from its hinge. */
const PALM: Point[][] = [
  [[10, -14], [66, -14], [66, 14], [10, 14]],
  [[66, -34], [97, -34], [97, 29], [66, 29]],
  [[97, -34], [106, -34], [158, -14.5], [164, -9], [161, -4], [97, -5]],
];
const JAW: Point[][] = [[[-8, -5], [0, -11], [24, -13], [72, -16], [81, -14], [80, -8], [60, 2], [0, 9]]];
const TOP = 292; // where toys drop from, just out of sight behind the top of the glass
const PATIENCE = 1.5; // seconds a toy waits for the hand to move out from under it
const CATCH = 25; // how far from the middle of a toy you can be and still get it

// The physics engine likes things about a metre across, so one of its metres is 20 mm here.
const M = 1 / 20;
const STEP = 1 / 240;
const GRAVITY = 2600;
const PUSH = 8000; // the most the arm can push or pull
const NUDGE = 2500; // the same while nobody is pressing, so a passing hand does not heave the pile over the glass
const PINCH = 14000;
const FASTEST = 900; // mm a second, for toys that get knocked about
const DIZZY = 11; // the fastest a toy turns, in radians a second
const LIFT = 360; // the fastest the arm lifts. Soft toys do not hop much faster than that either.


// No bounce from small knocks, and toys slower than this count as lying still.
Settings.velocityThreshold = 8;
Settings.linearSleepTolerance = 0.2;
Settings.angularSleepTolerance = 0.12;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const ease = (t: number) => t * t * (3 - 2 * t);

export type Phase = 'parked' | 'waking' | 'live' | 'parking';
/** A burst of stars where a toy vanished, or where it comes back. */
type Poof = { x: number; z: number; t: number; /** Stars only, without the puff. */ stars?: boolean };
type Toy = { kind: number; body: Body; /** On its way down the chute. */ gone: boolean; slow: number; /** Seconds until it drops back in, after landing outside the glass. */ away: number; /** Where it will drop from. */ at: number; /** Seconds in which it is still falling in by itself, so it cannot win itself. */ fresh: number };

/**
 * The arm's pose with the hand at (x, z): straight down if it can, leaning outward if it must.
 * Next to the left glass it tilts the other way, so the back of the fixed finger lies flat against it.
 */
function posture(x: number, z: number) {
  let lean = -TILT * ease(clamp((BIN.left + 52 - x) / 30, 0, 1));
  let pose = solve(x, z, DOWN + lean);
  while (lean < 1.15 && pose.strain > 1) {
    lean += 0.02;
    pose = solve(x, z, DOWN + lean);
  }
  return pose;
}

/**
 * Out of the parked pose and back: straight up, over the glass, then to work.
 * Each stop is where the wrist is, and the hand's angle. Every joint stays inside its real limits.
 */
const ready = posture(START.x, START.z);
const PATH: [number, number, number][] = [
  [...joints(REST).wrist, REST.hand],
  [85, 186, -0.99],
  [90, 232, -0.94],
  [128, 244, -0.95],
  [...joints({ ...ready, jaw: 0 }).wrist, ready.hand],
];
function unfold(t: number): Pose {
  if (t <= 0) return { ...REST };
  const at = clamp(t, 0, 1) * (PATH.length - 1);
  const i = Math.min(PATH.length - 2, Math.floor(at));
  const k = at - i;
  const p = (j: number) => PATH[clamp(j, 0, PATH.length - 1)];
  // A smooth curve through the stops.
  const [x, z, hand] = [0, 1, 2].map((c) => {
    const [a, b, d, e] = [p(i - 1)[c], p(i)[c], p(i + 1)[c], p(i + 2)[c]];
    return 0.5 * (2 * b + (d - a) * k + (2 * a - 5 * b + 4 * d - e) * k * k + (3 * b - a - 3 * d + e) * k * k * k);
  });
  return { ...wristPose([x, z], hand), jaw: JAW_SHUT + (OPEN - JAW_SHUT) * ease(clamp(t * 4 - 3, 0, 1)) };
}

const turn = ([x, y]: Point, a: number): Point => [
  x * Math.cos(a) - y * Math.sin(a),
  x * Math.sin(a) + y * Math.cos(a),
];

export class Claw {
  phase: Phase = 'parked';
  pose: Pose = { ...REST };
  toys: Toy[] = [];
  won = 0;
  message = '';
  /** The last toy that came out of the door, and the ones the page has not heard about yet. */
  prize: number | null = null;
  news: number[] = [];
  /** The last toy the hand held. */
  last: number | null = null;
  pressed = new Set<Key>();

  readonly world = new World({ gravity: new Vec2(0, -GRAVITY * M), allowSleep: true });
  private readonly ground = this.world.createBody();

  /** Where the player wants the hand, and where it is being sent right now. */
  private target = { ...START };
  private cart = { ...START };
  private want = false;
  private shut = false;
  /** The toy the player pressed on: get that one first, then follow the pointer. */
  private aim: { toy: Toy; for: number } | null = null;
  /** The player has let go already. Open the hand as soon as it gets there. */
  private drop = 0;
  private readonly palm: Body;
  private readonly jaw: Body;
  private readonly drive: MotorJoint;
  private readonly hinge: RevoluteJoint;
  /** The toy the fingers are closing on, then holding. at is where it sits in the hand. */
  private mark: { toy: Toy; at: Point; jaw: number; for: number } | null = null;
  private joint: MotorJoint | null = null;
  private stuck = 0;
  /** How long the toy has been held outside the fingers, and how often it was picked up again for that. */
  private askew = 0;
  private again = 0;
  /** Seconds left of putting the toys back. */
  private restock = 0;
  /** The ones still to drop, and how long until the next. */
  private queue: number[] = [];
  private next = 0;
  private poofs: Poof[] = [];

  private clock = 0;
  private spare = 0;
  private calm = 0;
  private party = 0;
  /** How far the arm has unfolded: 0 is parked, 1 is at work. */
  private out = 0;
  private readonly kinds: number[];
  private readonly back = backdrop(WIDTH, HEIGHT);
  private readonly walls = walls();
  private readonly face = front(WIDTH, HEIGHT);

  /** kinds: which prizes may appear, and won: which of them are already out, as positions in PRIZES. */
  constructor(kinds = PRIZES.map((_, i) => i), won: number[] = []) {
    const solid = (points: Point[], friction = 0.4) =>
      this.ground.createFixture({ shape: new Polygon(points.map(([x, z]) => new Vec2(x * M, z * M))), friction });
    const box = (x0: number, z0: number, x1: number, z1: number) => solid([[x0, z0], [x1, z0], [x1, z1], [x0, z1]]);
    box(-90, -140, BIN.left - 4, -2); // the shelf
    box(-34, -2, 92, 128); // the arm's base
    box(-120, -140, -70, 900); // the sides of the cabinet
    box(CHUTE.right, -260, CHUTE.right + 60, 900);
    box(BIN.left - 20, -140, CHUTE.left, BIN.floor);
    for (const slope of SLOPES) solid(slope, 0.1);
    // The two walls have sloping tops, so nothing balances on them.
    solid([[BIN.left - 4, -62], [BIN.left, -62], [BIN.left, RIM - 6], [BIN.left - 4, RIM]], 0);
    solid([[BIN.right, -260], [CHUTE.left, -260], [CHUTE.left, RIM - 6], [BIN.right, RIM]], 0);

    // The hand: the palm with the fixed finger, and the jaw that swings. Slippery, so they slide between toys.
    const start = { ...posture(START.x, START.z), jaw: OPEN };
    const at = joints(start);
    const limb = (p: Point, angle: number, parts: Point[][]) => {
      const body = this.world.createBody({
        type: 'dynamic',
        position: new Vec2(p[0] * M, p[1] * M),
        angle,
        gravityScale: 0,
        bullet: true,
        active: false,
      });
      for (const part of parts)
        body.createFixture({
          shape: new Polygon(part.map(([u, v]) => new Vec2(u * M, v * M))),
          density: 0.5,
          friction: 0.02,
        });
      return body;
    };
    this.palm = limb(at.wrist, start.hand, PALM);
    this.jaw = limb(at.hinge, start.hand, JAW);
    this.drive = this.world.createJoint(
      new MotorJoint({ maxForce: PUSH, maxTorque: PUSH * 7, correctionFactor: 0.3, collideConnected: true }, this.ground, this.palm),
    )!;
    // The arm is only so long.
    this.world.createJoint(
      new RopeJoint({
        bodyA: this.ground,
        bodyB: this.palm,
        localAnchorA: new Vec2(SHOULDER[0] * M, SHOULDER[1] * M),
        localAnchorB: new Vec2(0, 0),
        maxLength: REACH * 0.995 * M,
        collideConnected: true,
      }),
    );
    this.hinge = this.world.createJoint(
      new RevoluteJoint(
        { enableLimit: true, lowerAngle: JAW_SHUT, upperAngle: WIDEST, enableMotor: true, maxMotorTorque: PINCH },
        this.palm,
        this.jaw,
        this.jaw.getPosition(),
      ),
    )!;

    // Everything starts in the bin. Mix the years up and let the pile settle.
    this.kinds = kinds.map((_, i) => kinds[(i * 5 + 7) % kinds.length]);
    if (new Set(this.kinds).size < kinds.length) this.kinds = [...kinds];
    this.prize = won.at(-1) ?? null;
    const left = this.kinds.filter((kind) => !won.includes(kind));
    left.forEach((kind, i) => this.add(kind, 238 + (i % 4) * 37 + (Math.floor(i / 4) % 2) * 9, -36 + Math.floor(i / 4) * 42 + (i % 4) * 3));
    for (let i = 0; i < 400; i++) this.world.step(1 / 120, 8, 4);
  }

  /** Nothing left to win. */
  get empty() {
    return this.toys.length === 0 && this.restock === 0;
  }

  /** Once everything is won: the arm folds away, and the toys drop back in. */
  refill() {
    if (!this.empty) return;
    this.restock = 1;
    this.queue = this.kinds.map((kind) => ({ kind, at: Math.random() })).sort((a, b) => a.at - b.at).map(({ kind }) => kind);
    this.want = false;
    this.prize = null;
    this.message = '';
    this.calm = 0;
  }

  private refilling() {
    if (this.queue.length === 0) {
      // Give them a moment to land before the arm may come back.
      this.restock = Math.max(0, this.restock - STEP);
      return;
    }
    if (this.phase === 'live') this.park();
    if (this.phase !== 'parked') return;
    this.next -= STEP;
    if (this.next > 0) return;
    const kind = this.queue[0];
    const at = this.spot(kind);
    if (!this.clear(kind, at)) return;
    this.queue.shift();
    this.next = 0.08 + Math.random() * 0.17;
    this.tumble(this.add(kind, at, TOP));
  }

  private add(kind: number, x: number, z: number) {
    const body = this.world.createBody({
      type: 'dynamic',
      position: new Vec2(x * M, z * M),
      angle: (((kind * 37) % 11) - 5) * 0.05,
      angularDamping: 1.5,
      linearDamping: 0.1,
      bullet: true,
    });
    for (const points of TOYS[PRIZES[kind].toy].solid)
      body.createFixture({
        shape: new Polygon(points.map(([u, v]) => new Vec2(((u * SIZE) / VIEW.scale) * M, ((-v * SIZE) / VIEW.scale) * M))),
        density: 1,
        friction: 0.12,
        restitution: 0.05,
      });
    const toy: Toy = { kind, body, gone: false, slow: 0, away: 0, at: x, fresh: 0 };
    this.toys.push(toy);
    this.calm = 0;
    return toy;
  }

  /** Anything still moving? The page stops drawing when this is false. */
  get busy() {
    return this.restock > 0 || this.drop > 0 || this.aim !== null || this.phase === 'waking' || this.phase === 'parking' || this.calm < 0.4 || this.party > 0 || this.poofs.length > 0 || this.toys.some((t) => t.away > 0) || this.holding;
  }

  get holding() {
    return this.joint !== null;
  }

  get closed() {
    return this.want;
  }

  /** Where the fingertips are, as a point of the picture. */
  get tip(): Point {
    const [x, z] = joints(this.pose).grip;
    return [VIEW.x + x * VIEW.scale, VIEW.y - z * VIEW.scale];
  }

  private where({ body }: Toy): Point {
    const p = body.getPosition();
    return [p.x / M, p.y / M];
  }

  /** The toy under a point of the picture, if any. */
  private nearest(x: number, y: number, slack: number) {
    let best: Toy | null = null;
    let near = 14 + slack;
    for (const toy of this.toys) {
      if (toy.gone || toy.away > 0) continue;
      const [tx, tz] = this.where(toy);
      const d = Math.hypot(VIEW.x + tx * VIEW.scale - x, VIEW.y - tz * VIEW.scale - y);
      if (d < near) {
        near = d;
        best = toy;
      }
    }
    return best;
  }

  /** The same, as a point of the picture. */
  toyAt(x: number, y: number, slack = 2): Point | null {
    const toy = this.nearest(x, y, slack);
    if (!toy) return null;
    const [tx, tz] = this.where(toy);
    return [VIEW.x + tx * VIEW.scale, VIEW.y - tz * VIEW.scale];
  }

  /** Send the hand to a point of the picture. */
  point(x: number, y: number) {
    if (this.restock > 0) return;
    this.wake();
    this.target = {
      x: clamp((x - VIEW.x) / VIEW.scale, ...REACH_X),
      z: clamp((VIEW.y - y) / VIEW.scale, ...REACH_Z),
    };
    this.calm = 0;
  }

  nudge(dx: number, dy: number) {
    this.point(VIEW.x + this.target.x * VIEW.scale + dx, VIEW.y - this.target.z * VIEW.scale + dy);
  }

  /** Close the gripper, or open it. It waits until the hand has arrived. */
  grip(on: boolean) {
    if (this.restock > 0) return;
    this.wake();
    this.want = on;
    this.aim = null;
    this.drop = 0;
    this.calm = 0;
    if (on) return;
    if (this.holding) this.message = this.where(this.mark!.toy)[0] < BIN.right ? 'Dropped it!' : '';
    this.letGo();
  }

  /** Pressed on a point of the picture: fetch the toy there, or just close the hand. */
  press(x: number, y: number, slack = 2) {
    if (this.restock > 0) return;
    const toy = this.holding ? null : this.nearest(x, y, slack);
    this.drop = 0;
    this.again = 0;
    if (!this.want) {
      this.grip(true);
      if (toy) this.aim = { toy, for: 0 };
    }
    this.calm = 0;
  }

  /** Let go at the point the hand was last sent to. stay keeps hold of the toy, for a click without a drag. */
  release(stay = false) {
    if (!this.want || (stay && (this.aim || this.mark))) return;
    if (this.aim || this.mark) this.drop = 2;
    else this.grip(false);
    this.calm = 0;
  }

  wake() {
    if (this.restock > 0 || (this.phase !== 'parked' && this.phase !== 'parking')) return;
    // Called back while it was still up there: carry on from where it is.
    this.phase = this.palm.isActive() ? 'live' : 'waking';
  }

  /** Let the hand touch things, or take it out of the physics while the arm folds up. */
  private solid(on: boolean) {
    if (on) {
      const { wrist, hinge } = joints(this.pose);
      this.palm.setTransform(new Vec2(wrist[0] * M, wrist[1] * M), this.pose.hand);
      this.jaw.setTransform(new Vec2(hinge[0] * M, hinge[1] * M), this.pose.hand + this.pose.jaw);
      for (const body of [this.palm, this.jaw]) {
        body.setLinearVelocity(new Vec2(0, 0));
        body.setAngularVelocity(0);
      }
      this.cart = { ...START };
    }
    for (const body of [this.palm, this.jaw]) body.setActive(on);
  }

  /** Fold up, if nobody is holding anything. */
  park() {
    // Not on top of a toy that ended up on the shelf.
    const shelf = this.toys.some((t) => t.away <= 0 && this.where(t)[0] < BIN.left);
    if (this.phase !== 'live' || this.want || shelf) return;
    this.target = { ...START };
    this.phase = 'parking';
  }

  step(dt: number) {
    this.spare = Math.min(this.spare + dt, 0.06);
    while (this.spare >= STEP) {
      this.spare -= STEP;
      this.tick();
    }
    this.party = Math.max(0, this.party - dt);
  }

  private tick() {
    this.clock += STEP;
    if (this.restock > 0) this.refilling();
    if (this.phase === 'waking') {
      this.out = Math.min(1, this.out + STEP / 1.5);
      this.pose = unfold(ease(this.out));
      if (this.out === 1) {
        this.phase = 'live';
        this.solid(true);
      }
    } else if (this.phase === 'live') this.steer();
    else if (this.phase === 'parking' && this.palm.isActive()) {
      // Back out of the toys first, then fold up.
      this.steer();
      const { grip } = joints(this.pose);
      if (Math.hypot(grip[0] - START.x, grip[1] - START.z) < 1.5) this.solid(false);
    } else if (this.phase === 'parking') {
      this.out = Math.max(0, this.out - STEP / 1.9);
      this.pose = unfold(ease(this.out));
      if (this.out === 0) this.phase = 'parked';
    }

    this.world.step(STEP, 20, 12);
    for (const toy of this.toys) {
      const v = toy.body.getLinearVelocity();
      const speed = v.length() / M;
      if (speed > FASTEST) v.mul(FASTEST / speed);
      const aside = toy.fresh > 0 ? clamp(v.x, -120 * M, 120 * M) : v.x;
      toy.body.setLinearVelocity(new Vec2(aside, Math.min(v.y, (LIFT + 20) * M)));
      toy.body.setAngularVelocity(clamp(toy.body.getAngularVelocity(), -DIZZY, DIZZY));
    }
    if (this.palm.isActive()) {
      // The arm goes wherever the hand really got to.
      const p = this.palm.getPosition();
      const hand = this.palm.getAngle();
      this.pose = { ...wristPose([p.x / M, p.y / M], hand), jaw: this.jaw.getAngle() - hand };
    }
    this.collect();
    for (const poof of this.poofs) poof.t += STEP / 0.6;
    this.poofs = this.poofs.filter((poof) => poof.t < 1);

    const there = this.phase !== 'live' || Math.hypot(this.cart.x - this.target.x, this.cart.z - this.target.z) < 1 || this.stuck > 0.5;
    const still = this.toys.every(({ body }) => !body.isAwake() || body.getLinearVelocity().length() < 0.2);
    const hand = !this.palm.isActive() || (this.palm.getLinearVelocity().length() < 0.2 && Math.abs(this.jaw.getAngularVelocity()) < 0.1);
    this.calm = there && still && hand ? this.calm + STEP : 0;
  }

  private steer() {
    const { grip } = joints(this.pose);
    if (this.aim && (this.mark || this.aim.toy.gone || this.aim.toy.away > 0)) this.aim = null;
    let { x, z } = this.target;
    if (this.aim) {
      this.aim.for += STEP;
      [x, z] = this.where(this.aim.toy);
    }
    const goal: Point = [x, z];
    const away = Math.hypot(x - grip[0], z - grip[1]);
    if (this.want && !this.shut && Math.abs(x - grip[0]) > 30) {
      // Called to a toy from far away: over the top, then down.
      z = Math.max(z, 80);
      if (grip[1] < 60) x = grip[0];
    }
    [x, z] = this.over(x, z, grip, goal);
    const slow = this.palm.getLinearVelocity().length() / M < 25;
    this.stuck = slow ? this.stuck + STEP : 0;
    if (this.want && !this.shut && (away < 8 || (this.stuck > 0.12 && away < 45) || (this.aim && this.aim.for > 3.5))) this.close();
    if (this.drop > 0) {
      // Already let go: open up on arrival, or after a while if something is in the way.
      const tx = this.holding ? this.where(this.mark!.toy)[0] : 0;
      const across = goal[0] > BIN.right && goal[0] - grip[0] < 4 && this.stuck > 0.1;
      const there = away < 9 || (this.stuck > 0.25 && away < 40) || tx > CHUTE.left + 12 || across;
      if (this.holding) this.drop = Math.max(0, this.drop - STEP);
      if (this.drop === 0 || (this.holding && there) || (!this.aim && !this.mark)) this.grip(false);
    }
    if (!this.want) this.shut = false;

    let speed = this.holding ? 430 : 560;
    if (this.mark && !this.holding) {
      // Line the hand up with the toy, so the toy does not have to move.
      [x, z] = this.align(grip);
      speed = 380;
    }
    const dx = x - this.cart.x;
    const dz = z - this.cart.z;
    const far = Math.hypot(dx, dz);
    if (dz > 0) speed = Math.min(speed, (LIFT * far) / dz);
    const go = Math.min(far, clamp(far * 14, 8, speed) * STEP);
    if (far > 0.01) {
      this.cart.x += (dx / far) * go;
      this.cart.z += (dz / far) * go;
    }
    // Pushing against something solid: lean on it, but do not wind up behind it.
    const bx = this.cart.x - grip[0];
    const bz = this.cart.z - grip[1];
    const behind = Math.hypot(bx, bz);
    if (behind > 16) {
      this.cart.x = grip[0] + (bx / behind) * 16;
      this.cart.z = grip[1] + (bz / behind) * 16;
    }
    const pose = posture(this.cart.x, this.cart.z);
    const { wrist } = joints({ ...pose, jaw: 0 });
    this.drive.setLinearOffset(new Vec2(wrist[0] * M, wrist[1] * M));
    this.drive.setAngularOffset(pose.hand);
    this.drive.setMaxForce(this.want ? PUSH : NUDGE);

    // How far to open: wide, but not into a wall.
    let jaw = this.shut ? JAW_SHUT : OPEN;
    if (this.mark) {
      this.mark.for += STEP;
      jaw = this.mark.jaw;
      const near = Math.hypot(x - grip[0], z - grip[1]) < 3 && Math.abs(this.pose.jaw - jaw) < 0.05;
      if (!this.holding && (near || this.mark.for > 0.5)) this.hold();
      else if (this.holding && this.loose() > 7) {
        this.askew = this.loose() > 12 ? this.askew + STEP : 0;
        // Not between the fingers yet: open wider until it has slid in.
        jaw = Math.min(WIDEST, jaw + 0.4);
        // Others are already in there, so it never will. Take those instead.
        const { toy } = this.mark;
        if (this.mark.for > 0.85 && this.toys.some((t) => t !== toy && this.inside(t))) {
          this.letGo();
          this.close(toy);
        } else if (this.askew > 0.4) {
          // Only stuck to one fingertip. Let it fall and go and get it properly.
          this.letGo();
          this.message = 'Oops, it slipped!';
          if (this.again++ < 2) {
            this.shut = false;
            this.aim = { toy, for: 0 };
          } else this.grip(false);
        }
      }
    } else if (!this.shut) {
      const inside = goal[0] < BIN.right;
      const tight = ([tx, tz]: Point) =>
        (inside && tx > BIN.right - 4) || (tx > BIN.right - 3 && tx < CHUTE.left + 40 && tz < RIM + 4) || tx > CHUTE.right - 3;
      while (jaw > 0.15 && tight(jawTip(this.pose, jaw))) jaw -= 0.02;
    }
    // Once the hand has stopped, leave the toys alone.
    if (!this.mark && behind > 6 && this.stuck < 0.6) this.part(bx, bz);
    this.hinge.setMotorSpeed(clamp((jaw - this.pose.jaw) * 24, -6, 6));
  }

  /** The way past a wall is over it, in either direction. */
  private over(x: number, z: number, grip: Point, goal: Point): Point {
    const { wrist } = joints(this.pose);
    const finger = turn([160, -10], this.pose.hand);
    const [fx, fz] = [wrist[0] + finger[0], wrist[1] + finger[1]];
    const [jx, jz] = jawTip(this.pose, this.pose.jaw);
    if (goal[1] < RIM + 24) {
      // Going down on the left: keep the fixed finger inside the glass, then let the glass stop it.
      const back = [[158, -14.5], [106, -34]]
        .map(([u, v]) => turn([u, v], this.pose.hand).map((d, i) => wrist[i] + d))
        .filter(([, h]) => h < RIM + 16 || h < fz + 8)
        .map(([bx]) => bx);
      const gap = Math.min(...back) - BIN.left;
      if (gap < -1 && fx < BIN.left && fz < RIM + 4) return [grip[0], RIM + 30];
      if (gap < -1) z = Math.max(z, grip[1]);
      x = Math.max(x, grip[0] - gap + (fz > RIM - 6 ? 3 : -3));
    }
    // Carrying something a long way: up and out of the pile first, then across.
    if (this.holding && Math.abs(goal[0] - grip[0]) > 45 && grip[1] < 66) return [grip[0] + clamp(goal[0] - grip[0], -8, 8), 84];
    if (goal[0] < BIN.right) {
      if (this.holding) {
        // Do not squeeze what it is carrying against the glass.
        const room = BIN.right - 4 - (Math.max(jx, fx) - grip[0]);
        return jz < RIM + 6 && fx < BIN.right ? [Math.min(x, room), z] : fx > BIN.right && fz < RIM + 4 ? [grip[0], RIM + 30] : [x, z];
      }
      // A finger is on the wrong side: lift it out first.
      if ((jx > BIN.right && jz < RIM + 4) || (fx > BIN.right - 2 && fz < RIM + 4)) return [grip[0], RIM + 30];
      if (goal[1] < RIM + 24) {
        // Going down on the right: with the jaw pulled in, everything has to fit inside the glass.
        const gap = BIN.right - Math.max(fx, jawTip(this.pose, 0.15)[0]);
        if (gap < 1) z = Math.max(z, grip[1]);
        x = Math.min(x, grip[0] + gap - (fz > RIM - 6 ? 4 : 1));
      }
      return [x, z];
    }
    // On the way out with a toy: up first, then across.
    if (this.holding && fx < CHUTE.left + 2 && grip[1] < REACH_Z[1] - 6) return [Math.min(Math.max(grip[0], BIN.left + 30), BIN.right - 40), REACH_Z[1]];
    if (this.holding && fx < CHUTE.left + 2) return [x, REACH_Z[1]];
    return [x, z];
  }

  /**
   * Plush gives way. Toys in front of a pushing finger ride up over their neighbours, and one
   * right under a fingertip slips off to the side, so the pile flows around the hand.
   */
  private part(bx: number, bz: number) {
    const { wrist, hinge } = joints(this.pose);
    const tips = [
      turn([158, -10], this.pose.hand).map((v, i) => v + wrist[i]),
      turn([76, -12], this.pose.hand + this.pose.jaw).map((v, i) => v + hinge[i]),
    ];
    const push = Math.hypot(bx, bz);
    const [dx, dz] = [bx / push, bz / push];
    for (const toy of this.toys) {
      if (toy.gone || toy.away > 0) continue;
      const [x, z] = this.where(toy);
      const weight = toy.body.getMass() * GRAVITY * M;
      for (const [tx, tz] of tips) {
        const [rx, rz] = [x - tx, z - tz];
        const near = Math.hypot(rx, rz);
        const ahead = rx * dx + rz * dz;
        if (near > 80 || ahead < -4) continue;
        const side = rx * -dz + rz * dx;
        // Sideways pushes lift what is ahead. Downward pushes move it out of the way.
        const up = z > RIM - 60 ? 0 : Math.abs(dx) * 1.5 * (1 - near / 90);
        const out = near < 30 ? Math.abs(dz) * 2.2 : 0;
        const way = side < 0 ? -1 : 1;
        toy.body.applyForceToCenter(new Vec2(-dz * way * out * weight, (up + dx * way * out) * weight), true);
      }
    }
  }

  /** Pick the toy between the fingers, and work out how far the jaw has to close on it. */
  private close(not: Toy | null = null) {
    this.shut = true;
    let best = CATCH;
    let toy: Toy | null = null;
    let deep = 0;
    for (const t of this.toys) {
      if (t.gone || t === not) continue;
      const p = this.palm.getLocalPoint(t.body.getPosition());
      const [u, v] = [p.x / M, p.y / M];
      // The one that was asked for, then one that is already well inside the hand, then the nearest.
      if (this.aim?.toy === t && Math.hypot(u - GRIP[0], v - GRIP[1]) < CATCH * 1.4) {
        toy = t;
        deep = u;
        break;
      }
      const score = this.inside(t) ? u - 1000 : Math.hypot(u - GRIP[0], v - GRIP[1]);
      if (score < best) {
        best = score;
        toy = t;
        deep = u;
      }
    }
    this.aim = null;
    if (!toy) {
      this.message = 'Just air';
      return;
    }
    this.mark = { toy, ...this.seat(toy, deep), for: 0 };
    this.message = '';
  }

  /** Where a toy sits between the fingers the way it is turned now, and how far the jaw closes on it. */
  private seat(toy: Toy, deep: number): { at: Point; jaw: number } {
    const corners = this.corners(toy, toy.body.getAngle() - this.pose.hand);
    // Resting against the fixed finger, a little above the tips, and clear of the palm.
    const low = Math.max(...corners.map(([u]) => u));
    const high = Math.min(...corners.map(([u]) => u));
    const at: Point = [clamp(deep, 99 - high, Math.min(GRIP[0] + 4, TIP + 6 - low)), 0];
    const side = Math.min(...corners.filter(([u]) => u + at[0] < TIP).map(([, v]) => v));
    at[1] = -3.2 - side;
    let jaw = WIDEST;
    while (jaw > JAW_SHUT && !corners.some(([u, v]) => beyond(jaw, u + at[0], v + at[1]))) jaw -= 0.01;
    return { at, jaw };
  }

  /** Is this toy well inside the open hand? */
  private inside({ body }: Toy) {
    const p = this.palm.getLocalPoint(body.getPosition());
    const [u, v] = [p.x / M, p.y / M];
    return u > 95 && u < 154 && v > -2 && v < 42;
  }

  /** A toy's corners around its middle, turned to the given angle. */
  private corners({ kind }: Pick<Toy, 'kind'>, angle: number): Point[] {
    return TOYS[PRIZES[kind].toy].solid.flatMap((part) =>
      part.map(([u, v]): Point => turn([(u * SIZE) / VIEW.scale, (-v * SIZE) / VIEW.scale], angle)),
    );
  }

  /** Where to send the hand so the marked toy ends up where it belongs between the fingers. */
  private align(grip: Point): Point {
    const { toy, at } = this.mark!;
    const [x, z] = this.where(toy);
    const { hand } = posture(this.cart.x, this.cart.z);
    const off = turn([GRIP[0] - at[0], GRIP[1] - at[1]], hand);
    const to: Point = [x + off[0], z + off[1]];
    // The fixed finger came down on top of it, or on its wrong side: go around.
    const p = this.palm.getLocalPoint(toy.body.getPosition());
    const corners = this.corners(toy, toy.body.getAngle() - this.pose.hand);
    const side = p.y / M + Math.min(...corners.map(([, v]) => v));
    const top = p.x / M + Math.min(...corners.map(([u]) => u));
    if (side < -9 && Math.abs(to[0] - grip[0]) > 3) {
      const tall = Math.max(...this.corners(toy, toy.body.getAngle()).map(([, h]) => h));
      return top < 166 ? [Math.min(to[0], grip[0]), z + tall + 14] : [to[0], z + tall + 12];
    }
    return to;
  }

  /** How far the held toy is from where it belongs in the hand. */
  private loose() {
    const { toy, at } = this.mark!;
    const p = this.palm.getLocalPoint(toy.body.getPosition());
    return Math.hypot(p.x / M - at[0], p.y / M - at[1]);
  }

  private hold() {
    const { toy } = this.mark!;
    // It may have turned since the fingers started closing.
    const { at, jaw } = this.seat(toy, this.mark!.at[0]);
    this.mark = { ...this.mark!, at, jaw };
    this.last = toy.kind;
    this.joint = this.world.createJoint(
      new MotorJoint({ maxForce: PUSH, maxTorque: PUSH * 2, correctionFactor: 0.06, collideConnected: true }, this.palm, toy.body),
    );
    this.joint!.setLinearOffset(new Vec2(at[0] * M, at[1] * M));
    this.joint!.setAngularOffset(toy.body.getAngle() - this.palm.getAngle());
    this.message = 'Got it! Now the chute';
  }

  private letGo() {
    if (this.joint) this.world.destroyJoint(this.joint);
    this.joint = null;
    this.mark = null;
    this.askew = 0;
  }

  /** How far a toy reaches from its middle. */
  private radius(kind: number) {
    return Math.max(...this.corners({ kind }, 0).map(([u, v]) => Math.hypot(u, v)));
  }

  /** Anywhere between the two walls, all spots alike. */
  private spot(kind: number) {
    const r = this.radius(kind) + 2;
    return BIN.left + r + Math.random() * (BIN.right - BIN.left - 2 * r);
  }

  /** Can a toy fall from here? Not into another one, and only onto the hand if it would roll off inside the bin. */
  private clear(kind: number, x: number) {
    const r = this.radius(kind);
    for (const toy of this.toys) {
      if (toy.away > 0) continue;
      const [u, v] = this.where(toy);
      if (Math.hypot(u - x, v - TOP) < r + this.radius(toy.kind) + 3) return false;
    }
    if (this.phase === 'parked') return true;
    const { wrist, hinge } = joints(this.pose);
    const { hand, jaw } = this.pose;
    const across = [
      ...PALM.flat().map((p) => wrist[0] + turn(p, hand)[0]),
      ...JAW.flat().map((p) => hinge[0] + turn(p, hand + jaw)[0]),
    ];
    const [from, to] = [Math.min(...across), Math.max(...across)];
    if (x < from - r - 3 || x > to + r + 3) return true;
    if (!this.palm.isActive()) return false;
    return x < wrist[0] ? from - 2 * r - 4 >= BIN.left : to + 2 * r + 4 <= BIN.right;
  }

  /** Let go of a toy at the top, with a little spin. */
  private tumble(toy: Toy) {
    toy.slow = 0;
    toy.fresh = 3;
    toy.body.setTransform(new Vec2(toy.at * M, TOP * M), (Math.random() - 0.5) * 2);
    toy.body.setLinearVelocity(new Vec2(0, 0));
    toy.body.setAngularVelocity((Math.random() - 0.5) * 6);
    toy.body.setActive(true);
    toy.body.setAwake(true);
  }

  /** A toy that lands outside the glass goes up in sparkles and drops back in from above. */
  private rescue(toy: Toy, x: number, z: number) {
    if (toy.away > 0) {
      toy.away -= STEP;
      if (toy.away > 0) return true;
      toy.slow += STEP;
      if (toy.slow > PATIENCE) toy.at = this.spot(toy.kind);
      if (!this.clear(toy.kind, toy.at)) {
        toy.away = STEP / 2;
        return true;
      }
      this.tumble(toy);
      this.poofs.push({ x: toy.at, z: TOP - 24, t: 0, stars: true });
      return true;
    }
    // Outside the glass on the left, or lying on top of the arm.
    const perched = x > BIN.left - 4;
    if (perched && (z < RIM + 8 || (x > CHUTE.left && z < RIM + 30))) return false;
    toy.slow = toy.body.getLinearVelocity().length() / M < 60 ? toy.slow + STEP : 0;
    if (toy.slow >= (perched ? 0.8 : 0.35)) this.putBack(toy, x, z);
    return true;
  }

  private putBack(toy: Toy, x: number, z: number) {
    this.poofs.push({ x, z, t: 0 });
    toy.body.setActive(false);
    toy.at = this.spot(toy.kind);
    toy.away = 0.55 + this.toys.filter((t) => t.away > 0).length * 0.25;
    toy.slow = 0;
    this.message = 'Oops! Back in you go';
  }

  /** Toys that fall down the chute come out of the door, and stay out. */
  private collect() {
    for (const toy of [...this.toys]) {
      const [x, z] = this.where(toy);
      if (this.mark?.toy === toy) {
        toy.fresh = 0;
        continue;
      }
      if (this.rescue(toy, x, z)) continue;
      if (x < CHUTE.left) {
        // It has landed once it is down among the others.
        toy.fresh = Math.max(0, (z < RIM - 10 ? Math.min(toy.fresh, 0.25) : toy.fresh) - STEP);
        continue;
      }
      if (!toy.gone) {
        // Past the rim, or lying across it: from here it slides down behind the wall.
        const slow = toy.body.getLinearVelocity().length() / M < 40;
        toy.slow = slow && z < RIM + 30 ? toy.slow + STEP : 0;
        if (z > RIM - 12 && toy.slow < 0.25) continue;
        if (toy.fresh > 0) {
          this.putBack(toy, x, z);
          continue;
        }
        toy.gone = true;
        for (let f = toy.body.getFixtureList(); f; f = f.getNext()) f.setSensor(true);
        toy.body.setLinearVelocity(new Vec2(0, Math.min(-4, toy.body.getLinearVelocity().y)));
        toy.body.setAngularVelocity(0);
        toy.body.setAwake(true);
      }
      if (z > BIN.floor - 30) continue;
      this.world.destroyBody(toy.body);
      this.toys = this.toys.filter((t) => t !== toy);
      this.won += 1;
      this.prize = toy.kind;
      this.party = 2.2;
      this.news.push(toy.kind);
      this.message = '';
    }
  }

  draw(g: Grid) {
    g.px.set(this.back.px);
    this.arrow(g);
    const put = (toy: Toy) => {
      const [x, z] = this.where(toy);
      const y = VIEW.y - z * VIEW.scale;
      if (y > -20) drawToy(g, TOYS[PRIZES[toy.kind].toy], VIEW.x + x * VIEW.scale, y, -toy.body.getAngle(), SIZE);
    };
    const mine = this.mark?.toy;
    const seen = this.toys.filter((toy) => toy.away <= 0);
    for (const toy of seen) if (toy.gone) put(toy);
    for (const { at, x, y } of this.walls) g.stamp(at, x, y);
    for (const toy of seen) if (toy !== mine && !toy.gone) put(toy);
    if (mine) put(mine);
    drawArm(g, VIEW, this.pose);
    for (const { x, z, t, stars } of this.poofs) sparkle(g, VIEW.x + x * VIEW.scale, VIEW.y - z * VIEW.scale, t, !stars);
    g.stamp(this.face, 0, 0);
    this.lights(g);
    if (this.prize !== null) {
      const hop = this.party > 1.6 ? Math.sin(((2.2 - this.party) / 0.6) * Math.PI) * 5 : 0;
      drawToy(g, TOYS[PRIZES[this.prize].toy], KEYS.door.x + KEYS.door.w / 2, KEYS.door.y + KEYS.door.h - 17 - hop, 0);
    }
  }

  /** The arrow over the chute blinks while you are holding something. */
  private arrow(g: Grid) {
    const lit = this.holding && Math.floor(this.clock / 0.3) % 2 === 0;
    for (let i = 0; i < 7; i++) g.rect(335 + i, 156 + i, 13 - i * 2, 1, lit ? 'r' : 'y');
    g.rect(339, 148, 5, 8, lit ? 'r' : 'y');
  }

  private lights(g: Grid) {
    const beat = Math.floor((2.2 - this.party) / 0.14);
    for (let i = 0; i < 22; i++) {
      const x = 15 + i * 16;
      const on = this.party > 0 ? (i + beat) % 3 === 0 : i % 2 === 0;
      g.rect(x, 3, 3, 3, on ? 'Y' : 'o').set(x, 3, on ? 'W' : 'y');
    }
    for (const key of ['left', 'up', 'down', 'right', 'grab'] as const) {
      const { x, y, w, h } = KEYS[key];
      const down = this.pressed.has(key) || (key === 'grab' && this.want) ? 2 : 0;
      const [face, light, dark] = key === 'grab' ? ['y', 'Y', 'o'] : ['p', 'W', 'm'];
      g.rect(x + 1, y, w - 2, h, 'k').rect(x, y + 1, w, h - 2, 'k');
      g.rect(x + 1, y + 1, w - 2, h - 2, dark).rect(x + 1, y + 1 + down, w - 2, h - 5, face).rect(x + 1, y + 1 + down, w - 2, 1, light);
      if (down) g.rect(x + 1, y + 1, w - 2, down, 'k');
      if (key === 'grab') continue;
      const cx = x + Math.floor(w / 2);
      const cy = y + 12 + down;
      for (let i = 0; i < 6; i++) {
        const n = i * 2 + 1;
        if (key === 'left') g.rect(cx - 3 + i, cy - i, 1, n, 'k');
        if (key === 'right') g.rect(cx + 2 - i, cy - i, 1, n, 'k');
        if (key === 'up') g.rect(cx - i, cy - 3 + i, n, 1, 'k');
        if (key === 'down') g.rect(cx - i, cy + 2 - i, n, 1, 'k');
      }
    }
  }
}

/** Stars flying out, from a little puff if there is one. t runs from 0 to 1. */
function sparkle(g: Grid, x: number, y: number, t: number, puff: boolean) {
  if (puff && t < 0.3) g.disc(Math.round(x), Math.round(y), 4 + t * 22, 'W').disc(Math.round(x), Math.round(y), 2 + t * 22, t < 0.15 ? 'Y' : 'v');
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 + (i % 2) * 0.3;
    const far = 5 + (1 - (1 - t) ** 2) * (i % 2 ? 22 : 16);
    const [px, py] = [Math.round(x + Math.cos(a) * far), Math.round(y - Math.sin(a) * far * 0.9 + t * t * 6)];
    const arm = t < 0.25 ? 1 : t < 0.65 ? 2 - (i % 2) : t < 0.85 ? 1 : 0;
    const ink = i % 3 === 0 ? 'W' : i % 3 === 1 ? 'y' : 'Y';
    g.rect(px - arm, py, arm * 2 + 1, 1, ink).rect(px, py - arm, 1, arm * 2 + 1, ink).set(px, py, 'W');
  }
}

/** The tip of the moving jaw, if it were open this far. */
function jawTip(pose: Pose, jaw: number): Point {
  const { hinge } = joints(pose);
  const tip = turn([82, -10], pose.hand + jaw);
  return [hinge[0] + tip[0], hinge[1] + tip[1]];
}

/** Is a point of the hand past the moving jaw's pad when the jaw is open this far? */
function beyond(jaw: number, u: number, v: number) {
  const [a, b] = turn([u - HINGE[0], v - HINGE[1]], -jaw);
  return a > 20 && a < 84 && b > -14;
}
