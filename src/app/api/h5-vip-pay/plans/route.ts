import { NextResponse } from "next/server";

import {
  h5PayErrorResponse,
  requestH5PayBackend,
  type TH5VipPlan,
} from "@/lib/h5-vip-pay";

export async function GET() {
  try {
    const plans = await requestH5PayBackend<TH5VipPlan[]>(
      "api/h5-vip-pay/plans",
    );
    return NextResponse.json(
      { status: 200, data: plans },
      { headers: { "Cache-Control": "no-store, max-age=0" } },
    );
  } catch (error) {
    return h5PayErrorResponse(error);
  }
}
