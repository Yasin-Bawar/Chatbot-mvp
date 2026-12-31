import { BRAND } from "@/lib/brand";
import { LibraryScreen } from "@/components/library/LibraryScreen";

export const metadata = { title: `کتابخانه | ${BRAND.name}` };

export default function LibraryPage() {
  return <LibraryScreen />;
}
