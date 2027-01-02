/** What Focus Mode shows beside the TV: which tabs a game has there, and which one or two are open. */

/** The tabs only Focus Mode has. The others are the game's own, by the same names as on its page. */
export const focusTabs = {
  goals: 'Goals',
  map: 'Map',
  guide: 'Guide',
  pinned: 'Pinned',
  controls: 'Controls',
} as const;

export type FocusTabId = keyof typeof focusTabs;

export const isFocusTab = (id: string): id is FocusTabId => id in focusTabs;

/** Controls waits behind the plus, because the player knows them after an hour. */
const usual: readonly string[] = ['goals', 'map', 'guide', 'pinned'] satisfies FocusTabId[];

/** One pane can show what the other doesn't, so there are never fewer. */
export const fewestTabs = 2;

/**
 * The tabs to show, in the order of `all`, which is everything this game can have there. `saved` is what
 * the player picked, such as "goals,guide,item". A tab that is gone since then is left out.
 */
export function toFocusTabs(saved: string | null, all: readonly string[]): string[] {
  const picked = saved?.split(',') ?? usual;
  const there = all.filter((id) => picked.includes(id));
  if (there.length >= fewestTabs) return there;
  // Those that were picked may all be deleted by now.
  const more = [...there, ...usual.filter((id) => !there.includes(id))].slice(0, fewestTabs);
  return all.filter((id) => more.includes(id));
}

/** What to save after a tab was turned on or off. Null when too few would be left. */
export function setFocusTab(tabs: readonly string[], id: string, on: boolean): string | null {
  const next = on ? [...new Set([...tabs, id])] : tabs.filter((one) => one !== id);
  return next.length < fewestTabs ? null : next.join(',');
}

export type PaneId = 'first' | 'second';
/** Which tab each pane has open. `full` is the one that has the whole page for now. */
export type OpenPanes = Record<PaneId, string> & { full: PaneId | null };

export const otherPane = (pane: PaneId): PaneId => (pane === 'first' ? 'second' : 'first');

/** The panes with only tabs that are there, and never the same one twice. */
export function settlePanes(open: OpenPanes | undefined, tabs: readonly string[]): OpenPanes {
  const first = open && tabs.includes(open.first) ? open.first : tabs.find((id) => id !== open?.second)!;
  const second =
    open && tabs.includes(open.second) && open.second !== first
      ? open.second
      : tabs.find((id) => id !== first)!;
  return { first, second, full: open?.full ?? null };
}

/** Opens a tab in a pane. When the other one shows it already, the two swap. */
export function openInPane(open: OpenPanes, pane: PaneId, tab: string): OpenPanes {
  const other = otherPane(pane);
  return { ...open, [pane]: tab, [other]: open[other] === tab ? open[pane] : open[other] };
}

/** How long the buttons stay without a touch, in seconds. Never is 0. */
export const restTimes = {
  '10': '10 seconds',
  '15': '15 seconds',
  '30': '30 seconds',
  '0': 'Never',
} as const;
export type RestTime = keyof typeof restTimes;
export const toRestTime = (saved: string | null): RestTime =>
  saved !== null && saved in restTimes ? (saved as RestTime) : '15';
