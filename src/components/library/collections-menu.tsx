/** Puts games in collections. */

import { useState } from 'react';
import { View } from 'react-native';

import type { Collection } from '@/domain/games/collection';
import type { Game } from '@/domain/games/game';
import { countGames } from '@/domain/games/year';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { CheckRow } from '@/components/ui/check-row';
import { Menu } from '@/components/ui/menu';

import { CollectionMark } from './collection-mark';

type CollectionsProps = {
  games: Game[];
  collections: Collection[];
  onSave: (changes: ReadonlyMap<string, boolean>) => void;
  onNew: () => void;
  onClose: () => void;
};

/** A tick means that all of them are in it. Only what was tapped is saved, so the rest stays as it is. */
export function CollectionsMenu({ games, collections, onSave, onNew, onClose }: CollectionsProps) {
  // Only what was ticked or unticked. With several games selected, a collection that only some are in stays
  // that way unless it is touched.
  const [changes, setChanges] = useState<ReadonlyMap<string, boolean>>(new Map());
  return (
    <Menu title="Collections" onClose={onClose}>
      <AppText variant="small">For {games.length === 1 ? games[0].title : countGames(games.length)}</AppText>
      <View>
        {collections.map(({ id, name, emoji, gameIds }) => {
          const has = games.filter((game) => gameIds.includes(game.id)).length;
          const isMixed = has > 0 && has < games.length && !changes.has(id);
          const checked = changes.get(id) ?? has === games.length;
          return (
            <CheckRow
              key={id}
              label={name}
              about={isMixed ? `${has} of ${games.length} ${has === 1 ? 'is' : 'are'} in it` : undefined}
              checked={checked}
              picture={<CollectionMark emoji={emoji} />}
              onPress={() => setChanges(new Map(changes).set(id, !checked))}
            />
          );
        })}
      </View>
      <Button
        label="New collection"
        kind="quiet"
        small
        // It opens another page, and what is ticked here would be lost.
        disabled={changes.size > 0}
        onPress={() => {
          onClose();
          onNew();
        }}
      />
      {collections.length > 0 && (
        <Button
          label="Save"
          disabled={changes.size === 0}
          onPress={() => {
            onClose();
            onSave(changes);
          }}
        />
      )}
    </Menu>
  );
}
