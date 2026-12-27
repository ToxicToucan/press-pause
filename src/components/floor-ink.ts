/** Between light and dark, so they show on both. */
const inks = ['#c9822b', '#3f9e63', '#9a6ad6', '#d0568f'];

/** Each floor keeps its color, so two on top of each other can be told apart. The first has the theme's. */
export const floorInk = (floor: number, accent: string) =>
  floor === 1
    ? accent
    : inks[(((floor > 1 ? floor - 2 : 2 - floor) % inks.length) + inks.length) % inks.length];
