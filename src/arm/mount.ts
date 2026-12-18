import { Grid } from '../pixel/grid.ts';
import { RGB } from '../pixel/palette.ts';
import { CABINET, type Key } from './cabinet.ts';
import { Claw, WIDTH } from './claw.ts';
import { PadClaw } from './pad.ts';
import { HANDHELD, PAD, PHONE, SIGN, ways } from './handheld.ts';
import { PRIZES } from './prizes.ts';
import { load } from './progress.ts';
import { once } from '../track.ts';

const STEER = 110; // art pixels a second while an arrow is held
const PARK = 9000; // ms without a visitor before the arm folds itself away
const KEEP = 30000; // the same while it is holding something
const CLICK = 400; // ms. A shorter press without a drag is a click
const FINGER = 12; // how close a fingertip has to land, in art pixels
const HOW = 'Drag a toy to the chute';

const WAYS = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] } as const;
type Way = keyof typeof WAYS;
const ARROWS: Record<string, Way> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };

// Colours as 32-bit numbers, in the byte order canvas uses.
const INK = new Uint32Array(RGB.length);
new Uint8Array(INK.buffer).set(RGB.flatMap(([r, g, b], i) => [r, g, b, i ? 255 : 0]));

export function mount(stage: HTMLElement) {
  const canvas = stage.querySelector('canvas')!;
  const sign = stage.querySelector<HTMLElement>('[data-sign]')!;
  const keys = [...stage.querySelectorAll<HTMLButtonElement>('[data-key]')];
  const label = keys.find((b) => b.dataset.key === 'grab')!;
  const ctx = canvas.getContext('2d')!;
  canvas.width = WIDTH;
  // On a phone held upright the machine is a handheld.
  const phone = matchMedia(PHONE);
  let shell = phone.matches ? HANDHELD : CABINET;
  const handheld = () => shell === HANDHELD;
  const how = () => (handheld() ? SIGN : HOW);

  // Pick up where the visitor left off.
  const kinds = stage.dataset.kinds!.split(',').map(Number);
  const won = () => load().won.map((name) => PRIZES.findIndex(({ toy }) => toy === name)).filter((kind) => kinds.includes(kind));
  const deal = () => new (handheld() ? PadClaw : Claw)(kinds, won(), shell);
  let claw = deal();
  if (claw.empty) sign.textContent = 'You got everything!';
  else if (won().length) sign.textContent = `Welcome back! ${claw.toys.length} to go`;
  let grid: Grid;
  let image: ImageData;
  let pixels: Uint32Array;
  const dress = () => {
    canvas.height = shell.height;
    grid = new Grid(WIDTH, shell.height);
    image = ctx.createImageData(WIDTH, shell.height);
    pixels = new Uint32Array(image.data.buffer);
    // Turned round while the sign said how to play: say it for this one.
    if (sign.textContent === HOW || sign.textContent === SIGN) sign.textContent = how();
  };
  dress();
  const held = new Set<Way>();
  let running = false;
  let last = 0;
  let said = '';
  let park = 0;
  let remind = 0;
  let before = { kind: -1, at: -Infinity, run: 0 };
  let caught = false;

  const paint = () => {
    claw.draw(grid);
    for (let i = 0; i < pixels.length; i++) pixels[i] = INK[grid.px[i]];
    ctx.putImageData(image, 0, 0);
    for (const kind of claw.news.splice(0)) {
      // Sometimes a second toy comes along. The note stays on the one you grabbed.
      const now = performance.now();
      const bonus = now - before.at < 1500;
      sign.textContent = claw.empty ? 'You got everything!' : bonus ? `${['Two', 'Three'][before.run - 1] ?? before.run + 1} at once!` : `You won: ${PRIZES[kind].name}!`;
      document.dispatchEvent(new CustomEvent('claw:win', { detail: { kind, open: !(bonus && before.kind === claw.last) } }));
      before = { kind, at: now, run: bonus ? before.run + 1 : 1 };
      once('claw-win', { toy: PRIZES[kind].toy });
      if (claw.empty) once('claw-all');
    }
    if (claw.holding && !caught) {
      caught = true;
      once('claw-grab');
    }
    if (claw.message !== said) {
      said = claw.message;
      if (said) sign.textContent = said;
      // After a miss, go back to saying how it works.
      clearTimeout(remind);
      if (said && !claw.holding)
        remind = window.setTimeout(() => {
          if (sign.textContent === said) sign.textContent = how();
        }, 2600);
    }
    const next = claw.empty ? 'Start over' : claw.closed ? 'Let go' : 'Grab';
    if (label.textContent !== next) label.textContent = next;
  };

  const frame = (now: number) => {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    for (const way of held) claw.nudge(WAYS[way][0] * STEER * dt, WAYS[way][1] * STEER * dt);
    claw.step(dt);
    paint();
    // Stop drawing as soon as nothing moves.
    if (claw.busy || held.size) requestAnimationFrame(frame);
    else running = false;
  };
  const run = () => {
    if (running) return;
    running = true;
    last = performance.now();
    requestAnimationFrame(frame);
  };
  const wake = () => {
    clearTimeout(park);
    const leave = () => {
      if (claw.closed && mine === null) {
        claw.grip(false);
        park = window.setTimeout(leave, 2000);
      } else claw.park();
      run();
    };
    park = window.setTimeout(leave, claw.closed ? KEEP : PARK);
    run();
  };

  const at = (e: PointerEvent): [number, number] => {
    const box = canvas.getBoundingClientRect();
    return [((e.clientX - box.left) / box.width) * WIDTH, ((e.clientY - box.top) / box.height) * canvas.height];
  };

  // Mouse and pen: the claw follows. Touch: it follows a finger that starts on a toy or on the claw,
  // and anywhere else the page scrolls as usual.
  // Drag a toy to the chute and let go, or click it to pick it up and click again to drop it.
  let mine: number | null = null;
  let off: [number, number] = [0, 0];
  let down = { x: 0, y: 0, at: 0, again: false };
  const steer = (e: PointerEvent) => {
    const [x, y] = at(e);
    claw.point(x + off[0], y + off[1]);
    wake();
  };
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'touch' || e.pointerId === mine) steer(e);
  });
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || mine !== null) return;
    const touch = e.pointerType === 'touch';
    // On the handheld a finger on the screen only scrolls: the pad and the button play.
    if (touch && handheld()) return;
    const [x, y] = at(e);
    const tip = claw.tip;
    off = [0, 0];
    if (touch && Math.hypot(tip[0] - x, tip[1] - y) < FINGER * 2 && !claw.toyAt(x, y)) off = [tip[0] - x, tip[1] - y];
    else if (touch && !claw.closed && !claw.toyAt(x, y, FINGER)) return;
    mine = e.pointerId;
    once('claw-play');
    down = { x, y, at: e.timeStamp, again: claw.closed };
    canvas.setPointerCapture(e.pointerId);
    steer(e);
    claw.press(x, y, touch ? FINGER : undefined);
    // After a click in the glass the arrow keys and the space bar steer too.
    if (!touch && !stage.contains(document.activeElement)) label.focus({ preventScroll: true });
  });
  // Only now and then is the gesture ours, so keep the page from scrolling just for those.
  canvas.addEventListener('touchstart', (e) => mine !== null && e.preventDefault(), { passive: false });
  const drop = (e: PointerEvent) => {
    if (e.pointerId !== mine) return;
    mine = null;
    off = [0, 0];
    const [x, y] = at(e);
    const click = !down.again && Math.hypot(x - down.x, y - down.y) < 6 && (e.timeStamp - down.at < CLICK || !claw.holding);
    claw.release(e.type === 'pointerup' && click);
    wake();
  };
  for (const end of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) canvas.addEventListener(end, drop);
  // Steering with the mouse should not take the keyboard away from scrolling.
  canvas.addEventListener('mousedown', (e) => e.preventDefault());

  const press = (way: Way, on: boolean) => {
    if (on) {
      once('claw-play');
      held.add(way);
      claw.pressed.add(way);
    } else {
      held.delete(way);
      claw.pressed.delete(way);
    }
    wake();
  };
  // Grab, let go, or start over.
  const act = () => {
    once('claw-play');
    if (claw.empty) {
      claw.refill();
      sign.textContent = how();
      document.dispatchEvent(new CustomEvent('claw:reset'));
      once('claw-reset');
    } else claw.grip(!claw.closed);
    wake();
  };
  for (const button of keys) {
    const key = button.dataset.key as Key;
    // Safari does not focus a button when you click it.
    button.addEventListener('pointerup', () => button.focus({ preventScroll: true }));
    if (key === 'grab') {
      // When a thumb last touched it on the handheld.
      let thumbed = -Infinity;
      button.addEventListener('click', (e) => {
        // The click after a tap: the thumb already pressed it when it came down. The keyboard's and a
        // screen reader's presses have no thumb, so they count.
        if (handheld() && e.detail && performance.now() - thumbed < 800) return;
        act();
      });
      // It goes on touching down, so a second thumb on it works while the first one steers.
      button.addEventListener('pointerdown', (e) => {
        if (!handheld() || e.pointerType !== 'touch') return;
        thumbed = performance.now();
        claw.pressed.add('grab');
        act();
      });
      for (const end of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
        button.addEventListener(end, () => {
          if (!claw.pressed.delete('grab')) return;
          thumbed = performance.now();
          wake();
        });
      button.addEventListener('contextmenu', (e) => handheld() && e.preventDefault());
      continue;
    }
    button.addEventListener('pointerdown', (e) => {
      // The handheld's pad takes it from here.
      if (handheld()) return;
      button.setPointerCapture(e.pointerId);
      press(key, true);
    });
    for (const end of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
      button.addEventListener(end, () => held.has(key) && press(key, false));
    button.addEventListener('contextmenu', (e) => e.preventDefault());
    // From the keyboard or a screen reader, one press is one step.
    button.addEventListener('click', (e) => {
      if (e.detail) return;
      once('claw-play');
      claw.nudge(WAYS[key][0] * 12, WAYS[key][1] * 12);
      wake();
    });
  }

  // The handheld's pad: one thumb on it steers, by where it is from the middle, so it can roll
  // from one way to the next or press two at once.
  let pad: Way[] = [];
  let thumb: number | null = null;
  const lean = (to: Way[]) => {
    for (const way of pad) if (!to.includes(way)) press(way, false);
    for (const way of to) if (!held.has(way)) press(way, true);
    pad = to;
  };
  const box = stage.querySelector<HTMLElement>('.keys')!;
  const roll = (e: PointerEvent) => {
    const [x, y] = at(e);
    lean(ways(x - PAD.x, y - PAD.y));
  };
  box.addEventListener('pointerdown', (e) => {
    if (!handheld() || e.button !== 0 || thumb !== null || e.target === label) return;
    thumb = e.pointerId;
    box.setPointerCapture(e.pointerId);
    roll(e);
  });
  box.addEventListener('pointermove', (e) => e.pointerId === thumb && roll(e));
  const lift = (e?: PointerEvent) => {
    if (e && e.pointerId !== thumb) return;
    thumb = null;
    lean([]);
  };
  for (const end of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) box.addEventListener(end, lift);
  box.addEventListener('contextmenu', (e) => handheld() && e.preventDefault());
  // Turning the phone round, or a window that grows past a phone: the other one, with the toys that are left.
  phone.addEventListener('change', () => {
    lift();
    shell = phone.matches ? HANDHELD : CABINET;
    claw = deal();
    dress();
    paint();
  });

  // No ring around the buttons until the keyboard is in use.
  stage.addEventListener('pointerdown', () => stage.setAttribute('data-mouse', ''), true);
  addEventListener('keydown', () => stage.removeAttribute('data-mouse'), true);

  // With any of the buttons focused, the arrow keys steer.
  stage.addEventListener('keydown', (e) => {
    const way = ARROWS[e.key];
    if (!way || e.metaKey || e.ctrlKey || e.altKey) return;
    e.preventDefault();
    press(way, true);
  });
  stage.addEventListener('keyup', (e) => {
    const way = ARROWS[e.key];
    if (way) press(way, false);
  });
  // Focus moving on lets go of the arrow keys, but not of the ways a thumb still holds on the pad.
  const release = () => {
    for (const way of [...held]) if (!pad.includes(way)) press(way, false);
  };
  stage.addEventListener('focusout', release);
  addEventListener('blur', () => {
    lift();
    release();
  });

  paint();
  stage.setAttribute('data-ready', '');
  // Asked to play with motion turned off.
  stage.addEventListener('claw:wake', () => {
    claw.wake();
    wake();
  });
  // The arm starts folded up, then gets to work.
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
    setTimeout(() => {
      claw.wake();
      wake();
    }, 700);
}
