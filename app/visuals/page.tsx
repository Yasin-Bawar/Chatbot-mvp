import { BRAND } from "@/lib/brand";
import { VisualsScreen } from "@/components/visuals/VisualsScreen";

export const metadata = { title: `نمایش‌ها | ${BRAND.name}` };

export default function VisualsPage() {
  return <VisualsScreen />;
}
