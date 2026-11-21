import { afterEach, describe, expect, it, jest } from "@jest/globals";

import { DEFAULT_USER_AVATAR, getCurrentUser } from "@/components/UserProvider";
import { jsonResponse, restoreFetch, stubFetch } from "@/tests/helpers/proxy";

afterEach(() => {
  restoreFetch();
  jest.restoreAllMocks();
});

describe("getCurrentUser", () => {
  it("通过 API 代理获取当前用户", async () => {
    const fetchMock = stubFetch(
      jsonResponse({
        status: 200,
        openid: "openid-1",
        user_avator: "https://example.com/avatar.png",
        user_name: "小明",
      }),
    );

    await expect(getCurrentUser("openid-1")).resolves.toMatchObject({
      openid: "openid-1",
      user_name: "小明",
    });
    expect(fetchMock.mock.calls[0][0]).toBe("/api/user");
    expect(
      new Headers(fetchMock.mock.calls[0][1]?.headers).get("x-user-id"),
    ).toBe("openid-1");
  });

  it("接口失败时抛出后端 message", async () => {
    stubFetch(jsonResponse({ status: 404, message: "用户不存在" }, 404));

    await expect(getCurrentUser("missing")).rejects.toThrow("用户不存在");
  });

  it("提供默认头像路径", () => {
    expect(DEFAULT_USER_AVATAR).toBe("/default-avatar.svg");
  });
});
