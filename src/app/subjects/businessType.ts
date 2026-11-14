import type { TSubjectSlug } from "./subjects";

const SUBJECT_BUSINESS_NAMES: Record<TSubjectSlug, string> = {
  arithmetic: "arithmetic",
  vertical: "vertical",
  copybook: "copybook",
  idiom: "idiom",
  translate: "translate",
  formula: "formula",
  words: "word",
};

export const subjectBusinessType = (slug: TSubjectSlug, showExport: boolean) =>
  `${SUBJECT_BUSINESS_NAMES[slug]}:${showExport ? "showExport" : "hideExport"}`;
