import { NextRequest, NextResponse } from "next/server";

import {
  adminCookieIsSecure,
  getAdminSessionCookieName,
} from "@/lib/admin-login-config";

export function middleware(request: NextRequest) {
  const isAdminPath =
    request.nextUrl.pathname === "/ddadmin" ||
    request.nextUrl.pathname.startsWith("/ddadmin/");
  const token = request.nextUrl.searchParams.get("token")?.trim();

  if (isAdminPath && token) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.searchParams.delete("token");
    const response = NextResponse.redirect(redirectUrl);
    response.headers.set("Cache-Control", "no-store, max-age=0");
    response.cookies.set(getAdminSessionCookieName(), token, {
      httpOnly: true,
      secure: adminCookieIsSecure(),
      sameSite: "lax",
      path: "/",
    });
    return response;
  }

  const isSubjectsPath =
    request.nextUrl.pathname === "/subjects" ||
    request.nextUrl.pathname.startsWith("/subjects/");
  const pageOpenid =
    request.nextUrl.searchParams.get("openid")?.trim() ||
    request.nextUrl.searchParams.get("userId")?.trim();
  if (isSubjectsPath && pageOpenid) {
    const requestHeaders = new Headers(request.headers);
    requestHeaders.set("x-page-openid", pageOpenid);
    return NextResponse.next({ request: { headers: requestHeaders } });
  }

  return NextResponse.next();
}
