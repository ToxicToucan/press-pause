/** Shows the words before they go to a search engine. */

import { useLocalSearchParams } from 'expo-router';
import { openBrowserAsync } from 'expo-web-browser';
import { useState } from 'react';

import { leaveToGame } from '@/components/page/leave-page';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/writing/field';
import { FormScreen, Problem } from '@/components/page/form-screen';
import { GoneNotice } from '@/components/ui/missing-game';
import { Panel } from '@/components/page/panel';
import { Screen } from '@/components/page/screen';
import { webSearch } from '@/domain/journal/link';
import { wordsToSearch } from '@/domain/writing/note-search';
import { useEntries, useGame } from '@/state/records';

/**
 * Looks something from a note up on the web. What the player wrote leaves the app here, so the words show
 * first, and only a tap sends them. They come from the note without its hidden parts.
 */
export default function WebSearchScreen() {
  const { id, entry: entryId } = useLocalSearchParams<{ id: string; entry: string }>();
  const game = useGame(id);
  const entries = useEntries(id);
  const close = () => leaveToGame(id);
  if (!game || !entries) return <Screen />;
  const entry = entries.find((one) => one.id === entryId);
  const words = entry && wordsToSearch(game.title, entry);
  return (
    <FormScreen title={game.title} onCancel={close}>
      {words ? <SearchForm words={words} /> : <GoneNotice text="This is hidden or no longer here." />}
    </FormScreen>
  );
}

/** The words to search the web for, which can be changed before the browser opens. */
function SearchForm({ words: suggested }: { words: string }) {
  const [words, setWords] = useState(suggested);
  const [failed, setFailed] = useState(false);
  const search = () => {
    setFailed(false);
    openBrowserAsync(webSearch(words.trim())).catch(() => setFailed(true));
  };
  return (
    <Panel main label="Search web">
      <Field
        label="Words to search for"
        lines={2}
        value={words}
        onChangeText={setWords}
        note="Change them as you like. Only what is in this box goes to Google, when you tap the button."
      />
      <Problem text={failed ? 'The browser didn’t open. Try again.' : null} />
      <Button label="Search Google" why={!words.trim() && 'Type what to search for.'} onPress={search} />
    </Panel>
  );
}
