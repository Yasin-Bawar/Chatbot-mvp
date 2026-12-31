/** The 34 provinces of Afghanistan: English name → [Dari name, centre]. Their shapes are in public/data/provinces.json. */
export const PROVINCES: Record<string, [string, string]> = {
  Badakhshan: ["بدخشان", "فیض‌آباد"],
  Takhar: ["تخار", "تالقان"],
  Kunduz: ["کندز", "کندز"],
  Balkh: ["بلخ", "مزار شریف"],
  Jawzjan: ["جوزجان", "شبرغان"],
  Faryab: ["فاریاب", "میمنه"],
  Badghis: ["بادغیس", "قلعه نو"],
  Herat: ["هرات", "هرات"],
  Nimroz: ["نیمروز", "زرنج"],
  Farah: ["فراه", "فراه"],
  Kunar: ["کنر", "اسعدآباد"],
  Nuristan: ["نورستان", "پارون"],
  Nangarhar: ["ننگرهار", "جلال‌آباد"],
  Khost: ["خوست", "خوست"],
  Paktia: ["پکتیا", "گردیز"],
  Paktika: ["پکتیکا", "شرن"],
  Zabul: ["زابل", "قلات"],
  Kandahar: ["کندهار", "کندهار"],
  Helmand: ["هلمند", "لشکرگاه"],
  Uruzgan: ["ارزگان", "ترین‌کوت"],
  Ghazni: ["غزنی", "غزنی"],
  Parwan: ["پروان", "چاریکار"],
  Kabul: ["کابل", "کابل"],
  Laghman: ["لغمان", "مهترلام"],
  Logar: ["لوگر", "پل علم"],
  Kapisa: ["کاپیسا", "محمود راقی"],
  Wardak: ["میدان وردک", "میدان شهر"],
  Bamyan: ["بامیان", "بامیان"],
  Panjshir: ["پنجشیر", "بازارک"],
  "Sar-e Pol": ["سرپل", "سرپل"],
  Ghor: ["غور", "فیروزکوه"],
  Baghlan: ["بغلان", "پلخمری"],
  Samangan: ["سمنگان", "ایبک"],
  Daykundi: ["دایکندی", "نیلی"],
};

const ALIASES: Record<string, string> = {
  hirat: "Herat",
  paktya: "Paktia",
  hilmand: "Helmand",
  "sari pul": "Sar-e Pol",
  "sar e pul": "Sar-e Pol",
  sarpul: "Sar-e Pol",
  nimruz: "Nimroz",
  qandahar: "Kandahar",
  "maidan wardak": "Wardak",
  "maydan wardak": "Wardak",
  وردک: "Wardak",
  bamiyan: "Bamyan",
  jowzjan: "Jawzjan",
  jozjan: "Jawzjan",
  konduz: "Kunduz",
  urozgan: "Uruzgan",
  oruzgan: "Uruzgan",
  panjsher: "Panjshir",
  konar: "Kunar",
  nooristan: "Nuristan",
  daikundi: "Daykundi",
  قندهار: "Kandahar",
  قندوز: "Kunduz",
  کندوز: "Kunduz",
  روزگان: "Uruzgan",
};

const key = (s: string) =>
  s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[‌\s_-]+/g, " ")
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/^(ولایت|province of) | province$/g, "")
    .trim();

const NAMES = new Map([
  ...Object.entries(ALIASES).map(([k, v]) => [key(k), v] as const),
  ...Object.entries(PROVINCES).flatMap(([en, [fa]]) => [[key(en), en] as const, [key(fa), en] as const]),
]);

/** The English name used in the map file, from an English or Dari name. */
export function resolveProvince(name: string): string | null {
  return NAMES.get(key(name)) ?? null;
}
