import { isIP } from "node:net";

import { getApiHost } from "@/utils";

export const H5_PAY_SESSION_COOKIE =
  process.env.H5_PAY_SESSION_COOKIE || "vip_h5_pay_session";
export const H5_PAY_ORDER_TOKEN_COOKIE =
  process.env.H5_PAY_ORDER_TOKEN_COOKIE || "vip_h5_pay_order_token";

export type TH5VipPlan = {
  id: string;
  name: string;
  durationDays: number;
  priceCents: number;
  originalPriceCents: number;
  badge: string;
  description: string;
  recommended: boolean;
};

export type TH5VipOrderStatus =
  "pending" | "paid" | "closed" | "failed" | "refunded" | "granted";

export type TH5VipOrderCreate = {
  orderNo: string;
  status: TH5VipOrderStatus;
  amountCents: number;
  planName: string;
  paymentUrl: string | null;
  orderToken: string;
  expiresAt: string;
};

export type TH5VipOrderStatusResponse = {
  orderNo: string;
  status: TH5VipOrderStatus;
  amountCents: number;
  planName: string;
  durationDays: number;
  paidAt: string | null;
  membershipEndAt: string | null;
  expiresAt: string;
};

type TBackendEnvelope<T> = {
  status?: number;
  data?: T;
  message?: string;
  code?: string;
};

export class H5PayBackendError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status = 502, code?: string) {
    super(message);
    this.name = "H5PayBackendError";
    this.status = status;
    this.code = code;
  }
}

export const h5PayCookieIsSecure = () => process.env.NODE_ENV === "production";

export const normalizeH5PaySessionId = (value: unknown) => {
  const normalized = String(value || "").trim();
  if (
    !normalized ||
    normalized.length > 64 ||
    !/^[A-Za-z0-9_-]+$/.test(normalized)
  ) {
    return "";
  }
  return normalized;
};

export const resolveClientIp = (request: Request) => {
  const realIp = request.headers.get("x-real-ip")?.trim() || "";
  if (realIp && isIP(realIp)) {
    return realIp;
  }

  const forwardedFor = request.headers.get("x-forwarded-for") || "";
  const firstForwardedIp = forwardedFor.split(",")[0]?.trim() || "";
  if (firstForwardedIp && isIP(firstForwardedIp)) {
    return firstForwardedIp;
  }

  if (process.env.NODE_ENV !== "production") {
    return "127.0.0.1";
  }
  return "";
};

export const requestH5PayBackend = async <T>(
  path: string,
  init: RequestInit = {},
  extraHeaders: Record<string, string> = {},
): Promise<T> => {
  const headers = new Headers(init.headers);
  headers.set("Content-Type", "application/json");
  for (const [name, value] of Object.entries(extraHeaders)) {
    if (value) headers.set(name, value);
  }

  let response: Response;
  try {
    response = await fetch(`${getApiHost()}${path.replace(/^\/+/, "")}`, {
      ...init,
      cache: "no-store",
      headers,
    });
  } catch {
    throw new H5PayBackendError("支付服务暂时不可用，请稍后重试", 502);
  }

  const body = (await response
    .json()
    .catch(() => null)) as TBackendEnvelope<T> | null;
  if (!response.ok || body?.status !== 200 || body.data == null) {
    throw new H5PayBackendError(
      body?.message || "支付服务请求失败",
      response.ok ? body?.status || 502 : response.status,
      body?.code,
    );
  }
  return body.data;
};

export const h5PayErrorResponse = (error: unknown) => {
  if (error instanceof H5PayBackendError) {
    return Response.json(
      {
        status: error.status,
        message: error.message,
        ...(error.code ? { code: error.code } : {}),
      },
      { status: error.status, headers: { "Cache-Control": "no-store" } },
    );
  }
  return Response.json(
    {
      status: 500,
      message: error instanceof Error ? error.message : "请求失败",
    },
    { status: 500, headers: { "Cache-Control": "no-store" } },
  );
};
