import { NextResponse, type NextRequest } from "next/server";

// Basic auth for the dashboard when FLAGGUARD_DASHBOARD_PASSWORD is set (user: "admin").
// /api/webhook is excluded: Flagsmith authenticates there with the HMAC signature instead.
export function proxy(request: NextRequest) {
  const password = process.env.FLAGGUARD_DASHBOARD_PASSWORD;
  if (!password) return NextResponse.next();
  const expected = `Basic ${btoa(`admin:${password}`)}`;
  if (request.headers.get("authorization") === expected) return NextResponse.next();
  return new NextResponse("Authentication required", {
    status: 401,
    headers: { "www-authenticate": 'Basic realm="FlagGuard"' },
  });
}

export const config = {
  matcher: ["/((?!api/webhook|demo|_next/static|_next/image|favicon.ico).*)"],
};
