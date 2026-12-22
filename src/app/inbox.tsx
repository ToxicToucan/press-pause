import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { BackLink } from '@/components/back-link';
import { Button } from '@/components/button';
import { Chip, Chips } from '@/components/chip';
import { Field } from '@/components/field';
import { Problem, useSave } from '@/components/form-screen';
import { Panel } from '@/components/panel';
import { Screen } from '@/components/screen';
import { useUndo } from '@/components/undo';
import { describeDay } from '@/domain/dates';
import { entryKinds, type EntryKind } from '@/domain/entry';
import { filterGames, sortGames } from '@/domain/library';
import { useDraft } from '@/state/drafts';
import { useGames, useInbox, useJournal } from '@/state/journal-provider';
import type { Thought } from '@/storage/inbox';
import { space } from '@/theme';

/** Write now, pick the game later. */
export default function InboxScreen() {
  const thoughts = useInbox();
  const draft = useDraft<string>('inbox');
  if (!thoughts || draft.saved === undefined) return <Screen />;
  return (
    <Screen>
      <BackLink onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      <AppText variant="screenTitle">Inbox</AppText>
      <NewThought start={draft.saved ?? ''} onDraft={draft.keep} onSaved={draft.clear} />
      {thoughts.length > 0 && (
        <Panel label="Not in a game yet" note={String(thoughts.length)}>
          {thoughts.map((thought) => (
            <ThoughtRow key={thought.id} thought={thought} />
          ))}
        </Panel>
      )}
    </Screen>
  );
}

type NewProps = { start: string; onDraft: (text: string) => void; onSaved: () => Promise<void> };

function NewThought({ start, onDraft, onSaved }: NewProps) {
  const { inbox } = useJournal();
  const [text, setText] = useState(start);
  const { saving, problem, run, clearProblem } = useSave();
  return (
    <Panel main label="Write it down">
      <Field
        label="Quick thought"
        hideLabel
        autoCorrect
        autoCapitalize="sentences"
        lines={3}
        placeholder="Anything. Pick the game later."
        value={text}
        onChangeText={(next) => {
          setText(next);
          clearProblem();
          onDraft(next);
        }}
      />
      <Problem text={problem} />
      <Button
        label="Save"
        disabled={saving || !text.trim()}
        onPress={() =>
          run(async () => {
            await inbox.add(text);
            setText('');
            await onSaved();
          })
        }
      />
    </Panel>
  );
}

function ThoughtRow({ thought }: { thought: Thought }) {
  const { inbox } = useJournal();
  const games = useGames();
  const offerUndo = useUndo();
  const [moving, setMoving] = useState(false);
  const [kind, setKind] = useState<EntryKind>('note');
  const { saving, problem, run } = useSave();
  const choices = sortGames(filterGames(games ?? [], 'all'), 'lastPlayed');
  return (
    <View style={styles.thought}>
      <AppText>{thought.text}</AppText>
      <AppText variant="small">{describeDay(thought.createdAt)}</AppText>
      <Problem text={problem} />
      <View style={styles.actions}>
        <Button
          label={moving ? 'Not now' : 'Move to a game'}
          kind="quiet"
          small
          accessibilityLabel={`${moving ? 'Keep in the inbox' : 'Move to a game'}: ${thought.text}`}
          onPress={() => setMoving(!moving)}
        />
        <Button
          label="Delete"
          kind="quiet"
          small
          disabled={saving}
          accessibilityLabel={`Delete: ${thought.text}`}
          onPress={() =>
            run(async () => {
              await inbox.remove(thought.id);
              offerUndo('Deleted', () => inbox.restore(thought.id));
            })
          }
        />
      </View>
      {moving && (
        <View style={styles.move}>
          <AppText variant="small">As a</AppText>
          <Chips accessibilityRole="radiogroup">
            {(Object.keys(entryKinds) as EntryKind[]).map((id) => (
              <Chip
                key={id}
                role="radio"
                label={entryKinds[id]}
                selected={kind === id}
                onPress={() => setKind(id)}
              />
            ))}
          </Chips>
          <AppText variant="small">
            {choices.length > 0 ? 'Tap the game it belongs to' : 'Add a game to your library first.'}
          </AppText>
          <View style={styles.actions}>
            {choices.map((game) => (
              <Button
                key={game.id}
                label={game.title}
                kind="quiet"
                small
                disabled={saving}
                accessibilityLabel={`Move to ${game.title}`}
                onPress={() =>
                  run(async () => {
                    const entryId = await inbox.move(thought.id, game.id, kind);
                    offerUndo(`Moved to ${game.title}`, () => inbox.undoMove(thought.id, entryId));
                  })
                }
              />
            ))}
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  thought: { gap: space.sm, paddingBottom: space.md },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  move: { gap: space.sm },
});
