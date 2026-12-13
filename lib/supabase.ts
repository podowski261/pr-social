import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { NextRequest, NextResponse } from "next/server";

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

/** Client ho an'ny route handlers (mamaky/manoratra cookie fidirana). */
export async function serverClient() {
  const store = await cookies();
  return createServerClient(URL, KEY, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          /* tsy azo atao ao anaty Server Component: tsy maninona */
        }
      },
    },
  });
}

/** Client ho an'ny middleware: manavao ny session ary manoratra cookie amin'ny valiny. */
export function middlewareClient(req: NextRequest, res: { current: NextResponse }, rebuild: () => NextResponse) {
  return createServerClient(URL, KEY, {
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => req.cookies.set(name, value));
        res.current = rebuild();
        list.forEach(({ name, value, options }) => res.current.cookies.set(name, value, options));
      },
    },
  });
}
