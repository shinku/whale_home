"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from "react";

export const DEFAULT_USER_AVATAR = "/default-avatar.svg";

export type TCurrentUser = {
  status: number;
  openid: string;
  user_avator?: string;
  user_mobile?: string;
  user_name?: string;
  lane?: string;
  agree_first_deal?: boolean;
  type?: string;
  name?: string;
  active?: boolean;
  available_start?: string;
  available_end?: string;
  amount?: number;
  count_clear_hands_write_limit?: number;
  count_convert_file_limit?: number;
  count_expend_2_file_limit?: number;
  count_error_collect_limit?: number;
  count_text_2_word_limit?: number;
};

type TUserContext = {
  openid: string;
  user: TCurrentUser | null;
  avatarUrl: string;
  loading: boolean;
  error: string;
};

const UserContext = createContext<TUserContext | null>(null);

export const getCurrentUser = async (openid: string, signal?: AbortSignal) => {
  const response = await fetch("/api/user", {
    method: "GET",
    headers: {
      "x-user-id": openid,
    },
    signal,
  });
  const body = (await response.json().catch(() => null)) as
    TCurrentUser | { status?: number; message?: string } | null;
  if (!response.ok || body?.status !== 200 || !("openid" in (body ?? {}))) {
    throw new Error(
      (body && "message" in body && body.message) || "获取用户信息失败",
    );
  }
  return body as TCurrentUser;
};

export const UserProvider = ({
  openid,
  children,
}: PropsWithChildren<{ openid: string }>) => {
  const [user, setUser] = useState<TCurrentUser | null>(null);
  const [loading, setLoading] = useState(Boolean(openid));
  const [error, setError] = useState("");

  useEffect(() => {
    const normalizedOpenid = openid.trim();
    if (!normalizedOpenid) {
      setUser(null);
      setLoading(false);
      setError("");
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError("");
    void getCurrentUser(normalizedOpenid, controller.signal)
      .then((currentUser) => setUser(currentUser))
      .catch((currentError: unknown) => {
        if (
          currentError instanceof Error &&
          currentError.name === "AbortError"
        ) {
          return;
        }
        setUser(null);
        setError(
          currentError instanceof Error
            ? currentError.message
            : "获取用户信息失败",
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [openid]);

  const value = useMemo<TUserContext>(
    () => ({
      openid,
      user,
      avatarUrl: user?.user_avator?.trim() || DEFAULT_USER_AVATAR,
      loading,
      error,
    }),
    [error, loading, openid, user],
  );

  return <UserContext.Provider value={value}>{children}</UserContext.Provider>;
};

export const useUser = () => {
  const context = useContext(UserContext);
  if (!context) {
    throw new Error("useUser 必须在 UserProvider 内使用");
  }
  return context;
};
