/** What is on the page of a guide, part by part, where the player picks what becomes a note or a to-do. */

import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import {
  noChoice,
  type GuidePart,
  type PageLine,
  type PartChoice,
  type PartUse,
} from '@/domain/journal/guide-parts';
import { borderWidth, space, useTheme } from '@/theme';

import { AppText } from '@/components/ui/app-text';
import { CheckRow } from '@/components/ui/check-row';
import { Chip, Chips } from '@/components/ui/chip';
import { Button } from '@/components/ui/button';

/** What was read, and what the player picked since, so a closed app loses none of it. */
export type GuideNotesDraft = {
  address: string;
  lines: PageLine[];
  choices: Record<number, PartChoice>;
  areGoals: boolean;
};

const uses: { use: PartUse; label: string }[] = [
  { use: 'none', label: 'Leave out' },
  { use: 'note', label: 'Note' },
  { use: 'steps', label: 'To-do with steps' },
  { use: 'each', label: 'A to-do for each' },
];

/** What a closed part says at its right side. */
function resultOf({ use, off }: PartChoice, count: number): string {
  const left = count - off.length;
  if (use === 'none' || left === 0) return '';
  return use === 'note' ? 'Note' : use === 'steps' ? 'To-do' : `${left} to-do${left === 1 ? '' : 's'}`;
}

type Props = {
  parts: GuidePart[];
  choices: Record<number, PartChoice>;
  onChoose: (part: number, choice: PartChoice) => void;
};

/** The parts of a guide, each with what should be made of it: notes, to-dos or nothing. */
export function GuideParts({ parts, choices, onChoose }: Props) {
  // A guide can have a hundred parts, so only one shows its lines.
  const [open, setOpen] = useState<number | null>(parts.length === 1 ? 0 : null);
  return (
    <View>
      {parts.map((part, index) => (
        <Part
          key={index}
          part={part}
          choice={choices[index] ?? noChoice}
          isOpen={open === index}
          onToggle={() => setOpen(open === index ? null : index)}
          onChoose={(choice) => onChoose(index, choice)}
        />
      ))}
    </View>
  );
}

/** More lines wait behind a button, because one part can be a whole guide. */
const shownFirst = 40;

/** One part, which opens to show its lines so that some of them can be left out. */
function Part(props: {
  part: GuidePart;
  choice: PartChoice;
  isOpen: boolean;
  onToggle: () => void;
  onChoose: (choice: PartChoice) => void;
}) {
  const { part, choice, isOpen, onToggle, onChoose } = props;
  const { colors } = useTheme();
  const [showsAll, setShowsAll] = useState(false);
  const { title, lines } = part;
  const result = resultOf(choice, lines.length);
  const about = `${lines.length} ${lines.length === 1 ? 'line' : 'lines'}`;
  const off = useMemo(() => new Set(choice.off), [choice.off]);
  const shown = showsAll ? lines : lines.slice(0, shownFirst);
  return (
    <View style={[styles.part, { borderColor: colors.line }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: isOpen }}
        accessibilityLabel={[title, about, result].filter(Boolean).join(', ')}
        onPress={onToggle}
        style={({ pressed }) => [styles.head, pressed && { opacity: 0.6 }]}>
        <View style={styles.words}>
          <AppText bold numberOfLines={isOpen ? undefined : 2}>
            {title}
          </AppText>
          <AppText variant="small">{about}</AppText>
        </View>
        {result !== '' && (
          <AppText variant="small" tone="link" bold>
            {result}
          </AppText>
        )}
      </Pressable>
      {isOpen && (
        <View style={styles.inside}>
          <Chips accessibilityRole="radiogroup" accessibilityLabel={`What becomes of ${title}`}>
            {uses.map(({ use, label }) => (
              <Chip
                key={use}
                role="radio"
                label={label}
                selected={choice.use === use}
                onPress={() => onChoose({ ...choice, use })}
              />
            ))}
          </Chips>
          <View>
            {shown.map(({ text }, at) =>
              choice.use === 'none' ? (
                <AppText key={at} variant="small" style={styles.line}>
                  {text}
                </AppText>
              ) : (
                <CheckRow
                  key={at}
                  label={text}
                  checked={!off.has(at)}
                  onPress={() =>
                    onChoose({
                      ...choice,
                      off: off.has(at) ? choice.off.filter((one) => one !== at) : [...choice.off, at],
                    })
                  }
                />
              ),
            )}
          </View>
          {shown.length < lines.length && (
            <Button
              small
              kind="quiet"
              label={`Show ${lines.length - shown.length} more`}
              onPress={() => setShowsAll(true)}
            />
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  part: { borderBottomWidth: borderWidth },
  head: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.sm,
  },
  words: { flex: 1 },
  inside: { gap: space.sm, paddingBottom: space.md },
  line: { paddingVertical: space.xs },
});
