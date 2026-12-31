/**
 * Dithering: shades out of dots. With one color, a gray is made by drawing only some of the squares. This
 * says which, after a pattern of four by four that spreads them evenly. It is known as a Bayer matrix.
 */
const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/** Whether the square at x and y is drawn when `amount` of them should be, from 0 to 1. */
export const covers = (amount: number, x: number, y: number) =>
  amount * 16 > bayer[(y & 3) * 4 + (x & 3)] + 0.5;
