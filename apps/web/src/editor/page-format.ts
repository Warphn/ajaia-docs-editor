/**
 * A4 with 25 mm margins, used identically by the on-screen sheets and the print stylesheet, so lines
 * wrap at the same place and every page holds the same content on screen and on paper.
 */
export const PAGE_FORMAT_MM = { width: 210, height: 297, margin: 25 } as const;
/** Space between two sheets on screen. */
export const PAGE_GAP_MM = 8;

const PIXELS_PER_MILLIMETER = 96 / 25.4;

export const PAGE_WIDTH_PX = PAGE_FORMAT_MM.width * PIXELS_PER_MILLIMETER;
export const PAGE_CONTENT_WIDTH_PX = (PAGE_FORMAT_MM.width - 2 * PAGE_FORMAT_MM.margin) * PIXELS_PER_MILLIMETER;
export const PAGE_CONTENT_HEIGHT_PX = (PAGE_FORMAT_MM.height - 2 * PAGE_FORMAT_MM.margin) * PIXELS_PER_MILLIMETER;
/** Distance from the first line of a page to the first line of the next one. */
export const PAGE_PITCH_PX = (PAGE_FORMAT_MM.height + PAGE_GAP_MM) * PIXELS_PER_MILLIMETER;
