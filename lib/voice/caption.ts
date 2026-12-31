/** Cuts a sentence into pieces that each fit on one caption line, of about equal length. */
export function splitCaption(text: string, width: number, measure: (s: string) => number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const total = measure(words.join(" "));
  if (width <= 0 || total <= width || words.length < 2) return [words.join(" ")];
  const target = Math.min(width, (total / Math.ceil(total / (width * 0.94))) * 1.06);
  const pieces: string[] = [];
  let line = "";
  for (const word of words) {
    const longer = line ? `${line} ${word}` : word;
    if (line && measure(longer) > target) {
      pieces.push(line);
      line = word;
    } else line = longer;
  }
  if (line) pieces.push(line);
  return pieces;
}

/** Which piece is being said when `progress` (0–1) of the sentence has been spoken. */
export function pieceAt(pieces: string[], progress: number): number {
  const letters = pieces.reduce((n, p) => n + p.length, 0) * progress;
  let sum = 0;
  for (let i = 0; i < pieces.length; i++) {
    sum += pieces[i].length;
    if (letters < sum) return i;
  }
  return pieces.length - 1;
}
