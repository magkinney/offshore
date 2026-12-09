import { Footer, Header } from "@/components/chrome";
import { ProfileForm } from "@/components/profile-form";
import { getProfile } from "@/lib/data";
import { requireUser } from "@/lib/supabase/server";

export default async function ProfilePage() {
  const { supabase, user } = await requireUser();
  const profile = await getProfile(supabase, user.id);
  return (
    <>
      <Header signedIn />
      <main className="mx-auto w-full max-w-2xl px-5 py-12">
        <p className="eyebrow">{profile ? "Your profile" : "Welcome"}</p>
        <h1 className="mt-2 font-display text-4xl text-ocean">Let&apos;s talk surf.</h1>
        <p className="mt-3 text-sm">Wave heights are approximate face heights.</p>
        <ProfileForm profile={profile} />
      </main>
      <Footer />
    </>
  );
}
