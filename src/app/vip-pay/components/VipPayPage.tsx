"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";

import type {
  TH5VipOrderStatus,
  TH5VipOrderStatusResponse,
  TH5VipPlan,
} from "@/lib/h5-vip-pay";

import {
  H5_VIP_ORDER_POLL_INTERVAL_MS,
  formatVipDateTime,
  formatVipPrice,
  isTerminalH5VipOrderStatus,
} from "../wechatBrowser";

type TApiEnvelope<T> = {
  status?: number;
  data?: T;
  message?: string;
};

type TOrderView = {
  orderNo: string;
  status: TH5VipOrderStatus;
  amountCents: number;
  planName: string;
  membershipEndAt: string | null;
  expiresAt: string;
};

type TProps = {
  isWeChat: boolean;
  initialOrderNo: string;
};

const TERMINAL_MESSAGES: Record<string, string> = {
  closed: "订单已关闭，可以重新选择套餐。",
  failed: "支付未成功，可以重新选择套餐。",
  refunded: "该订单已完成退款。",
};

const WeChatOpenBrowserGuide = () => {
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">(
    "idle",
  );

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopyState("copied");
    } catch {
      setCopyState("failed");
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f4f8f2] px-4 py-10">
      <section className="relative w-full max-w-md overflow-hidden rounded-3xl border border-emerald-100 bg-white p-6 shadow-xl shadow-emerald-950/5">
        <div className="pointer-events-none absolute top-2 right-2 h-24 w-24 rounded-tr-3xl border-t-4 border-r-4 border-dashed border-emerald-500" />
        <div className="pointer-events-none absolute top-3 right-4 text-2xl font-black tracking-[0.2em] text-emerald-600">
          ···
        </div>

        <div className="relative pr-16">
          <span className="inline-flex rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">
            请在系统浏览器中付款
          </span>
          <h1 className="mt-4 text-2xl font-bold tracking-tight text-gray-950">
            请点击右上角菜单
          </h1>
          <p className="mt-3 text-sm leading-6 text-gray-600">
            微信内无法打开银行支付页面。点击右上角
            <span className="mx-1 font-semibold text-gray-900">···</span>
            后，选择“在浏览器打开”或“在默认浏览器中打开”，再继续完成会员付款。
          </p>
        </div>

        <ol className="mt-6 space-y-3 text-sm text-gray-700">
          <li className="flex gap-3 rounded-2xl bg-gray-50 p-3">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-xs font-bold text-white">
              1
            </span>
            <span>点击页面右上角的“···”</span>
          </li>
          <li className="flex gap-3 rounded-2xl bg-gray-50 p-3">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-xs font-bold text-white">
              2
            </span>
            <span>选择“在浏览器打开”</span>
          </li>
          <li className="flex gap-3 rounded-2xl bg-gray-50 p-3">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-xs font-bold text-white">
              3
            </span>
            <span>在浏览器中选择套餐并完成微信付款</span>
          </li>
        </ol>

        <button
          type="button"
          onClick={() => void copyLink()}
          className="mt-6 h-11 w-full rounded-xl border border-emerald-200 bg-white text-sm font-semibold text-emerald-700 transition-colors hover:bg-emerald-50"
        >
          复制当前付款链接
        </button>
        <p className="mt-2 min-h-5 text-center text-xs text-gray-500">
          {copyState === "copied"
            ? "链接已复制，可粘贴到系统浏览器打开。"
            : copyState === "failed"
              ? "复制失败，请手动点击右上角菜单。"
              : "部分微信版本可能没有浏览器菜单，可使用复制链接。"}
        </p>
      </section>
    </main>
  );
};

const OrderProgress = ({
  order,
  error,
  onRestart,
}: {
  order: TOrderView;
  error: string;
  onRestart: () => void;
}) => {
  const isPaid = order.status === "paid" || order.status === "granted";
  const terminalMessage = TERMINAL_MESSAGES[order.status];

  return (
    <section className="rounded-3xl border border-emerald-100 bg-white p-6 text-center shadow-xl shadow-emerald-950/5">
      {isPaid ? (
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-600 text-2xl font-bold text-white">
          ✓
        </div>
      ) : (
        <div className="mx-auto h-14 w-14 animate-spin rounded-full border-4 border-emerald-100 border-t-emerald-600" />
      )}
      <h1 className="mt-4 text-xl font-bold text-gray-950">
        {isPaid
          ? "会员付款成功"
          : terminalMessage
            ? "支付未完成"
            : "正在确认支付结果"}
      </h1>
      <p className="mt-2 text-sm leading-6 text-gray-600">
        {isPaid
          ? `${order.planName}已发放到本次付款的微信账号。`
          : terminalMessage || "支付完成后会自动确认，请不要关闭页面。"}
      </p>
      {!isPaid && error ? (
        <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">
          {error}
        </p>
      ) : null}

      <dl className="mt-6 divide-y divide-gray-100 rounded-2xl bg-gray-50 px-4 text-left text-sm">
        <div className="flex justify-between gap-4 py-3">
          <dt className="text-gray-500">套餐</dt>
          <dd className="font-medium text-gray-900">{order.planName}</dd>
        </div>
        <div className="flex justify-between gap-4 py-3">
          <dt className="text-gray-500">金额</dt>
          <dd className="font-medium text-gray-900">
            {formatVipPrice(order.amountCents)}
          </dd>
        </div>
        <div className="flex justify-between gap-4 py-3">
          <dt className="text-gray-500">订单号</dt>
          <dd className="text-right font-mono text-xs text-gray-700">
            {order.orderNo}
          </dd>
        </div>
        {isPaid && order.membershipEndAt ? (
          <div className="flex justify-between gap-4 py-3">
            <dt className="text-gray-500">会员到期</dt>
            <dd className="font-medium text-gray-900">
              {formatVipDateTime(order.membershipEndAt)}
            </dd>
          </div>
        ) : null}
      </dl>

      {isPaid ? (
        <p className="mt-5 text-xs leading-5 text-gray-500">
          返回小程序后即可使用已开通的会员权益。
        </p>
      ) : (
        <button
          type="button"
          onClick={onRestart}
          className="mt-6 h-11 w-full rounded-xl border border-gray-200 text-sm font-semibold text-gray-700 hover:bg-gray-50"
        >
          重新选择套餐
        </button>
      )}
    </section>
  );
};

export const VipPayPage = ({ isWeChat, initialOrderNo }: TProps) => {
  const [plans, setPlans] = useState<TH5VipPlan[]>([]);
  const [selectedPlanId, setSelectedPlanId] = useState("");
  const [loadingPlans, setLoadingPlans] = useState(!initialOrderNo);
  const [plansError, setPlansError] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [order, setOrder] = useState<TOrderView | null>(
    initialOrderNo
      ? {
          orderNo: initialOrderNo,
          status: "pending",
          amountCents: 0,
          planName: "鲸鱼会员",
          membershipEndAt: null,
          expiresAt: "",
        }
      : null,
  );
  const initialOrderHandledRef = useRef(false);

  useEffect(() => {
    if (isWeChat || initialOrderNo) return;
    const controller = new AbortController();
    setLoadingPlans(true);
    setPlansError("");
    void fetch("/api/h5-vip-pay/plans", {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        const payload = (await response
          .json()
          .catch(() => null)) as TApiEnvelope<TH5VipPlan[]> | null;
        if (!response.ok || payload?.status !== 200 || !payload.data) {
          throw new Error(payload?.message || "会员套餐加载失败");
        }
        setPlans(payload.data);
        setSelectedPlanId(
          payload.data.find((plan) => plan.recommended)?.id ||
            payload.data[0]?.id ||
            "",
        );
      })
      .catch((error: unknown) => {
        if (error instanceof Error && error.name === "AbortError") return;
        setPlansError(
          error instanceof Error ? error.message : "会员套餐加载失败",
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingPlans(false);
      });
    return () => controller.abort();
  }, [initialOrderNo, isWeChat]);

  useEffect(() => {
    if (!initialOrderNo || initialOrderHandledRef.current) return;
    initialOrderHandledRef.current = true;
    window.history.replaceState(
      null,
      "",
      `/vip-pay?orderNo=${encodeURIComponent(initialOrderNo)}`,
    );
  }, [initialOrderNo]);

  useEffect(() => {
    if (!order?.orderNo) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let inFlight = false;

    const clearTimer = () => {
      if (timer) {
        clearTimeout(timer);
        timer = undefined;
      }
    };
    const schedule = () => {
      if (!stopped && !document.hidden) {
        timer = setTimeout(() => void poll(), H5_VIP_ORDER_POLL_INTERVAL_MS);
      }
    };
    const poll = async () => {
      if (stopped || inFlight) return;
      inFlight = true;
      clearTimer();
      try {
        const response = await fetch(
          `/api/h5-vip-pay/orders/${encodeURIComponent(order.orderNo)}`,
          { cache: "no-store" },
        );
        const payload = (await response
          .json()
          .catch(() => null)) as TApiEnvelope<TH5VipOrderStatusResponse> | null;
        if (!response.ok || payload?.status !== 200 || !payload.data) {
          if (response.status === 404) {
            stopped = true;
            setOrder((current) =>
              current
                ? {
                    ...current,
                    status: "failed",
                  }
                : current,
            );
            setSubmitError("订单查询已失效，请重新选择套餐。");
            return;
          }
          throw new Error(payload?.message || "支付结果查询失败");
        }

        const nextOrder: TOrderView = {
          orderNo: payload.data.orderNo,
          status: payload.data.status,
          amountCents: payload.data.amountCents,
          planName: payload.data.planName,
          membershipEndAt: payload.data.membershipEndAt,
          expiresAt: payload.data.expiresAt,
        };
        setOrder(nextOrder);
        setSubmitError("");
        if (isTerminalH5VipOrderStatus(nextOrder.status)) {
          stopped = true;
          return;
        }
        schedule();
      } catch (error) {
        if (stopped) return;
        setSubmitError(
          error instanceof Error ? error.message : "支付结果查询失败，正在重试",
        );
        schedule();
      } finally {
        inFlight = false;
      }
    };
    const onVisibilityChange = () => {
      clearTimer();
      if (!document.hidden) {
        void poll();
      }
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    void poll();
    return () => {
      stopped = true;
      clearTimer();
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [order?.orderNo]);

  const createOrder = async (event: FormEvent) => {
    event.preventDefault();
    if (!selectedPlanId || !agreed || submitting) return;
    setSubmitting(true);
    setSubmitError("");
    try {
      const response = await fetch("/api/h5-vip-pay/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planId: selectedPlanId }),
        cache: "no-store",
      });
      const payload = (await response
        .json()
        .catch(() => null)) as TApiEnvelope<{
        orderNo: string;
        status: TH5VipOrderStatus;
        amountCents: number;
        planName: string;
        paymentUrl: string | null;
        expiresAt: string;
      }> | null;
      if (!response.ok || payload?.status !== 200 || !payload.data) {
        throw new Error(payload?.message || "创建支付订单失败");
      }
      const created = payload.data;
      if (created.status === "pending" && created.paymentUrl) {
        window.location.assign(created.paymentUrl);
        return;
      }
      window.location.assign(
        `/vip-pay?orderNo=${encodeURIComponent(created.orderNo)}`,
      );
    } catch (error) {
      setSubmitError(
        error instanceof Error ? error.message : "创建支付订单失败",
      );
      setSubmitting(false);
    }
  };

  if (isWeChat) {
    return <WeChatOpenBrowserGuide />;
  }

  return (
    <main className="min-h-screen bg-[#f4f8f2] px-4 py-8 text-gray-950">
      <div className="mx-auto w-full max-w-2xl">
        <header className="mb-6 flex items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold tracking-[0.2em] text-emerald-700">
              WHALE VIP
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight">鲸鱼会员</h1>
          </div>
          <span className="rounded-full border border-emerald-200 bg-white px-3 py-1 text-xs text-emerald-700">
            浏览器安全支付
          </span>
        </header>

        {order ? (
          <OrderProgress
            order={order}
            error={submitError}
            onRestart={() => {
              window.location.assign("/vip-pay");
            }}
          />
        ) : (
          <form
            onSubmit={(event) => void createOrder(event)}
            className="rounded-3xl border border-emerald-100 bg-white p-5 shadow-xl shadow-emerald-950/5 sm:p-6"
          >
            <div className="mb-4">
              <h2 className="text-base font-semibold">选择会员套餐</h2>
              <p className="mt-1 text-xs text-gray-500">
                支付成功后，会员会发放到完成付款的微信账号。
              </p>
            </div>

            {loadingPlans ? (
              <div className="flex min-h-48 items-center justify-center text-sm text-gray-500">
                正在加载套餐...
              </div>
            ) : plansError ? (
              <div className="rounded-2xl border border-red-100 bg-red-50 p-4 text-sm text-red-700">
                {plansError}
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-3">
                {plans.map((plan) => {
                  const selected = selectedPlanId === plan.id;
                  return (
                    <button
                      key={plan.id}
                      type="button"
                      onClick={() => setSelectedPlanId(plan.id)}
                      className={`relative rounded-2xl border p-4 text-left transition ${
                        selected
                          ? "border-emerald-600 bg-emerald-50 ring-2 ring-emerald-600/10"
                          : "border-gray-200 bg-white hover:border-emerald-300"
                      }`}
                    >
                      {plan.badge ? (
                        <span className="absolute top-3 right-3 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                          {plan.badge}
                        </span>
                      ) : null}
                      <p className="pr-10 text-sm font-semibold text-gray-900">
                        {plan.name}
                      </p>
                      <p className="mt-3 text-2xl font-bold text-emerald-700">
                        {formatVipPrice(plan.priceCents)}
                      </p>
                      <p className="mt-1 text-xs text-gray-500">
                        有效 {plan.durationDays} 天
                      </p>
                      <p className="mt-3 min-h-8 text-xs leading-4 text-gray-500">
                        {plan.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}

            <label className="mt-5 flex cursor-pointer items-start gap-2 text-xs leading-5 text-gray-600">
              <input
                type="checkbox"
                checked={agreed}
                onChange={(event) => setAgreed(event.target.checked)}
                className="mt-1 h-4 w-4 accent-emerald-600"
              />
              <span>
                我已阅读并同意
                <a
                  href="https://fms.whalepea.com/home/policy.html"
                  target="_blank"
                  rel="noreferrer"
                  className="mx-1 font-medium text-emerald-700 underline"
                >
                  会员服务协议
                </a>
              </span>
            </label>

            {submitError ? (
              <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">
                {submitError}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={!selectedPlanId || !agreed || submitting}
              className="mt-5 h-12 w-full rounded-xl bg-emerald-600 text-sm font-bold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-gray-300"
            >
              {submitting ? "正在前往微信支付..." : "确认支付"}
            </button>
          </form>
        )}
      </div>
    </main>
  );
};
