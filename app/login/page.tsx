import { BRAND } from "@/lib/brand";
import { LoginScreen } from "@/components/auth/LoginScreen";

export const metadata = { title: `ورود | ${BRAND.name}` };

export default function LoginPage() {
  return <LoginScreen />;
}
