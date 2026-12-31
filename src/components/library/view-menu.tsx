/** How Home shows the games: the menu behind its View button. */

import { useState, type ReactNode } from 'react';

import { openNotepad } from '@/components/notepad/open-state';
import { Button } from '@/components/ui/button';
import { Choices } from '@/components/ui/choices';
import { Dropdown } from '@/components/ui/dropdown';
import { Menu } from '@/components/ui/menu';
import { librarySorts, type LibraryFilter, type LibrarySort } from '@/domain/games/library';
import { useJournal } from '@/state/journal-context';

const sorts = (Object.keys(librarySorts) as LibrarySort[]).map((id) => ({
  id,
  label: librarySorts[id].label,
}));
const looks = { covers: 'Covers', list: 'List' };

export type ViewChoices = {
  isList: boolean;
  filter: LibraryFilter;
  filters: { id: LibraryFilter; label: string; count: number }[];
  markFor: (id: LibraryFilter) => ReactNode;
  onFilter: (next: LibraryFilter) => void;
  sort: LibrarySort;
};

/** Which games are listed and in what order. Selecting many keeps both in sight. */
export function ShowAndSort({
  filter,
  filters,
  markFor,
  onFilter,
  sort,
  onDone,
}: ViewChoices & { onDone?: () => void }) {
  const { settings } = useJournal();
  return (
    <>
      <Dropdown
        label="Show"
        options={filters}
        value={filter}
        onChange={(next) => {
          onDone?.();
          onFilter(next);
        }}
        markFor={markFor}
      />
      <Dropdown
        label="Sort"
        options={sorts}
        value={sort}
        onChange={(next) => {
          onDone?.();
          void settings.set('librarySort', next);
        }}
      />
    </>
  );
}

/** One button for everything about how the games are shown. What is picked shows at once, and the menu closes. */
export function ViewButton({ onSelect, ...choices }: ViewChoices & { onSelect: () => void }) {
  const { settings } = useJournal();
  const [isOpen, setIsOpen] = useState(false);
  const close = () => setIsOpen(false);
  return (
    <>
      <Button
        label="View"
        kind="quiet"
        small
        accessibilityLabel="View"
        accessibilityHint="Covers or a list, sorting, selecting and Notepad mode"
        onPress={() => setIsOpen(true)}
      />
      {isOpen && (
        <Menu
          title="View"
          closeLabel="Close"
          onClose={close}
          items={[
            { label: 'Select games', onPress: onSelect },
            { label: 'Notepad mode', onPress: () => openNotepad() },
          ]}>
          <Choices
            label="Games as"
            options={looks}
            value={choices.isList ? 'list' : 'covers'}
            onChange={(next) => {
              close();
              if (next) void settings.set('libraryView', next);
            }}
          />
          <ShowAndSort {...choices} onDone={close} />
        </Menu>
      )}
    </>
  );
}
