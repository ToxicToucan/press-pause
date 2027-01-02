/**
 * The light on the pages of a PDF. Paper is white in every theme, so these don't change with it. The last two
 * digits say how much shines through.
 */
export const paperLight = {
  /** The line that is read, and the word in it. */
  line: '#FFD54A59',
  word: '#FF960080',
  /** What the player picked, and the edge around it. */
  pick: '#2F6FE047',
  edge: '#1F56B8FF',
} as const;
