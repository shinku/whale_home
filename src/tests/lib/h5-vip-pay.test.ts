import { afterEach, describe, expect, it, jest } from "@jest/globals";

import {
  h5PayCookieIsSecure,
  normalizeH5PaySessionId,
  requestH5PayBackend,
  resolveClientIp,
} from "@/lib/h5-vip-pay";
import {
  HOST,
  jsonResponse,
  restoreFetch,
  stubFetch,
} from "@/tests/helpers/proxy";

afterEach(() => {
  restoreFetch();
  jest.restoreAllMocks();
});

describe("H5 VIP pay helpers", () => {
  it("校验匿名浏览器会话 ID", () => {
    expect(normalizeH5PaySessionId("session_123-abc")).toBe("session_123-abc");
    expect(normalizeH5PaySessionId("bad session")).toBe("");
    expect(normalizeH5PaySessionId("")).toBe("");
  });

  it("优先使用 Nginx 写入的真实客户端 IP", () => {
    const request = new Request("http://localhost/api", {
      headers: {
        "x-real-ip": "203.0.113.8",
        "x-forwarded-for": "198.51.100.2, 10.0.0.1",
      },
    });
    expect(resolveClientIp(request)).toBe("203.0.113.8");
  });

  it("在 x-real-ip 缺失时读取 x-forwarded-for", () => {
    const request = new Request("http://localhost/api", {
      headers: {
        "x-forwarded-for": "198.51.100.2, 10.0.0.1",
      },
    });
    expect(resolveClientIp(request)).toBe("198.51.100.2");
  });

  it("请求 backend 并解包 data", async () => {
    const fetchMock = stubFetch(
      jsonResponse({ status: 200, data: { orderNo: "HP1" } }),
    );

    await expect(
      requestH5PayBackend<{ orderNo: string }>(
        "api/h5-vip-pay/orders/HP1",
        { method: "GET" },
        { "x-order-token": "token-1" },
      ),
    ).resolves.toEqual({ orderNo: "HP1" });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${HOST}api/h5-vip-pay/orders/HP1`);
    expect(init?.cache).toBe("no-store");
    expect(new Headers(init?.headers).get("x-order-token")).toBe("token-1");
  });

  it("把 backend 业务错误转换为 H5PayBackendError", async () => {
    stubFetch(
      jsonResponse(
        { status: 409, message: "上一笔支付状态确认中", code: "PAY_PENDING" },
        409,
      ),
    );

    await expect(
      requestH5PayBackend("api/h5-vip-pay/orders", { method: "POST" }),
    ).rejects.toMatchObject({
      name: "H5PayBackendError",
      status: 409,
      code: "PAY_PENDING",
      message: "上一笔支付状态确认中",
    });
  });

  it("生产环境启用安全 cookie", () => {
    const original = process.env.NODE_ENV;
    try {
      (process.env as Record<string, string | undefined>).NODE_ENV =
        "production";
      expect(h5PayCookieIsSecure()).toBe(true);
      (process.env as Record<string, string | undefined>).NODE_ENV = "test";
      expect(h5PayCookieIsSecure()).toBe(false);
    } finally {
      (process.env as Record<string, string | undefined>).NODE_ENV = original;
    }
  });
});
