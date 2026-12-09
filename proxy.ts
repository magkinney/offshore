/**
 * Next.js 16 "Proxy" (formerly middleware). Refreshes the Supabase session
 * cookie and redirects signed-out visitors early. This is a convenience layer:
 * pages, actions and route handlers each verify the user again, and RLS
 * enforces ownership in the database.
 */
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseConfig } from "@/lib/supabase/env";

const PROTECTED = ["/dashboard", "/profile", "/spots"];

export async function proxy(request: NextRequest) {
  const isProtected = PROTECTED.some((p) => request.nextUrl.pathname.startsWith(p));
  const config = supabaseConfig();
  let response = NextResponse.next({ request });
  let signedIn = false;

  if (config) {
    const supabase = createServerClient(config.url, config.key, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (list, headers) => {
          for (const { name, value } of list) request.cookies.set(name, value);
          response = NextResponse.next({ request });
          for (const { name, value, options } of list) response.cookies.set(name, value, options);
          // Prevent a CDN from caching a response that sets session cookies.
          for (const [k, v] of Object.entries(headers ?? {})) response.headers.set(k, v);
        },
      },
    });
    signedIn = !!(await supabase.auth.getUser()).data.user;
  }

  if (isProtected && !signedIn) {
    const redirect = NextResponse.redirect(new URL("/login", request.url));
    for (const c of response.cookies.getAll()) redirect.cookies.set(c);
    return redirect;
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|ico)$).*)"],
};
