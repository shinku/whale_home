import { afterAll, describe, expect, it, jest } from "@jest/globals";

import {
  getSpeechRecognitionConstructor,
  getSpeechRecognitionTranscript,
  isSpeechRecognitionSupported,
  type TSpeechRecognitionConstructor,
} from "@/app/agent/speechRecognition";

const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");

afterAll(() => {
  if (originalWindow) {
    Object.defineProperty(globalThis, "window", originalWindow);
  } else {
    Reflect.deleteProperty(globalThis, "window");
  }
});

describe("speech recognition support detection", () => {
  it("优先使用标准 SpeechRecognition API", () => {
    const standard = jest.fn() as unknown as TSpeechRecognitionConstructor;
    const webkit = jest.fn() as unknown as TSpeechRecognitionConstructor;
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: {
        SpeechRecognition: standard,
        webkitSpeechRecognition: webkit,
      },
    });

    expect(isSpeechRecognitionSupported()).toBe(true);
    expect(getSpeechRecognitionConstructor()).toBe(standard);
  });

  it("标准 API 不存在时检测 webkitSpeechRecognition", () => {
    const webkit = jest.fn() as unknown as TSpeechRecognitionConstructor;
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: { webkitSpeechRecognition: webkit },
    });

    expect(getSpeechRecognitionConstructor()).toBe(webkit);
  });

  it("未提供 API 时返回不支持", () => {
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: {},
    });

    expect(isSpeechRecognitionSupported()).toBe(false);
  });
});

describe("getSpeechRecognitionTranscript", () => {
  it("按顺序拼接识别结果", () => {
    const results = {
      length: 2,
      0: [{ transcript: " 你好 " }],
      1: [{ transcript: "世界" }],
    } as unknown as SpeechRecognitionResultList;

    expect(getSpeechRecognitionTranscript(results)).toBe("你好 世界");
  });
});
