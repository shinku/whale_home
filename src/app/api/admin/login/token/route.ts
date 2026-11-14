import { NextRequest, NextResponse } from "next/server";

import {
  adminCookieIsSecure,
  exchangeAdminToken,
  getAdminSessionCookieName,
} from "@/lib/admin-login";

const noStoreHeaders = {
  "Cache-Control": "no-store, max-age=0",
};

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as {
    token?: unknown;
  };
  const token = typeof body.token === "string" ? body.token.trim() : "";

  if (!token) {
    return NextResponse.json(
      { error: "请输入授权 Token" },
      { status: 400, headers: noStoreHeaders },
    );
  }

  try {
    const session = await exchangeAdminToken(token);
    const expiresAt = new Date(session.expires_time).getTime();
    const maxAge = Number.isFinite(expiresAt)
      ? Math.max(1, Math.floor((expiresAt - Date.now()) / 1000))
      : 60;
    const response = NextResponse.json(
      {
        openid: session.openid,
        expires_time: session.expires_time,
      },
      { headers: noStoreHeaders },
    );
    response.cookies.set(getAdminSessionCookieName(), token, {
      httpOnly: true,
      secure: adminCookieIsSecure(),
      sameSite: "lax",
      path: "/",
      maxAge,
    });
    return response;
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Token 无效或已过期",
      },
      { status: 401, headers: noStoreHeaders },
    );
  }
}
