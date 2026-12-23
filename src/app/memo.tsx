import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Field } from '@/components/field';
import { FormScreen, Problem, useSave } from '@/components/form-screen';
import { describeGame } from '@/components/game-card';
import { useGameTabs } from '@/components/game-tabs';
import { LinkRow } from '@/components/link-row';
import { Panel } from '@/components/panel';
import { PixelEmoji } from '@/components/pixel-emoji';
import { Screen } from '@/components/screen';
import { buttonRow } from '@/components/session-button';
import { tabIcons } from '@/components/tab-icons';
import { useUndo } from '@/components/undo';
import { blankEntry } from '@/domain/entry';
import type { Game } from '@/domain/game';
import { filterGames, sortGames } from '@/domain/library';
import {
  fileAs,
  isMemoKind,
  isNamed,
  memoKinds,
  memoKindsFor,
  memoQuestions,
  type MemoKind,
} from '@/domain/memo';
import type { OwnTab } from '@/domain/own-tab';
import { useDraft } from '@/state/drafts';
import { buzz } from '@/state/feel';
import { fileCharacter, filePlace, type Filed } from '@/state/filing';
import { useGames, useJournal, useOpenSessions, useRunningGame } from '@/state/journal-provider';
import { space } from '@/theme';

type MemoParams = { game?: string; kind?: string };

/** The answer to "Which game?" when the player doesn't want to say. */
const inbox = 'inbox';

type Words = { text: string; more: string };
const noWords: Words = { text: '', more: '' };

/** Asks which game and what kind, then listens. A shortcut's link can answer either one. */
export default function MemoScreen() {
  const { game, kind } = useLocalSearchParams<MemoParams>();
  // A second shortcut starts over, even when this page is still open from the first.
  return <Memo key={`${game}/${kind}`} game={game} kind={kind} />;
}

function Memo(asked: MemoParams) {
  const games = useGames();
  const running = useRunningGame();
  const open = useOpenSessions();
  const draft = useDraft<Words>('memo');
  const [picked, setPicked] = useState<string | null | undefined>(asked.game);
  const [kind, setKind] = useState(asked.kind);
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));
  if (!games || running === undefined || !open || draft.saved === undefined) return <Screen />;

  // The game with the timer on is the one being talked about, until the player says otherwise.
  const gameId = picked === undefined ? running?.gameId : picked;
  const game = games.find(({ id }) => id === gameId);
  const rank = ({ id, playState }: Game) =>
    id === running?.gameId ? 3 : open.includes(id) ? 2 : Number(playState === 'playing');
  const choices = sortGames(filterGames(games, 'all'), 'lastPlayed').sort((a, b) => rank(b) - rank(a));
  return (
    <FormScreen
      title="Voice memo"
      onCancel={() => {
        void draft.clear();
        close();
      }}>
      {gameId === inbox ? (
        <Talk
          about="Inbox"
          question="What's on your mind?"
          onChangeGame={() => setPicked(null)}
          words={draft.saved ?? noWords}
          onDraft={draft.keep}
          onSaved={draft.clear}
          onClose={close}
          file={(journal, { text }) =>
            journal.inbox
              .add(text)
              .then((id) => ({ message: 'Saved to your Inbox', undo: () => journal.inbox.remove(id) }))
          }
        />
      ) : game ? (
        <AboutGame
          game={game}
          kind={kind}
          onKind={setKind}
          onChangeGame={() => setPicked(null)}
          words={draft.saved ?? noWords}
          onDraft={draft.keep}
          onSaved={draft.clear}
          onClose={close}
        />
      ) : (
        <WhichGame games={choices} onPick={setPicked} />
      )}
    </FormScreen>
  );
}

const shownAtFirst = 6;

function WhichGame({ games, onPick }: { games: Game[]; onPick: (id: string) => void }) {
  const [all, setAll] = useState(false);
  const shown = all ? games : games.slice(0, shownAtFirst);
  return (
    <Panel main label="Which game?">
      <View>
        {shown.map((game) => (
          <LinkRow
            key={game.id}
            label={game.title}
            about={describeGame(game)}
            onPress={() => onPick(game.id)}
          />
        ))}
      </View>
      {shown.length < games.length && (
        <Button label={`Show all ${games.length}`} kind="quiet" onPress={() => setAll(true)} />
      )}
      <Button label="Not now, put it in my Inbox" kind="quiet" onPress={() => onPick(inbox)} />
    </Panel>
  );
}

type TalkProps = {
  words: Words;
  onDraft: (words: Words) => void;
  onSaved: () => Promise<void>;
  onClose: () => void;
  onChangeGame: () => void;
};

type AboutProps = TalkProps & {
  game: Game;
  kind: string | undefined;
  onKind: (kind: string | undefined) => void;
};

function AboutGame({ game, kind, onKind, ...talk }: AboutProps) {
  const tabs = useGameTabs(game);
  if (!tabs) return null;
  const own = tabs.own.find(({ id }) => id === kind);
  // A shortcut can name a tab that was deleted since, or that another game has.
  if (!own && !isMemoKind(kind)) {
    return (
      <>
        <Answer label={game.title} action="Change game" onChange={talk.onChangeGame} />
        <WhatKind kinds={memoKindsFor(tabs.ids)} own={tabs.own} onPick={onKind} />
      </>
    );
  }
  const filed = own?.id ?? (kind as MemoKind);
  const named = isNamed(filed);
  return (
    <Talk
      {...talk}
      gameId={game.id}
      about={game.title}
      kind={own?.name ?? memoKinds[kind as MemoKind]}
      onChangeKind={() => onKind(undefined)}
      question={own ? 'What do you want to remember?' : memoQuestions[kind as MemoKind]}
      named={named}
      file={async (journal, { text, more }) => {
        if (named) {
          const file = filed === 'person' ? fileCharacter : filePlace;
          return file(journal, game.id, { name: text.trim(), about: more.trim() || null });
        }
        const entry = await journal.entries.add({
          ...blankEntry,
          ...fileAs(filed, tabs.own),
          text,
          gameId: game.id,
        });
        return { message: `Saved to ${game.title}`, undo: () => journal.entries.remove(entry.id) };
      }}
    />
  );
}

type KindProps = { kinds: MemoKind[]; own: OwnTab[]; onPick: (kind: string) => void };

function WhatKind({ kinds, own, onPick }: KindProps) {
  return (
    <Panel main label="What kind?">
      <View style={buttonRow}>
        {kinds.map((id) => (
          <View key={id} style={styles.kind}>
            <Button
              label={memoKinds[id]}
              kind="quiet"
              icon={(color) => (
                <Svg width={22} height={20} viewBox="0 0 11 10">
                  <Path fill={color} d={id === 'todo' ? tick : tabIcons[id === 'note' ? 'journal' : id]} />
                </Svg>
              )}
              onPress={() => onPick(id)}
            />
          </View>
        ))}
        {own.map(({ id, name, emoji }) => (
          <View key={id} style={styles.kind}>
            <Button
              label={name}
              kind="quiet"
              icon={(color) => <PixelEmoji emoji={emoji} color={color} />}
              onPress={() => onPick(id)}
            />
          </View>
        ))}
      </View>
    </Panel>
  );
}

const tick =
  'M1 0h9v1h-9zM1 1h1v8h-1zM9 1h1v8h-1zM1 9h9v1h-9zM7 2h1v2h-1zM6 4h1v1h-1zM5 5h1v1h-1zM4 6h1v1h-1zM3 5h1v1h-1z';

function Answer({ label, action, onChange }: { label: string; action: string; onChange: () => void }) {
  return (
    <View style={styles.answer}>
      <AppText style={styles.words} numberOfLines={2}>
        {label}
      </AppText>
      <Button label="Change" kind="quiet" small accessibilityLabel={action} onPress={onChange} />
    </View>
  );
}

type FileMemo = (journal: ReturnType<typeof useJournal>, words: Words) => Promise<Filed>;

function Talk({
  about,
  kind,
  gameId,
  question,
  named,
  file,
  onChangeGame,
  onChangeKind,
  onDraft,
  onSaved,
  onClose,
  ...props
}: TalkProps & {
  about: string;
  kind?: string;
  gameId?: string;
  question: string;
  /** Has a name, and a second box for the rest. */
  named?: boolean;
  file: FileMemo;
  onChangeKind?: () => void;
}) {
  const journal = useJournal();
  const offerUndo = useUndo();
  const [words, setWords] = useState(props.words);
  const [count, setCount] = useState(0);
  const { saving, problem, run, clearProblem } = useSave();

  function change(part: Partial<Words>) {
    const next = { ...words, ...part };
    setWords(next);
    clearProblem();
    onDraft(next);
  }

  const save = (another: boolean) =>
    run(async () => {
      const { message, undo } = await file(journal, words);
      await onSaved();
      buzz('done');
      offerUndo(message, undo);
      if (!another) return onClose();
      setWords(noWords);
      // A new box starts listening again.
      setCount(count + 1);
    });

  const empty = !words.text.trim();
  return (
    <>
      <Answer label={about} action="Change game" onChange={onChangeGame} />
      {kind && onChangeKind && <Answer label={kind} action="Change kind" onChange={onChangeKind} />}
      <Panel main label={question}>
        <Field
          key={count}
          talk
          gameId={gameId}
          label={named ? 'Name' : 'What you said'}
          hideLabel={!named}
          autoCorrect
          autoCapitalize="sentences"
          lines={named ? undefined : 5}
          placeholder="Talk, or type"
          value={words.text}
          onChangeText={(text) => change({ text })}
        />
        {named && (
          <Field
            gameId={gameId}
            label="More about it"
            autoCorrect
            autoCapitalize="sentences"
            lines={3}
            value={words.more}
            onChangeText={(more) => change({ more })}
          />
        )}
        <Problem text={problem} />
        <Button label="Save" disabled={saving || empty} onPress={() => save(false)} />
        <Button
          label="Save and say another"
          kind="quiet"
          disabled={saving || empty}
          onPress={() => save(true)}
        />
      </Panel>
    </>
  );
}

const styles = StyleSheet.create({
  kind: { flexGrow: 1, flexBasis: '45%' },
  answer: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  words: { flex: 1 },
});
