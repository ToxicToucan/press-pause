import { isNamed, memoKinds } from '@/domain/memo';
import type { OwnTab } from '@/domain/own-tab';
import { tabs } from '@/domain/tabs';

import { AppText } from './app-text';
import { Chip, SideChips } from './chip';

export const categoryIds = ['misc', 'mystery', 'item', 'place', 'person', 'puzzle', 'code', 'power'] as const;
export type Category = (typeof categoryIds)[number];

type Props = {
  /** A category, or the id of one of the player's own tabs. */
  value: string;
  own: OwnTab[];
  /** False for a note that can't become a place or a character any more. */
  canBeNamed?: boolean;
  onChange: (category: string) => void;
};

/** Which tab a note goes to, in the order and with the icons of the tabs. Misc unless one is picked. */
export function CategoryChips({ value, own, canBeNamed = true, onChange }: Props) {
  const mine = own.find(({ id }) => id === value);
  const where = mine
    ? `your ${mine.name} tab`
    : value === 'misc'
      ? 'Misc, in the Notes tab'
      : tabs[value as Exclude<Category, 'misc'>];
  return (
    <>
      <SideChips accessibilityRole="radiogroup">
        {categoryIds
          .filter((id) => canBeNamed || !isNamed(id))
          .map((id) => (
            <Chip
              key={id}
              role="radio"
              icon={id}
              label={id === 'misc' ? 'Misc' : memoKinds[id]}
              selected={value === id}
              onPress={() => onChange(id)}
            />
          ))}
        {own.map(({ id, name }) => (
          <Chip key={id} role="radio" label={name} selected={value === id} onPress={() => onChange(id)} />
        ))}
      </SideChips>
      <AppText variant="small">{`Goes to ${where}.`}</AppText>
    </>
  );
}
