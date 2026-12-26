import { NextRequest, NextResponse } from "next/server";

import {
  H5_PAY_ORDER_TOKEN_COOKIE,
  h5PayErrorResponse,
  requestH5PayBackend,
  type TH5VipOrderStatusResponse,
} from "@/lib/h5-vip-pay";

type TRouteContext = {
  params: Promise<{ orderNo: string }>;
};

export async function GET(request: NextRequest, { params }: TRouteContext) {
  try {
    const { orderNo } = await params;
    const orderToken =
      request.cookies.get(H5_PAY_ORDER_TOKEN_COOKIE)?.value?.trim() || "";
    if (!orderNo || !orderToken) {
      return NextResponse.json(
        { status: 404, message: "订单不存在" },
        {
          status: 404,
          headers: { "Cache-Control": "no-store, max-age=0" },
        },
      );
    }

    const status = await requestH5PayBackend<TH5VipOrderStatusResponse>(
      `api/h5-vip-pay/orders/${encodeURIComponent(orderNo)}`,
      { method: "GET" },
      { "x-order-token": orderToken },
    );
    return NextResponse.json(
      { status: 200, data: status },
      { headers: { "Cache-Control": "no-store, max-age=0" } },
    );
  } catch (error) {
    return h5PayErrorResponse(error);
  }
}
