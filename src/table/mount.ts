import { Grid } from '../pixel/grid.ts';
import { RGB } from '../pixel/palette.ts';
import { bot, faith } from './pals.ts';
import { plant } from './plants.ts';
import { teaSet } from './tea.ts';
import type { Thing, Tray } from './types.ts';
import { HEIGHT, LIP, World } from './world.ts';
import { once } from '../track.ts';

export const FINGER = 6; // how close a fingertip has to land, in art pixels
const BESIDE = 32; // the robot stands this far to the right of my left edge
const PLANTS = ['pine', 'bamboo', 'plum'];
const POTS = ['teapot', 'pitcher'];
const POUR = 0.6; // seconds over a cup before a pot has really poured, for the counts

// Colours as 32-bit numbers, in the byte order canvas uses.
const INK = new Uint32Array(RGB.length);
new Uint8Array(INK.buffer).set(RGB.flatMap(([r, g, b], i) => [r, g, b, i ? 255 : 0]));

/** Trade the still picture in the footer for one you can play with. Everything starts right where it was drawn. */
export function mount(table: HTMLElement) {
  const scene = table.querySelector<HTMLElement>('.scene')!;
  const canvas = table.querySelector('canvas')!;
  const friends = table.querySelector<HTMLElement>('.friends')!;
  const ctx = canvas.getContext('2d')!;
  const px = parseFloat(getComputedStyle(table).getPropertyValue('--px')) || 2;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  // On a touch screen a finger on something never scrolls the page, not even when it lands while the page is still gliding from a swipe.
  // Then the browser doesn't ask the page first, so these boxes over everything you can pick up tell it beforehand. Anywhere else on the
  // table the page scrolls.
  const grips = navigator.maxTouchPoints > 0 ? scene.appendChild(document.createElement('div')) : null;
  let gripped = '';

  let world: World;
  let shown = '';
  let grid: Grid;
  let image: ImageData;
  let pixels: Uint32Array;
  let before: Uint8Array;

  /** What is in the picture at this size, and where. */
  const measure = () => {
    const box = scene.getBoundingClientRect();
    const spots: [string, number][] = [];
    for (const el of table.querySelectorAll<HTMLElement>('[data-still]')) {
      const { left, width } = el.getBoundingClientRect();
      if (width) spots.push([el.dataset.still!, left - box.left]);
    }
    // Line up with the still picture to the pixel.
    const shift = (spots[0]?.[1] ?? 0) % px;
    return { shift, width: Math.floor((box.width - shift) / px), spots: spots.map(([name, left]) => [name, Math.round((left - shift) / px)] as const) };
  };

  const build = () => {
    later = mine !== null;
    if (later) return;
    const { shift, width, spots } = measure();
    const names = spots.map(([name]) => name).join();
    // Nobody has played yet: then it all starts again from the still picture, which has just moved over to the new size too
    const again = world && names === shown && world.touched > -Infinity;
    if (again) world.resize(width);
    // Somewhere too small for where everything was? Then it all goes back to the start.
    if (!again || !world.tidy) {
      const things: Thing[] = [];
      let tray: Tray | undefined;
      for (const [name, x] of spots) {
        if (name === 'pine' || name === 'bamboo' || name === 'plum') things.push(plant(name, x));
        else if (name === 'friends') things.push(bot(x + BESIDE), faith(x));
        else {
          const set = teaSet(name === 'traylet', x);
          tray = set.tray;
          things.push(...set.things);
        }
      }
      const now = Number(friends.getAnimations()[0]?.currentTime ?? 0);
      world = new World({ width, things, tray, now, calm: calm.matches, seed: 1 + (Date.now() % 1e6) });
      world.watched = watched;
      shown = names;
    }
    canvas.width = width;
    canvas.height = HEIGHT;
    canvas.style.cssText = `left:${shift}px;bottom:calc(${20 - LIP} * var(--px));width:${width * px}px;height:${HEIGHT * px}px`;
    if (grips) grips.style.cssText = `${canvas.style.cssText};position:absolute;pointer-events:none`;
    grid = new Grid(width, HEIGHT);
    image = ctx.createImageData(width, HEIGHT);
    pixels = new Uint32Array(image.data.buffer);
    before = new Uint8Array(width * HEIGHT).fill(255);
    paint();
  };

  const paint = () => {
    world.draw(grid);
    let same = true;
    for (let i = 0; i < pixels.length; i++) {
      if (grid.px[i] === before[i]) continue;
      same = false;
      pixels[i] = INK[(before[i] = grid.px[i])];
    }
    if (!same) ctx.putImageData(image, 0, 0);
    grip();
  };

  const grip = () => {
    if (!grips) return;
    const boxes = world.grips(FINGER);
    if (boxes.join() === gripped) return;
    gripped = boxes.join();
    while (grips.children.length > boxes.length) grips.lastElementChild!.remove();
    while (grips.children.length < boxes.length) grips.appendChild(document.createElement('div'));
    boxes.forEach(([x, y, w, h], i) => {
      const box = grips.children[i] as HTMLElement;
      box.style.cssText = `position:absolute;pointer-events:auto;touch-action:none;left:${x * px}px;top:${y * px}px;width:${w * px}px;height:${h * px}px`;
    });
  };

  let last = 0;
  let seen = false;
  /** Most of it is on the screen, so somebody may be looking. */
  let watched = false;
  let running = false;
  /** How long the pot in the claw has been over something that takes tea. */
  let pouring = 0;
  const frame = (now: number) => {
    if (!seen) return void (running = false);
    const dt = Math.min((now - last) / 1000, 0.05);
    world.step(dt);
    last = now;
    // A pot says it is welcome while it is over something that takes tea. Held there long enough, it has poured.
    const pot = world.holding;
    pouring = pot && POTS.includes(pot.kind) && pot.welcome?.(world, null) ? pouring + dt : 0;
    if (pot && pouring >= POUR) once('table-pour', { from: pot.kind });
    paint();
    requestAnimationFrame(frame);
  };
  const run = () => {
    if (running || !seen) return;
    running = true;
    last = performance.now();
    requestAnimationFrame(frame);
  };

  const at = (e: PointerEvent): [number, number] => {
    const box = canvas.getBoundingClientRect();
    return [(e.clientX - box.left) / px, (e.clientY - box.top) / px];
  };
  let mine: number | null = null;
  /** The size changed while something was in the claw: that waits until it is let go. */
  let later = false;
  // What the press landed on, and whether it got picked up. Only for the counts.
  let pressed: ReturnType<World['at']> = null;
  let carried = false;
  // For the cursor: half shut over something, and reaching down from above while it carries.
  const hover = (e: PointerEvent) => {
    scene.toggleAttribute('data-over', mine !== null || (e.pointerType !== 'touch' && !!world.at(...at(e), 1)));
    scene.toggleAttribute('data-lift', !!world.holding);
  };

  scene.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || mine !== null || !world.press(...at(e), e.pointerType === 'touch' ? FINGER : 1)) return;
    mine = e.pointerId;
    scene.setPointerCapture(e.pointerId);
    once('table-play');
    pressed = world.at(...at(e), e.pointerType === 'touch' ? FINGER : 1);
    carried = false;
  });
  scene.addEventListener('pointermove', (e) => {
    if (e.pointerId === mine) {
      world.move(...at(e));
      if (!carried && world.holding) {
        carried = true;
        once('table-carry', { thing: world.holding.kind });
      }
    }
    hover(e);
  });
  const end = (e: PointerEvent) => {
    // The box under a finger loses the pointer when the table takes it. That is not letting go.
    if (e.pointerId !== mine || (e.type === 'lostpointercapture' && e.target !== scene)) return;
    mine = null;
    try {
      count(e);
    } catch {
      // Counting must never get in the way of letting go.
    }
    world.release(e.type === 'pointerup');
    hover(e);
    if (later) build();
  };
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) scene.addEventListener(type, end);
  /** For the counts: a gift let go over me or the robot, or a tap, and on what. */
  const count = (e: PointerEvent) => {
    const held = world.holding;
    const on = world.over;
    if (held) {
      if (on && (on.kind === 'faith' || on.kind === 'bot') && !POTS.includes(held.kind) && held.welcome?.(world, on)) once('table-give', { thing: held.kind, to: on.kind });
      return;
    }
    if (!pressed || e.type !== 'pointerup') return;
    // A tap on something in somebody's arms or on the robot's tray is a tap on them.
    const holder = world.holder(pressed.thing);
    const thing = holder ?? pressed.thing;
    const region = holder ? 'load' : pressed.region;
    const part = region.replace(' ', '-');
    if (thing.kind === 'faith') once('table-pinch', { part });
    else if (thing.kind === 'bot') once('table-boop', { part });
    else if (PLANTS.includes(thing.kind) && region !== 'pot') once('table-shake', { plant: thing.kind });
    else once('table-tap', { thing: thing.kind });
  };
  scene.addEventListener('pointerleave', () => mine === null && scene.removeAttribute('data-over'));
  // A finger on a thing moves the thing. Anywhere else the page scrolls as usual.
  scene.addEventListener('touchstart', (e) => mine !== null && e.preventDefault(), { passive: false });
  scene.addEventListener('mousedown', (e) => e.preventDefault());
  scene.addEventListener('contextmenu', (e) => mine !== null && e.preventDefault());

  for (const button of table.querySelectorAll<HTMLButtonElement>('[data-act]'))
    button.addEventListener('click', () => {
      world.act(button.dataset.act!);
      once('table-play');
      once('table-button', { act: button.dataset.act! });
    });

  build();
  table.setAttribute('data-live', '');
  calm.addEventListener('change', () => (world.calm = calm.matches));
  let wait = 0;
  new ResizeObserver(() => {
    clearTimeout(wait);
    wait = window.setTimeout(build, 120);
  }).observe(scene);
  new IntersectionObserver((entries) => {
    seen = entries.at(-1)!.isIntersecting;
    run();
  }).observe(scene);
  new IntersectionObserver(
    (entries) => {
      watched = entries.at(-1)!.intersectionRatio >= 0.6;
      world.watched = watched;
    },
    { threshold: 0.6 },
  ).observe(scene);
}
