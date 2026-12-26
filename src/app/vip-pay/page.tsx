import type { Metadata } from "next";
import { headers } from "next/headers";

import { VipPayPage } from "./components/VipPayPage";
import { isWeChatUserAgent } from "./wechatBrowser";

export const metadata: Metadata = {
  title: "鲸鱼会员付款",
  description: "鲸鱼会员 H5 支付页面",
};

type TPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const firstValue = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value)?.trim() || "";

export default async function Page({ searchParams }: TPageProps) {
  const params = await searchParams;
  const requestHeaders = await headers();
  const userAgent = requestHeaders.get("user-agent") || "";
  return (
    <VipPayPage
      isWeChat={isWeChatUserAgent(userAgent)}
      initialOrderNo={firstValue(params.orderNo)}
    />
  );
}
