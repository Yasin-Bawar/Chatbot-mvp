import type { TeacherId } from "@/lib/teachers";
import { EMPIRES } from "@/lib/visuals/history";
import { PARTS } from "@/lib/visuals/parts";
import type { VisualSpec } from "@/lib/visuals/types";

/**
 * Words the listener should expect in this lesson, spelled as in Afghan school
 * books: without them «هندوکش» is heard as «هنده کوش». At most 50, each up to
 * 20 letters (ElevenLabs' limits). Pure; tested in tests/listen.test.ts.
 */

const MOST = 50;
const LONGEST = 20;

/** Only names and school words that are easily misheard: an everyday word here makes the listener hear it everywhere. */
const SUBJECT: Partial<Record<TeacherId, string>> = {
  math: "معادله درجه دوم، کسر، مخرج، جذر، ایکس، مثلث، مستطیل، شعاع، محیط، زاویه قایمه، فیثاغورث، ضرب، تقسیم، تفریق، فیصد، تناسب، گراف، مشتق، انتیگرال، لوگاریتم، ساین، کوساین، تانجانت، مکعب، مخروط، استوانه، هرم، صورت، وتر، پارابولا، عدد پی",
  physics: "قوه، کتله، تعجیل، قانون نیوتن، اصطکاک، جاذبه، رقاصه، فنر، فریکونسی، طول موج، عدسیه، انکسار، انعکاس، ولتاژ، جریان برق، مقاومت، قانون اوم، امپیر، چگالی، ژول، مقناطیس، پرتاب، نظام شمسی، سیاره، عطارد، زهره، مریخ، مشتری، زحل، یورانوس، نپتون، کسوف، خسوف، هلال",
  chemistry: "اتوم، مالیکول، عنصر، پروتون، نیوترون، الکترون، هایدروجن، آکسیجن، نایتروجن، کاربن، سودیم، کلورین، تیزاب، قلوی، تعامل، جدول دورانی، رابطه کوولانت، رابطه آیونی، آیون، کتلست، انجماد، غلیان، میتان، امونیا، پی‌اچ",
  biology: "حجره، هسته، کروموزوم، دی‌ان‌ای، ترکیب ضیایی، کلوروفیل، شریان، ورید، شش‌ها، معده، گرده، اعصاب، عضله، سیستم هاضمه، سیستم تنفسی، آکسیجن، میتوکاندریا، بکتریا، وایرس، وراثت، غشای حجروی، سایتوپلازم، رایبوزوم، کلوروپلاست، واکیول، گلبرگ، کاسبرگ، بساک، کلاله، تخمدان، گلوکوز",
  geography: "هندوکش، کوه بابا، پامیر، نوشاخ، دریای آمو، دریای کابل، هلمند، هریرود، کندهار، هرات، مزار شریف، بلخ، بدخشان، بامیان، ننگرهار، غزنی، بحیره، اقلیم، طول‌البلد، عرض‌البلد، خط استوا، تاجیکستان، ازبکستان، ترکمنستان، آتشفشان، زلزله، محراق، گسل، ماگما، گدازه، مانتل، تبخیر، تکاثف، منطقه حاره",
  history: "احمد شاه بابا، تیمور شاه، درانی، غزنوی، سلطان محمود، کوشانی، کنیشکا، هوتکی، میرویس نیکه، امان‌الله خان، عبدالرحمن خان، دوست محمد خان، زمان شاه، نادر افشار، چنگیز، امیر تیمور، شاهرخ، بابر، سکندر، یونان باختری، پانی‌پت، میوند، راه ابریشم، بامیان، بلخ، هرات، غزنی، کندهار، قلمرو، هندوکش",
  english: "my name is, present simple, past simple, verb, noun, adjective, گرامر، تلفظ، لغت",
  dari: "ضمیر، فاعل، مفعول، انشا، بیت، غزل، رباعی، مثنوی، نثر، نظم، مولانا، سعدی، فردوسی، رابعه بلخی، سنایی، جامی، بیدل، خلیلی، مترادف، متضاد، تشبیه، استعاره",
};

const EVERYWHERE = "بلی، نفهمیدم، نمی‌دانم، صنف";

const split = (text: string) => text.split(/[،,]/).map((w) => w.trim());

/** Names that are on the screen now: the student will probably say them. */
function onScreen(visual: VisualSpec | null): string[] {
  if (!visual) return [];
  if (visual.kind === "sim") return [visual.title, ...(PARTS[visual.type] ?? []).map((p) => p.fa)];
  if (visual.kind !== "globe") return [visual.title];
  const empires = visual.empires.map((e) => e.label ?? EMPIRES.find((x) => x.id === e.id)?.fa ?? "");
  const places = [...visual.markers, ...visual.areas, ...visual.arrows, ...visual.highlight].map((x) => x.label ?? "");
  return [visual.title, ...empires, ...places];
}

export function lessonTerms(teacher: TeacherId, topic: string, visual: VisualSpec | null): string[] {
  const own = SUBJECT[teacher]
    ? split(SUBJECT[teacher])
    : // The teacher of every subject: the first words of each, in turn.
      Array.from({ length: 6 }, (_, i) => Object.values(SUBJECT).map((text) => split(text)[i])).flat();
  const all = [...onScreen(visual), topic, ...split(EVERYWHERE), ...own]
    .map((w) => w.replace(/[<>{}[\]\\؟?!.«»"]/g, "").replace(/\s+/g, " ").trim())
    .filter((w) => w.length > 1 && w.length <= LONGEST);
  return [...new Set(all)].slice(0, MOST);
}
