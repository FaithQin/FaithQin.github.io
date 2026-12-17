import { REELS, type Close, type Reel } from '../pixel/care.ts';

// What I do for my plants, one thing after the other. Only what happens and for how long: where I stand is up to the table.

/** Something I do. `skip` is left out when somebody interrupts me. */
export type Act = (
  /** Pictures of me looking after the plant. */
  | { reel: Reel; again?: boolean }
  /** I look over at it from where I stand, this many ms. */
  | { look: number }
  /** On my own two feet: to where a pose needs me, or the usual distance from it, out with it in my arms, or home beside the robot. */
  | { walk: Close | 'set' | 'near' | 'out' | 'home'; hurry?: boolean }
  /** The plum's low blossom for my hair, if it is out and I don't wear one yet. Otherwise I just let go. */
  | { pluck: true }
  /** Waving at you. */
  | { wave: number }
  /** My hand up to what the robot holds out to me, or for a cup coming down to it, this many ms. */
  | { reach: number }
  /** Something that happens right then. */
  | { cue: Cue }
) & { skip?: boolean };

/**
 * heart: a heart over me. take: it is mine to hold. turn: round it goes, if it has to for my side. put: it stands on the table again.
 * pat: my hand comes down on it. sniff: two petals come off as I breathe in. cheer: it grows faster. gasp, smile: the robot sees how I feel.
 * blink: it is glad I am back. petals: the blossom falls apart on the table.
 */
export type Cue = 'heart' | 'take' | 'turn' | 'put' | 'pat' | 'sniff' | 'cheer' | 'gasp' | 'smile' | 'blink' | 'petals';

const { hug: HUG, pluck: PLUCK, smell: SMELL, pet: PET, comfort: COMFORT } = REELS;
const LOWER = HUG.findIndex(([, pose]) => pose === 'lower');
const SMILE = PLUCK.findIndex(([, pose], i) => pose === 'let go' && PLUCK[i - 1]?.[1] === 'press');

/** One beat after the other, the heart with the last one. */
const hearted = (reel: Reel): Act[] => [{ reel: reel.slice(0, -1) }, { cue: 'heart' }, { reel: reel.slice(-1) }];
/** Every time my hand comes down on it, and not when it goes up. */
const patting = (reel: Reel): Act[] => reel.flatMap(([ms, pose, also]): Act[] => (also?.arms ? [{ reel: [[ms, pose, also]] }] : [{ cue: 'pat' }, { reel: [[ms, pose]] }]));

/** Close and swaying, with the heart from the first sway. Quick is one sway. */
const holding = (quick: boolean): Act[] => [
  { cue: 'heart' },
  { reel: HUG.slice(3, 5) },
  ...(quick ? [] : [{ reel: HUG.slice(5, 7), skip: true }, { reel: HUG.slice(7, 8), skip: true }]),
  { reel: HUG.slice(8, LOWER), skip: true },
];
/** Down with it until it stands, and I let go of it. */
const PUT: Act[] = [{ reel: HUG.slice(LOWER, LOWER + 2) }, { cue: 'put' }, { reel: HUG.slice(LOWER + 2, LOWER + 3) }];
/** Putting it down backwards: from my hand at its side, up into my arm. It turns round on the way if it has to. */
const UP = HUG.slice(LOWER, LOWER + 3).toReversed();
const PICK: Act[] = [{ cue: 'take' }, { reel: UP.slice(0, 1) }, { cue: 'turn' }, { reel: UP.slice(1) }];

/** The blossom from the branch to my hair, and a smile. */
export const PLUCKING: Act[] = [{ reel: PLUCK.slice(0, SMILE) }, { cue: 'smile' }, { reel: PLUCK.slice(SMILE, SMILE + 1) }];
/** Or I just let go of it. */
export const LETTING_GO: Act[] = [{ reel: HUG.slice(LOWER + 3, LOWER + 4) }];

/** Dropped on me: I catch it, hug it, carry it out a little, put it down and come back to wave. */
export const hug = (quick: boolean): Act[] => [{ reel: HUG.slice(0, 3) }, ...holding(quick), { walk: 'out' }, ...PUT, { pluck: true }, { walk: 'home' }, { wave: 2 }];

/**
 * All by myself: over to the plum, up into my arms, a hug, down again where it stood, a blossom for my hair, and home.
 * Nobody gets a wave, and the robot blinks. Everything before I go home gives way to you, apart from putting it down.
 */
export const visit: Act[] = [
  { look: 350, skip: true },
  { walk: 'set', skip: true },
  ...PICK.map((act) => ({ ...act, skip: true })),
  { reel: HUG.slice(2, 3), skip: true },
  ...holding(false).map((act) => ({ ...act, skip: true })),
  ...PUT,
  { pluck: true, skip: true },
  { walk: 'home' },
  { cue: 'blink' },
];

/** The robot is about to throw me a plant: I look over, and up goes my hand on the other side until it lands on it, a second later. */
export const awaiting: Act[] = [{ look: 250 }, { reel: [[2000, 'ready', { arms: ['up', 'down'] }]] }];

/** Or it brings me a cup on its tray: I look over, and my hand goes up to the cup. */
export const reaching: Act[] = [{ look: 600 }, { reach: 600 }];

/** A plant put down near me: I go over and enjoy it, each in its own way, and come back. A pine I can't pat from my last step I only look at, from there. */
export const admire = (kind: 'pine' | 'bamboo' | 'plum', pat: boolean): Act[] => [
  { look: 350 },
  ...(kind === 'plum'
    ? [{ walk: 'smell' } as const, { reel: SMELL.slice(0, 1) }, { cue: 'sniff' } as const, ...hearted(SMELL.slice(1))]
    : pat
      ? [{ walk: 'pet' } as const, ...patting(PET.slice(0, -1)), { cue: 'heart' } as const, { reel: PET.slice(-1) }]
      : kind === 'pine'
        ? [{ walk: 'pet' } as const, { cue: 'heart' } as const, { look: 900 }]
        : [{ walk: 'near' } as const, ...hearted(REELS.proud)]),
  { walk: 'home' },
];

/**
 * Right beside me already, and nothing to do there: the bamboo while the robot is right beside me too (hands on hips would put my elbow in
 * its face), or a pine I couldn't pat from my next step. I only look, happy, with a heart, and never bump into it.
 */
export const beaming: Act[] = [{ look: 350 }, { cue: 'heart' }, { look: 900 }];

/**
 * Bare! Over I hurry and comfort it until something comes up, then I cheer it on. If my last step leaves my hand short of it, I worry beside it
 * instead. From further away, I can only worry.
 */
export const worry = (near: boolean, touch = near): Act[] => {
  if (!near) return [{ cue: 'gasp' }, { reel: REELS.worry }];
  const beside: Act[] = touch
    ? [{ reel: COMFORT.slice(0, 1) }, { cue: 'cheer' }, { reel: COMFORT.slice(1) }, { reel: COMFORT, again: true }]
    : [{ cue: 'cheer' }, { reel: REELS.worry.slice(1), again: true }];
  return [
    { cue: 'gasp' },
    { reel: REELS.worry.slice(0, 1) },
    { walk: 'comfort', hurry: true },
    ...beside,
    { reel: REELS.cheer },
    { cue: 'heart' },
    { walk: 'home' },
  ];
};

/** Something came up after all. */
export const cheer: Act[] = [{ reel: REELS.cheer }, { cue: 'heart' }];

/** The blossom in my hair has had its time. */
export const lose: Act[] = [{ reel: REELS.lose }, { cue: 'petals' }];
