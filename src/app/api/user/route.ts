import { getApiHost } from "@/utils";

const getCurrentUser = async (request: Request) => {
  const userId = request.headers.get("x-user-id")?.trim();
  if (!userId) {
    return Response.json(
      { status: 400, message: "Missing x-user-id header" },
      { status: 400 },
    );
  }

  try {
    const response = await fetch(`${getApiHost()}api/user`, {
      method: "GET",
      headers: { "x-user-id": userId },
      cache: "no-store",
    });
    const body = await response.json().catch(() => null);
    if (!response.ok || body?.status !== 200) {
      const status = response.ok ? 500 : response.status;
      return Response.json(
        {
          status,
          message: body?.message || "获取用户信息失败",
        },
        { status },
      );
    }
    return Response.json(body);
  } catch (error) {
    console.error("Error fetching user info:", error);
    return Response.json(
      { status: 500, message: "Internal Server Error" },
      { status: 500 },
    );
  }
};

export const GET = getCurrentUser;
/** 兼容旧调用。 */
export const POST = getCurrentUser;
