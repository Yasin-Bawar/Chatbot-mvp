import { BRAND } from "@/lib/brand";
import { TeachersScreen } from "@/components/teachers/TeachersScreen";

export const metadata = { title: `معلم‌ها | ${BRAND.name}` };

export default function TeachersPage() {
  return <TeachersScreen />;
}
