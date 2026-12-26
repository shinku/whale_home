import { describe, expect, it } from "@jest/globals";

import {
  H5_VIP_ORDER_POLL_INTERVAL_MS,
  formatVipPrice,
  isTerminalH5VipOrderStatus,
  isWeChatUserAgent,
} from "@/app/vip-pay/wechatBrowser";

describe("vip-pay 微信浏览器判断", () => {
  it("支付结果每 2 秒串行轮询一次", () => {
    expect(H5_VIP_ORDER_POLL_INTERVAL_MS).toBe(2000);
  });

  it("识别微信和企业微信", () => {
    expect(
      isWeChatUserAgent(
        "Mozilla/5.0 MicroMessenger/8.0.50 NetType/WIFI Language/zh_CN",
      ),
    ).toBe(true);
    expect(
      isWeChatUserAgent(
        "Mozilla/5.0 wxwork/4.1.20 MicroMessenger/7.0.1 Language/zh_CN",
      ),
    ).toBe(true);
  });

  it("不把普通手机或桌面浏览器识别成微信", () => {
    expect(
      isWeChatUserAgent(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1",
      ),
    ).toBe(false);
    expect(
      isWeChatUserAgent(
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0 Safari/537.36",
      ),
    ).toBe(false);
  });

  it("仅在最终状态停止订单轮询", () => {
    expect(isTerminalH5VipOrderStatus("pending")).toBe(false);
    expect(isTerminalH5VipOrderStatus("paid")).toBe(true);
    expect(isTerminalH5VipOrderStatus("closed")).toBe(true);
    expect(isTerminalH5VipOrderStatus("failed")).toBe(true);
  });

  it("格式化元价格", () => {
    expect(formatVipPrice(990)).toBe("¥9.90");
    expect(formatVipPrice(2880)).toBe("¥28.80");
    expect(formatVipPrice(6800)).toBe("¥68.00");
  });
});
