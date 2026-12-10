import Link from "next/link";
import { signOut } from "@/app/actions";
import { LinkPending, SubmitButton } from "@/components/pending";

export function Header({ signedIn }: { signedIn?: boolean }) {
  return (
    <header className="border-b border-ocean/20">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
        <Link href={signedIn ? "/dashboard" : "/"} className="font-display text-xl tracking-[0.12em] text-ocean sm:text-2xl">
          OFFSHORE.
          <LinkPending />
        </Link>
        <nav className="flex items-center gap-3 text-sm font-medium sm:gap-5">
          {signedIn ? (
            <>
              <Link href="/dashboard" className="hover:underline">Today<LinkPending /></Link>
              <Link href="/profile" className="hover:underline">Profile<LinkPending /></Link>
              <form action={signOut}>
                <SubmitButton className="hover:underline" pendingText="Signing out…">Sign out</SubmitButton>
              </form>
            </>
          ) : (
            <>
              <Link href="/login" className="hover:underline">Sign in<LinkPending /></Link>
              <Link href="/signup" className="btn-quiet">Create account<LinkPending /></Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="mt-auto border-t border-ocean/20 px-5 py-6 text-center text-xs leading-relaxed text-ocean">
      <p>
        Forecast by{" "}
        <a href="https://openswells.com" target="_blank" rel="noreferrer" className="underline">
          OpenSwells
        </a>{" "}
        using NOAA GFS-Wave and NWPS.
      </p>
      <p>
        Match scores are guidance, not a safety guarantee. Conditions change; assess the water yourself
        before paddling out.
      </p>
    </footer>
  );
}
