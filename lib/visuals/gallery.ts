import { SYSTEMS } from "./anatomy";
import { EMPIRES, nameFor, yearLabel } from "./history";
import { PRESETS } from "./molecules";
import { SIM_TITLES } from "./physics";
import { STORIES } from "./stories";
import type { SimType, VisualKind } from "./types";

/**
 * Everything on the «نمایش‌ها» page: every 3D visual and experiment, ready to
 * open without asking the teacher (so it costs no AI credit). Each item is the same
 * JSON the teacher would write in a ```globe / ```molecule / ```sim / ```anatomy block.
 */

export type GallerySubject = "math" | "space" | "geography" | "history" | "physics" | "chemistry" | "biology";

export interface GalleryItem {
  id: string;
  subject: GallerySubject;
  /** A smaller heading inside the subject (e.g. «مولکول‌ها»). */
  group?: string;
  title: string;
  /** A few words under the title. */
  hint: string;
  kind: VisualKind;
  data: Record<string, unknown>;
}

export const GALLERY_SUBJECTS: { id: GallerySubject; name: string }[] = [
  { id: "math", name: "ریاضی" },
  { id: "space", name: "فضا" },
  { id: "geography", name: "جغرافیه" },
  { id: "history", name: "تاریخ" },
  { id: "physics", name: "فزیک" },
  { id: "chemistry", name: "کیمیا" },
  { id: "biology", name: "بیولوژی" },
];

const PHYSICS_SIMS: [SimType, string][] = [
  ["projectile", "زاویه و سرعت پرتاب"],
  ["freefall", "توپ و پَر، با هوا و بی‌هوا"],
  ["pendulum", "دوره و طول ریسمان"],
  ["spring", "نوسان با گراف زنده"],
  ["incline", "قوه‌ها و اصطکاک"],
  ["collision", "مومنتم دو گادی"],
  ["circuit", "ولتاژ، جریان و مقاومت"],
  ["wave", "فریکونسی و طول موج"],
  ["lens", "تصویر حقیقی و مجازی"],
  ["refraction", "شکست نور و انعکاس کامل"],
];

const CHEMISTRY_SIMS: [SimType, string, Record<string, unknown>][] = [
  ["atom", "پروتون، نیوترون و الکترون", { element: "C" }],
  ["reaction", "حرکت اتوم‌ها در تعامل", { reaction: "methane", title: "سوختن میتان" }],
  ["states", "جامد، مایع و گاز", {}],
  ["ph", "تیزاب، خنثی و قلوی", { params: { ph: 3 } }],
  ["gas", "فشار، حجم و درجه حرارت", {}],
];

type Sim = [id: string, title: string, hint: string, data: { type: SimType } & Record<string, unknown>];
const NEW_SIMS: [GallerySubject, string | undefined, Sim[]][] = [
  [
    "math",
    "شکل‌های سه‌بعدی",
    [
      ["cube", SIM_TITLES.cube, "حجم، سطح و باز کردن", { type: "cube" }],
      ["box", SIM_TITLES.box, "طول، عرض و ارتفاع", { type: "box" }],
      ["cylinder", SIM_TITLES.cylinder, "دو دایره و یک مستطیل", { type: "cylinder" }],
      ["cone", SIM_TITLES.cone, "یک سوم استوانه", { type: "cone" }],
      ["pyramid", SIM_TITLES.pyramid, "قاعده و چهار مثلث", { type: "pyramid" }],
      ["sphere", SIM_TITLES.sphere, "کره در داخل استوانه", { type: "sphere" }],
    ],
  ],
  [
    "math",
    "گراف، کسر و هندسه",
    [
      ["graph", "گراف خط مستقیم", "میل و عرض از مبدا", { type: "graph", title: "گراف خط مستقیم", fn: "a*x + b", params: { a: 2, b: 1 } }],
      ["graph-parabola", "گراف درجه دوم", "پارابولا با a، b و c", { type: "graph", title: "گراف درجه دوم", fn: "a*x^2 + b*x + c", params: { a: 1, b: -2, c: -3 } }],
      ["graph-sine", "موج ساین", "ارتفاع و تکرار موج", { type: "graph", title: "موج ساین", fn: "a*sin(b*x)", params: { a: 3, b: 1 } }],
      ["fraction", SIM_TITLES.fraction, "مقایسه، جمع و تفریق", { type: "fraction" }],
      ["circle", SIM_TITLES.circle, "دایره می‌غلتد و محیطش پیدا می‌شود", { type: "circle" }],
      ["pythagoras", SIM_TITLES.pythagoras, "دو مربع در یک مربع", { type: "pythagoras" }],
      ["trig", SIM_TITLES.trig, "از دایره تا موج", { type: "trig" }],
    ],
  ],
  [
    "space",
    "نمایش‌های زنده",
    [
      ["solar", SIM_TITLES.solar, "هشت سیاره؛ روی هر کدام بزنید", { type: "solar" }],
      ["daynight", SIM_TITLES.daynight, "کابل و نیویارک", { type: "daynight" }],
      ["seasons", SIM_TITLES.seasons, "کجی محور زمین", { type: "seasons" }],
      ["moon", SIM_TITLES.moon, "از ماه نو تا بدر", { type: "moon" }],
      ["eclipse", "کسوف", "آفتاب‌گرفتگی", { type: "eclipse", title: "کسوف" }],
      ["eclipse-lunar", "خسوف", "مهتاب‌گرفتگی", { type: "eclipse", title: "خسوف", params: { lunar: 1 } }],
    ],
  ],
  [
    "geography",
    "زمین و طبیعت",
    [
      ["layers", SIM_TITLES.layers, "از قشر تا هسته", { type: "layers" }],
      ["earthquake", SIM_TITLES.earthquake, "بزرگی، عمق و موج‌ها", { type: "earthquake" }],
      ["volcano", SIM_TITLES.volcano, "ماگما، گدازه و خاکستر", { type: "volcano" }],
      ["watercycle", SIM_TITLES.watercycle, "تبخیر، ابر، باران و دریا", { type: "watercycle" }],
      ["climate", SIM_TITLES.climate, "حاره، معتدل و قطبی", { type: "climate" }],
    ],
  ],
  [
    "biology",
    "حجره و نبات",
    [
      ["cell", "حجره حیوانی", "هسته، غشا و مایتوکاندریا", { type: "cell", title: "حجره حیوانی" }],
      ["cell-plant", "حجره نباتی", "دیوار، کلوروپلاست و واکیول", { type: "cell", title: "حجره نباتی", params: { plant: 1 } }],
      ["photosynthesis", SIM_TITLES.photosynthesis, "نور، آب و CO₂", { type: "photosynthesis" }],
      ["flower", SIM_TITLES.flower, "گلبرگ، گرده و تخمدان", { type: "flower" }],
    ],
  ],
];
const newSims = (subject: GallerySubject): GalleryItem[] => [
  ...NEW_SIMS.filter(([s]) => s === subject).flatMap(([, group, list]) =>
    list.map(([id, title, hint, data]): GalleryItem => ({ id: `sim-${id}`, subject, group, title, hint, kind: "sim", data })),
  ),
  ...STORIES.filter((s) => s.subject === subject),
];

/** The first part of the list: Afghanistan and its neighbours. */
const REGION = EMPIRES.slice(0, EMPIRES.findIndex((e) => e.id === "egypt"));
const WORLD = EMPIRES.slice(REGION.length);

export const GALLERY: GalleryItem[] = [
  ...newSims("math"),
  ...newSims("space"),
  {
    id: "globe-earth",
    subject: "geography",
    title: "کره زمین",
    hint: "تصویر ماهواره‌ای، کوه‌ها و دریاها",
    kind: "globe",
    data: { title: "کره زمین", rivers: true, zoom: 1 },
  },
  {
    id: "globe-countries",
    subject: "geography",
    title: "کشورهای جهان",
    hint: "نام و بیرق هر کشور",
    kind: "globe",
    data: { title: "کشورهای جهان", countries: true, zoom: 1, focus: { lat: 30, lon: 60 } },
  },
  {
    id: "globe-afghanistan",
    subject: "geography",
    title: "افغانستان و همسایه‌ها",
    hint: "همسایه‌ها، شهرها و دریاها",
    kind: "globe",
    data: {
      title: "افغانستان و همسایه‌ها",
      focus: { lat: 34, lon: 66 },
      zoom: 3,
      rivers: true,
      highlight: ["Afghanistan", "Iran", "Pakistan", "Tajikistan", "Uzbekistan", "Turkmenistan", "China"],
      markers: [
        { lat: 34.53, lon: 69.17, label: "کابل" },
        { lat: 34.35, lon: 62.2, label: "هرات" },
        { lat: 36.71, lon: 67.11, label: "مزار شریف" },
        { lat: 31.61, lon: 65.71, label: "کندهار" },
      ],
    },
  },
  {
    id: "globe-provinces",
    subject: "geography",
    title: "ولایت‌های افغانستان",
    hint: "نام و سرحد ۳۴ ولایت",
    kind: "globe",
    data: { title: "ولایت‌های افغانستان", provinces: true },
  },
  ...newSims("geography"),
  ...REGION.map(
    (e): GalleryItem => ({
      id: `history-${e.id}`,
      subject: "history",
      group: "افغانستان و منطقه",
      title: e.id === "afghanistan" ? "امارت و پادشاهی افغانستان" : e.fa,
      hint: `از ${yearLabel(e.years[0])} تا ${yearLabel(e.years[1])}`,
      kind: "globe",
      data: { title: e.fa, empires: [e.id] },
    }),
  ),
  {
    id: "history-afghan-timeline",
    subject: "history",
    group: "افغانستان و منطقه",
    title: "از هوتکیان تا جمهوریت",
    hint: "نقشه هر سال از ۱۷۰۹ تا ۱۹۷۳",
    kind: "globe",
    data: { title: "از هوتکیان تا جمهوریت", empires: ["hotak", "durrani", "afghanistan"], year: 1762 },
  },
  {
    id: "history-durrani-story",
    subject: "history",
    group: "قدم به قدم",
    title: "داستان امپراتوری درانی",
    hint: "قدم به قدم از ۱۷۴۷ تا ۱۸۲۳",
    kind: "globe",
    data: {
      title: "داستان امپراتوری درانی",
      empires: ["durrani"],
      year: 1747,
      steps: [
        { text: "**۱۷۴۷:** بزرگان در کندهار جمع شدند و احمد شاه را به پادشاهی برگزیدند.", year: 1747 },
        {
          text: "**۱۷۶۱:** احمد شاه بابا در جنگ پانی‌پت، نزدیک دهلی، پیروز شد.",
          year: 1761,
          add: {
            arrows: [{ points: [[31.61, 65.71], [34.01, 71.58], [31.55, 74.34], [29.39, 76.97]], label: "لشکر احمد شاه" }],
            markers: [{ lat: 29.39, lon: 76.97, label: "پانی‌پت", color: "#dc2626" }],
          },
        },
        { text: "**۱۷۷۲:** احمد شاه بابا درگذشت و پسرش تیمور شاه پادشاه شد. او پایتخت را از کندهار به کابل آورد.", year: 1772, remove: ["arrows", "پانی‌پت"] },
        { text: "**۱۷۹۳:** تیمور شاه درگذشت. پسرانش بر سر تخت با هم جنگیدند و دولت ضعیف شد.", year: 1793 },
        { text: "**۱۸۲۳:** از امپراتوری بزرگ فقط بخش کوچکی ماند. چند سال بعد، امارت افغانستان آغاز شد.", year: 1823 },
      ],
    },
  },
  ...newSims("history"),
  ...WORLD.map(
    (e): GalleryItem => ({
      id: `history-${e.id}`,
      subject: "history",
      group: "جهان",
      title: nameFor(e, e.peak),
      hint: `از ${yearLabel(e.years[0])} تا ${yearLabel(e.years[1])}`,
      kind: "globe",
      data: { title: nameFor(e, e.peak), empires: [e.id] },
    }),
  ),
  {
    id: "globe-silk-road",
    subject: "history",
    group: "جهان",
    title: "راه ابریشم",
    hint: "از چین تا روم، از راه افغانستان",
    kind: "globe",
    data: {
      title: "راه ابریشم",
      focus: { lat: 38, lon: 66 },
      zoom: 2,
      markers: [
        { lat: 34.34, lon: 108.94, label: "شیان" },
        { lat: 39.47, lon: 75.99, label: "کاشغر" },
        { lat: 39.65, lon: 66.96, label: "سمرقند" },
        { lat: 36.76, lon: 66.9, label: "بلخ" },
        { lat: 33.31, lon: 44.36, label: "بغداد" },
        { lat: 41.01, lon: 28.98, label: "استانبول" },
      ],
      routes: [
        {
          label: "راه ابریشم",
          points: [
            [34.34, 108.94],
            [39.47, 75.99],
            [39.65, 66.96],
            [36.76, 66.9],
            [35.69, 51.39],
            [33.31, 44.36],
            [41.01, 28.98],
          ],
        },
      ],
    },
  },
  ...PHYSICS_SIMS.map(
    ([type, hint]): GalleryItem => ({
      id: `sim-${type}`,
      subject: "physics",
      title: SIM_TITLES[type],
      hint,
      kind: "sim",
      data: { type },
    }),
  ),
  ...CHEMISTRY_SIMS.map(
    ([type, hint, extra]): GalleryItem => ({
      id: `sim-${type}`,
      subject: "chemistry",
      group: "آزمایش‌ها",
      title: (extra.title as string | undefined) ?? SIM_TITLES[type],
      hint,
      kind: "sim",
      data: { type, ...extra },
    }),
  ),
  ...Object.entries(PRESETS).map(
    ([key, p]): GalleryItem => ({
      id: `molecule-${key}`,
      subject: "chemistry",
      group: "مولکول‌های سه‌بعدی",
      title: p.title,
      hint: p.formula.replace(/_(\d+)/g, (_, d: string) => [...d].map((c) => "₀₁₂₃₄₅₆₇₈₉"[+c]).join("")),
      kind: "molecule",
      data: { preset: key },
    }),
  ),
  {
    id: "body-all",
    subject: "biology",
    title: "بدن انسان",
    hint: "تمام بدن؛ روی هر عضو بزنید",
    kind: "anatomy",
    data: { title: "بدن انسان" },
  },
  ...SYSTEMS.map(
    (s): GalleryItem => ({
      id: `body-${s.key}`,
      subject: "biology",
      title: s.name,
      hint: s.note,
      kind: "anatomy",
      data: { title: s.name, system: s.key },
    }),
  ),
  ...newSims("biology"),
];
