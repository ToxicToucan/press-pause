import { general } from '@/domain/finds';
import { isNamed, memoKinds } from '@/domain/memo';
import type { OwnTab } from '@/domain/own-tab';
import { tabs } from '@/domain/tabs';

import { AppText } from './app-text';
import { Chip, SideChips } from './chip';
import { usePickedFirst } from './picked-first';

export const categoryIds = ['misc', 'mystery', 'item', 'place', 'person', 'puzzle', 'code', 'power'] as const;
export type Category = (typeof categoryIds)[number];

type Props = {
  /** A category, or the id of one of the player's own tabs. */
  value: string;
  own: OwnTab[];
  /** False for a note that can't become a place or a character any more. */
  canBeNamed?: boolean;
  onChange: (category: string) => void;
  /** Leaves out the line under the row, where every line counts. */
  short?: boolean;
};

/** Which tab a note goes to, in the order and with the icons of the tabs. General unless another one is picked. */
export function CategoryChips({ value, own, canBeNamed = true, onChange, short }: Props) {
  const pickedFirst = usePickedFirst([value]);
  const mine = own.find(({ id }) => id === value);
  const where = mine
    ? `your ${mine.name} tab`
    : value === 'misc'
      ? `${general}, in the Notes tab`
      : tabs[value as Exclude<Category, 'misc'>];
  return (
    <>
      <SideChips accessibilityRole="radiogroup">
        {pickedFirst<{ id: string; label: string; icon?: Category }>([
          ...categoryIds
            .filter((id) => canBeNamed || !isNamed(id))
            .map((id) => ({ id, icon: id, label: id === 'misc' ? general : memoKinds[id] })),
          ...own.map(({ id, name }) => ({ id, label: name })),
        ]).map(({ id, icon, label }) => (
          <Chip
            key={id}
            role="radio"
            icon={icon}
            label={label}
            selected={value === id}
            onPress={() => onChange(id)}
          />
        ))}
      </SideChips>
      {!short && <AppText variant="small">{`Goes to ${where}.`}</AppText>}
    </>
  );
}
