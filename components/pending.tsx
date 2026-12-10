"use client";

import { useLinkStatus } from "next/link";
import { useFormStatus } from "react-dom";

const dot = "inline-block size-1.5 shrink-0 rounded-full bg-current";

/** Fixed-size dot inside a <Link>; pulses while that navigation is in progress. */
export function LinkPending() {
  const { pending } = useLinkStatus();
  return (
    <span
      aria-hidden
      data-pending={pending || undefined}
      className={`${dot} ml-1 align-middle opacity-0 data-pending:animate-pulse data-pending:opacity-100`}
    />
  );
}

/** Submit button that disables itself and says so while its form is working. */
export function SubmitButton({
  children,
  pendingText,
  className,
}: {
  children: React.ReactNode;
  pendingText: string;
  className: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button className={className} disabled={pending} data-pending={pending || undefined}>
      {pending ? pendingText : children}
    </button>
  );
}
