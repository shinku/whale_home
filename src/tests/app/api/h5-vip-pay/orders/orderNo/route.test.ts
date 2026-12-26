import { afterEach, describe, expect, it, jest } from "@jest/globals";

import { GET } from "@/app/api/h5-vip-pay/orders/[orderNo]/route";
import {
  H5_PAY_ORDER_TOKEN_COOKIE,
  type TH5VipOrderStatusResponse,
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

describe("GET /api/h5-vip-pay/orders/:orderNo", () => {
  it("使用 HttpOnly cookie 查询订单状态", async () => {
    const fetchMock = stubFetch(
      jsonResponse({
        status: 200,
        data: {
          orderNo: "HP1",
          status: "paid",
          amountCents: 990,
          planName: "月卡会员",
          durationDays: 30,
          paidAt: "2026-12-26T10:00:00.000Z",
          membershipEndAt: "2027-01-25T10:00:00.000Z",
          expiresAt: "2026-12-26T18:00:00.000Z",
        },
      }),
    );
    const request = makeRequest("/api/h5-vip-pay/orders/HP1", {
      headers: {
        cookie: `${H5_PAY_ORDER_TOKEN_COOKIE}=status-token`,
      },
    });

    const response = await GET(request, {
      params: Promise.resolve({ orderNo: "HP1" }),
    });
    const body = (await response.json()) as {
      data: TH5VipOrderStatusResponse;
    };

    expect(body.data.status).toBe("paid");
    expect(fetchMock.mock.calls[0][0]).toBe(`${HOST}api/h5-vip-pay/orders/HP1`);
    expect(
      new Headers(fetchMock.mock.calls[0][1]?.headers).get("x-order-token"),
    ).toBe("status-token");
  });

  it("缺少订单查询凭证时直接返回 404", async () => {
    const fetchMock = stubFetch(jsonResponse({ status: 200, data: {} }));

    const response = await GET(makeRequest("/api/h5-vip-pay/orders/HP1"), {
      params: Promise.resolve({ orderNo: "HP1" }),
    });

    expect(response.status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
