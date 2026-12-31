import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { VoiceLesson } from "@/components/teachers/VoiceLesson";
import { pageTitle } from "@/lib/brand";
import { TEACHERS, teacherById } from "@/lib/teachers";

type Props = { params: Promise<{ id: string }> };

export function generateStaticParams() {
  return TEACHERS.filter((t) => t.ready).map((t) => ({ id: t.id }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const teacher = teacherById((await params).id);
  return { title: pageTitle(teacher?.name ?? "معلم‌ها") };
}

export default async function TeacherPage({ params }: Props) {
  const teacher = teacherById((await params).id);
  if (!teacher) notFound();
  return <VoiceLesson key={teacher.id} teacher={teacher} />;
}
