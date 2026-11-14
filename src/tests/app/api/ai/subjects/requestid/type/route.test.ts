import { afterEach, describe, expect, it, jest } from "@jest/globals";

import { PUT } from "@/app/api/ai/subjects/[requestid]/type/route";
import {
  HOST,
  jsonResponse,
  makeRequest,
  restoreFetch,
  stubFetch,
  stubFetchReject,
} from "@/tests/helpers/proxy";

const contextFor = (requestid: string) => ({
  params: Promise.resolve({ requestid }),
});

const requestFor = (requestid: string, body: unknown) =>
  makeRequest(`/api/ai/subjects/${requestid}/type`, {
    method: "PUT",
    headers: {
      "content-type": "application/json",
      "x-user-id": "openid-1",
    },
    body: JSON.stringify(body),
  });

afterEach(() => {
  restoreFetch();
  jest.restoreAllMocks();
});

describe("PUT /api/ai/subjects/[requestid]/type", () => {
  it("代理更新 type 并转发用户身份", async () => {
    const fetchMock = stubFetch(
      jsonResponse({
        status: 200,
        data: {
          requestid: "rid-1",
          type: "arithmetic:showExport",
        },
      }),
    );

    const response = await PUT(
      requestFor("rid-1", { type: "arithmetic:showExport" }),
      contextFor("rid-1"),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      data: {
        requestid: "rid-1",
        type: "arithmetic:showExport",
      },
    });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${HOST}api/ai/subjects/rid-1/type`);
    expect(init?.method).toBe("PUT");
    expect(new Headers(init?.headers).get("x-user-id")).toBe("openid-1");
    expect(JSON.parse(String(init?.body))).toEqual({
      type: "arithmetic:showExport",
    });
  });

  it("缺少参数时不请求后端", async () => {
    const fetchMock = stubFetch(jsonResponse({ status: 200, data: {} }));

    const response = await PUT(
      requestFor("rid-1", { type: "" }),
      contextFor("rid-1"),
    );

    expect(response.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("后端失败时返回错误", async () => {
    stubFetch(
      jsonResponse(
        {
          status: 404,
          message: "记录不存在、已过期或无权更新",
        },
        500,
      ),
    );

    const response = await PUT(
      requestFor("rid-1", { type: "words:hideExport" }),
      contextFor("rid-1"),
    );

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({
      error: "记录不存在、已过期或无权更新",
    });
  });

  it("网络异常返回 500", async () => {
    stubFetchReject(new Error("network down"));
    jest.spyOn(console, "error").mockImplementation(() => {});

    const response = await PUT(
      requestFor("rid-1", { type: "words:hideExport" }),
      contextFor("rid-1"),
    );

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({
      error: "更新业务类型失败",
    });
  });
});
