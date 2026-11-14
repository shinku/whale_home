import { afterEach, describe, expect, it, jest } from "@jest/globals";

import { POST } from "@/app/api/admin/login/token/route";
import {
  jsonResponse,
  makeRequest,
  restoreFetch,
  stubFetch,
} from "@/tests/helpers/proxy";

const requestFor = (body: unknown) =>
  makeRequest("/api/admin/login/token", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

afterEach(() => {
  restoreFetch();
  jest.restoreAllMocks();
});

describe("POST /api/admin/login/token", () => {
  it("服务端校验 token、写入 HttpOnly cookie 并只返回 openid", async () => {
    const expiresTime = new Date(Date.now() + 60_000).toISOString();
    stubFetch(
      jsonResponse({
        status: 200,
        data: {
          openid: "openid-1",
          expires_time: expiresTime,
        },
      }),
    );

    const response = await POST(requestFor({ token: " db-token " }));
    const body = await response.json();
    const cookie = response.headers.get("set-cookie") || "";

    expect(body).toEqual({
      openid: "openid-1",
      expires_time: expiresTime,
    });
    expect(body.token).toBeUndefined();
    expect(cookie).toContain("admin_login_token=db-token");
    expect(cookie.toLowerCase()).toContain("httponly");
    expect(cookie.toLowerCase()).toContain("samesite=lax");
  });

  it("缺少 token 返回 400，且不请求后端", async () => {
    const fetchMock = stubFetch(jsonResponse({ status: 200, data: {} }));

    const response = await POST(requestFor({ token: "  " }));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "请输入授权 Token" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("无效 token 返回 401", async () => {
    stubFetch(
      jsonResponse({ status: 401, message: "登录已过期，请重新扫码" }, 401),
    );

    const response = await POST(requestFor({ token: "expired" }));

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({
      error: "登录已过期，请重新扫码",
    });
  });
});
