/**
 * Counts what visitors do, with Umami. No cookies, and nothing about who they are.
 * Where the script is blocked or not loaded, all of this does nothing.
 */
type Data = Record<string, string | number | boolean>;

declare global {
  interface Window {
    umami?: { track(name: string, data?: Data): unknown };
  }
}

const MOST = 60; // the most one page view sends from here
let count = 0;
const sent = new Set<string>();

/** Send one event. It never throws. */
export function track(name: string, data?: Data): void {
  try {
    if (count >= MOST || typeof window === 'undefined' || !window.umami) return;
    count++;
    Promise.resolve(window.umami.track(name, data)).catch(() => {});
  } catch {
    // Counting must never break the page.
  }
}

/** The same, but only the first time on this page for this name and data. */
export function once(name: string, data?: Data): void {
  try {
    const key = name + JSON.stringify(data ?? '');
    if (sent.has(key) || typeof window === 'undefined' || !window.umami) return;
    sent.add(key);
    track(name, data);
  } catch {
    // The same here.
  }
}
