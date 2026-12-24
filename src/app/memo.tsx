import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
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
import { mainTabs } from '@/config/main-tabs';
import { blankEntry } from '@/domain/entry';
import type { Game } from '@/domain/game';
import { filterGames, sortGames } from '@/domain/library';
import {
  allWords,
  fileAs,
  filedIn,
  isMemoKind,
  isNamed,
  memoKinds,
  memoKindsFor,
  memoQuestions,
  nameFrom,
  noWords,
  type MemoKind,
  type Words,
} from '@/domain/memo';
import type { OwnTab } from '@/domain/own-tab';
import { finishTalking } from '@/state/dictation';
import { useDraft } from '@/state/drafts';
import { buzz } from '@/state/feel';
import { fileCharacter, filePlace, type Filed } from '@/state/filing';
import { useGames, useJournal, useOpenSessions, useRunningGame, useTimed } from '@/state/journal-provider';
import { space } from '@/theme';

type MemoParams = { game?: string; kind?: string };

/** The answer to "Which game?" when the player doesn't want to say. */
const inbox = 'inbox';

type Journal = ReturnType<typeof useJournal>;

/** Files a memo about a game. Without a kind it is a note in the Journal. */
async function fileMemo(
  journal: Journal,
  game: Game,
  kind: string,
  own: OwnTab[],
  words: Words,
): Promise<Filed> {
  if (isNamed(kind)) {
    const file = kind === 'person' ? fileCharacter : filePlace;
    return file(journal, game.id, { name: words.text.trim(), about: words.more.trim() || null });
  }
  const entry = await journal.entries.add({
    ...blankEntry,
    ...fileAs(kind, own),
    text: allWords(words),
    gameId: game.id,
  });
  return {
    message: `Saved to ${game.title}, ${filedIn(kind, own)}`,
    undo: () => journal.entries.remove(entry.id),
  };
}

async function fileInInbox(journal: Journal, words: Words): Promise<Filed> {
  const id = await journal.inbox.add(allWords(words));
  return { message: `Saved to ${mainTabs.inbox}`, undo: () => journal.inbox.remove(id) };
}

/** Asks which game, unless it is known, and listens. What kind it is comes after, or from a shortcut. */
export default function MemoScreen() {
  const { game, kind } = useLocalSearchParams<MemoParams>();
  const draft = useDraft<Words>(game ? `memo/${game}` : 'memo');
  if (draft.saved === undefined) return <Screen />;
  // A second shortcut starts over, even when this page is still open from the first.
  return <Memo key={`${game}/${kind}`} asked={{ game, kind }} draft={{ ...draft, saved: draft.saved }} />;
}

type Draft = Omit<ReturnType<typeof useDraft<Words>>, 'saved'> & { saved: Words | null };

function Memo({ asked, draft }: { asked: MemoParams; draft: Draft }) {
  const journal = useJournal();
  const offerUndo = useUndo();
  const navigation = useNavigation();
  const games = useGames();
  const running = useRunningGame();
  const open = useOpenSessions();
  const timed = useTimed();
  const [picked, setPicked] = useState<string | null | undefined>(asked.game);
  const [kind, setKind] = useState(asked.kind);
  const [words, setWords] = useState(draft.saved ?? noWords);
  // The last words can arrive after a tap, so saving reads them from here.
  const latest = useRef(words);

  // The game being played is the one being talked about, until the player says otherwise.
  const inSession = running?.gameId ?? (timed === false ? open?.[0] : undefined);
  const gameId = picked === undefined ? inSession : picked;
  const game = games?.find(({ id }) => id === gameId);
  const tabs = useGameTabs(game);
  const own = tabs?.own ?? [];
  // A shortcut can name a tab that was deleted since, or that another game has.
  const known = isMemoKind(kind) || own.some(({ id }) => id === kind) ? kind : undefined;

  function change(next: Words) {
    latest.current = next;
    setWords(next);
    void draft.keep(next);
  }
  async function done() {
    latest.current = noWords;
    await draft.clear();
  }

  // Leaving without an answer still keeps the memo, also when the page is swiped away.
  const leave = useRef(() => {});
  useEffect(() => {
    leave.current = () => {
      const left = latest.current;
      if (!allWords(left)) return;
      latest.current = noWords;
      const keep = async () => {
        const { message, undo } = await (game
          ? fileMemo(journal, game, known && !isNamed(known) ? known : 'note', own, left)
          : fileInInbox(journal, left));
        await draft.clear();
        offerUndo(message, undo);
      };
      const attempt = (): Promise<void> =>
        keep().catch(() => offerUndo("That didn't save", attempt, 'Try again'));
      void attempt();
    };
  });
  useEffect(() => {
    const stop = navigation.addListener('removed', () => leave.current());
    // The event comes just after this page is gone, so it has to outlive it by a moment.
    return () => queueMicrotask(stop);
  }, [navigation]);

  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));
  if (!games || running === undefined || !open || timed === undefined || (game && !tabs)) return <Screen />;

  const rank = ({ id, playState }: Game) =>
    id === running?.gameId ? 3 : open.includes(id) ? 2 : Number(playState === 'playing');
  const choices = sortGames(filterGames(games, 'all'), 'lastPlayed').sort((a, b) => rank(b) - rank(a));
  const talk = {
    words,
    latest: () => latest.current,
    onWords: change,
    onSaved: done,
    onClose: close,
    onChangeGame: () => setPicked(null),
  };
  return (
    <FormScreen title="Voice memo" cancel="Close" onCancel={() => void finishTalking().then(close)}>
      {gameId === inbox ? (
        <Talk {...talk} about="No game yet" question="What's on your mind?" file={fileInInbox} />
      ) : game && tabs ? (
        <Talk
          {...talk}
          // Its box starts over for a name, and listens for one that wasn't said.
          key={known && isNamed(known) ? 'named' : 'words'}
          gameId={game.id}
          about={game.title}
          kind={
            own.find(({ id }) => id === known)?.name ?? (isMemoKind(known) ? memoKinds[known] : undefined)
          }
          question={
            isMemoKind(known)
              ? memoQuestions[known]
              : known
                ? 'What do you want to remember?'
                : 'What happened?'
          }
          named={known !== undefined && isNamed(known)}
          file={(to, said) => fileMemo(to, game, known ?? 'note', own, said)}
          onChangeKind={() => {
            if (known && isNamed(known)) change({ text: allWords(latest.current), more: '' });
            setKind(undefined);
          }}
          kinds={
            known
              ? undefined
              : (save) => (
                  <WhatKind
                    kinds={memoKindsFor(tabs.ids).filter((id) => id !== 'note')}
                    own={own}
                    disabled={!words.text.trim()}
                    onPick={(id) => {
                      if (!isNamed(id)) return save((to, said) => fileMemo(to, game, id, own, said));
                      void finishTalking().then(() => {
                        change(nameFrom(latest.current));
                        setKind(id);
                      });
                    }}
                  />
                )
          }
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
      <Button label="No game yet" kind="quiet" onPress={() => onPick(inbox)} />
    </Panel>
  );
}

type KindProps = { kinds: MemoKind[]; own: OwnTab[]; disabled: boolean; onPick: (kind: string) => void };

/** Where a memo can go. One tap saves it there. */
function WhatKind({ kinds, own, disabled, onPick }: KindProps) {
  // One under the other where a pair would squeeze the icons.
  const { fontScale } = useWindowDimensions();
  const kind = [styles.kind, { minWidth: 146 * Math.max(1, fontScale) }];
  return (
    <>
      <AppText variant="small">Or save it as</AppText>
      <View style={buttonRow}>
        {kinds.map((id) => (
          <View key={id} style={kind}>
            <Button
              label={memoKinds[id]}
              kind="quiet"
              disabled={disabled}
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
          <View key={id} style={kind}>
            <Button
              label={name}
              kind="quiet"
              disabled={disabled}
              icon={(color) => <PixelEmoji emoji={emoji} color={color} />}
              onPress={() => onPick(id)}
            />
          </View>
        ))}
      </View>
    </>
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

type FileMemo = (journal: Journal, words: Words) => Promise<Filed>;

type TalkProps = {
  about: string;
  kind?: string;
  gameId?: string;
  question: string;
  /** Has a name, and a second box for the rest. */
  named?: boolean;
  words: Words;
  /** The words as they are now, with any that came in since the page was drawn. */
  latest: () => Words;
  file: FileMemo;
  /** The kinds to pick from after talking. */
  kinds?: (save: (file: FileMemo) => void) => ReactNode;
  onChangeGame: () => void;
  onChangeKind?: () => void;
  onWords: (words: Words) => void;
  onSaved: () => Promise<void>;
  onClose: () => void;
};

function Talk({ about, kind, gameId, question, named, words, latest, file, kinds, ...on }: TalkProps) {
  const journal = useJournal();
  const offerUndo = useUndo();
  const [count, setCount] = useState(0);
  const { saving, problem, run, clearProblem } = useSave();

  function change(part: Partial<Words>) {
    clearProblem();
    on.onWords({ ...latest(), ...part });
  }

  const save = (put: FileMemo, another = false) =>
    void run(async () => {
      await finishTalking();
      const { message, undo } = await put(journal, latest());
      await on.onSaved();
      buzz('done');
      offerUndo(message, undo);
      if (!another) return on.onClose();
      on.onWords(noWords);
      // A new box starts listening again.
      setCount(count + 1);
    });

  const empty = !words.text.trim();
  return (
    <>
      <Answer label={about} action="Change game" onChange={on.onChangeGame} />
      {kind && on.onChangeKind && <Answer label={kind} action="Change kind" onChange={on.onChangeKind} />}
      <Panel main label={question}>
        <Field
          key={count}
          // Words that are already here wait for the player.
          talk={empty}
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
        <Button
          label={kinds ? 'Save to Journal' : 'Save'}
          disabled={saving || empty}
          onPress={() => save(file)}
        />
        {kinds?.(save) ?? (
          <Button
            label="Save and say another"
            kind="quiet"
            disabled={saving || empty}
            onPress={() => save(file, true)}
          />
        )}
      </Panel>
    </>
  );
}

const styles = StyleSheet.create({
  kind: { flexGrow: 1, flexBasis: '45%' },
  answer: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  words: { flex: 1 },
});
