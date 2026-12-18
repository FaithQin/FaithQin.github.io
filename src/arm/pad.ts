// The claw on the handheld. On a computer you point at a toy and the arm goes and gets it. Here you steer
// the hand yourself, so it only ever goes where you push it, and it holds only what is really between the fingers.
import { MotorJoint, Vec2, type Body } from 'planck';
import { BIN, CHUTE, clamp, Claw, GRAVITY, jawTip, LIFT, M, NUDGE, OPEN, PATIENCE, PINCH, posture, PUSH, REACH_X, REACH_Z, RIM, START, STEP, TOP, turn, VIEW } from './claw.ts';
import { GRIP, JAW_SHUT, joints, TIP } from './so101.ts';
import type { Point, Toy } from './claw.ts';

const LEAD = 18; // how far ahead of the hand the pad and the keys can send it
const STILL = PINCH * 2; // how hard the arm holds the hand where it is while the fingers close
// The jaw swings in slowly, and stops where something stops it. It opens slowly too, so it does not flick toys about.
const CLOSING = 3.5; // radians a second
const OPENING = 2.5;
/**
 * The jaw's tip swings down as it closes. Stopped by something under it, outside the fingers, it can
 * push the hand up off it, but only a hair: this far in mm, this fast, and only when it presses this hard.
 */
const EASE = 2;
const EASING = 40;
const LIFTING = PINCH * 0.04;
const SLIP = 4; // mm a held toy can be pulled out of its place before it slides out
/** How hard the fingers hold, in toy weights: right at the tips, this much more for every mm deeper, and at most. */
const HOLD = 8;
const DEEPER = 0.3;
const TIGHT = 12;
const CLOSE_UP = 60; // mm a second: how fast a toy with room around it is pressed to the fixed finger
const TWIST = 0.3; // radians a held toy can be turned in the hand before it slides out
const INSIDE = 8; // mm above the fingertips a toy's middle has to be to count as inside the hand
const LOOSE = 0.04; // seconds a toy can go with only one pad pressing on it
const SMOOTH = 2500; // mm a second, every second: how fast the hand speeds up, slows down or turns while it carries something
const SPIN = 2; // radians a second: the fastest the hand turns while the fingers are closed
const TWIRL = 16; // and how fast it gets turning, in radians a second, every second
/**
 * Where the grip point goes to fetch a toy, from the toy's middle, along the hand and across it:
 * a little past the middle, and toward the fixed finger, so the toy is in the middle of the open hand.
 */
const FETCH: Point = [5, -10];

export class PadClaw extends Claw {
  /** Steered with the pad or the keys: the hand goes only where it is pushed, and never over a wall by itself. */
  private led = false;
  /** For this long yet, it counts as being pushed sideways. */
  private aside = 0;
  /** The grab was a click, not a drag: if the fingers come up empty, they open again. */
  private tap = false;
  /** A toy just let go of, or that slipped out, until it lands: back in the bin, say so. Down the chute, it is a prize. */
  private dropped: { toy: Toy; t: number; say: string } | null = null;
  /** Seconds since the fingers started closing, how long the jaw has not moved, and how far the hand has been pushed up meanwhile. */
  private closing: number | null = null;
  private still = 0;
  private eased = 0;
  /** How far the jaw opens right now. */
  private wide = OPEN;
  /**
   * The toy the fingers caught: at and turn are where it was in the hand right then, jaw where the jaw
   * stopped on it, loose how long only one pad has been pressing on it, and snug once both have.
   */
  private grasp: { toy: Toy; at: Point; turn: number; jaw: number; loose: number; snug: boolean } | null = null;
  /** How fast the hand is going, in mm a second, and which way. */
  private pace = 0;
  private vel = { x: 0, z: 0 };
  /** Where the hand is turned to while the fingers are closed or closing, and how fast it is turning. */
  private bend: { at: number; spin: number } | null = null;

  /** Anything still moving? The page stops drawing when this is false. */
  override get busy() {
    return this.restock > 0 || this.drop > 0 || this.aim !== null || this.closing !== null || this.dropped !== null || this.phase === 'waking' || this.phase === 'parking' || this.calm < 0.4 || this.party > 0 || this.poofs.length > 0 || this.toys.some((t) => t.away > 0) || this.holding;
  }

  /** Send the hand to a point of the picture. */
  override point(x: number, y: number) {
    if (this.restock > 0) return;
    this.wake();
    this.led = false;
    this.target = {
      x: clamp((x - VIEW.x) / VIEW.scale, ...REACH_X),
      z: clamp((VIEW.y - y) / VIEW.scale, ...REACH_Z),
    };
    this.calm = 0;
  }

  /** Push the hand along. It is sent only a little ahead of where it really is, so it never runs off after a push that is over. */
  override nudge(dx: number, dy: number) {
    if (this.restock > 0) return;
    this.wake();
    this.led = true;
    if (dx) this.aside = 0.1;
    let { x, z } = this.target;
    if (this.phase === 'live') {
      const [gx, gz] = joints(this.pose).grip;
      // Turning round: from where the hand is, not from where it was going.
      if (dx * (x - gx) < 0) x = gx;
      if (-dy * (z - gz) < 0) z = gz;
      x += dx / VIEW.scale;
      z -= dy / VIEW.scale;
      [x, z] = [clamp(x, gx - LEAD, gx + LEAD), clamp(z, gz - LEAD, gz + LEAD)];
      // The glass is in the way until the hand is above it.
      if (gz < RIM + 14) x = gx < BIN.right ? Math.min(x, BIN.right - 6) : Math.max(x, CHUTE.left + 2);
    } else {
      x += dx / VIEW.scale;
      z -= dy / VIEW.scale;
    }
    this.target = { x: clamp(x, ...REACH_X), z: clamp(z, ...REACH_Z) };
    this.calm = 0;
  }

  /** Close the gripper right where the hand is, or open it. */
  override grip(on: boolean) {
    if (this.restock > 0) return;
    this.wake();
    if (on && !this.want && this.phase === 'live') {
      // Not wherever it was last sent, which may be well down in the pile: the hand stays put.
      const [x, z] = joints(this.pose).grip;
      this.target = { x: clamp(x, ...REACH_X), z: clamp(z, ...REACH_Z) };
    }
    this.set(on);
  }

  private set(on: boolean) {
    this.wake();
    this.want = on;
    this.aim = null;
    this.drop = 0;
    this.tap = false;
    this.calm = 0;
    if (on) {
      this.message = '';
      this.dropped = null;
      this.stuck = 0;
      return;
    }
    // Whether that was a drop shows once it lands.
    if (this.holding) this.dropped = { toy: this.grasp!.toy, t: 0, say: 'Dropped it!' };
    this.letGo();
    this.loosen();
  }

  /** Pressed on a point of the picture: fetch the toy there, or close the hand there. */
  override press(x: number, y: number, slack = 2) {
    if (this.restock > 0) return;
    this.led = false;
    const toy = this.holding ? null : this.nearest(x, y, slack);
    this.drop = 0;
    if (!this.want) {
      this.set(true);
      if (toy) this.aim = { toy, for: 0 };
    }
    this.calm = 0;
  }

  /** Let go at the point the hand was last sent to. stay keeps hold of the toy, for a click without a drag. */
  override release(stay = false) {
    if (!this.want) return;
    // Still on its way, closing, or holding something.
    const busy = this.aim || !this.shut || this.closing !== null || this.grasp;
    if (stay && busy) this.tap = true;
    else if (busy) this.drop = 2;
    else this.set(false);
    this.calm = 0;
  }

  /** Fold up, if nobody is holding anything. */
  override park() {
    // Not on top of a toy that ended up on the shelf.
    const shelf = this.toys.some((t) => t.away <= 0 && this.where(t)[0] < BIN.left);
    if (this.phase !== 'live' || this.want || shelf) return;
    this.led = false;
    this.target = { ...START };
    this.phase = 'parking';
  }

  protected override steer() {
    const { grip } = joints(this.pose);
    this.aside -= STEP;
    if (this.aim && (this.grasp || this.aim.toy.gone || this.aim.toy.away > 0)) this.aim = null;
    if (!this.want) this.loosen();
    if (this.closing !== null) return this.squeeze();
    let { x, z } = this.target;
    if (this.aim) {
      this.aim.for += STEP;
      // So the fingers come down around it.
      const [tx, tz] = this.where(this.aim.toy);
      const off = turn(FETCH, this.pose.hand);
      [x, z] = [tx + off[0], tz + off[1]];
    }
    const goal: Point = [x, z];
    const away = Math.hypot(x - grip[0], z - grip[1]);
    if (this.led) {
      // On the way down it may slide aside to fit between the glass. It never climbs unless it is sent up.
      const [ax, az] = this.over(x, z, grip, goal);
      const across = this.holding && grip[1] > RIM + 12 && x > BIN.right - 6;
      // Pushed across just above the glass with a toy, it lifts the last bit so the toy clears it.
      [x, z] = across ? [grip[1] < REACH_Z[1] - 6 ? grip[0] : x, REACH_Z[1]] : [ax, Math.min(az, Math.max(z, grip[1]))];
    } else {
      if (this.want && !this.shut && Math.abs(x - grip[0]) > 30) {
        // Called to a toy from far away: over the top, then down.
        z = Math.max(z, 80);
        if (grip[1] < 60) x = grip[0];
      }
      [x, z] = this.over(x, z, grip, goal);
    }
    const slow = this.palm.getLinearVelocity().length() / M < 25;
    this.stuck = slow ? this.stuck + STEP : 0;
    if (this.want && !this.shut) {
      // Sent for a toy: only once the hand is open and around it, or cannot get any closer.
      // Otherwise once it gets there, or wherever something stops it.
      const there = this.aim
        ? this.aim.for > 3.5 || (this.pose.jaw > this.wide - 0.1 && (away < 6 || (this.stuck > 0.25 && away < 45)))
        : away < 8 || this.stuck > 0.12;
      if (there) return this.close();
    }
    if (this.drop > 0) {
      // Already let go: open up on arrival, or after a while if something is in the way.
      const tx = this.holding ? this.where(this.grasp!.toy)[0] : 0;
      const across = goal[0] > BIN.right && goal[0] - grip[0] < 4 && this.stuck > 0.1;
      const there = away < 9 || (this.stuck > 0.25 && away < 40) || tx > CHUTE.left + 12 || across;
      if (this.holding) this.drop = Math.max(0, this.drop - STEP);
      if (this.drop === 0 || (this.holding && there) || (!this.aim && !this.grasp)) this.grip(false);
    }

    this.go(x, z, grip, this.holding ? 430 : 560);

    // How far to open: wide, but not into a wall.
    let jaw = this.grasp ? this.grasp.jaw : this.shut ? JAW_SHUT : OPEN;
    if (!this.shut) {
      const inside = goal[0] < BIN.right;
      const tight = ([tx, tz]: Point) =>
        (inside && tx > BIN.right - 4) || (tx > BIN.right - 3 && tx < CHUTE.left + 40 && tz < RIM + 4) || tx > CHUTE.right - 3;
      while (jaw > 0.15 && tight(jawTip(this.pose, jaw))) jaw -= 0.02;
      this.wide = jaw;
    }
    this.hinge.setMotorSpeed(clamp((jaw - this.pose.jaw) * 24, -CLOSING, OPENING));
    if (this.grasp) this.slipping();
  }

  /** Move the hand toward (x, z), no faster than speed, and lean on whatever is in the way. */
  private go(x: number, z: number, grip: Point, speed: number) {
    const dx = x - this.cart.x;
    const dz = z - this.cart.z;
    const far = Math.hypot(dx, dz);
    if (dz > 0) speed = Math.min(speed, (LIFT * far) / dz);
    const go = far > 0.01 ? Math.min(far, clamp(far * 14, 8, speed) * STEP) / STEP / far : 0;
    let [vx, vz] = [dx * go, dz * go];
    if (this.holding) {
      // Carrying something, it speeds up, slows down and turns smoothly, so the toy is not yanked out of the fingers.
      const [ax, az] = [vx - this.vel.x, vz - this.vel.z];
      const most = SMOOTH * STEP / Math.max(Math.hypot(ax, az), SMOOTH * STEP);
      [vx, vz] = [this.vel.x + ax * most, this.vel.z + az * most];
    }
    const from = { ...this.cart };
    this.cart.x += vx * STEP;
    this.cart.z += vz * STEP;
    // Pushing against something solid: lean on it, but do not wind up behind it.
    const bx = this.cart.x - grip[0];
    const bz = this.cart.z - grip[1];
    const behind = Math.hypot(bx, bz);
    if (behind > 16) {
      this.cart.x = grip[0] + (bx / behind) * 16;
      this.cart.z = grip[1] + (bz / behind) * 16;
    }
    this.vel = { x: (this.cart.x - from.x) / STEP, z: (this.cart.z - from.z) / STEP };
    this.pace = Math.hypot(this.vel.x, this.vel.z);
    this.place();
  }

  /** Send the hand to the cart. */
  private place() {
    const pose = posture(this.cart.x, this.cart.z);
    let { wrist } = joints({ ...pose, jaw: 0 });
    let { hand } = pose;
    if (this.shut) {
      // Closed, the hand turns only slowly, around the fingers, and only on the move: it holds still while
      // they close and after, and does not fling what they hold.
      const bend = (this.bend ??= { at: this.palm.getAngle(), spin: 0 });
      const spin = this.closing === null && this.pace > 2 ? clamp((hand - bend.at) * 10, -SPIN, SPIN) : 0;
      bend.spin += clamp(spin - bend.spin, -TWIRL * STEP, TWIRL * STEP);
      bend.at += bend.spin * STEP;
      hand = bend.at;
      const grip = turn(GRIP, hand);
      wrist = [this.cart.x - grip[0], this.cart.z - grip[1]];
    } else this.bend = null;
    this.drive.setAngularOffset(hand);
    this.drive.setLinearOffset(new Vec2(wrist[0] * M, wrist[1] * M));
    // While the fingers close, the arm holds the hand right where it is, however hard the jaw pushes. Sent
    // straight down it digs into the pile. Any other way it goes easy, so it does not heave toys over the glass.
    const dig = this.led && this.aside <= 0 && this.target.z < joints(this.pose).grip[1];
    this.drive.setMaxForce(this.closing !== null ? STILL : this.want || dig ? PUSH : NUDGE);
  }

  /** Close the fingers where the hand is. Whatever ends up pressed between them is caught, and nothing else. */
  protected override close() {
    this.shut = true;
    this.closing = 0;
    this.still = 0;
    this.eased = 0;
    this.aim = null;
    // The hand stays where it is while the fingers close.
    const [x, z] = joints(this.pose).grip;
    this.cart = { x, z };
    this.pace = 0;
    this.vel = { x: 0, z: 0 };
    this.place();
    this.squeeze();
  }

  /** The jaw swings in until it is shut, or until something stops it. */
  private squeeze() {
    const t = (this.closing! += STEP);
    this.hinge.setMotorSpeed(clamp((JAW_SHUT - this.pose.jaw) * 24, -CLOSING, CLOSING));
    const turning = Math.abs(this.jaw.getAngularVelocity() - this.palm.getAngularVelocity());
    this.still = turning < 0.3 ? this.still + STEP : 0;
    if (turning < 0.3 && this.eased < EASE && this.pose.jaw > JAW_SHUT + 0.05 && this.lifting() > LIFTING) {
      // The jaw has come down on something and cannot swing in: what it presses on pushes the hand up a hair.
      const up = Math.min(EASING * STEP, EASE - this.eased);
      this.eased += up;
      this.cart = { x: this.cart.x - up * Math.cos(this.pose.hand), z: this.cart.z - up * Math.sin(this.pose.hand) };
      this.still = 0;
    }
    this.place();
    if ((t > 0.1 && this.still >= 0.08) || t >= 1.2) this.caught();
  }

  /** How hard what the jaw presses down on pushes it up. Not a toy it is squeezing against the other finger. */
  private lifting() {
    let up = 0;
    for (let e = this.jaw.getContactList(); e; e = e.next) {
      const { contact } = e;
      const toy = this.toys.find((t) => t.body === e.other);
      if (e.other === this.palm || !contact.isTouching() || (toy && this.touches(toy, this.palm))) continue;
      const { normal } = contact.getWorldManifold(null)!;
      const { points, pointCount } = contact.getManifold();
      let push = 0;
      for (let i = 0; i < pointCount; i++) push += points[i].normalImpulse;
      // The normal points from the first body to the second.
      up += (contact.getFixtureA().getBody() === this.jaw ? -normal.y : normal.y) * push;
    }
    return up / STEP;
  }

  /** The jaw has stopped: hold what is between the fingers, if anything is. */
  private caught() {
    this.closing = null;
    // From here the hand does not push on down into the pile.
    const z = joints(this.pose).grip[1];
    if (this.drop === 0 && this.target.z < z) this.target = { ...this.target, z: clamp(z, ...REACH_Z) };
    const got = this.between();
    if (got) return this.keep(got.toy, got.u);
    this.message = 'Just air';
    // A click that came up empty: open again.
    if (this.tap) this.set(false);
  }

  /** The toy between the two pads, if any: one that both press, or else the deepest in the hand. u is how deep it is. */
  private between(): { toy: Toy; u: number } | null {
    if (this.pose.jaw <= JAW_SHUT + 0.05) return null;
    let best: { toy: Toy; u: number } | null = null;
    let snug = false;
    for (const toy of this.toys) {
      const u = this.depth(toy);
      if (u === null) continue;
      // Pressed by both, or well inside the hand with only another toy in the way of one finger.
      const both = this.pinched(toy);
      if (!both && (u > TIP - INSIDE || !(this.touches(toy, this.palm) || this.touches(toy, this.jaw)))) continue;
      if (!best || (both && !snug) || (both === snug && u < best.u)) [best, snug] = [{ toy, u }, both];
    }
    return best;
  }

  /** How deep in the hand a toy's middle is: inside the fixed finger, short of the tips, and on the inner side of the jaw. Null if it is not there. */
  private depth(toy: Toy) {
    if (toy.gone || toy.away > 0) return null;
    const p = this.palm.getLocalPoint(toy.body.getPosition());
    const q = this.jaw.getLocalPoint(toy.body.getPosition());
    const [u, v, a, b] = [p.x / M, p.y / M, q.x / M, q.y / M];
    return v > -4 && u > 97 && u < TIP + 2 && b < -10 && a < 82 ? u : null;
  }

  /** Pressed by both pads at once. A toy that only one of them touches is not held, whatever is on its other side. */
  private pinched(toy: Toy) {
    return this.touches(toy, this.palm) && this.touches(toy, this.jaw);
  }

  private touches(toy: Toy, other: Body) {
    for (let e = toy.body.getContactList(); e; e = e.next) if (e.other === other && e.contact.isTouching()) return true;
    return false;
  }

  /**
   * Hold the toy right where the fingers caught it. Deep in the hand they hold on tight. Nearer the
   * tips they hold less, and right at the tips a quick lift can pull it out.
   */
  private keep(toy: Toy, u: number) {
    const at = this.palm.getLocalPoint(toy.body.getPosition());
    const weight = toy.body.getMass() * GRAVITY * M;
    const grip = Math.min(PUSH, weight * clamp(HOLD + (TIP - u) * DEEPER, HOLD, TIGHT));
    const turn = toy.body.getAngle() - this.palm.getAngle();
    this.joint = this.world.createJoint(
      new MotorJoint({ maxForce: grip, maxTorque: grip * 3, correctionFactor: 0.3, collideConnected: true }, this.palm, toy.body),
    );
    this.joint!.setLinearOffset(at);
    this.joint!.setAngularOffset(turn);
    // The jaw stays where the toy stopped it, pressing on it without crushing it.
    this.grasp = { toy, at: [at.x / M, at.y / M], turn, jaw: this.pose.jaw, loose: 0, snug: this.pinched(toy) };
    this.last = toy.kind;
    this.message = 'Got it! Now the chute';
  }

  /**
   * Pulled harder than the fingers can hold, a held toy slides out of its place, and then out of
   * the hand. So does one the two pads no longer both press on, at once if neither does.
   */
  private slipping() {
    const grasp = this.grasp!;
    const { body } = grasp.toy;
    const p = this.palm.getLocalPoint(body.getPosition());
    const off = Math.hypot(p.x / M - grasp.at[0], p.y / M - grasp.at[1]);
    const twist = Math.abs(body.getAngle() - this.palm.getAngle() - grasp.turn);
    const palm = this.touches(grasp.toy, this.palm);
    const jaw = this.touches(grasp.toy, this.jaw);
    if (!grasp.snug) {
      // What was in between falls away on the lift. Until then the fingers close up on the toy.
      grasp.snug = palm && jaw;
      if (!jaw) grasp.jaw = Math.max(JAW_SHUT, this.pose.jaw - 0.05);
      else grasp.jaw = this.pose.jaw;
      if (!palm) {
        grasp.at[1] = Math.max(grasp.at[1] - CLOSE_UP * STEP, p.y / M - 3);
        this.joint!.setLinearOffset(new Vec2(grasp.at[0] * M, grasp.at[1] * M));
      }
      if (off < SLIP * 2 && twist < TWIST * 2) return;
    }
    grasp.loose = palm && jaw ? 0 : grasp.loose + STEP;
    if (off < SLIP && twist < TWIST && (palm || jaw) && grasp.loose < LOOSE) return;
    this.dropped = { toy: grasp.toy, t: 0, say: 'Oops, it slipped!' };
    this.letGo();
    if (this.tap) this.set(false);
  }

  protected override letGo() {
    if (this.joint) this.world.destroyJoint(this.joint);
    this.joint = null;
    this.grasp = null;
  }

  /** Open up. */
  private loosen() {
    this.shut = false;
    this.closing = null;
  }

  /** A toy that lands outside the glass goes up in sparkles and drops back in from above. */
  protected override rescue(toy: Toy, x: number, z: number) {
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
    // In the hand with the one it holds, it comes along for the ride, and falls when the hand opens.
    if (this.grasp && (this.touches(toy, this.palm) || this.touches(toy, this.jaw) || this.touches(toy, this.grasp.toy.body))) {
      toy.slow = 0;
      return false;
    }
    // Outside the glass on the left, or lying on top of the arm.
    const perched = x > BIN.left - 4;
    if (perched && (z < RIM + 8 || (x > CHUTE.left && z < RIM + 30))) return false;
    toy.slow = toy.body.getLinearVelocity().length() / M < 60 ? toy.slow + STEP : 0;
    if (toy.slow >= (perched ? 0.8 : 0.35)) this.putBack(toy, x, z);
    return true;
  }

  protected override putBack(toy: Toy, x: number, z: number) {
    if (this.dropped?.toy === toy) this.dropped = null;
    this.poofs.push({ x, z, t: 0 });
    toy.body.setActive(false);
    toy.at = this.spot(toy.kind);
    toy.away = 0.55 + this.toys.filter((t) => t.away > 0).length * 0.25;
    toy.slow = 0;
    this.message = 'Oops! Back in you go';
  }

  /** Toys that fall down the chute come out of the door, and stay out. */
  protected override collect() {
    this.landing();
    for (const toy of [...this.toys]) {
      const [x, z] = this.where(toy);
      if (this.grasp?.toy === toy) {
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

  /** A toy let go of in the bin is a drop once it is back down among the others. Over the wall, it is a prize. */
  private landing() {
    const dropped = this.dropped;
    if (!dropped) return;
    const { toy } = dropped;
    dropped.t += STEP;
    if (toy.gone || toy.away > 0 || !this.toys.includes(toy)) {
      this.dropped = null;
      return;
    }
    const [x, z] = this.where(toy);
    if (x > CHUTE.left) return;
    if ((x > BIN.left && x < BIN.right && z < RIM - 10) || dropped.t > 2) {
      this.dropped = null;
      this.message = dropped.say;
    }
  }
}
