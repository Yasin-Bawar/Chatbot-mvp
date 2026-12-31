/**
 * What the student does on the visual that is on screen (moves a slider, taps a
 * country) and what it shows now. The teacher gets it with the student's next
 * message, so it can react to it. Only one visual is open at a time.
 */

const acts = new Map<string, string>();
let screen = "";
let sent = "";
const listeners = new Set<() => void>();

/** `key` names the control: moving one slider ten times is one act. Texts are for the AI (English). */
export function noteAct(key: string, text: string) {
  acts.delete(key); // the newest act comes last
  acts.set(key, text);
  if (acts.size > 6) acts.delete(acts.keys().next().value!);
  for (const fn of listeners) fn();
}

/** The numbers on screen, e.g. the settings and results of an experiment. */
export function noteScreen(text: string) {
  screen = text;
}

export function clearActs() {
  acts.clear();
  screen = "";
  sent = "";
}

/** One line for the teacher, or "" when nothing happened. Empties the list. */
export function takeActs(): string {
  const parts: string[] = [];
  if (acts.size) parts.push(`the student ${[...acts.values()].join(", then ")}`);
  if (screen && (acts.size || screen !== sent)) parts.push(`now on screen: ${screen}`);
  acts.clear();
  sent = screen;
  return parts.length ? `[visual: ${parts.join("; ")}]` : "";
}

/** Calls `fn` after every act of the student. */
export function onAct(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
