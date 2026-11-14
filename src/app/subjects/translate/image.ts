export const TRANSLATE_IMAGE_WIDTH = 400;

export type TExifOrientation = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
export type TImageOrientation = "landscape" | "portrait" | "square";

export type TTranslateImageResult = {
  source: string;
  exifOrientation: TExifOrientation | null;
  orientation: TImageOrientation;
  rotationDegrees: number;
  originalWidth: number;
  originalHeight: number;
  width: number;
  height: number;
};

export const calculateImageSize = ({
  naturalWidth,
  naturalHeight,
  targetWidth = TRANSLATE_IMAGE_WIDTH,
}: {
  naturalWidth: number;
  naturalHeight: number;
  targetWidth?: number;
}) => {
  const width = Math.max(1, Math.floor(targetWidth));
  const height = Math.max(
    1,
    Math.round((naturalHeight * width) / Math.max(1, naturalWidth)),
  );
  return { width, height };
};

export const getImageOrientation = (
  width: number,
  height: number,
): TImageOrientation =>
  width > height ? "landscape" : width < height ? "portrait" : "square";

export type TImageTransform = [number, number, number, number, number, number];

export const getOrientedImageLayout = ({
  rawWidth,
  rawHeight,
  orientation,
  targetWidth = TRANSLATE_IMAGE_WIDTH,
}: {
  rawWidth: number;
  rawHeight: number;
  orientation: TExifOrientation;
  targetWidth?: number;
}) => {
  const swapsDimensions = orientation >= 5;
  const visualWidth = swapsDimensions ? rawHeight : rawWidth;
  const visualHeight = swapsDimensions ? rawWidth : rawHeight;
  const width = Math.max(1, Math.floor(targetWidth));
  const scale = width / Math.max(1, visualWidth);
  const height = Math.max(1, Math.round(visualHeight * scale));
  const matrices: Record<TExifOrientation, TImageTransform> = {
    1: [scale, 0, 0, scale, 0, 0],
    2: [-scale, 0, 0, scale, rawWidth * scale, 0],
    3: [-scale, 0, 0, -scale, rawWidth * scale, rawHeight * scale],
    4: [scale, 0, 0, -scale, 0, rawHeight * scale],
    5: [0, scale, scale, 0, 0, 0],
    6: [0, scale, -scale, 0, rawHeight * scale, 0],
    7: [0, -scale, -scale, 0, rawHeight * scale, rawWidth * scale],
    8: [0, -scale, scale, 0, 0, rawWidth * scale],
  };
  return {
    width,
    height,
    visualWidth,
    visualHeight,
    transform: matrices[orientation],
  };
};

const readOrientationValue = (
  view: DataView,
  tiffStart: number,
  littleEndian: boolean,
) => {
  if (tiffStart + 8 > view.byteLength) return null;
  if (view.getUint16(tiffStart + 2, littleEndian) !== 42) return null;

  const ifdOffset = view.getUint32(tiffStart + 4, littleEndian);
  const ifdStart = tiffStart + ifdOffset;
  if (ifdStart + 2 > view.byteLength) return null;

  const entryCount = view.getUint16(ifdStart, littleEndian);
  for (let index = 0; index < entryCount; index += 1) {
    const entryStart = ifdStart + 2 + index * 12;
    if (entryStart + 12 > view.byteLength) return null;
    const tag = view.getUint16(entryStart, littleEndian);
    if (tag !== 0x0112) continue;

    const type = view.getUint16(entryStart + 2, littleEndian);
    const count = view.getUint32(entryStart + 4, littleEndian);
    if (type !== 3 || count < 1) return null;
    const value = view.getUint16(entryStart + 8, littleEndian);
    return value >= 1 && value <= 8 ? (value as TExifOrientation) : null;
  }
  return null;
};

/** 从 JPEG 的 EXIF APP1 段读取 Orientation，不依赖第三方库。 */
export const parseExifOrientation = (
  buffer: ArrayBuffer,
): TExifOrientation | null => {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    return null;
  }

  let offset = 2;
  while (offset + 4 <= bytes.length) {
    if (bytes[offset] !== 0xff) return null;
    const marker = bytes[offset + 1];
    offset += 2;

    if (marker === 0xda || marker === 0xd9) return null;
    if (marker >= 0xd0 && marker <= 0xd7) continue;

    const segmentLength = view.getUint16(offset, false);
    if (segmentLength < 2 || offset + segmentLength > bytes.length) {
      return null;
    }

    if (marker === 0xe1 && segmentLength >= 8) {
      const exifStart = offset + 2;
      const isExif =
        bytes[exifStart] === 0x45 &&
        bytes[exifStart + 1] === 0x78 &&
        bytes[exifStart + 2] === 0x69 &&
        bytes[exifStart + 3] === 0x66 &&
        bytes[exifStart + 4] === 0 &&
        bytes[exifStart + 5] === 0;
      if (isExif) {
        const tiffStart = exifStart + 6;
        const byteOrder = String.fromCharCode(
          bytes[tiffStart],
          bytes[tiffStart + 1],
        );
        if (byteOrder === "II" || byteOrder === "MM") {
          return readOrientationValue(view, tiffStart, byteOrder === "II");
        }
      }
    }

    offset += segmentLength;
  }
  return null;
};

export const readExifOrientation = async (file: File) => {
  const header = await file.slice(0, 256 * 1024).arrayBuffer();
  return parseExifOrientation(header);
};

const readFileAsDataUrl = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("图片读取失败"));
    reader.readAsDataURL(file);
  });

const loadImage = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.style.imageOrientation = "none";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("图片加载失败"));
    image.src = src;
  });

const loadRawBitmap = async (file: File) => {
  if (typeof createImageBitmap !== "function") return null;
  try {
    return await createImageBitmap(file, {
      imageOrientation: "none",
    });
  } catch {
    return null;
  }
};

/** 先按 EXIF 修正方向，再统一重画为 400px 宽。 */
export const imageFileToTranslateImage = async (
  file: File,
): Promise<TTranslateImageResult> => {
  const [source, exifOrientation, bitmap] = await Promise.all([
    readFileAsDataUrl(file),
    readExifOrientation(file),
    loadRawBitmap(file),
  ]);
  const image = bitmap ? null : await loadImage(source);
  const originalWidth = bitmap ? bitmap.width : image!.naturalWidth;
  const originalHeight = bitmap ? bitmap.height : image!.naturalHeight;
  const orientation = exifOrientation ?? 1;
  const layout = getOrientedImageLayout({
    rawWidth: originalWidth,
    rawHeight: originalHeight,
    orientation,
  });
  const canvas = document.createElement("canvas");
  canvas.width = layout.width;
  canvas.height = layout.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    bitmap?.close();
    throw new Error("当前浏览器不支持 Canvas");
  }

  try {
    ctx.setTransform(...layout.transform);
    ctx.drawImage(bitmap ?? image!, 0, 0, originalWidth, originalHeight);
    const rotationDegrees =
      orientation === 3
        ? 180
        : orientation === 5 || orientation === 6
          ? 90
          : orientation === 7 || orientation === 8
            ? -90
            : 0;
    return {
      source: canvas.toDataURL(
        file.type === "image/png" ? "image/png" : "image/jpeg",
        0.9,
      ),
      exifOrientation,
      orientation: getImageOrientation(layout.visualWidth, layout.visualHeight),
      rotationDegrees,
      originalWidth,
      originalHeight,
      width: layout.width,
      height: layout.height,
    };
  } finally {
    bitmap?.close();
  }
};
