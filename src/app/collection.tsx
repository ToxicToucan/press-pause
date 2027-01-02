/** One collection: its name, its emoji and its games. */

import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { leavePage } from '@/components/page/leave-page';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { CheckRow } from '@/components/ui/check-row';
import { plainCollection } from '@/components/library/collection-mark';
import { EmojiField } from '@/components/writing/emoji-field';
import { Field } from '@/components/writing/field';
import { FormScreen, Problem, SaveBelow, useSave } from '@/components/page/form-screen';
import { Panel } from '@/components/page/panel';
import { Screen } from '@/components/page/screen';
import { useUndo } from '@/components/ui/undo';
import type { Collection } from '@/domain/games/collection';
import type { Game } from '@/domain/games/game';
import { sortGames } from '@/domain/games/library';
import { useJournal } from '@/state/journal-context';
import { useCollections, useGames } from '@/state/records';

const suggestions = Array.from('🎮⭐❤☕🌙👻👥👾🏆🔥💎🎯🧩📖🎵🏠🚀⚔🐉🍄🎣👑💰📷');

/** Edits a collection, or makes a new one that starts with `games` in it. */
export default function CollectionScreen() {
  const { id, games: first } = useLocalSearchParams<{ id?: string; games?: string }>();
  const collections = useCollections();
  const games = useGames();
  if (!collections || !games) return <Screen />;
  const collection = collections.find((other) => other.id === id);
  return (
    <CollectionForm
      key={collection?.id}
      collection={collection}
      games={sortGames(games, 'title')}
      start={collection?.gameIds ?? first?.split(',') ?? []}
    />
  );
}

type Props = { collection?: Collection; games: Game[]; start: string[] };

/** The name, the emoji and the games of a collection. Without a `collection` it makes a new one. */
function CollectionForm({ collection, games, start }: Props) {
  const { collections } = useJournal();
  const offerUndo = useUndo();
  const [name, setName] = useState(collection?.name ?? '');
  /** Stays empty until one is picked, so opening an older collection changes nothing. */
  const [emoji, setEmoji] = useState(collection?.emoji ?? null);
  const [picked, setPicked] = useState(start);
  const { saving, problem, run, clearProblem } = useSave();
  const close = () => leavePage('/collections');

  const save = () =>
    run(async () => {
      const id = await collections.save(collection?.id ?? null, { name, emoji, gameIds: picked });
      // Undo puts an older collection back as it was, and takes a new one away.
      offerUndo(
        `Saved ${name.trim()}`,
        async () => {
          if (collection) await collections.save(id, collection);
          else await collections.remove(id);
        },
        { open: () => router.push({ pathname: '/collection', params: { id } }) },
      );
      close();
    });

  return (
    <FormScreen
      title={collection ? 'Edit collection' : 'New collection'}
      onCancel={close}
      save={{ problem, disabled: saving, why: !name.trim() && 'Give it a name first.', onPress: save }}>
      <Panel main label="Name">
        <Field
          label="Collection name"
          hideLabel
          autoCapitalize="sentences"
          placeholder="Cozy games, With friends"
          value={name}
          onChangeText={(text) => {
            setName(text);
            clearProblem();
          }}
        />
        <EmojiField
          label="Emoji"
          value={emoji ?? plainCollection}
          suggestions={suggestions}
          onChange={setEmoji}
        />
        <Problem text={problem} />
        <Button label="Save" disabled={saving} why={!name.trim() && 'Give it a name first.'} onPress={save} />
      </Panel>
      <Panel list={games.length} label="Games" note={`${picked.length} of ${games.length}`}>
        {games.length === 0 && <AppText tone="textMuted">Add a game first.</AppText>}
        <View>
          {games.map(({ id, title }) => {
            const isIn = picked.includes(id);
            return (
              <CheckRow
                key={id}
                label={title}
                checked={isIn}
                onPress={() => setPicked(isIn ? picked.filter((other) => other !== id) : [...picked, id])}
              />
            );
          })}
        </View>
        {games.length > 6 && (
          <SaveBelow
            problem={problem}
            disabled={saving}
            why={!name.trim() && 'Give it a name first.'}
            onPress={save}
          />
        )}
      </Panel>
      {collection && (
        <Button
          label="Delete collection"
          kind="quiet"
          accessibilityHint="Your games stay as they are"
          disabled={saving}
          onPress={() =>
            run(async () => {
              await collections.remove(collection.id);
              offerUndo(`Deleted ${collection.name}. Its games are still in your library`, () =>
                collections.restore(collection.id),
              );
              close();
            })
          }
        />
      )}
    </FormScreen>
  );
}
