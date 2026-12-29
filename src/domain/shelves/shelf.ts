/** Saved values. The words can change, these can't. */
export const poses = { cover: 'Cover', spine: 'Spine', lying: 'Lying down' } as const;
export type Pose = keyof typeof poses;

/** How something stands on one shelf. It can stand another way on the next. */
export type Placement = {
  /** What the shelf shows: a filter of the library, such as `playing` or `in:<collection>`. */
  shelf: string;
  id: string;
  pose: Pose;
  /** Its place on a shelf of the player's own. Null until they put it there. */
  position: number | null;
  /** Lies beside the stack before it, not on it. */
  apart?: boolean;
};

export const toPose = (saved: string | null): Pose =>
  saved !== null && Object.hasOwn(poses, saved) ? (saved as Pose) : 'cover';

export const onShelf = (placements: Placement[], shelf: string): Map<string, Placement> =>
  new Map(placements.filter((placement) => placement.shelf === shelf).map((each) => [each.id, each]));

/** The player's order. What was put on the shelf since then comes first, so it isn't missed. */
export function byPlacement<T extends { id: string }>(
  items: T[],
  placed: ReadonlyMap<string, Placement>,
): T[] {
  const place = ({ id }: T) => placed.get(id)?.position ?? 0;
  return [...items].sort((a, b) => place(a) - place(b));
}
