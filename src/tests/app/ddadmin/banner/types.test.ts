import { describe, expect, it } from "@jest/globals";

import {
  bannerTypeLabel,
  parseBannerTypes,
  serializeBannerTypes,
} from "@/app/ddadmin/banner/types";

describe("banner types", () => {
  it("解析逗号分隔的多类型", () => {
    expect(parseBannerTypes("icon,normal")).toEqual(["icon", "normal"]);
    expect(parseBannerTypes(" icon，innerpage ")).toEqual([
      "icon",
      "innerpage",
    ]);
  });

  it("兼容历史拼写 innerpag", () => {
    expect(parseBannerTypes("innerpag,icon")).toEqual(["innerpage", "icon"]);
  });

  it("空值回退 normal，序列化使用英文逗号", () => {
    expect(parseBannerTypes("")).toEqual(["normal"]);
    expect(serializeBannerTypes(["icon", "innerpage", "icon"])).toBe(
      "icon,innerpage",
    );
  });

  it("生成多类型展示文本", () => {
    expect(bannerTypeLabel("icon,innerpage")).toBe("icon点位、内页");
  });
});
