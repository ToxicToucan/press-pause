/** Picks the sound of a case. */

import { useEffect, useRef } from 'react';

import { caseSounds, type CaseSound } from '@/domain/app/sounds';
import { useJournal } from '@/state/journal-context';
import { play } from '@/state/sounds';

import { AppText } from '@/components/ui/app-text';
import { Chip, Chips } from '@/components/ui/chip';
import { useUndo } from '@/components/ui/undo';

/** Long enough that opening has died away before it shuts. */
const between = 1100;

/** What the case of a game sounds like. A tap picks one, and plays it opening and shutting. */
export function CaseSounds({ picked }: { picked: CaseSound | undefined }) {
  const { settings } = useJournal();
  const offer = useUndo();
  const next = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(next.current), []);
  const choose = (sound: CaseSound) => {
    const save = () => settings.set('caseSound', sound);
    save().catch(() => offer("That didn't save", save, 'Try again'));
    clearTimeout(next.current);
    play(caseSounds[sound].opens);
    next.current = setTimeout(() => play(caseSounds[sound].shuts), between);
  };
  return (
    <>
      <AppText>Sound of a game case</AppText>
      <Chips accessibilityRole="radiogroup" accessibilityLabel="Sound of a game case">
        {(Object.keys(caseSounds) as CaseSound[]).map((sound) => (
          <Chip
            key={sound}
            role="radio"
            label={caseSounds[sound].name}
            selected={sound === picked}
            onPress={() => choose(sound)}
          />
        ))}
      </Chips>
      <AppText variant="small">Tap one to hear a case open and shut.</AppText>
    </>
  );
}
