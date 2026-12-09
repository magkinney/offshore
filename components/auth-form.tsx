"use client";

import Link from "next/link";
import { useActionState } from "react";
import { submitWithoutReset } from "@/components/submit-without-reset";
import { signIn, signUp, type FormState } from "@/app/actions";

export function AuthForm({ mode, notice }: { mode: "login" | "signup"; notice?: string }) {
  const isLogin = mode === "login";
  const [state, action, pending] = useActionState<FormState, FormData>(isLogin ? signIn : signUp, {
    notice,
  });

  return (
    <main className="mx-auto w-full max-w-sm px-5 py-16">
      <p className="eyebrow">{isLogin ? "Welcome back" : "Join the lineup"}</p>
      <h1 className="mt-2 font-display text-4xl text-ocean">{isLogin ? "Sign in" : "Create account"}</h1>
      <form action={action} onSubmit={submitWithoutReset(action)} className="mt-8 space-y-4">
        <label className="block">
          <span className="label">Email</span>
          <input name="email" type="email" required autoComplete="email" className="field" />
        </label>
        <label className="block">
          <span className="label">Password</span>
          <input
            name="password"
            type="password"
            required
            minLength={8}
            autoComplete={isLogin ? "current-password" : "new-password"}
            className="field"
          />
        </label>
        {state.error && <p role="alert" className="text-sm text-rust">{state.error}</p>}
        {state.notice && <p role="status" className="border-l-2 border-ocean pl-3 text-sm">{state.notice}</p>}
        <button className="btn w-full" disabled={pending}>
          {pending ? "One moment…" : isLogin ? "Sign in" : "Create account"}
        </button>
      </form>
      <p className="mt-6 text-sm">
        {isLogin ? "New to OFFSHORE? " : "Already have an account? "}
        <Link href={isLogin ? "/signup" : "/login"} className="font-medium underline">
          {isLogin ? "Create an account" : "Sign in"}
        </Link>
      </p>
    </main>
  );
}
