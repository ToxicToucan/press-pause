/** What the player knows about a mystery: what it needs, clues, a theory and the answer. */

import { StyleSheet, View } from 'react-native';

import { clueKinds, stages, type ClueKind } from '@/domain/journal/clues';
import type { DiscoveryType } from '@/domain/journal/entry-kinds';
import type { Entry } from '@/domain/journal/entry';
import { titleOf } from '@/domain/writing/markdown';
import { useEntries } from '@/state/records';
import { space } from '@/theme';
import { Button } from '@/components/ui/button';
import { Choices } from '@/components/ui/choices';
import { Field } from '@/components/writing/field';
import { Panel } from '@/components/page/panel';
import { PickField } from '@/components/writing/pick-field';
import { buttonRow } from '@/components/session/session-button';
import type { EntryDraft } from './entry-draft';
import { replaceAt } from './goal-fields';

export type LinkProps = {
  gameId: string;
  draft: EntryDraft;
  change: (part: Partial<EntryDraft>) => void;
};

/** The player already has these, so there is nothing to work out. */
export const typesInHand: (DiscoveryType | null)[] = ['code', 'item', 'power'];

/** What a mystery needs, what is known or guessed about it, and how it turned out. */
export function WhatYouKnow({ gameId, entry, draft, change }: LinkProps & { entry?: Entry }) {
  const entries = useEntries(gameId) ?? [];
  // A mystery grows while it is played: how far it is, what it needs, and the clues so far.
  const { clues } = draft;
  // Things the player has come first.
  const items = entries
    .filter(({ id, kind }) => kind !== 'todo' && id !== entry?.id)
    .sort(
      (a, b) => Number(typesInHand.includes(b.discoveryType)) - Number(typesInHand.includes(a.discoveryType)),
    );
  return (
    <Panel label="What you know">
      <Choices
        label="Where it stands"
        options={stages}
        value={draft.stage}
        onChange={(stage) => change({ stage })}
      />
      <Field
        label="What it needs"
        placeholder="A key shaped like the moon"
        autoCorrect
        autoCapitalize="sentences"
        value={draft.needs ?? ''}
        onChangeText={(needs) => change({ needs })}
      />
      <PickField
        label="Things you found that go with it"
        add="Link something you found"
        options={items.map(({ id, text }) => ({ id, name: titleOf(text) }))}
        picked={draft.discoveryIds}
        onChange={(discoveryIds) => change({ discoveryIds })}
      />
      {clues.map((clue, index) => (
        <View key={index} style={styles.line}>
          <View style={styles.number}>
            <Field
              label={clueKinds[clue.kind]}
              placeholder={cluePrompts[clue.kind]}
              autoCorrect
              autoCapitalize="sentences"
              autoFocus={index === clues.length - 1 && !clue.text}
              lines={2}
              value={clue.text}
              onChangeText={(text) => change({ clues: replaceAt(clues, index, { ...clue, text }) })}
            />
          </View>
          <Button
            label="×"
            kind="quiet"
            accessibilityLabel={`Remove ${clueKinds[clue.kind].toLowerCase()} ${index + 1}`}
            onPress={() => change({ clues: replaceAt(clues, index, null) })}
          />
        </View>
      ))}
      <View style={buttonRow}>
        {(Object.keys(clueKinds) as ClueKind[]).map((kind) => (
          <View key={kind} style={styles.add}>
            <Button
              label={`+ ${clueKinds[kind]}`}
              kind="quiet"
              small
              onPress={() => change({ clues: [...clues, { kind, text: '' }] })}
            />
          </View>
        ))}
      </View>
      {(entry?.doneAt || draft.solution) && (
        <Field
          label="How it turned out"
          autoCorrect
          autoCapitalize="sentences"
          lines={2}
          value={draft.solution ?? ''}
          onChangeText={(solution) => change({ solution })}
        />
      )}
    </Panel>
  );
}

const cluePrompts: Record<ClueKind, string> = {
  fact: 'What you know for sure',
  clue: 'What you saw or heard',
  theory: 'What you think is going on',
  tried: 'What you did that didn’t work',
};

const styles = StyleSheet.create({
  number: { flex: 1 },
  line: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-end' },
  add: { flexGrow: 1 },
});
