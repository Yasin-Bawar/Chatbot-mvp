import { PLANETS } from "./space";
import type { SimType } from "./types";

/**
 * Named things inside a visual: the planets, the parts of a cell, the stages of
 * the water cycle. The teacher points them out ("point"), and the student can tap them.
 */
export interface Part {
  id: string;
  /** As in Afghan school books. */
  fa: string;
  /** Other names the AI may use. */
  names: string[];
  /** One sentence for the student. */
  about: string;
}

const part = (id: string, fa: string, about: string, ...names: string[]): Part => ({ id, fa, about, names });

const SOLID_PARTS = [part("base", "قاعده", "سطحی که شکل روی آن ایستاده است.", "bottom", "top"), part("side", "سطح جانبی", "سطحی که دور شکل را گرفته است.", "lateral", "sides")];

export const PARTS: Partial<Record<SimType, Part[]>> = {
  solar: [
    part("sun", "آفتاب", "ستاره‌ای بسیار گرم در وسط نظام شمسی؛ نور و گرمای ما از آن است.", "star"),
    ...PLANETS.map((p) => part(p.id, p.fa, p.about, p.id === "earth" ? "our planet" : "")),
  ],
  cylinder: SOLID_PARTS,
  cone: SOLID_PARTS,
  pyramid: SOLID_PARTS,
  cell: [
    part("nucleus", "هسته", "مرکز کنترول حجره؛ DNA در آن است."),
    part("membrane", "غشای حجروی", "پرده نازک دور حجره؛ تصمیم می‌گیرد چه داخل یا خارج شود.", "cell_membrane", "plasma_membrane"),
    part("cytoplasm", "سایتوپلازم", "مایع ژله‌مانند که همه اجزای حجره در آن قرار دارد.", "cytosol"),
    part("mitochondria", "مایتوکاندریا", "نیروگاه حجره؛ از غذا انرژی می‌سازد.", "mitochondrion"),
    part("ribosome", "رایبوزوم", "دانه‌های کوچک که پروتین می‌سازند.", "ribosomes"),
    part("er", "شبکه اندوپلازمی", "راه‌های باریک که مواد را در حجره انتقال می‌دهد.", "endoplasmic_reticulum"),
    part("golgi", "جهاز گلجی", "مواد ساخته‌شده را بسته‌بندی و روان می‌کند.", "golgi_apparatus", "golgi_body"),
    part("lysosome", "لایزوزوم", "مواد کهنه و زاید حجره را هضم می‌کند.", "lysosomes"),
    part("centriole", "سنتریول", "در تقسیم حجره حیوانی کمک می‌کند.", "centrioles", "centrosome"),
    part("wall", "دیوار حجروی", "پوش سخت بیرونی حجره نباتی که به آن شکل می‌دهد.", "cell_wall"),
    part("chloroplast", "کلوروپلاست", "ترکیب ضیایی در آن انجام می‌شود؛ رنگ سبز نبات از آن است.", "chloroplasts"),
    part("vacuole", "واکیول", "کیسه بزرگ پر از آب که حجره نباتی را سخت نگه می‌دارد.", "vacuoles"),
  ],
  photosynthesis: [
    part("light", "نور آفتاب", "انرژی این تعامل از نور است.", "sun", "sunlight"),
    part("co2", "کاربن دای اکساید", "از هوا و از سوراخ‌های کوچک برگ داخل می‌شود.", "carbon_dioxide"),
    part("water", "آب", "ریشه آن را از خاک می‌گیرد و ساقه به برگ می‌رساند.", "h2o", "root", "roots"),
    part("leaf", "برگ", "کلوروفیل سبز برگ، نور را می‌گیرد و غذا می‌سازد.", "chlorophyll", "leaves"),
    part("oxygen", "آکسیجن", "از برگ بیرون می‌آید؛ ما آن را تنفس می‌کنیم.", "o2"),
    part("glucose", "گلوکوز", "قند ساده؛ غذای نبات.", "sugar", "food"),
  ],
  flower: [
    part("petal", "گلبرگ", "برگ‌های رنگین که حشرات را به گل می‌کشاند.", "petals", "corolla"),
    part("sepal", "کاسبرگ", "برگ‌های سبز که غنچه را محافظت می‌کند.", "sepals", "calyx"),
    part("anther", "بساک", "گرده را می‌سازد.", "pollen"),
    part("stamen", "آله تذکیر", "بخش نر گل: بساک و میله آن.", "stamens", "filament"),
    part("stigma", "کلاله", "نوک چسپنده که گرده روی آن می‌نشیند."),
    part("style", "خامه", "راه باریک از کلاله به تخمدان."),
    part("ovary", "تخمدان", "تخمچه‌ها در آن است و بعد به میوه تبدیل می‌شود.", "pistil", "carpel"),
    part("ovule", "تخمچه", "پس از القاح، تخم نبات می‌شود.", "ovules", "seed"),
  ],
  watercycle: [
    part("evaporation", "تبخیر", "گرمای آفتاب، آب را به بخار تبدیل می‌کند.", "evaporate", "vapor"),
    part("condensation", "تکاثف", "بخار در بالا سرد می‌شود و ابر می‌سازد.", "cloud", "clouds"),
    part("precipitation", "بارندگی", "آب به شکل باران یا برف پایین می‌آید.", "rain", "snow"),
    part("runoff", "جریان آب", "آب از کوه‌ها به دریا و بحر می‌رود.", "river", "collection"),
    part("groundwater", "آب زیرزمینی", "یک بخش آب در خاک فرو می‌رود؛ آب چاه از آن است.", "infiltration", "ground_water"),
  ],
  volcano: [
    part("chamber", "اتاق ماگما", "سنگ‌های ذوب‌شده در زیر زمین جمع می‌شود.", "magma", "magma_chamber"),
    part("vent", "مجرا", "راهی که ماگما از آن بالا می‌آید.", "conduit", "pipe"),
    part("crater", "دهانه", "سوراخ بالای آتشفشان."),
    part("lava", "گدازه (لاوا)", "ماگما وقتی به سطح زمین برسد، گدازه نام دارد."),
    part("ash", "خاکستر و گاز", "ذره‌های ریز سنگ و گاز که به هوا می‌رود.", "ash_cloud", "gas", "smoke"),
    part("layers", "طبقه‌ها", "کوه از طبقه‌های گدازه و خاکسترِ انفجارهای گذشته ساخته شده.", "cone"),
  ],
  earthquake: [
    part("focus", "محراق زلزله", "جایی در عمق زمین که سنگ‌ها ناگهان می‌شکند.", "hypocenter"),
    part("epicenter", "مرکز سطحی", "نقطه‌ای روی زمین، درست بالای محراق.", "epicentre"),
    part("fault", "گسل", "شکستگی بزرگ در پوسته زمین که دو طرف آن حرکت می‌کند."),
    part("waves", "موج‌های زلزله", "موج P زودتر می‌رسد؛ موج S دیرتر ولی قوی‌تر است.", "p_wave", "s_wave", "seismic_waves"),
  ],
  layers: [
    part("crust", "قشر زمین", "پوست نازک و سخت زمین؛ ما روی آن زندگی می‌کنیم."),
    part("mantle", "مانتل", "ضخیم‌ترین طبقه؛ سنگ داغ که بسیار آهسته حرکت می‌کند."),
    part("outer_core", "هسته بیرونی", "آهن و نکل مایع؛ مقناطیس زمین از آن است.", "outercore"),
    part("inner_core", "هسته داخلی", "گوی جامد آهن و نکل؛ تقریباً به گرمی سطح آفتاب.", "innercore", "core"),
  ],
  climate: [
    part("tropical", "منطقه حاره", "نزدیک خط استوا؛ آفتاب از بالا می‌تابد و همیشه گرم است.", "tropics", "equator", "hot"),
    part("temperate_north", "منطقه معتدل شمالی", "چهار فصل دارد؛ افغانستان در این منطقه است.", "temperate", "moderate"),
    part("temperate_south", "منطقه معتدل جنوبی", "چهار فصل دارد، ولی برعکس شمال."),
    part("polar_north", "منطقه قطبی شمالی", "بسیار سرد؛ در زمستان هفته‌ها آفتاب دیده نمی‌شود.", "polar", "arctic", "cold"),
    part("polar_south", "منطقه قطبی جنوبی", "سردترین جای زمین؛ قاره انترکتیکا.", "antarctic"),
  ],
};

const plain = (s: string) => s.trim().toLowerCase().replace(/[\s-]+/g, "_").replace(/‌/g, "");

/** The ids of the parts meant by these names (Dari or English); unknown names are left out. */
export function resolveParts(type: SimType, names: string[]): string[] {
  const parts = PARTS[type] ?? [];
  const found = names.flatMap((name) => {
    const n = plain(name);
    const hit = parts.find((p) => p.id === n || plain(p.fa) === n || p.names.some((x) => x && plain(x) === n));
    return hit ? [hit.id] : [];
  });
  return [...new Set(found)];
}

export const partOf = (type: SimType, id: string | undefined) => PARTS[type]?.find((p) => p.id === id);
