/**
 * The empires and states the globe can draw with their real old borders. The shapes
 * are in public/data/history/<id>.json, built by scripts/build-history.mjs from
 * Cliopatria (Seshat Global History Databank, CC BY 4.0). Old borders are always
 * approximate; the map says so.
 *
 * Years: negative = before Christ. No imports with side effects: the build script
 * reads this file too.
 */

export interface Seat {
  fa: string;
  lat: number;
  lon: number;
  /** First year as the capital (for states that moved it). */
  from?: number;
}

export interface Empire {
  id: string;
  fa: string;
  en: string;
  /** Beginning and end, as in school books. */
  years: [number, number];
  /** The year to show when none is asked for (its greatest extent). */
  peak: number;
  color: string;
  seats: Seat[];
  /** Its later names, for states that changed them. */
  renamed?: { from: number; fa: string }[];
  /** Other names it may be called by (Dari or English). */
  aliases?: string[];
  /** Where its name is written, when the middle of the largest part is not a good place. */
  labelAt?: [number, number];
}

export const EMPIRES: Empire[] = [
  // Afghanistan and its neighbours
  { id: "achaemenid", fa: "هخامنشیان", en: "Achaemenid Empire", years: [-550, -330], peak: -490, color: "#b45309", seats: [{ fa: "تخت جمشید", lat: 29.93, lon: 52.89 }], aliases: ["persian empire", "پارس", "هخامنشی"] },
  { id: "alexander", fa: "امپراتوری اسکندر", en: "Empire of Alexander the Great", years: [-336, -323], peak: -323, color: "#7c3aed", seats: [{ fa: "بابل", lat: 32.54, lon: 44.42 }], aliases: ["macedonian empire", "macedonia", "اسکندر مقدونی", "اسکندر", "مقدونیه"] },
  { id: "seleucid", fa: "سلوکیان", en: "Seleucid Empire", years: [-312, -63], peak: -300, color: "#2563eb", seats: [{ fa: "سلوکیه", lat: 33.09, lon: 44.52 }], aliases: ["seleucids"] },
  { id: "maurya", fa: "امپراتوری موریا", en: "Maurya Empire", years: [-321, -185], peak: -260, color: "#db2777", seats: [{ fa: "پاتلی‌پوترا", lat: 25.61, lon: 85.14 }], aliases: ["mauryan empire", "موریایی‌ها", "مائوریا", "آشوکا"] },
  { id: "bactria", fa: "یونان و باختری", en: "Greco-Bactrian Kingdom", years: [-250, -125], peak: -168, color: "#0891b2", seats: [{ fa: "باختر (بلخ)", lat: 36.76, lon: 66.9 }], aliases: ["bactria", "greco-bactria", "باختر", "یونان باختری"] },
  { id: "parthian", fa: "اشکانیان", en: "Parthian Empire", years: [-247, 224], peak: -90, color: "#65a30d", seats: [{ fa: "تیسفون", lat: 33.09, lon: 44.58 }], aliases: ["parthia", "arsacid empire", "پارت‌ها", "اشکانی"] },
  { id: "kushan", fa: "کوشانیان", en: "Kushan Empire", years: [30, 240], peak: 140, color: "#d97706", seats: [{ fa: "کاپیسا (بگرام)", lat: 34.99, lon: 69.31 }], aliases: ["kushans", "کوشانی", "کوشانی‌ها", "کنیشکا"] },
  { id: "sasanian", fa: "ساسانیان", en: "Sasanian Empire", years: [224, 651], peak: 620, color: "#be123c", seats: [{ fa: "تیسفون", lat: 33.09, lon: 44.58 }], aliases: ["sassanid empire", "sassanian empire", "ساسانی"] },
  { id: "hephthalite", fa: "یفتلیان", en: "Hephthalite Empire", years: [440, 560], peak: 500, color: "#0d9488", seats: [{ fa: "کندز", lat: 36.73, lon: 68.87 }], aliases: ["hephthalites", "white huns", "یفتلی", "یفتلی‌ها", "هپتالیان"] },
  { id: "kabulshahi", fa: "کابل‌شاهان", en: "Kabul Shahi", years: [665, 870], peak: 740, color: "#4f46e5", seats: [{ fa: "کابل", lat: 34.53, lon: 69.17 }], aliases: ["turk shahis", "kabul shahis", "کابلشاهان", "کابل شاهان"] },
  { id: "umayyad", fa: "خلافت اموی", en: "Umayyad Caliphate", years: [661, 750], peak: 740, color: "#15803d", seats: [{ fa: "دمشق", lat: 33.51, lon: 36.29 }], aliases: ["umayyads", "امویان"] },
  { id: "abbasid", fa: "خلافت عباسی", en: "Abbasid Caliphate", years: [750, 1258], peak: 786, color: "#1e293b", seats: [{ fa: "بغداد", lat: 33.31, lon: 44.37, from: 762 }], aliases: ["abbasids", "عباسیان"] },
  { id: "saffarid", fa: "صفاریان", en: "Saffarid Dynasty", years: [861, 1003], peak: 898, color: "#c2410c", seats: [{ fa: "زرنج", lat: 30.96, lon: 61.86 }], aliases: ["saffarids", "صفاری", "یعقوب لیث"] },
  { id: "samanid", fa: "سامانیان", en: "Samanid Empire", years: [819, 999], peak: 930, color: "#0369a1", seats: [{ fa: "بخارا", lat: 39.77, lon: 64.42 }], aliases: ["samanids", "سامانی"] },
  { id: "ghaznavid", fa: "غزنویان", en: "Ghaznavid Empire", years: [977, 1186], peak: 1030, color: "#0f766e", seats: [{ fa: "غزنی", lat: 33.55, lon: 68.42 }], aliases: ["ghaznavids", "غزنوی", "محمود غزنوی"] },
  { id: "seljuk", fa: "سلجوقیان", en: "Great Seljuk Empire", years: [1037, 1194], peak: 1090, color: "#1d4ed8", seats: [{ fa: "اصفهان", lat: 32.65, lon: 51.67 }], aliases: ["seljuks", "seljuq empire", "سلجوقی"] },
  { id: "ghurid", fa: "غوریان", en: "Ghurid Empire", years: [1148, 1215], peak: 1203, color: "#9333ea", seats: [{ fa: "فیروزکوه", lat: 34.4, lon: 64.52 }], aliases: ["ghurids", "ghorid empire", "غوری", "غوری‌ها"] },
  { id: "khwarazm", fa: "خوارزمشاهیان", en: "Khwarazmian Empire", years: [1077, 1231], peak: 1218, color: "#b91c1c", seats: [{ fa: "گرگانج", lat: 42.33, lon: 59.15 }], aliases: ["khwarezmid empire", "khwarezmian empire", "خوارزمشاهی"] },
  { id: "mongol", fa: "امپراتوری مغول", en: "Mongol Empire", years: [1206, 1368], peak: 1285, color: "#a16207", seats: [{ fa: "قراقروم", lat: 47.2, lon: 102.84 }], aliases: ["mongols", "چنگیزخان", "چنگیز خان", "مغول‌ها"] },
  { id: "kart", fa: "آل کرت", en: "Kart Dynasty", years: [1245, 1381], peak: 1360, color: "#0e7490", seats: [{ fa: "هرات", lat: 34.34, lon: 62.2 }], aliases: ["kartids", "kurt dynasty", "آل کرت هرات"] },
  { id: "timurid", fa: "تیموریان", en: "Timurid Empire", years: [1370, 1507], peak: 1405, color: "#0284c7", seats: [{ fa: "سمرقند", lat: 39.65, lon: 66.96 }, { fa: "هرات", lat: 34.34, lon: 62.2, from: 1405 }], aliases: ["timurids", "تیموری", "تیمور"] },
  { id: "mughal", fa: "مغول‌های هند (بابریان)", en: "Mughal Empire", years: [1526, 1857], peak: 1690, color: "#16a34a", seats: [{ fa: "آگره", lat: 27.18, lon: 78.02 }, { fa: "دهلی", lat: 28.65, lon: 77.23, from: 1648 }], aliases: ["mughals", "بابریان", "گورکانیان", "بابر"] },
  { id: "safavid", fa: "صفویان", en: "Safavid Empire", years: [1501, 1736], peak: 1620, color: "#e11d48", seats: [{ fa: "تبریز", lat: 38.08, lon: 46.29 }, { fa: "قزوین", lat: 36.27, lon: 50.0, from: 1555 }, { fa: "اصفهان", lat: 32.65, lon: 51.67, from: 1598 }], aliases: ["safavids", "safavid dynasty", "صفوی"] },
  { id: "hotak", fa: "هوتکیان", en: "Hotak Dynasty", years: [1709, 1738], peak: 1728, color: "#ca8a04", seats: [{ fa: "کندهار", lat: 31.61, lon: 65.71 }, { fa: "اصفهان", lat: 32.65, lon: 51.67, from: 1722 }], aliases: ["hotaki dynasty", "hotaki empire", "hotaks", "هوتکی", "میرویس هوتک"] },
  { id: "afsharid", fa: "افشاریان", en: "Afsharid Empire", years: [1736, 1756], peak: 1744, color: "#7e22ce", seats: [{ fa: "مشهد", lat: 36.3, lon: 59.6 }], aliases: ["afsharid iran", "nader shah", "نادر افشار", "نادرشاه"] },
  { id: "durrani", fa: "امپراتوری درانی", en: "Durrani Empire", years: [1747, 1823], peak: 1762, color: "#0d9488", seats: [{ fa: "کندهار", lat: 31.61, lon: 65.71 }, { fa: "کابل", lat: 34.53, lon: 69.17, from: 1776 }], aliases: ["afghan empire", "sadozai kingdom", "درانی", "درانیان", "سدوزایی", "احمد شاه بابا", "احمد شاه درانی", "ابدالی"] },
  { id: "sikh", fa: "امپراتوری سیک", en: "Sikh Empire", years: [1799, 1849], peak: 1840, color: "#ea580c", seats: [{ fa: "لاهور", lat: 31.55, lon: 74.34 }], aliases: ["sikhs", "سیک‌ها", "رنجیت سنگ"] },
  { id: "afghanistan", fa: "امارت افغانستان", en: "Emirate of Afghanistan", years: [1823, 1973], peak: 1900, color: "#047857", seats: [{ fa: "کابل", lat: 34.53, lon: 69.17 }], renamed: [{ from: 1926, fa: "پادشاهی افغانستان" }], aliases: ["emirate of kabul", "kingdom of afghanistan", "barakzai dynasty", "امارت افغانستان", "بارکزایی", "پادشاهی افغانستان"] },
  // The rest of the world
  { id: "egypt", fa: "مصر باستان", en: "Ancient Egypt", years: [-3000, -1069], peak: -1400, color: "#ca8a04", seats: [{ fa: "ممفیس", lat: 29.85, lon: 31.25 }, { fa: "تبس", lat: 25.7, lon: 32.64, from: -1550 }], aliases: ["new kingdom of egypt", "old kingdom of egypt", "مصر قدیم", "فرعون‌ها"] },
  { id: "indus", fa: "تمدن دره سند", en: "Indus Valley Civilization", years: [-2600, -1900], peak: -2300, color: "#0e7490", seats: [{ fa: "موهنجودارو", lat: 27.33, lon: 68.14 }, { fa: "هاراپا", lat: 30.63, lon: 72.86 }], aliases: ["harappan civilization", "harappa", "تمدن سند", "هاراپا"] },
  { id: "babylon", fa: "بابل", en: "Babylonia", years: [-1800, -539], peak: -570, color: "#4338ca", seats: [{ fa: "بابل", lat: 32.54, lon: 44.42 }], aliases: ["neo-babylonian empire", "babylon", "حمورابی"] },
  { id: "assyria", fa: "آشور", en: "Neo-Assyrian Empire", years: [-911, -609], peak: -670, color: "#9f1239", seats: [{ fa: "نینوا", lat: 36.36, lon: 43.15 }], aliases: ["assyrian empire", "assyria", "آشوریان"] },
  { id: "greece", fa: "یونان باستان", en: "Greek City-States", years: [-800, -338], peak: -450, color: "#2563eb", seats: [{ fa: "آتن", lat: 37.98, lon: 23.73 }, { fa: "سپارت", lat: 37.08, lon: 22.43 }], aliases: ["ancient greece", "یونان قدیم"], labelAt: [39.2, 22] },
  { id: "rome", fa: "جمهوری روم", en: "Roman Empire", years: [-509, 395], peak: 117, color: "#b91c1c", seats: [{ fa: "روم", lat: 41.89, lon: 12.49 }], renamed: [{ from: -27, fa: "امپراتوری روم" }], aliases: ["roman republic", "امپراتوری روم", "روم", "روم باستان"], labelAt: [41.9, 12.5] },
  { id: "byzantine", fa: "روم شرقی (بیزانس)", en: "Byzantine Empire", years: [395, 1453], peak: 560, color: "#7c3aed", seats: [{ fa: "قسطنطنیه", lat: 41.01, lon: 28.98 }], aliases: ["eastern roman empire", "بیزانس", "روم شرقی"], labelAt: [39.3, 32] },
  { id: "han", fa: "سلسله هان چین", en: "Han Dynasty", years: [-206, 220], peak: 91, color: "#dc2626", seats: [{ fa: "چانگ‌آن", lat: 34.3, lon: 108.9 }], aliases: ["han china", "چین هان"] },
  { id: "tang", fa: "سلسله تانگ چین", en: "Tang Dynasty", years: [618, 907], peak: 661, color: "#c026d3", seats: [{ fa: "چانگ‌آن", lat: 34.3, lon: 108.9 }], aliases: ["tang china", "چین تانگ"] },
  { id: "qing", fa: "سلسله چینگ چین", en: "Qing Dynasty", years: [1644, 1911], peak: 1805, color: "#eab308", seats: [{ fa: "پکن", lat: 39.9, lon: 116.4 }], aliases: ["qing china", "چین چینگ"] },
  { id: "ottoman", fa: "امپراتوری عثمانی", en: "Ottoman Empire", years: [1299, 1922], peak: 1683, color: "#15803d", seats: [{ fa: "بورسا", lat: 40.18, lon: 29.06 }, { fa: "استانبول", lat: 41.01, lon: 28.98, from: 1453 }], aliases: ["ottomans", "عثمانی", "عثمانیان"] },
  { id: "spain", fa: "امپراتوری هسپانیه", en: "Spanish Empire", years: [1492, 1898], peak: 1800, color: "#ea580c", seats: [{ fa: "مادرید", lat: 40.42, lon: -3.7 }], aliases: ["spain empire", "امپراتوری اسپانیا"] },
  { id: "napoleon", fa: "فرانسه ناپلئون", en: "First French Empire", years: [1804, 1815], peak: 1811, color: "#1d4ed8", seats: [{ fa: "پاریس", lat: 48.86, lon: 2.35 }], aliases: ["french empire", "napoleonic france", "ناپلئون"] },
  { id: "russia", fa: "امپراتوری روسیه", en: "Russian Empire", years: [1721, 1917], peak: 1900, color: "#475569", seats: [{ fa: "سن پترزبورگ", lat: 59.94, lon: 30.31 }], aliases: ["tsarist russia", "روسیه تزاری"] },
  { id: "british", fa: "امپراتوری بریتانیا", en: "British Empire", years: [1600, 1997], peak: 1921, color: "#be185d", seats: [{ fa: "لندن", lat: 51.51, lon: -0.13 }], aliases: ["britain", "بریتانیا", "انگلیس", "هند بریتانوی"], labelAt: [53, -1.5] },
  { id: "japan", fa: "امپراتوری جاپان", en: "Empire of Japan", years: [1868, 1945], peak: 1943, color: "#e11d48", seats: [{ fa: "توکیو", lat: 35.68, lon: 139.69 }], aliases: ["japanese empire", "جاپان"], labelAt: [37, 138.5] },
  { id: "germany", fa: "آلمان (جنگ جهانی دوم)", en: "Nazi Germany", years: [1933, 1945], peak: 1943, color: "#57534e", seats: [{ fa: "برلین", lat: 52.52, lon: 13.4 }], aliases: ["third reich", "آلمان نازی"], labelAt: [51, 10.5] },
  { id: "soviet", fa: "اتحاد شوروی", en: "Soviet Union", years: [1922, 1991], peak: 1950, color: "#b91c1c", seats: [{ fa: "ماسکو", lat: 55.75, lon: 37.62 }], aliases: ["ussr", "شوروی"] },
  { id: "inca", fa: "امپراتوری اینکا", en: "Inca Empire", years: [1438, 1533], peak: 1500, color: "#a16207", seats: [{ fa: "کوزکو", lat: -13.52, lon: -71.97 }], aliases: ["incas", "اینکا"] },
];

export const EMPIRE_BY_ID = new Map(EMPIRES.map((e) => [e.id, e]));

const key = (s: string) =>
  s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[‌\s_-]+/g, " ")
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/^(the|امپراتوری|امپراطوری|سلسله|دولت|قلمرو|شاهنشاهی) /, "")
    .replace(/ (empire|dynasty|kingdom)$/, "")
    .trim();

let names: Map<string, string> | null = null;

/** Finds an empire by id, or by an English or Dari name. */
export function resolveEmpire(name: string): Empire | null {
  names ??= new Map(EMPIRES.flatMap((e) => [e.id, e.fa, e.en, ...(e.aliases ?? [])].map((n) => [key(n), e.id] as const)));
  const id = names.get(key(name));
  return id ? EMPIRE_BY_ID.get(id)! : null;
}

/** One map of an empire: valid from year `from` until the next frame. */
export interface HistoryFrame {
  from: number;
  to: number;
  /** Where the name is written: [lat, lon]. */
  label: [number, number];
  /** Every ring of the shape (fill with the even-odd rule): [lon, lat] × 100, flat. */
  rings: number[][];
}

/** The newest map that is not later than `year` (the first one for earlier years). */
export function frameFor<T extends { from: number }>(frames: readonly T[], year: number): T {
  let best = frames[0];
  for (const f of frames) if (f.from <= year) best = f;
  return best;
}

/** The capital in a given year. */
export function seatFor(empire: Empire, year: number): Seat {
  let best = empire.seats[0];
  for (const s of empire.seats) if ((s.from ?? -Infinity) <= year) best = s;
  return best;
}

/** The first and last year a map can be moved through, or null when nothing on it changes. */
export function timelineOf(spec: {
  year: number | null;
  empires: readonly { id: string; year?: number }[];
  markers: readonly { year?: number }[];
}): [number, number] | null {
  if (spec.year === null) return null;
  const years = [
    ...spec.empires.flatMap((e) => (e.year === undefined ? (EMPIRE_BY_ID.get(e.id)?.years ?? []) : [])),
    ...spec.markers.flatMap((m) => (m.year === undefined ? [] : [m.year])),
  ];
  const from = Math.min(...years);
  const to = Math.max(...years);
  return years.length > 1 && to > from ? [from, to] : null;
}

/** What the state was called in a given year. */
export function nameFor(empire: Empire, year: number): string {
  return empire.renamed?.findLast((n) => n.from <= year)?.fa ?? empire.fa;
}

const FA_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
const digits = (n: number) => String(n).replace(/\d/g, (d) => FA_DIGITS[Number(d)]);

/** «۱۷۷۲ م»، «۴۹۰ ق.م» */
export function yearLabel(year: number): string {
  return year < 0 ? `${digits(-year)} ق.م` : `${digits(year)} م`;
}

/** The Afghan solar year that begins in this year: «۱۱۵۱ ه‍.ش» (null before the Hijra). */
export function shamsiLabel(year: number): string | null {
  return year >= 622 ? `${digits(year - 621)} ه‍.ش` : null;
}
