import { BRAND } from "@/lib/brand";
import { HistoryScreen } from "@/components/chat/HistoryScreen";

export const metadata = { title: `تاریخچه | ${BRAND.name}` };

export default function HistoryPage() {
  return <HistoryScreen />;
}
