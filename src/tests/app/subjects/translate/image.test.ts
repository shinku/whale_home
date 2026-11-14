import { describe, expect, it } from "@jest/globals";

import {
  calculateImageSize,
  getImageOrientation,
  getOrientedImageLayout,
  parseExifOrientation,
  TRANSLATE_IMAGE_WIDTH,
} from "@/app/subjects/translate/image";

const jpegWithOrientation = (orientation: number) => {
  const buffer = new ArrayBuffer(40);
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  bytes.set([0xff, 0xd8], 0);
  bytes.set([0xff, 0xe1], 2);
  view.setUint16(4, 34, false);
  bytes.set([0x45, 0x78, 0x69, 0x66, 0, 0], 6);
  bytes.set([0x49, 0x49], 12);
  view.setUint16(14, 42, true);
  view.setUint32(16, 8, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 0x0112, true);
  view.setUint16(24, 3, true);
  view.setUint32(26, 1, true);
  view.setUint16(30, orientation, true);
  view.setUint32(34, 0, true);
  bytes.set([0xff, 0xd9], 38);
  return buffer;
};

describe("calculateImageSize", () => {
  it("固定 400px 宽并按原图比例计算高度", () => {
    expect(
      calculateImageSize({
        naturalWidth: 1200,
        naturalHeight: 1800,
      }),
    ).toEqual({ width: TRANSLATE_IMAGE_WIDTH, height: 600 });
  });

  it("小图也统一放大到 400px 宽", () => {
    expect(
      calculateImageSize({
        naturalWidth: 320,
        naturalHeight: 240,
      }),
    ).toEqual({ width: 400, height: 300 });
  });

  it("可按指定宽度计算，高度保持比例", () => {
    expect(
      calculateImageSize({
        naturalWidth: 100,
        naturalHeight: 50,
        targetWidth: 200,
      }),
    ).toEqual({ width: 200, height: 100 });
  });
});

describe("parseExifOrientation", () => {
  it("读取 JPEG 的 EXIF Orientation", () => {
    expect(parseExifOrientation(jpegWithOrientation(6))).toBe(6);
    expect(parseExifOrientation(jpegWithOrientation(3))).toBe(3);
  });

  it("非 JPEG 或没有 EXIF 时返回 null", () => {
    expect(parseExifOrientation(new ArrayBuffer(4))).toBeNull();
    expect(
      parseExifOrientation(new Uint8Array([0xff, 0xd8, 0xff, 0xd9]).buffer),
    ).toBeNull();
  });
});

describe("getImageOrientation", () => {
  it("区分横屏、竖屏和方形", () => {
    expect(getImageOrientation(1920, 1080)).toBe("landscape");
    expect(getImageOrientation(1080, 1920)).toBe("portrait");
    expect(getImageOrientation(1000, 1000)).toBe("square");
  });
});

describe("getOrientedImageLayout", () => {
  it("Orientation 6 先顺时针旋转 90°，再压缩到 400px 宽", () => {
    const layout = getOrientedImageLayout({
      rawWidth: 1024,
      rawHeight: 768,
      orientation: 6,
      targetWidth: 400,
    });
    const scale = 400 / 768;

    expect(layout.width).toBe(400);
    expect(layout.height).toBe(533);
    expect(layout.visualWidth).toBe(768);
    expect(layout.visualHeight).toBe(1024);
    expect(layout.transform[0]).toBeCloseTo(0);
    expect(layout.transform[1]).toBeCloseTo(scale);
    expect(layout.transform[2]).toBeCloseTo(-scale);
    expect(layout.transform[4]).toBeCloseTo(layout.width);
  });

  it("Orientation 8 先逆时针旋转 90°", () => {
    const layout = getOrientedImageLayout({
      rawWidth: 1024,
      rawHeight: 768,
      orientation: 8,
      targetWidth: 400,
    });

    expect(layout.width).toBe(400);
    expect(layout.height).toBe(533);
    expect(layout.transform[1]).toBeLessThan(0);
    expect(layout.transform[2]).toBeGreaterThan(0);
  });

  it("Orientation 1 不旋转，只做等比缩放", () => {
    const layout = getOrientedImageLayout({
      rawWidth: 1200,
      rawHeight: 1800,
      orientation: 1,
      targetWidth: 400,
    });

    expect(layout.width).toBe(400);
    expect(layout.height).toBe(600);
    expect(layout.transform).toEqual([1 / 3, 0, 0, 1 / 3, 0, 0]);
  });
});
