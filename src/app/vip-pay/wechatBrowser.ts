import type { TH5VipOrderStatus } from "@/lib/h5-vip-pay";

export const H5_VIP_ORDER_POLL_INTERVAL_MS = 2000;

export const isWeChatUserAgent = (userAgent: string) =>
  /MicroMessenger|wxwork/i.test(userAgent);

export const isTerminalH5VipOrderStatus = (status: TH5VipOrderStatus) =>
  status === "paid" ||
  status === "closed" ||
  status === "failed" ||
  status === "refunded" ||
  status === "granted";

export const formatVipPrice = (priceCents: number) =>
  `¥${(Math.max(0, Number(priceCents) || 0) / 100).toFixed(2)}`;

export const formatVipDateTime = (value: string | null | undefined) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
};
