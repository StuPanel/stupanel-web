/**
 * Ask again every `ms`, only while the person is looking at the page, and at once when they come back to it.
 * A tab left open in the background asks nothing (speed audit 23-DEC-2026). Returns the stop function for useEffect.
 */
export function everyVisible(fn: () => void, ms: number): () => void {
  const run = () => { if (document.visibilityState === "visible") fn(); };
  const t = setInterval(run, ms);
  document.addEventListener("visibilitychange", run);
  return () => { clearInterval(t); document.removeEventListener("visibilitychange", run); };
}
