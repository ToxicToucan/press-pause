/** The controls of a PDF: how large it is, which page, and finding a word. */

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ValidationError } from '@/domain/basics/errors';
import { space } from '@/theme';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import { Menu } from '@/components/ui/menu';
import { Problem, useSave } from '@/components/page/form-screen';
import { Field } from '@/components/writing/field';

type ToolsProps = {
  at: { page: number; of: number };
  onGo: (page: number) => void;
  onZoom: (isIn: boolean) => void;
  /** Left out in the small window. */
  onFind?: () => void;
  onListen?: () => void;
  onMark?: () => void;
  /** Only where two pages fit beside each other. */
  spread?: { isOn: boolean; turn: () => void };
};

/** The buttons for a PDF: the page it is on, larger and smaller, hearing it, making a note and finding a word. */
export function PdfTools({ at, onGo, onZoom, onFind, onListen, onMark, spread }: ToolsProps) {
  const [asks, setAsks] = useState(false);
  return (
    <View style={styles.row}>
      <Button label="-" kind="quiet" accessibilityLabel="Smaller" onPress={() => onZoom(false)} />
      <Button
        label={`${at.page} of ${at.of}`}
        kind="quiet"
        accessibilityLabel={`Page ${at.page} of ${at.of}`}
        accessibilityHint="Goes to a page you type"
        onPress={() => setAsks(true)}
      />
      <Button label="+" kind="quiet" accessibilityLabel="Larger" onPress={() => onZoom(true)} />
      {onListen && <IconButton icon="speaker" label="Listen from this page" onPress={onListen} />}
      {onMark && <IconButton icon="notes" label="Make a note of something here" onPress={onMark} />}
      {onFind && <IconButton icon="search" label="Find a word" onPress={onFind} />}
      {spread && <Button label={spread.isOn ? 'One page' : 'Two pages'} kind="quiet" onPress={spread.turn} />}
      {asks && (
        <GoTo
          of={at.of}
          onClose={() => setAsks(false)}
          onGo={(page) => {
            setAsks(false);
            onGo(page);
          }}
        />
      )}
    </View>
  );
}

/** Asks which page to go to. */
function GoTo({ of, onGo, onClose }: { of: number; onGo: (page: number) => void; onClose: () => void }) {
  const [typed, setTyped] = useState('');
  const { problem, run } = useSave();
  return (
    <Menu title="Go to a page" finds onClose={onClose}>
      <Field
        label={`Page, 1 to ${of}`}
        keyboardType="number-pad"
        autoFocus
        value={typed}
        onChangeText={setTyped}
      />
      <Problem text={problem} />
      <Button
        label="Go"
        onPress={() =>
          run(async () => {
            const page = Number(typed);
            if (!Number.isInteger(page) || page < 1 || page > of) {
              throw new ValidationError(`It has pages 1 to ${of}.`);
            }
            onGo(page);
          })
        }
      />
    </Menu>
  );
}

type FinderProps = {
  /** Which of the found ones is in view. Null until the first search is over. */
  found: { at: number; of: number } | null;
  onFind: (words: string) => void;
  onStep: (isOn: boolean) => void;
  onClose: () => void;
};

/** The field to find a word, and the way to the next place where it is. */
export function PdfFinder({ found, onFind, onStep, onClose }: FinderProps) {
  const [typed, setTyped] = useState('');
  return (
    <View style={styles.finder}>
      <Field
        label="Find a word"
        finds
        autoFocus
        returnKeyType="search"
        value={typed}
        onChangeText={setTyped}
        // The box itself knows the whole word. What was typed quickly may not have arrived here yet.
        onSubmitEditing={({ nativeEvent }) => onFind((nativeEvent?.text ?? typed).trim())}
      />
      <View style={styles.row}>
        {found && found.of > 0 && (
          <>
            <IconButton icon="back" label="The one before" onPress={() => onStep(false)} />
            <AppText variant="small" accessibilityLiveRegion="polite">
              {`${found.at} of ${found.of}`}
            </AppText>
            <IconButton icon="forward" label="Next one" onPress={() => onStep(true)} />
          </>
        )}
        <Button label="Close" kind="quiet" small onPress={onClose} />
      </View>
      {found?.of === 0 && (
        <AppText variant="small" accessibilityLiveRegion="polite">
          Not found. A scanned PDF often has only pictures of words.
        </AppText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
  },
  finder: { gap: space.sm, padding: space.sm },
});
