/** The 3D teachers a student can choose from; each is drawn in its own style. `man`: speaks with a man's voice. */
export const CAST = [
  { id: "ahmad", name: "استاد احمد", style: "کارتونی نرم", man: true },
  { id: "navid", name: "استاد نوید", style: "کتاب فکاهی", man: true },
  { id: "baba", name: "بابه کریم", style: "عروسکی", man: true },
  { id: "zahra", name: "معلم زهرا", style: "کاغذی", man: false },
  { id: "maryam", name: "معلم مریم", style: "طبیعی", man: false },
  { id: "robot", name: "چراغ", style: "روبات", man: false },
] as const;

export type CastId = (typeof CAST)[number]["id"];
export const DEFAULT_CAST: CastId = "ahmad";

export const castById = (id: string | undefined) => CAST.find((c) => c.id === id) ?? CAST[0];
