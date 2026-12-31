/** Something from another app: which game is it for? */

import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';

import { leavePage } from '@/components/page/leave-page';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Choices } from '@/components/ui/choices';
import { Field } from '@/components/writing/field';
import { FormScreen, Problem, useSave } from '@/components/page/form-screen';
import { Panel } from '@/components/page/panel';
import { Screen } from '@/components/page/screen';
import { useUndo } from '@/components/ui/undo';
import { noGameYet, useGameChoices, WhichGame } from '@/components/journal/which-game';
import { openGuide } from '@/components/guides/guide-routes';
import { openMap, openRead, openTab, openUnfiled } from '@/components/journal/game-routes';
import { mainTabs } from '@/config/main-tabs';
import { blankEntry } from '@/domain/journal/entry';
import { ValidationError } from '@/domain/basics/errors';
import type { Game } from '@/domain/games/game';
import { isGuide, linkKinds, parseLink, type LinkKind } from '@/domain/journal/link';
import { pdfIn } from '@/domain/journal/link-address';
import { wholeGame } from '@/domain/pictures/photo';
import { describeSharedIn, kindOfLink, type SharedIn } from '@/domain/files/shared-in';
import { useDraft } from '@/state/drafts';
import { buzz } from '@/state/haptics';
import type { Filed } from '@/components/journal/filing';
import { useJournal } from '@/state/journal-context';
import { alsoInAlbum } from '@/state/pictures/photo-album';
import { mapSide, readSharedPicture } from '@/state/pictures/photos';
import { addPdf } from '@/state/files/guide-files';
import { dropShared, putBack, useSharedIn } from '@/state/files/share-box';
import type { Journal } from '@/storage/journal';
import { borderWidth, space, useStyles, type Theme } from '@/theme';

/** What the player changed before saving. `words` are the caption, the link's name or the note. */
type Draft = { words: string; kind: LinkKind; picture?: PictureUse };

/** What one picture can become. */
const pictureUses = { photo: 'Photo', map: 'Map' } as const;
type PictureUse = keyof typeof pictureUses;

/** Several pictures at once are always photos. */
const isMap = (shared: SharedIn, draft: Draft): boolean =>
  shared.kind === 'pictures' && shared.pictures.length === 1 && draft.picture === 'map';

/** What the form starts with, from what the other app sent along. */
const firstDraft = (shared: SharedIn): Draft =>
  shared.kind === 'link'
    ? { words: shared.name, kind: kindOfLink(shared.url) }
    : shared.kind === 'pdf'
      ? { words: shared.name, kind: 'manual' }
      : { words: shared.kind === 'text' ? shared.text : '', kind: 'guide' };

/** A sentence for a picture that can't be read, in place of what went wrong. */
const readPicture = (address: string, longest?: number, name?: string) =>
  readSharedPicture(address, longest, name).catch(() => {
    throw new ValidationError('The picture didn’t open. Save it to Photos and add it from the game’s page.');
  });

type SharedPictures = Extract<SharedIn, { kind: 'pictures' }>;

/** Saves pictures as photos of a game. */
async function savePictures(
  journal: Journal,
  game: Game,
  { pictures, names }: SharedPictures,
  caption: string,
): Promise<Filed> {
  // All of them are read first, so a broken one doesn't leave half behind.
  const photos = [];
  for (const address of pictures) {
    photos.push(await readPicture(address, undefined, names?.[address]));
  }
  const ids: string[] = [];
  for (const photo of photos) {
    const id = await journal.photos.add(game.id, wholeGame, photo);
    ids.push(id);
    if (caption.trim()) await journal.photos.describe(id, caption);
  }
  return {
    message: await alsoInAlbum(journal, photos, `Saved to ${game.title}, Photos`),
    undo: () => journal.photos.removeAll(ids),
    open: () =>
      ids.length === 1
        ? router.push({ pathname: '/game/[id]/photo', params: { id: game.id, photo: ids[0] } })
        : openTab(game.id, 'journal'),
  };
}

/** Saves a picture as a map of a game. */
async function saveMap(
  journal: Journal,
  game: Game,
  { pictures: [address], names }: SharedPictures,
  name: string,
): Promise<Filed> {
  const photo = await readPicture(address, mapSide, names?.[address]);
  const id = await journal.maps.add(game.id, name, photo);
  return {
    message: await alsoInAlbum(journal, [photo], `Saved to ${game.title}, Maps`),
    undo: () => journal.maps.remove(id),
    open: () => openMap(game.id, id),
  };
}

/** Saves a link or a PDF. The same one is never saved twice for a game. */
async function saveLink(journal: Journal, game: Game, url: string, { words, kind }: Draft): Promise<Filed> {
  const details = parseLink({
    kind,
    url,
    label: words,
    language: '',
    start: '',
  });
  if ((await journal.links.list(game.id)).some((link) => link.url === details.url)) {
    throw new ValidationError(`${game.title} already has this ${pdfIn(url) ? 'PDF' : 'link'}.`);
  }
  const id = await journal.links.add(game.id, details, wholeGame, false);
  return {
    message: `Saved to ${game.title}, ${isGuide(details) ? 'Guides' : 'Links'}`,
    undo: () => journal.links.remove(id),
    open: () => (isGuide(details) ? openGuide(game.id, id) : openTab(game.id, 'journal')),
  };
}

/** Saves text as a note, or in Unfiled when there is no game for it. */
async function saveNote(journal: Journal, game: Game | null, text: string): Promise<Filed> {
  if (!game) {
    const id = await journal.inbox.add(text);
    return {
      message: `Saved to ${mainTabs.inbox}`,
      undo: () => journal.inbox.remove(id),
      open: () => openUnfiled(id),
    };
  }
  const { id } = await journal.entries.add({
    ...blankEntry,
    kind: 'note',
    text,
    gameId: game.id,
  });
  return {
    message: `Saved to ${game.title}, Notes`,
    undo: () => journal.entries.remove(id),
    open: () => openRead({ id: game.id, entry: id }),
  };
}

/**
 * Picks the right one of the functions above. All of them answer with what to say, how to undo it, and
 * where to see it.
 */
function save(journal: Journal, shared: SharedIn, game: Game | null, draft: Draft): Promise<Filed> {
  if (shared.kind === 'pictures') {
    return isMap(shared, draft)
      ? saveMap(journal, game!, shared, draft.words)
      : savePictures(journal, game!, shared, draft.words);
  }
  if (shared.kind === 'text') return saveNote(journal, game, draft.words);
  if (shared.kind === 'pdf') {
    return addPdf(shared.file).then((url) => saveLink(journal, game!, url, draft));
  }
  // Without a game there is no list of links, so it waits in Quick add with its address.
  return game
    ? saveLink(journal, game, shared.url, draft)
    : saveNote(journal, null, [draft.words.trim(), shared.url].filter(Boolean).join('\n'));
}

/** What another app shared, one at a time: which game it is for, and a word about it. */
export default function SharedScreen() {
  const waiting = useSharedIn();
  const navigation = useNavigation();
  const offerUndo = useUndo();
  const [isDone, setDone] = useState(false);
  const close = () => leavePage('/');

  // Closing the page, or swiping it away, says no to the one that shows. The others come back later.
  const leave = useRef(() => {});
  const shown = isDone ? undefined : waiting?.[0];
  useEffect(() => {
    leave.current = () => {
      if (!shown) return;
      dropShared(shown.id);
      offerUndo('Not saved', async () => {
        await putBack(shown.id);
        router.push('/shared');
      });
    };
  });
  useEffect(() => {
    const stop = navigation.addListener('removed', () => leave.current());
    // The event comes just after this page is gone, so it has to outlive it by a moment.
    return () => queueMicrotask(stop);
  }, [navigation]);

  if (!waiting || isDone) return <Screen />;
  if (!shown) {
    return (
      <FormScreen title="From another app" cancel="Close" onCancel={close}>
        <Panel main label="Nothing arrived">
          <AppText>
            What you shared didn’t reach the app. A picture can still come in from the game’s page, under
            Photos, and a link under Links.
          </AppText>
          <Button label="Close" onPress={close} />
        </Panel>
      </FormScreen>
    );
  }
  return (
    <Sort
      key={shown.id}
      shared={shown}
      more={waiting.length - 1}
      onCancel={close}
      onSaved={() => {
        // The page would show the next one, or that there is nothing, while it slides away.
        if (waiting.length === 1) setDone(true);
        dropShared(shown.id);
        if (waiting.length === 1) close();
      }}
    />
  );
}

type SortProps = {
  shared: SharedIn;
  more: number;
  onCancel: () => void;
  onSaved: () => void;
};

/** Asks which game it belongs to, and then for the details. */
function Sort({ shared, more, onCancel, onSaved }: SortProps) {
  const { game: added } = useLocalSearchParams<{ game?: string }>();
  const choices = useGameChoices();
  const kept = useDraft<Draft>(`shared/${shared.id}`);
  const [picked, setPicked] = useState<string | null>();
  if (!choices || kept.saved === undefined) return <Screen />;

  const { games, inSession } = choices;
  // A game that was just added for this, then the one being played, until the player says otherwise.
  const gameId = picked === undefined ? (added ?? inSession) : picked;
  const game = games.find(({ id }) => id === gameId) ?? null;
  // A file has nowhere to wait without a game.
  const canSkip = shared.kind === 'link' || shared.kind === 'text';
  return (
    <FormScreen title="From another app" onCancel={onCancel}>
      {more > 0 && (
        <AppText variant="small">{more === 1 ? '1 more after this' : `${more} more after this`}</AppText>
      )}
      {game || (canSkip && gameId === noGameYet) ? (
        <Details
          shared={shared}
          game={game}
          start={kept.saved ?? firstDraft(shared)}
          onDraft={kept.keep}
          onChangeGame={() => setPicked(null)}
          onSaved={async () => {
            await kept.clear();
            onSaved();
          }}
        />
      ) : (
        <>
          <Preview shared={shared} />
          <WhichGame
            games={games}
            canSkip={canSkip}
            onPick={setPicked}
            onAdd={() => {
              setPicked(undefined);
              router.push({
                pathname: '/add-game',
                params: { shared: shared.id },
              });
            }}
          />
        </>
      )}
    </FormScreen>
  );
}

const mostShown = 4;

/** A look at what came in. */
function Preview({ shared }: { shared: SharedIn }) {
  const styles = useStyles(makeStyles);
  if (shared.kind !== 'pictures') {
    return (
      <View>
        <AppText numberOfLines={3}>{shared.kind === 'text' ? shared.text : describeSharedIn(shared)}</AppText>
        {shared.kind === 'link' && (
          <AppText variant="small" numberOfLines={2}>
            {shared.url}
          </AppText>
        )}
      </View>
    );
  }
  const { pictures } = shared;
  return (
    <View accessible accessibilityLabel={describeSharedIn(shared)} style={styles.pictures}>
      {pictures.slice(0, mostShown).map((uri) => (
        <Image
          key={uri}
          source={{ uri }}
          resizeMode="contain"
          style={[styles.picture, { height: pictures.length === 1 ? 220 : 110 }]}
        />
      ))}
      {pictures.length > mostShown && <AppText variant="small">+{pictures.length - mostShown}</AppText>}
    </View>
  );
}

type DetailsProps = {
  shared: SharedIn;
  /** Null for no game yet. */
  game: Game | null;
  start: Draft;
  onDraft: (draft: Draft) => void;
  onChangeGame: () => void;
  onSaved: () => Promise<void>;
};

const boxes = {
  pictures: 'What it shows, if you like',
  link: 'Name',
  pdf: 'Name',
  text: 'Note',
} as const;
const kinds = { pictures: 'Photo', link: 'Link', pdf: 'PDF', text: 'Note' } as const;
/** What a PDF can be. A link has more. */
const pdfKinds = { manual: linkKinds.manual, guide: linkKinds.guide };

/** The last step: a few words about it, what kind of thing it is, and Save. */
function Details({ shared, game, start, onDraft, onChangeGame, onSaved }: DetailsProps) {
  const styles = useStyles(makeStyles);
  const journal = useJournal();
  const offerUndo = useUndo();
  const [draft, setDraft] = useState(start);
  const { saving, problem, run, clearProblem } = useSave();
  const { kind } = shared;
  const asMap = isMap(shared, draft);
  function change(part: Partial<Draft>) {
    const next = { ...draft, ...part };
    setDraft(next);
    clearProblem();
    onDraft(next);
  }
  return (
    <>
      <View style={styles.game}>
        <AppText style={styles.title} numberOfLines={2}>
          {game?.title ?? 'No game yet'}
        </AppText>
        <Button label="Change" kind="quiet" small accessibilityLabel="Change game" onPress={onChangeGame} />
      </View>
      <Panel main label={asMap ? 'Map' : kinds[kind]}>
        {kind !== 'text' && <Preview shared={shared} />}
        {kind === 'pictures' && shared.pictures.length === 1 && (
          <Choices
            label="Save it as"
            options={pictureUses}
            value={draft.picture ?? 'photo'}
            onChange={(to) => change({ picture: to ?? draft.picture })}
          />
        )}
        <Field
          label={asMap ? 'Which place or floor' : boxes[kind]}
          gameId={game?.id}
          autoCorrect
          autoCapitalize="sentences"
          lines={kind === 'text' ? 6 : kind === 'pictures' ? 2 : undefined}
          fills={kind === 'text'}
          value={draft.words}
          onChangeText={(words) => change({ words })}
        />
        {(kind === 'link' || kind === 'pdf') && game && (
          <Choices<LinkKind>
            label="What it is"
            options={kind === 'pdf' ? (pdfKinds as typeof linkKinds) : linkKinds}
            value={draft.kind}
            onChange={(to) => change({ kind: to ?? draft.kind })}
          />
        )}
        <Problem text={problem} />
        <Button
          label="Save"
          disabled={saving || (kind === 'text' && !draft.words.trim())}
          onPress={() =>
            run(async () => {
              const { message, undo, open } = await save(journal, shared, game, draft);
              buzz('done');
              offerUndo(message, undo, { open });
              await onSaved();
            })
          }
        />
      </Panel>
    </>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    game: { flexDirection: 'row', alignItems: 'center', gap: space.md },
    title: { flex: 1 },
    pictures: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: space.sm,
    },
    picture: {
      flexGrow: 1,
      flexBasis: '45%',
      borderWidth,
      borderColor: colors.line,
    },
  });
