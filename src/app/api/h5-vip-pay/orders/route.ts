import { randomUUID } from "node:crypto";

import { NextRequest, NextResponse } from "next/server";

import {
  H5_PAY_ORDER_TOKEN_COOKIE,
  H5_PAY_SESSION_COOKIE,
  h5PayCookieIsSecure,
  h5PayErrorResponse,
  normalizeH5PaySessionId,
  requestH5PayBackend,
  resolveClientIp,
  type TH5VipOrderCreate,
} from "@/lib/h5-vip-pay";

const noStoreHeaders = {
  "Cache-Control": "no-store, max-age=0",
};

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      planId?: string;
      quantity?: number;
    };
    const clientIp = resolveClientIp(request);
    if (!clientIp) {
      return NextResponse.json(
        { status: 400, message: "无法获取客户端 IP" },
        { status: 400, headers: noStoreHeaders },
      );
    }

    const existingSessionId =
      request.cookies.get(H5_PAY_SESSION_COOKIE)?.value || "";
    const clientSessionId =
      normalizeH5PaySessionId(existingSessionId) ||
      randomUUID().replace(/-/g, "");
    const result = await requestH5PayBackend<TH5VipOrderCreate>(
      "api/h5-vip-pay/orders",
      {
        method: "POST",
        body: JSON.stringify({
          planId: body.planId,
          quantity: body.quantity,
        }),
      },
      {
        "x-client-ip": clientIp,
        "x-h5-session-id": clientSessionId,
      },
    );

    const response = NextResponse.json(
      {
        status: 200,
        data: {
          orderNo: result.orderNo,
          status: result.status,
          amountCents: result.amountCents,
          planName: result.planName,
          paymentUrl: result.paymentUrl,
          expiresAt: result.expiresAt,
        },
      },
      { headers: noStoreHeaders },
    );
    const expiresAt = new Date(result.expiresAt).getTime();
    const maxAge = Number.isFinite(expiresAt)
      ? Math.max(1, Math.floor((expiresAt - Date.now()) / 1000))
      : 2 * 60 * 60;
    response.cookies.set(H5_PAY_SESSION_COOKIE, clientSessionId, {
      httpOnly: true,
      secure: h5PayCookieIsSecure(),
      sameSite: "lax",
      path: "/api/h5-vip-pay",
      maxAge: Math.max(maxAge, 2 * 60 * 60),
    });
    response.cookies.set(H5_PAY_ORDER_TOKEN_COOKIE, result.orderToken, {
      httpOnly: true,
      secure: h5PayCookieIsSecure(),
      sameSite: "lax",
      path: "/api/h5-vip-pay/orders",
      maxAge,
    });
    return response;
  } catch (error) {
    return h5PayErrorResponse(error);
  }
}
