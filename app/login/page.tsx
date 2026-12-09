import { redirect } from "next/navigation";
import { AuthForm } from "@/components/auth-form";
import { Footer, Header } from "@/components/chrome";
import { getUser } from "@/lib/supabase/server";

const MESSAGES: Record<string, string> = {
  confirmed: "Email confirmed. Sign in to continue.",
  "link-error": "That link is invalid or has expired. Try signing in, or register again.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ message?: string }> }) {
  if (await getUser()) redirect("/dashboard");
  const { message } = await searchParams;
  return (
    <>
      <Header />
      <AuthForm mode="login" notice={message ? MESSAGES[message] : undefined} />
      <Footer />
    </>
  );
}
