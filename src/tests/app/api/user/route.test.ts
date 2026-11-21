import { afterEach, describe, expect, it, jest } from "@jest/globals";

import { GET, POST } from "@/app/api/user/route";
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

describe("/api/user", () => {
  it("GET 使用 x-user-id 获取用户信息", async () => {
    const fetchMock = stubFetch(
      jsonResponse({
        status: 200,
        openid: "openid-1",
        user_name: "小明",
      }),
    );

    const response = await GET(
      makeRequest("/api/user", {
        headers: { "x-user-id": "openid-1" },
      }),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      status: 200,
      openid: "openid-1",
    });
    expect(fetchMock.mock.calls[0][0]).toBe(`${HOST}api/user`);
    expect(
      new Headers(fetchMock.mock.calls[0][1]?.headers).get("x-user-id"),
    ).toBe("openid-1");
  });

  it("保留 POST 兼容", async () => {
    const fetchMock = stubFetch(
      jsonResponse({ status: 200, openid: "openid-1" }),
    );

    const response = await POST(
      makeRequest("/api/user", {
        method: "POST",
        headers: { "x-user-id": "openid-1" },
      }),
    );

    expect(response.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("缺少 x-user-id 返回 400", async () => {
    const fetchMock = stubFetch(jsonResponse({ status: 200 }));

    const response = await GET(makeRequest("/api/user"));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      status: 400,
      message: "Missing x-user-id header",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
