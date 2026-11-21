import { describe, expect, it } from "@jest/globals";

import {
  BANNER_SORT_TYPE,
  moveBanner,
  sortBannersByType,
} from "@/app/ddadmin/banner/sort";

const banners = [
  { id: 1, iconIndex: 2, innerPageIndex: null, bannerIndex: 1 },
  { id: 2, iconIndex: 0, innerPageIndex: null, bannerIndex: 0 },
  { id: 3, iconIndex: 1, innerPageIndex: null, bannerIndex: 2 },
];

describe("sortBannersByType", () => {
  it("按类型对应 index 升序展示", () => {
    expect(sortBannersByType(banners, "icon").map((item) => item.id)).toEqual([
      2, 3, 1,
    ]);
    expect(sortBannersByType(banners, "normal").map((item) => item.id)).toEqual(
      [2, 1, 3],
    );
  });

  it("index 缺失时保持接口顺序", () => {
    const withMissing = [
      { id: 1, iconIndex: 0 },
      { id: 2, iconIndex: null },
    ];
    expect(sortBannersByType(withMissing, "icon")).toEqual(withMissing);
  });

  it("index 重复时保持接口顺序", () => {
    const duplicated = [
      { id: 1, iconIndex: 0 },
      { id: 2, iconIndex: 0 },
    ];
    expect(sortBannersByType(duplicated, "icon")).toEqual(duplicated);
  });
});

describe("moveBanner", () => {
  it("支持拖到目标前或后", () => {
    expect(moveBanner(banners, 1, 3, false).map((item) => item.id)).toEqual([
      2, 1, 3,
    ]);
    expect(moveBanner(banners, 1, 2, true).map((item) => item.id)).toEqual([
      2, 1, 3,
    ]);
  });

  it("映射后端排序 type", () => {
    expect(BANNER_SORT_TYPE).toEqual({
      normal: "banner",
      icon: "icon",
      innerpage: "innerpage",
    });
  });
});
