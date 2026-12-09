import { startTransition } from "react";

/**
 * React 19 resets a form after `action={...}` completes, which wipes the user's
 * input when the server returns a validation error. Submitting through onSubmit
 * avoids the reset; keep `action` on the form too for the no-JavaScript case.
 */
export const submitWithoutReset =
  (action: (data: FormData) => void) => (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => action(data));
  };
