import { isRecord, readList, readNumber, type LegacyRecord } from './legacy-values';

interface VisibleArea {
  x: number;
  y: number;
  width: number;
  height: number;
  /** Size of the whole picture, in the same unit as the area. */
  fullWidth: number;
  fullHeight: number;
}

function readCrop(record: LegacyRecord): VisibleArea | null {
  if (!isRecord(record.crop)) {
    return null;
  }
  const crop = record.crop;
  const area = {
    x: readNumber(crop.x, 0),
    y: readNumber(crop.y, 0),
    width: readNumber(crop.width, 0),
    height: readNumber(crop.height, 0),
    fullWidth: readNumber(crop.naturalWidth, 0),
    fullHeight: readNumber(crop.naturalHeight, 0),
  };
  const hasSize = area.width > 0 && area.height > 0 && area.fullWidth > 0 && area.fullHeight > 0;
  return hasSize ? area : null;
}

/**
 * Our pictures are always shown whole. A cropped or flipped one is wrapped in an SVG picture that shows
 * it as before; the original stays inside, so nothing is lost and no pixels have to be redrawn.
 */
export function applyCropAndFlip(record: LegacyRecord, dataUrl: string): string {
  const [horizontalScale, verticalScale] = readList(record.scale);
  const isFlippedHorizontally = horizontalScale === -1;
  const isFlippedVertically = verticalScale === -1;
  const crop = readCrop(record);
  if (!crop && !isFlippedHorizontally && !isFlippedVertically) {
    return dataUrl;
  }
  const width = readNumber(record.width, 0) || 1;
  const height = readNumber(record.height, 0) || 1;
  const area = crop ?? { x: 0, y: 0, width, height, fullWidth: width, fullHeight: height };
  const flip =
    `translate(${isFlippedHorizontally ? area.width : 0} ${isFlippedVertically ? area.height : 0}) ` +
    `scale(${isFlippedHorizontally ? -1 : 1} ${isFlippedVertically ? -1 : 1})`;
  const href = dataUrl.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
  const markup =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${area.width}" height="${area.height}" ` +
    `viewBox="0 0 ${area.width} ${area.height}" preserveAspectRatio="none"><g transform="${flip}">` +
    `<image x="${0 - area.x}" y="${0 - area.y}" width="${area.fullWidth}" height="${area.fullHeight}" ` +
    `preserveAspectRatio="none" href="${href}"/></g></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(markup)}`;
}
