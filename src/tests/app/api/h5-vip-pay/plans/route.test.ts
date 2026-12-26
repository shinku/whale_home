import { afterEach, describe, expect, it, jest } from "@jest/globals";

import { GET } from "@/app/api/h5-vip-pay/plans/route";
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

describe("GET /api/h5-vip-pay/plans", () => {
  it("返回 backend 套餐列表", async () => {
    const fetchMock = stubFetch(
      jsonResponse({
        status: 200,
        data: [{ id: "month", name: "月卡会员", priceCents: 990 }],
      }),
    );

    const response = await GET();

    expect(await response.json()).toEqual({
      status: 200,
      data: [{ id: "month", name: "月卡会员", priceCents: 990 }],
    });
    expect(fetchMock.mock.calls[0][0]).toBe(`${HOST}api/h5-vip-pay/plans`);
  });

  it("透传 backend 错误状态和文案", async () => {
    stubFetch(jsonResponse({ status: 503, message: "套餐暂不可用" }, 503));

    const response = await GET();

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      status: 503,
      message: "套餐暂不可用",
    });
  });
});
