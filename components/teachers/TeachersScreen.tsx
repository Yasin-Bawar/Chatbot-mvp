"use client";

import { motion } from "motion/react";
import { GraduationCap, Mic } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { TEACHERS, type Teacher } from "@/lib/teachers";
import { CastPicker, useCast } from "./CastPicker";

const TeacherAvatar = dynamic(() => import("./TeacherAvatar"), { ssr: false });

/** The «معلم‌ها» page: one teacher for everything, then one per subject. */
export function TeachersScreen() {
  const [main, ...subjects] = TEACHERS;
  const cast = useCast();
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto w-full max-w-4xl px-4 py-5 md:px-8 md:py-8">
        <h1 className="flex items-center gap-3 text-[24px] font-black">
          <span className="bg-gradient-brand grid size-11 place-items-center rounded-2xl text-white shadow-[0_8px_20px_rgba(79,70,229,0.3)]">
            <GraduationCap className="size-6" />
          </span>
          معلم‌ها
        </h1>

        <Link href={`/teachers/${main.id}`} className="teacher-hero mt-5">
          <span className="teacher-hero-text ps-5 md:ps-7">
            <strong>{main.name}</strong>
            <p>{main.intro} روی تخته می‌نویسد، مدل سه‌بعدی نشان می‌دهد و وسط حرفش هم می‌توانید سوال کنید.</p>
            <span className="teacher-hero-go">
              <Mic className="size-4" /> شروع گفتگو
            </span>
          </span>
          <span className="teacher-hero-pic">
            {cast && <TeacherAvatar who={cast} color={main.color} sign={main.sign} mood="hello" board="up" />}
          </span>
        </Link>

        <h2 className="mt-7 text-[16px] font-extrabold">چهره معلم خود را انتخاب کنید</h2>
        <div className="cast-page mt-3">
          <CastPicker />
        </div>

        <h2 className="mt-7 text-[16px] font-extrabold">معلم هر مضمون</h2>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {subjects.map((t, i) => (
            <motion.div key={t.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }}>
              <Card teacher={t} />
            </motion.div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Card({ teacher: t }: { teacher: Teacher }) {
  const style = { "--teacher": t.color } as React.CSSProperties;
  const body = (
    <>
      <span className="teacher-avatar" aria-hidden>
        <bdi>{t.sign}</bdi>
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15.5px] font-bold text-ink">{t.name}</span>
        <span className="block text-[12.5px] leading-6 text-muted">{t.ready ? t.intro : "به زودی"}</span>
      </span>
    </>
  );
  return t.ready ? (
    <Link href={`/teachers/${t.id}`} className="teacher-card" style={style}>
      {body}
    </Link>
  ) : (
    <div className="teacher-card teacher-card-soon" style={style} aria-disabled="true">
      {body}
    </div>
  );
}
