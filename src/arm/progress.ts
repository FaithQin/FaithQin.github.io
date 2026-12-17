/**
 * What a visitor has won so far, and which note they had open. It stays in this browser tab,
 * so following a link and coming back does not start the game over. The list itself is never sent anywhere.
 */
export type Progress = { won: string[]; open: string | null };

const KEY = 'claw';

export function load(): Progress {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) ?? '{}');
    const won = Array.isArray(saved.won) ? saved.won.filter((name: unknown) => typeof name === 'string') : [];
    return { won: [...new Set<string>(won)], open: typeof saved.open === 'string' ? saved.open : null };
  } catch {
    return { won: [], open: null };
  }
}

export function save(change: Partial<Progress>) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ ...load(), ...change }));
  } catch {
    // Storage is blocked or full. The game still works, it just forgets.
  }
}
