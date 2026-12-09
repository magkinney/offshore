import { redirect } from "next/navigation";
import { AuthForm } from "@/components/auth-form";
import { Footer, Header } from "@/components/chrome";
import { getUser } from "@/lib/supabase/server";

export default async function SignupPage() {
  if (await getUser()) redirect("/dashboard");
  return (
    <>
      <Header />
      <AuthForm mode="signup" />
      <Footer />
    </>
  );
}
