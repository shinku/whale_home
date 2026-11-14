import { describe, expect, it } from "@jest/globals";

import { subjectBusinessType } from "@/app/subjects/businessType";

describe("subjectBusinessType", () => {
  it("拼接学科 slug 和导出状态", () => {
    expect(subjectBusinessType("arithmetic", true)).toBe(
      "arithmetic:showExport",
    );
    expect(subjectBusinessType("idiom", false)).toBe("idiom:hideExport");
    expect(subjectBusinessType("words", false)).toBe("word:hideExport");
  });
});
