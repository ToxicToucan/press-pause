/** Pick what kind of note it is. */

import { general } from '@/domain/journal/note-categories';
import { isNamed, memoKinds } from '@/domain/writing/memo';
import type { OwnTab } from '@/domain/games/own-tab';
import { tabs } from '@/domain/games/tabs';

import { AppText } from '@/components/ui/app-text';
import { Chip, SideChips } from '@/components/ui/chip';
import { usePickedFirst } from '@/components/ui/picked-first';

export const categoryIds = ['misc', 'mystery', 'item', 'place', 'person', 'puzzle', 'code', 'power'] as const;
type Category = (typeof categoryIds)[number];

type Props = {
  /** A category, or the id of one of the player's own tabs. */
  value: string;
  own: OwnTab[];
  /** False for a note that can't become a place or a character any more. */
  canBeNamed?: boolean;
  onChange: (category: string) => void;
};

/** What a note can be, in the order of the tabs. */
export const categoriesFor = (
  own: OwnTab[],
  canBeNamed = true,
): { id: string; label: string; icon?: Category }[] => [
  ...categoryIds
    .filter((id) => canBeNamed || !isNamed(id))
    .map((id) => ({ id, icon: id, label: id === 'misc' ? general : memoKinds[id] })),
  ...own.map(({ id, name }) => ({ id, label: name })),
];

/** Which tab a note goes to, in the order and with the icons of the tabs. General unless another one is picked. */
export function CategoryChips({ value, own, canBeNamed = true, onChange }: Props) {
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
        {pickedFirst<{ id: string; label: string; icon?: Category }>([...categoriesFor(own, canBeNamed)]).map(
          ({ id, icon, label }) => (
            <Chip
              key={id}
              role="radio"
              icon={icon}
              label={label}
              selected={value === id}
              onPress={() => onChange(id)}
            />
          ),
        )}
      </SideChips>
      <AppText variant="small">{`Goes to ${where}.`}</AppText>
    </>
  );
}
