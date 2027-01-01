import { BRAND } from "./brand";
import type { SimGroup } from "./visuals/explore";
import type { VisualKind } from "./visuals/types";

/**
 * Voice teachers on the «معلم‌ها» page: one friendly 3D character that teaches
 * every subject, with its own colour, chest sign, first topics and 3D visuals.
 */

export type TeacherId =
  | "cheragh"
  | "math"
  | "physics"
  | "chemistry"
  | "biology"
  | "geography"
  | "history"
  | "english"
  | "dari"
  | "pashto";

export interface Teacher {
  id: TeacherId;
  subject: string;
  /** What the student sees and hears. */
  name: string;
  intro: string;
  color: string;
  /** Written on the character's chest. */
  sign: string;
  /** Lessons to start with one tap. */
  topics: string[];
  /** 3D visuals this teacher may put on the stage. */
  visuals: VisualKind[];
  /** Which live experiments, when `visuals` has "sim". The first one is the example in its instructions. */
  sims?: SimGroup[];
  ready: boolean;
}

export const TEACHERS: Teacher[] = [
  {
    id: "cheragh",
    subject: "همه مضمون‌ها",
    name: `گفتگو با ${BRAND.name}`,
    intro: "هر سوالی از هر مضمونی دارید، با صدا بپرسید.",
    color: "#4F46E5",
    sign: "؟",
    topics: ["جمع کسرها چطور است؟", "باران چطور ساخته می‌شود؟", "قلب من چطور کار می‌کند؟"],
    visuals: ["globe", "molecule", "sim", "anatomy"],
    sims: ["physics", "chemistry", "math", "space", "life", "earth"],
    ready: true,
  },
  {
    id: "math",
    subject: "ریاضی",
    name: "معلم ریاضی",
    intro: "معادله، کسر، گراف و شکل‌های سه‌بعدی، قدم به قدم.",
    color: "#4338CA",
    sign: "√x",
    topics: ["معادله درجه دوم", "جمع و تفریق کسرها", "حجم استوانه"],
    visuals: ["sim"],
    sims: ["math"],
    ready: true,
  },
  {
    id: "physics",
    subject: "فزیک",
    name: "معلم فزیک",
    intro: "حرکت، قوه، برق، نور و فضا، با آزمایش زنده.",
    color: "#0284C7",
    sign: "F=ma",
    topics: ["پرتاب توپ", "قانون اوم", "نظام شمسی"],
    visuals: ["sim"],
    sims: ["physics", "space"],
    ready: true,
  },
  {
    id: "chemistry",
    subject: "کیمیا",
    name: "معلم کیمیا",
    intro: "اتوم، مالیکول و تعامل، با مدل سه‌بعدی.",
    color: "#0F766E",
    sign: "H₂O",
    topics: ["مالیکول آب", "ساختمان اتوم", "تیزاب و قلوی"],
    visuals: ["molecule", "sim"],
    sims: ["chemistry"],
    ready: true,
  },
  {
    id: "biology",
    subject: "بیولوژی",
    name: "معلم بیولوژی",
    intro: "بدن انسان، حجره و نبات، با مدل سه‌بعدی.",
    color: "#15803D",
    sign: "DNA",
    topics: ["قلب و گردش خون", "حجره حیوانی و نباتی", "ترکیب ضیایی"],
    visuals: ["anatomy", "sim"],
    sims: ["life"],
    ready: true,
  },
  {
    id: "geography",
    subject: "جغرافیه و تاریخ",
    name: "معلم جغرافیه",
    intro: "کشورها، ولایت‌ها، زلزله و آتشفشان، روی کره زمین.",
    color: "#B45309",
    sign: "N",
    topics: ["افغانستان و همسایه‌ها", "ولایت‌های افغانستان", "زلزله چطور می‌شود؟"],
    visuals: ["globe", "sim"],
    sims: ["earth", "space"],
    ready: true,
  },
  {
    id: "history",
    subject: "تاریخ",
    name: "معلم تاریخ",
    intro: "امپراتوری‌ها، شاهان و جنگ‌ها، با نقشه هر سال.",
    color: "#92400E",
    sign: "۱۷۴۷",
    topics: ["قلمرو احمد شاه بابا", "امپراتوری کوشانی", "راه ابریشم"],
    visuals: ["globe"],
    ready: true,
  },
  {
    id: "english",
    subject: "انگلیسی",
    name: "معلم انگلیسی",
    intro: "مکالمه، گرامر و لغت با تمرین گفتاری.",
    color: "#BE185D",
    sign: "ABC",
    topics: ["معرفی خود به انگلیسی", "Present simple", "لغت‌های مکتب"],
    visuals: [],
    ready: true,
  },
  {
    id: "dari",
    subject: "دری",
    name: "معلم دری",
    intro: "خواندن، نوشتن، گرامر و ادبیات.",
    color: "#B91C1C",
    sign: "الف",
    topics: ["اسم و فعل", "نوشتن یک انشا", "یک شعر از مولانا"],
    visuals: [],
    ready: true,
  },
  {
    id: "pashto",
    subject: "پشتو",
    name: "د پښتو ښوونکی",
    intro: "ډېر ژر",
    color: "#7C3AED",
    sign: "ښ",
    topics: [],
    visuals: [],
    ready: false,
  },
];

export function teacherById(id: string | null | undefined): Teacher | null {
  return TEACHERS.find((t) => t.id === id && t.ready) ?? null;
}
