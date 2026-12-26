import { afterEach, describe, expect, it, jest } from "@jest/globals";
import type { NextResponse } from "next/server";

import { POST } from "@/app/api/h5-vip-pay/orders/route";
import {
  H5_PAY_ORDER_TOKEN_COOKIE,
  H5_PAY_SESSION_COOKIE,
} from "@/lib/h5-vip-pay";
import {
  HOST,
  jsonResponse,
  makeRequest,
  restoreFetch,
  stubFetch,
} from "@/tests/helpers/proxy";

afterEach(() => {
  restoreFetch();
  jest.restoreAllMocks();
});

describe("POST /api/h5-vip-pay/orders", () => {
  it("创建订单、转发客户端 IP 并隐藏订单查询凭证", async () => {
    const fetchMock = stubFetch(
      jsonResponse({
        status: 200,
        data: {
          orderNo: "HP20261226000000123456",
          status: "pending",
          amountCents: 2880,
          planName: "季卡会员",
          paymentUrl: "https://wx.tenpay.com/pay",
          orderToken: "private-order-token",
          expiresAt: "2026-12-26T18:00:00.000Z",
        },
      }),
    );

    const request = makeRequest("/api/h5-vip-pay/orders", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-real-ip": "203.0.113.8",
        cookie: `${H5_PAY_SESSION_COOKIE}=session-1`,
      },
      body: JSON.stringify({ planId: "quarter", amountCents: 1 }),
    });
    const response = await POST(request);
    const body = await response.json();

    expect(body).toEqual({
      status: 200,
      data: {
        orderNo: "HP20261226000000123456",
        status: "pending",
        amountCents: 2880,
        planName: "季卡会员",
        paymentUrl: "https://wx.tenpay.com/pay",
        expiresAt: "2026-12-26T18:00:00.000Z",
      },
    });
    const nextResponse = response as NextResponse;
    expect(nextResponse.cookies.get("vip_h5_pay_order_token")?.value).toBe(
      "private-order-token",
    );
    expect(nextResponse.cookies.get("vip_h5_pay_session")?.value).toBe(
      "session-1",
    );

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${HOST}api/h5-vip-pay/orders`);
    expect(new Headers(init?.headers).get("x-client-ip")).toBe("203.0.113.8");
    expect(new Headers(init?.headers).get("x-h5-session-id")).toBe("session-1");
    expect(JSON.parse(String(init?.body))).toEqual({
      planId: "quarter",
    });
  });

  it("首次请求生成匿名浏览器会话", async () => {
    stubFetch(
      jsonResponse({
        status: 200,
        data: {
          orderNo: "HP1",
          status: "pending",
          amountCents: 990,
          planName: "月卡会员",
          paymentUrl: "https://wx.tenpay.com/pay",
          orderToken: "token",
          expiresAt: "2026-12-26T18:00:00.000Z",
        },
      }),
    );

    const response = await POST(
      makeRequest("/api/h5-vip-pay/orders", {
        method: "POST",
        headers: { "x-real-ip": "203.0.113.8" },
        body: JSON.stringify({ planId: "month" }),
      }),
    );

    const nextResponse = response as NextResponse;
    const sessionCookie = nextResponse.cookies.get(
      H5_PAY_SESSION_COOKIE,
    )?.value;
    expect(sessionCookie).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(nextResponse.cookies.get(H5_PAY_ORDER_TOKEN_COOKIE)?.value).toBe(
      "token",
    );
  });
});
