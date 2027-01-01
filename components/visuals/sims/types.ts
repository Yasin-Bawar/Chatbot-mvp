/** One short result under an experiment, e.g. «برد ۴۰٫۸ m». */
export interface Readout {
  label: string;
  value: string;
  unit?: string;
  tone?: "accent" | "warn";
}

export interface SimProps {
  p: Record<string, number>;
  playing: boolean;
  /** Changes when the student presses "again". */
  run: number;
  /** The subject colour (physics blue, chemistry violet). */
  accent: string;
  substance?: { name: string; melt: number; boil: number };
  /** For the reaction experiment. */
  equation?: string;
  /** For the graph: its formula. */
  fn?: string;
  /** Parts the teacher points out or the student tapped (lib/visuals/parts.ts). */
  sel: string[];
  /** The student tapped a part. */
  pick: (id: string) => void;
  /** Whether names are written on the picture. */
  names: boolean;
}
