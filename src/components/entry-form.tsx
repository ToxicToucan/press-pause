import { useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  View,
  type TextInputInstance,
} from 'react-native';

import {
  blankEntry,
  discoveryTypes,
  entryKinds,
  type Entry,
  type EntryDetails,
  type EntryKind,
} from '@/domain/entry';
import { ValidationError } from '@/domain/errors';
import { space, useStyles, type Theme } from '@/theme';

import { AppText } from './app-text';
import { Button } from './button';
import { Chip, Chips } from './chip';
import { Choices } from './choices';
import { Field } from './field';
import { Panel } from './panel';
import { Screen } from './screen';

export type EntryDraft = EntryDetails & { kind: EntryKind };

type Props = {
  gameTitle: string;
  /** Left out when writing a new one. */
  entry?: Entry;
  draft?: EntryDraft;
  /** The discovery this belongs with. */
  source?: Entry | null;
  onDraft?: (draft: EntryDraft) => void;
  onCancel: () => void;
  onSave: (draft: EntryDraft, another: boolean) => Promise<void>;
  onDelete?: () => Promise<void>;
  onMakeTodo?: () => void;
};

const prompts: Record<EntryKind, string> = {
  note: 'Anything you want to remember',
  todo: 'What do you want to do next?',
  discovery: 'What did you find?',
};

/** Writing takes the text and Save. Place, type and the rest are optional. */
export function EntryForm(props: Props) {
  const { gameTitle, entry, source, onDraft, onCancel, onSave, onDelete, onMakeTodo } = props;
  const styles = useStyles(makeStyles);
  const input = useRef<TextInputInstance>(null);
  const [draft, setDraft] = useState<EntryDraft>(props.draft ?? { ...blankEntry, kind: 'note', ...entry });
  const [showMore, setShowMore] = useState(Boolean(entry));
  const [message, setMessage] = useState<{ text: string; problem: boolean } | null>(null);
  const [saving, setSaving] = useState(false);
  // State updates too late to stop a fast double tap, so a ref guards the save.
  const busy = useRef(false);

  function change(part: Partial<EntryDraft>) {
    const next = { ...draft, ...part };
    setDraft(next);
    setMessage(null);
    onDraft?.(next);
  }

  async function run(action: () => Promise<void>) {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    setMessage(null);
    try {
      await action();
    } catch (error) {
      setMessage({
        problem: true,
        text:
          error instanceof ValidationError
            ? error.message
            : "That didn't save. What you typed is still here, so you can try again.",
      });
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  const save = (another: boolean) =>
    run(async () => {
      await onSave(draft, another);
      if (!another) return;
      // The next find is usually in the same place.
      const next = { ...blankEntry, kind: draft.kind, place: draft.place };
      setDraft(next);
      onDraft?.(next);
      setMessage({ text: 'Saved. Write the next one.', problem: false });
      input.current?.focus();
    });

  const { kind } = draft;
  const empty = !draft.text.trim();
  return (
    <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        <View style={styles.top}>
          <Pressable accessibilityRole="button" onPress={onCancel} hitSlop={12}>
            <AppText tone="link">Cancel</AppText>
          </Pressable>
          <AppText variant="small" numberOfLines={1} style={styles.game}>
            {gameTitle}
          </AppText>
        </View>
        <Panel main label={entry ? entryKinds[kind] : `New ${entryKinds[kind].toLowerCase()}`}>
          {!entry && !source && (
            <Chips accessibilityRole="radiogroup">
              {(Object.keys(entryKinds) as EntryKind[]).map((id) => (
                <Chip
                  key={id}
                  role="radio"
                  label={entryKinds[id]}
                  selected={kind === id}
                  onPress={() => change({ kind: id })}
                />
              ))}
            </Chips>
          )}
          {source && <AppText variant="small">{`From the discovery “${source.text}”`}</AppText>}
          <Field
            ref={input}
            label={`${entryKinds[kind]} text`}
            hideLabel
            autoFocus={!entry}
            autoCorrect
            autoCapitalize="sentences"
            placeholder={prompts[kind]}
            lines={kind === 'note' ? 6 : 3}
            value={draft.text}
            onChangeText={(text) => change({ text })}
          />
          {message && (
            <AppText
              variant="small"
              tone={message.problem ? 'danger' : undefined}
              accessibilityLiveRegion="polite">
              {message.text}
            </AppText>
          )}
          <Button label="Save" disabled={saving || empty} onPress={() => save(false)} />
          {!entry && !source && (
            <Button
              label="Save and add another"
              kind="quiet"
              disabled={saving || empty}
              onPress={() => save(true)}
            />
          )}
        </Panel>

        {showMore ? (
          <Panel label="Details">
            <Field
              label="Place"
              placeholder="Old mill, second floor"
              autoCapitalize="sentences"
              value={draft.place ?? ''}
              onChangeText={(place) => change({ place })}
            />
            {kind !== 'note' && (
              <Field
                label="More about it"
                autoCorrect
                autoCapitalize="sentences"
                lines={3}
                value={draft.details ?? ''}
                onChangeText={(details) => change({ details })}
              />
            )}
            {kind === 'discovery' && (
              <Choices
                label="Type"
                options={discoveryTypes}
                value={draft.discoveryType}
                onChange={(discoveryType) => change({ discoveryType })}
              />
            )}
            <Chips>
              <Chip
                role="checkbox"
                label="Pin to top"
                selected={draft.pinned}
                onPress={() => change({ pinned: !draft.pinned })}
              />
              {kind === 'discovery' && (
                <Chip
                  role="checkbox"
                  label="Go back here"
                  selected={draft.needsReturn}
                  onPress={() => change({ needsReturn: !draft.needsReturn })}
                />
              )}
            </Chips>
            {entry && entry.originalText !== entry.text && (
              <AppText variant="small">{`First written as “${entry.originalText}”`}</AppText>
            )}
          </Panel>
        ) : (
          <Button label="Add place, pin and more" kind="quiet" onPress={() => setShowMore(true)} />
        )}

        {onMakeTodo && <Button label="Make a to-do from this" kind="quiet" onPress={onMakeTodo} />}
        {onDelete && <Button label="Delete" kind="quiet" disabled={saving} onPress={() => run(onDelete)} />}
      </Screen>
    </KeyboardAvoidingView>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    fill: { flex: 1, backgroundColor: colors.background },
    top: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
    game: { flex: 1, textAlign: 'right' },
  });
