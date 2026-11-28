import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// Refreshes the Supabase session cookie and sends signed-out visitors to /login
// (except the landing page).
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (list) => {
          list.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    },
  );

  const { data } = await supabase.auth.getUser();
  const path = request.nextUrl.pathname;
  const onLogin = path.startsWith("/login");
  // "/" shows the landing page when signed out; invite links explain themselves before sign-in.
  const isPublic = onLogin || path === "/" || path.startsWith("/invite/");
  if (!data.user && !isPublic) {
    // Remember where they were going (e.g. a document link) so login can send them back.
    const to = new URL("/login", request.url);
    if (path.startsWith("/docs/")) to.searchParams.set("next", path);
    return NextResponse.redirect(to);
  }
  if (data.user && onLogin) {
    return NextResponse.redirect(new URL("/", request.url));
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
