import { NextRequest, NextResponse } from "next/server";

import { getApiHost } from "@/utils";

type TRouteContext = {
  params: Promise<{ requestid: string }>;
};

type TSubjectTypeResponse = {
  status?: number;
  data?: unknown;
  message?: string;
};

export async function PUT(request: NextRequest, { params }: TRouteContext) {
  const { requestid } = await params;
  const body = (await request.json().catch(() => ({}))) as {
    type?: unknown;
  };
  const type = typeof body.type === "string" ? body.type.trim() : "";

  if (!requestid.trim() || !type) {
    return NextResponse.json(
      { error: "requestid 和 type 不能为空" },
      { status: 400 },
    );
  }

  const headers = new Headers({ "Content-Type": "application/json" });
  const userId = request.headers.get("x-user-id")?.trim();
  const authorization = request.headers.get("authorization");
  if (userId) headers.set("x-user-id", userId);
  if (authorization) headers.set("Authorization", authorization);

  try {
    const response = await fetch(
      `${getApiHost()}api/ai/subjects/${encodeURIComponent(requestid)}/type`,
      {
        method: "PUT",
        headers,
        body: JSON.stringify({ type }),
        cache: "no-store",
      },
    );
    const upstreamBody = (await response
      .json()
      .catch(() => null)) as TSubjectTypeResponse | null;

    if (
      !response.ok ||
      upstreamBody?.status !== 200 ||
      upstreamBody.data == null
    ) {
      return NextResponse.json(
        { error: upstreamBody?.message || "更新业务类型失败" },
        { status: response.ok ? 500 : response.status },
      );
    }

    return NextResponse.json({ data: upstreamBody.data });
  } catch (error) {
    console.error("Error updating subject type:", error);
    return NextResponse.json({ error: "更新业务类型失败" }, { status: 500 });
  }
}
