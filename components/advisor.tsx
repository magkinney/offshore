"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toQueryString } from "@/lib/overrides";
import type { Overrides } from "@/lib/validation";

type Turn = { role: "user" | "assistant"; text: string };
const SUGGESTIONS = ["Where should I surf today?", "Something smaller tomorrow", "What if I bring my fish?"];

export function Advisor({ overrides }: { overrides: Overrides }) {
  const router = useRouter();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function send(message: string) {
    if (!message.trim() || busy) return;
    setBusy(true);
    setError(undefined);
    try {
      const res = await fetch("/api/advisor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, history: turns.slice(-6), overrides }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setTurns((t) => [...t, { role: "user", text: message }, { role: "assistant", text: data.reply.slice(0, 2000) }]);
      setInput("");
      const next = toQueryString(data.overrides);
      if (next !== toQueryString(overrides)) router.push(`/dashboard${next}`, { scroll: false });
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "The advisor is unavailable right now.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="border border-ocean bg-ocean p-5 text-sand">
      <h2 className="font-display text-xl">Ask the advisor</h2>
      <div className="mt-3 max-h-80 space-y-3 overflow-y-auto text-sm" aria-live="polite">
        {turns.map((t, i) => (
          <p key={i} className={`whitespace-pre-wrap ${t.role === "user" ? "border-l-2 border-seafoam pl-3 text-seafoam" : ""}`}>
            {t.text}
          </p>
        ))}
        {busy && <p className="animate-pulse">Checking the lineup…</p>}
      </div>
      {turns.length === 0 && (
        <ul className="mt-2 space-y-1">
          {SUGGESTIONS.map((s) => (
            <li key={s}>
              <button type="button" disabled={busy} onClick={() => send(s)} className="text-left text-sm underline underline-offset-4 disabled:opacity-50">
                {s}
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && <p role="alert" className="mt-3 bg-sand px-3 py-2 text-sm text-rust">{error}</p>}
      <form
        className="mt-4 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void send(input);
        }}
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          maxLength={500}
          aria-label="Ask the surf advisor"
          placeholder="Compare Malibu and County Line"
          className="field min-w-0 text-sm"
        />
        <button disabled={busy || !input.trim()} className="border border-sand px-4 text-sm font-medium disabled:opacity-50">
          Ask
        </button>
      </form>
    </section>
  );
}
