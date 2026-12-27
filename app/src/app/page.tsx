import { cookies } from "next/headers";
import LoginForm from "@/components/LoginForm";
import UrusCsApp from "@/components/UrusCsApp";
import { isAuthConfigured, SESSION_COOKIE, verifySessionToken } from "@/lib/server/auth";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return verifySessionToken(token) ? <UrusCsApp /> : <LoginForm configured={isAuthConfigured()} />;
}
