/**
 * Splits a voice teacher's streamed text into what to do, in order: SAY a whole
 * sentence (as soon as it is complete, so the voice can start early), WRITE on the
 * board (`@board {json}`, `@clear`), SHOW a visual (`@show globe {json}`) or CHANGE
 * the one on the stage (`@change {json}`). Because the order is kept, the map moves
 * at the moment the teacher talks about it. Pure; tested in tests/voice.test.ts.
 */

export type TeacherItem =
  | { do: "say"; text: string }
  | { do: "board"; json: string }
  | { do: "clear" }
  | { do: "show"; kind: string; json: string }
  | { do: "change"; json: string };

// A sentence ends at . ! ? ؟ … or ۔ followed by a space (or at the end of a line).
const SENTENCE = /^([\s\S]*?[.!?؟…۔])(\s+)/;

/** Text the voice can read: no Markdown, LaTeX, emoji or stray symbols. */
export function speakable(text: string): string {
  return text
    .replace(/\$\$?[^$]*\$\$?/g, " ")
    .replace(/[*_`#>|~]/g, "")
    .replace(/\p{Extended_Pictographic}/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Board JSON keys (the same as the chat's ```board block). */
const BOARD_KEYS = /^\{\s*"(title|step|math|text|answer|graph|draw)"\s*:/;

/** Are all { } of a JSON text closed? (Brackets inside strings do not count.) */
function closed(json: string): boolean {
  let depth = 0;
  let inString = false;
  for (let i = 0; i < json.length; i++) {
    const c = json[i];
    if (inString) {
      if (c === "\\") i++;
      else if (c === '"') inString = false;
    } else if (c === '"') inString = true;
    else if (c === "{") depth++;
    else if (c === "}") depth--;
  }
  return depth <= 0;
}

/** `@show watercycle {…}` means `@show sim {"type": "watercycle", …}`. */
function visual(kind: string, json: string): { kind: string; json: string } {
  if (["globe", "molecule", "sim", "anatomy"].includes(kind)) return { kind, json };
  return { kind: "sim", json: /"type"\s*:/.test(json) ? json : json.replace(/^\{\s*(?=(\}?))/, (_, end) => `{"type": "${kind}"${end ? "" : ", "}`) };
}

export class TeacherStream {
  private pending = "";
  private inFence = false;
  private expectJson = false;
  /** A command whose JSON goes on over the next lines. */
  private held = "";
  private shown = 0;
  private rescued = 0;

  push(chunk: string): TeacherItem[] {
    const out: TeacherItem[] = [];
    this.pending += chunk;
    let nl: number;
    while ((nl = this.pending.indexOf("\n")) >= 0) {
      const line = this.pending.slice(0, nl);
      this.pending = this.pending.slice(nl + 1);
      this.line(line, out);
    }
    // An unfinished line: speak its finished sentences now, unless it may be a board line.
    const head = this.pending.trimStart();
    if (head && !this.inFence && !this.expectJson && !this.held && !/^[@{`]/.test(head)) {
      let m: RegExpMatchArray | null;
      while ((m = this.pending.match(SENTENCE))) {
        this.say(m[1], out);
        this.pending = this.pending.slice(m[0].length);
      }
    }
    return out;
  }

  /** The stream ended: whatever is left. */
  flush(): TeacherItem[] {
    const out: TeacherItem[] = [];
    const rest = this.pending;
    this.pending = "";
    if (rest.trim()) this.line(rest, out);
    if (this.held) this.command(this.held, out);
    this.held = "";
    return out;
  }

  private line(raw: string, out: TeacherItem[]) {
    // Models sometimes add list marks, quotes or backticks around commands.
    const line = raw.trim().replace(/^[>*\-•]+\s*/, "");
    if (!line) return;
    if (this.held) {
      this.held += ` ${line}`;
      if (closed(this.held) || this.held.length > 6000) {
        this.command(this.held, out);
        this.held = "";
      }
      return;
    }
    if (line.startsWith("```")) {
      this.inFence = !this.inFence;
      return;
    }
    const json = line.replace(/^`+|`+$/g, "").trim();
    if (json.startsWith("@")) {
      this.expectJson = false;
      if (closed(json)) this.command(json, out);
      else this.held = json;
      return;
    }
    if (this.inFence || this.expectJson) {
      this.expectJson = false;
      if (json.startsWith("{")) this.write(json, out);
      return;
    }
    if (BOARD_KEYS.test(json)) {
      this.write(json, out);
      return;
    }
    let rest = line;
    let m: RegExpMatchArray | null;
    while ((m = rest.match(SENTENCE))) {
      this.say(m[1], out);
      rest = rest.slice(m[0].length);
    }
    if (rest.trim()) this.say(rest, out);
  }

  /** A line that starts with @; unknown ones are dropped (never read aloud). */
  private command(line: string, out: TeacherItem[]) {
    const m = line.match(/^@\s*(board|clear|show|change)\b\s*:?\s*([a-z]+)?\s*:?\s*(\{[\s\S]*)?$/i);
    if (!m) return;
    const [, name, kind, json] = m;
    switch (name.toLowerCase()) {
      case "clear":
        out.push({ do: "clear" });
        break;
      case "board":
        if (json) this.write(json, out);
        else this.expectJson = true; // the JSON is on the next line
        break;
      case "show":
        if (!kind || !json) return;
        out.push({ do: "show", ...visual(kind.toLowerCase(), json) });
        this.shown++; // something is shown: no need to rescue spoken math
        break;
      case "change":
        if (json) out.push({ do: "change", json });
    }
  }

  private write(json: string, out: TeacherItem[]) {
    out.push({ do: "board", json });
    this.shown++;
  }

  private say(text: string, out: TeacherItem[]) {
    // The teacher only said its math out loud: put that math on the board anyway.
    if (!this.shown) {
      for (const m of text.matchAll(/\$\$?([^$]+)\$\$?|\\\((.+?)\\\)/g)) {
        const tex = (m[1] ?? m[2] ?? "").trim();
        if (tex && this.rescued++ < 4) out.push({ do: "board", json: JSON.stringify({ math: tex }) });
      }
    }
    const clean = speakable(text);
    if (clean) out.push({ do: "say", text: clean });
  }
}

/** The same item as the teacher wrote it (what the AI is told it already did). */
export function rawItem(item: TeacherItem): string {
  if (item.do === "say") return item.text;
  if (item.do === "clear") return "@clear";
  return `@${item.do} ${item.do === "show" ? `${item.kind} ` : ""}${item.json}`;
}

/** Board JSON lines → the board format the chalkboard component reads. */
export function boardRaw(lines: string[]): string {
  return lines.map((l) => `${l}\n`).join("");
}

/** The same word, or one that a listener easily takes for it. */
function alike(a: string, b: string): boolean {
  if (a === b) return true;
  const allowed = Math.min(a.length, b.length) < 4 ? 0 : Math.max(a.length, b.length) < 7 ? 1 : 2;
  if (!allowed || Math.abs(a.length - b.length) > allowed) return false;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next.push(Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)));
    }
    row = next;
  }
  return row[b.length] <= allowed;
}

/**
 * Rough "is this just the teacher's own voice coming back through the mic?" check.
 * `unfinished`: the words are still arriving, so the last one may be cut off.
 */
export function soundsLikeEcho(heard: string, spoken: string, unfinished = false): boolean {
  const norm = (s: string) =>
    s
      .replace(/[ً-ٟ\u200c]/g, "")
      .replace(/[^\p{L}\p{N}\s]/gu, "")
      .replace(/\s+/g, " ")
      .trim();
  const h = norm(heard);
  if (!h) return true;
  const words = h.split(" ");
  const said = norm(spoken).split(" ");
  const found = words.filter((w, i) =>
    said.some((s) => alike(w, s) || (unfinished && i === words.length - 1 && s.startsWith(w))),
  ).length;
  return words.length >= 2 ? found / words.length >= 0.6 : found === 1;
}
