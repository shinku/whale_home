import type { TBannerType } from "./types";

export type TBannerSortable = {
  id: number | string;
  iconIndex?: number | null;
  innerPageIndex?: number | null;
  bannerIndex?: number | null;
};

const SORT_FIELD: Record<TBannerType, keyof TBannerSortable> = {
  normal: "bannerIndex",
  icon: "iconIndex",
  innerpage: "innerPageIndex",
};

export const BANNER_SORT_TYPE: Record<TBannerType, string> = {
  normal: "banner",
  icon: "icon",
  innerpage: "innerpage",
};

export const sortBannersByType = <T extends TBannerSortable>(
  banners: readonly T[],
  type: TBannerType | "",
) => {
  if (!type) return [...banners];

  const field = SORT_FIELD[type];
  const indexes = banners.map((banner) => banner[field]);
  const validIndexes = indexes.filter(
    (index): index is number =>
      typeof index === "number" && Number.isInteger(index) && index >= 0,
  );
  const hasMissing = validIndexes.length !== banners.length;
  const hasDuplicates = new Set(validIndexes).size !== validIndexes.length;
  if (hasMissing || hasDuplicates) return [...banners];

  return [...banners].sort(
    (left, right) => Number(left[field]) - Number(right[field]),
  );
};

export const moveBanner = <T extends TBannerSortable>(
  banners: readonly T[],
  dragId: number | string,
  dropId: number | string,
  after: boolean,
) => {
  const next = [...banners];
  const dragIndex = next.findIndex(
    (banner) => String(banner.id) === String(dragId),
  );
  if (dragIndex < 0) return next;

  const [dragged] = next.splice(dragIndex, 1);
  const dropIndex = next.findIndex(
    (banner) => String(banner.id) === String(dropId),
  );
  if (dropIndex < 0) return [...banners];

  next.splice(after ? dropIndex + 1 : dropIndex, 0, dragged);
  return next;
};
