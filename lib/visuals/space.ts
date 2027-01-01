/**
 * Numbers behind the space visuals: planets, day and night, seasons, the moon
 * and eclipses. Pure functions, tested in tests/explore.test.ts.
 */

const RAD = Math.PI / 180;
const clamp = (v: number, lo = -1, hi = 1) => Math.min(hi, Math.max(lo, v));
const mod = (v: number, n: number) => ((v % n) + n) % n;

export const KABUL = { lat: 34.53, lon: 69.17 };

export interface Planet {
  id: string;
  fa: string;
  color: string;
  /** Sizes and distances on the screen: closer together than in reality. */
  size: number;
  orbit: number;
  /** One trip around the sun, in Earth days. */
  days: number;
  /** Mean diameter, km. */
  diameter: number;
  /** Mean distance from the sun, million km. */
  distance: number;
  moons: string;
  about: string;
}

export const PLANETS: Planet[] = [
  { id: "mercury", fa: "عطارد", color: "#a8a29e", size: 0.28, orbit: 3, days: 88, diameter: 4879, distance: 58, moons: "۰", about: "کوچک‌ترین سیاره و نزدیک‌ترین به آفتاب." },
  { id: "venus", fa: "زهره", color: "#e8c07a", size: 0.44, orbit: 4.3, days: 225, diameter: 12104, distance: 108, moons: "۰", about: "گرم‌ترین سیاره؛ ابرهای غلیظ آن گرما را نگه می‌دارد." },
  { id: "earth", fa: "زمین", color: "#3b82f6", size: 0.47, orbit: 5.8, days: 365, diameter: 12742, distance: 150, moons: "۱", about: "خانه ما؛ یگانه سیاره‌ای که می‌دانیم در آن حیات است." },
  { id: "mars", fa: "مریخ", color: "#d9613a", size: 0.36, orbit: 7.3, days: 687, diameter: 6779, distance: 228, moons: "۲", about: "سیاره سرخ؛ رنگ آن از زنگ آهن در خاکش است." },
  { id: "jupiter", fa: "مشتری", color: "#d8a878", size: 1.15, orbit: 10.2, days: 4331, diameter: 139820, distance: 778, moons: "بیش از ۹۰", about: "بزرگ‌ترین سیاره؛ بیشتر آن گاز است." },
  { id: "saturn", fa: "زحل", color: "#e6cf9c", size: 0.95, orbit: 13.6, days: 10747, diameter: 116460, distance: 1432, moons: "بیش از ۱۴۰", about: "سیاره حلقه‌دار؛ حلقه‌ها از یخ و سنگ ساخته شده." },
  { id: "uranus", fa: "یورانوس", color: "#8fdbe0", size: 0.68, orbit: 16.6, days: 30589, diameter: 50724, distance: 2867, moons: "بیش از ۲۵", about: "سیاره سرد که به پهلو می‌چرخد." },
  { id: "neptune", fa: "نپتون", color: "#4468e0", size: 0.66, orbit: 19.2, days: 59800, diameter: 49244, distance: 4515, moons: "بیش از ۱۰", about: "دورترین سیاره؛ بادهای بسیار تند دارد." },
];

/* ---------- day and night ---------- */

/** «۱۲:۳۰» for an hour such as 12.5. */
export function clock(hour: number): string {
  const minutes = Math.round(mod(hour, 24) * 60) % 1440;
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;
}

/** Light at a place where the sun rises at 6 and sets at 18. */
export function dayPart(hour: number): { id: "day" | "night" | "dawn" | "dusk"; fa: string } {
  const h = mod(hour, 24);
  if (Math.abs(h - 6) < 0.5) return { id: "dawn", fa: "طلوع آفتاب" };
  if (Math.abs(h - 18) < 0.5) return { id: "dusk", fa: "غروب آفتاب" };
  return h > 6 && h < 18 ? { id: "day", fa: "روز" } : { id: "night", fa: "شب" };
}

/* ---------- seasons ---------- */

export const SOLAR_MONTHS = ["حمل", "ثور", "جوزا", "سرطان", "اسد", "سنبله", "میزان", "عقرب", "قوس", "جدی", "دلو", "حوت"];

/** Day 1 = 1 Hamal, the spring equinox. */
export function solarDate(day: number): { day: number; month: string } {
  let d = Math.min(365, Math.max(1, Math.round(day)));
  for (let m = 0; m < 12; m++) {
    const length = m < 6 ? 31 : m < 11 ? 30 : 29;
    if (d <= length) return { day: d, month: SOLAR_MONTHS[m] };
    d -= length;
  }
  return { day: 29, month: SOLAR_MONTHS[11] };
}

/** How far the sun stands north of the equator at noon, in degrees. */
export const declination = (day: number, tilt: number) => Math.asin(Math.sin(tilt * RAD) * Math.sin(((day - 1) / 365.25) * 2 * Math.PI)) / RAD;

export function dayLength(day: number, tilt: number, lat = KABUL.lat): number {
  return (Math.acos(clamp(-Math.tan(lat * RAD) * Math.tan(declination(day, tilt) * RAD))) / Math.PI) * 24;
}

/** Height of the noon sun above the horizon, in degrees. */
export const noonSun = (day: number, tilt: number, lat = KABUL.lat) => Math.max(0, 90 - Math.abs(lat - declination(day, tilt)));

const SEASONS = ["بهار", "تابستان", "خزان", "زمستان"];
/** The season in Afghanistan (the months of the solar year). */
export const seasonOf = (day: number) => SEASONS[day <= 93 ? 0 : day <= 186 ? 1 : day <= 276 ? 2 : 3];

/* ---------- the moon ---------- */

export const LUNAR_MONTH = 29.5;

export function moonPhase(day: number): { angle: number; lit: number; fa: string } {
  const angle = (mod(day, LUNAR_MONTH) / LUNAR_MONTH) * 2 * Math.PI;
  const names = ["مهتاب نو", "هلال", "ربع اول", "رو به پُر شدن", "مهتاب پُر (بدر)", "رو به کم شدن", "ربع آخر", "هلال آخر"];
  const eighth = Math.round((angle / (2 * Math.PI)) * 8) % 8;
  return { angle, lit: (1 - Math.cos(angle)) / 2, fa: names[eighth] };
}

/* ---------- eclipses ---------- */

/** The part of a circle with radius r that a circle with radius R covers, when their middles are d apart. */
export function covered(r: number, R: number, d: number): number {
  if (d >= r + R) return 0;
  if (d <= Math.abs(R - r)) return R >= r ? 1 : (R * R) / (r * r);
  const a = r * r * Math.acos(clamp((d * d + r * r - R * R) / (2 * d * r)));
  const b = R * R * Math.acos(clamp((d * d + R * R - r * r) / (2 * d * R)));
  const c = 0.5 * Math.sqrt(Math.max(0, (-d + r + R) * (d + r - R) * (d - r + R) * (d + r + R)));
  return (a + b - c) / (Math.PI * r * r);
}

/** Sizes in the sky, with the moon's disc as 1: the sun's disc, and the Earth's dark shadow at the moon. */
export const SUN_DISC = 0.97;
export const EARTH_SHADOW = 2.65;

export function eclipse(lunar: boolean, pos: number): { part: number; fa: string } {
  const part = lunar ? covered(1, EARTH_SHADOW, Math.abs(pos)) : covered(SUN_DISC, 1, Math.abs(pos));
  const name = lunar ? "خسوف" : "کسوف";
  return { part, fa: part === 0 ? "هنوز نه" : part > 0.999 ? `${name} کامل` : `${name} جزئی` };
}
