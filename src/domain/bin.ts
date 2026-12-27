/** How far to the side of the finger the bin appears, so dragging straight down never reaches it. */
const away = 170;
const margin = 12;

/** Where the left edge of the bin goes, on the side of the finger with more room. All within the page. */
export function binLeft(
  finger: number,
  page: { width: number; left: number; right: number },
  width: number,
): number {
  const first = page.left + margin;
  const last = page.width - page.right - margin - width;
  const side = finger < (page.left + page.width - page.right) / 2 ? 1 : -1;
  return Math.max(first, Math.min(last, finger + side * away - width / 2));
}
