/** Puts what is said into a text box. */

import { useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';

import { isDesktop } from '@/config/desktop';
import { isAndroid, phoneName } from '@/config/phone';
import { appInfo } from '@/config/app-info';
import { namesToHear, placeWords } from '@/domain/writing/dictation';
import { whenUnlocked } from '@/state/app-lock';
import { dictate, type Dictation, type DictationProblem } from '@/state/dictation';
import { hearingPack } from '@/state/hearing-pack';
import { useJournal } from '@/state/journal-context';
import type { Journal } from '@/storage/journal';

/** The game's own names first, because they are what a phone gets wrong. */
async function namesIn(journal: Journal, gameId: string | undefined): Promise<string[]> {
  const records = (await journal.search.records()).filter(
    (record) => record.kind === 'game' || (gameId !== undefined && record.gameId === gameId),
  );
  const inOrder = (['person', 'place', 'game', 'entry'] as const).flatMap((kind) =>
    records.filter((record) => record.kind === kind),
  );
  return namesToHear(inOrder.map(({ title }) => title));
}

const explain: Record<DictationProblem, string> = {
  denied: isDesktop
    ? `${appInfo.name} can't use the microphone. You can allow it in Windows Settings, under Privacy & security, Microphone.`
    : `${appInfo.name} can't use the microphone. You can allow it in the ${phoneName}'s Settings.`,
  missing: "I can't find a microphone. Plug one in and try again.",
  unavailable: isAndroid
    ? "This phone can't type up speech without sending it away. The microphone on your keyboard may work."
    : `Your ${isDesktop ? 'PC' : 'iPhone'} can't type up speech right now. You can still type.`,
  interrupted: 'Something else needed the microphone. Tap it to go on.',
  silence: "I didn't hear anything. Tap the microphone to try again.",
};

type Options = {
  value: string;
  onChange: ((text: string) => void) | undefined;
  oneLine: boolean;
  /** Starts by itself when the box appears. */
  atOnce?: boolean;
  /** The game it is about, on pages that aren't a game's own. */
  gameId?: string;
};

/** Types what the player says into a text box, at the cursor. */
export function useDictation({ value, onChange, oneLine, atOnce, gameId }: Options) {
  const journal = useJournal();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [state, setState] = useState<'off' | 'waiting' | 'listening'>('off');
  const [problem, setProblem] = useState<string | null>(null);
  /** The microphone was clicked, and what types up speech isn't on the PC yet. */
  const [asks, setAsks] = useState(false);
  // Decided once, so the first words don't end what they started.
  const [startsNow] = useState(atOnce);
  const running = useRef<Dictation | null>(null);
  /** Null until the player has been in the box, so words go at the end. */
  const cursor = useRef<{ start: number; end: number } | null>(null);
  /** Every text this put in the box, and how far the page has caught up. */
  const put = useRef<{ texts: string[]; seen: number }>({ texts: [], seen: 0 });
  const latest = useRef({ value, onChange });
  useEffect(() => {
    latest.current = { value, onChange };
  });

  const cancel = () => running.current?.cancel();

  function start() {
    const isMissing = hearingPack !== null && hearingPack.state().kind !== 'ready';
    setAsks(isMissing);
    if (isMissing) return;
    const base = latest.current.value;
    const at = cursor.current ?? { start: base.length, end: base.length };
    put.current = { texts: [base], seen: 0 };
    setProblem(null);
    setState('waiting');
    const mine = dictate(() => namesIn(journal, gameId ?? id), {
      onStart: () => setState('listening'),
      onWords: (words) => {
        const text = placeWords(base, at, words, oneLine);
        if (text === put.current.texts.at(-1)) return;
        put.current.texts.push(text);
        const end = text.length - (base.length - at.end);
        cursor.current = { start: end, end };
        latest.current.onChange?.(text);
      },
      onEnd: (reason) => {
        running.current = null;
        setState('off');
        setProblem(reason && explain[reason]);
      },
    });
    running.current = mine;
  }

  // A page that empties or replaces the text, such as after Save, is done with these words.
  useEffect(() => {
    if (!running.current) return;
    const { texts, seen } = put.current;
    const found = texts.indexOf(value, seen);
    if (found < 0) running.current.cancel();
    else put.current.seen = found;
  }, [value]);

  const begin = useRef(start);
  useEffect(() => {
    // A shortcut can open this page while the app is locked. The microphone waits for the player.
    const callOff = startsNow ? whenUnlocked(() => begin.current()) : undefined;
    return () => {
      callOff?.();
      running.current?.cancel();
    };
  }, [startsNow]);

  return {
    state,
    problem,
    asks,
    toggle: () => {
      if (!running.current) return start();
      // The last words can take a moment.
      setState('waiting');
      running.current.stop();
    },
    /** The player types, so their words win. */
    onTyped: () => {
      setProblem(null);
      cancel();
    },
    onCursor: (selection: { start: number; end: number }) => {
      if (!running.current) cursor.current = selection;
    },
  };
}
