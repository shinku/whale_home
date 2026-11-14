export const BANNER_TYPE_OPTIONS = [
  { label: "大banner", value: "normal" },
  { label: "icon点位", value: "icon" },
  { label: "内页", value: "innerpage" },
] as const;

export type TBannerType = (typeof BANNER_TYPE_OPTIONS)[number]["value"];

const BANNER_TYPE_VALUES = new Set<string>(
  BANNER_TYPE_OPTIONS.map((option) => option.value),
);

const normalizeBannerType = (value: string): TBannerType | null => {
  const normalized = value.trim().toLowerCase();
  const valueWithLegacyFix =
    normalized === "innerpag" ? "innerpage" : normalized;
  return BANNER_TYPE_VALUES.has(valueWithLegacyFix)
    ? (valueWithLegacyFix as TBannerType)
    : null;
};

export const parseBannerTypes = (value: unknown): TBannerType[] => {
  if (typeof value !== "string") return ["normal"];
  const result = Array.from(
    new Set(
      value
        .split(/[,，]/)
        .map(normalizeBannerType)
        .filter((item): item is TBannerType => Boolean(item)),
    ),
  );
  return result.length > 0 ? result : ["normal"];
};

export const serializeBannerTypes = (types: readonly TBannerType[]) =>
  Array.from(new Set(types)).join(",");

export const bannerTypeLabel = (value: string) =>
  BANNER_TYPE_OPTIONS.filter((option) =>
    parseBannerTypes(value).includes(option.value),
  )
    .map((option) => option.label)
    .join("、");
