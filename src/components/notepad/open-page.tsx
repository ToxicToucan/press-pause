/** The page that is open: a note, a character, a place, the free page of a game or a part of a script. */

import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';

import { personDocument, placeDocument, textDocument, type SharedDocument } from '@/domain/writing/document';
import type { Entry, Step } from '@/domain/journal/entry';
import type { HideableKind, HideableRecords } from '@/domain/journal/hidden';
import { titleOf } from '@/domain/writing/markdown';
import { fileAs } from '@/domain/writing/memo';
import {
  folderLabel,
  folderOf,
  gameNotes,
  linkedFrom,
  pageKey,
  targetsOf,
  type PageRef,
  type Records,
  type Target,
} from '@/domain/writing/notepad';
import type { OwnTab } from '@/domain/games/own-tab';
import { personKinds } from '@/domain/world/person';
import { readEntry, readTexts } from '@/domain/writing/reading';
import {
  hintFor,
  scriptKinds,
  sizeOf,
  type ScriptPage,
  type ScriptPart,
  type TalkSpeed,
} from '@/domain/writing/script';
import { useDraft } from '@/state/drafts';
import { useJournal } from '@/state/journal-context';
import { useScriptChoices, useScripts } from '@/state/preferences';
import {
  useEntries,
  useGame,
  useInbox,
  useNotes,
  useOwnTabs,
  usePeople,
  usePlaces,
  useRevealed,
  useScript,
} from '@/state/records';
import { holdPage } from '@/state/pages-being-written';
import type { WrittenPage } from '@/storage/notepad-pages';
import { space } from '@/theme';
import { AppText } from '@/components/ui/app-text';
import { Check } from '@/components/ui/check-row';
import { doneWord, useEntryActions } from '@/components/journal/entry-actions';
import { EntryTools } from '@/components/journal/entries';
import { HiddenNotice } from '@/components/journal/spoilers';
import { LinkRow } from '@/components/ui/link-row';
import { GoneNotice } from '@/components/ui/missing-game';
import { MoveMenu } from '@/components/journal/move-menu';
import { Panel } from '@/components/page/panel';
import { NotesToUse } from '@/components/scripts/script-notes';
import { usePartMoves } from '@/components/scripts/script-tab';
import { useUndo } from '@/components/ui/undo';
import { namePart } from '@/components/journal/game-routes';

import { gameDocument } from '../read/read-record';
import { PageFrame, PageTop, type PageProps } from './page-frame';
import { boxFolder, type LentBox } from './lent-text-box';
import type { Opened } from './open-state';
import { useNamedActions } from './page-menus';
import type { Store } from './page-text';
import { useTargets } from './link-targets';

type OpenProps = PageProps & {
  opened: Opened;
  /** The text box this was opened from. */
  box: LentBox | null;
};

/** Whatever is open. Each kind of page keeps its words somewhere else. */
export function OpenPage({ opened, box, ...props }: OpenProps) {
  const { gameId, page } = opened;
  if (box && isBox(opened, box)) return <BoxPage {...props} box={box} />;
  if (!page) return <NewPage {...props} gameId={gameId} folder={opened.folder} start={opened.start} />;
  if (page.kind === 'thought') return <ThoughtPage {...props} id={page.id} />;
  return gameId === null ? null : <GamePage {...props} gameId={gameId} page={page} />;
}

type InGame = PageProps & {
  gameId: string;
  gameTitle: string;
  records: Omit<Records, 'maps'>;
  targets: Target[];
  tabs: OwnTab[];
};

/** A page of a game. It waits until everything it needs has been read. */
function GamePage({ gameId, page, ...props }: PageProps & { gameId: string; page: PageRef }) {
  const game = useGame(gameId);
  const entries = useEntries(gameId);
  const people = usePeople(gameId);
  const places = usePlaces(gameId);
  const tabs = useOwnTabs(gameId);
  const records = useMemo(
    () => (entries && people && places ? { entries, people, places } : null),
    [entries, people, places],
  );
  const targets = useMemo(() => (records ? targetsOf(records) : null), [records]);
  if (game === undefined || !records || !targets || !tabs) return <PageTop path="" corner={props.corner} />;
  if (!game) return <GonePage {...props} />;
  const shared = { ...props, gameId, gameTitle: game.title, records, targets, tabs };
  const find = <T extends { id: string }>(list: T[]) => list.find(({ id }) => id === page.id);
  if (page.kind === 'notes') return <NotesPage {...shared} />;
  if (page.kind === 'script') return <PartPage {...shared} id={page.id} />;
  if (page.kind === 'person') return <PersonPage {...shared} saved={find(records.people)} />;
  if (page.kind === 'place') return <PlacePage {...shared} saved={find(records.places)} />;
  return <EntryPage {...shared} saved={find(records.entries)} />;
}

/** Shown when what was open got deleted elsewhere. */
function GonePage({ corner, onGone }: Pick<PageProps, 'corner' | 'onGone'>) {
  useEffect(() => onGone?.(), [onGone]);
  return (
    <>
      <PageTop path="" corner={corner} />
      <GoneNotice text="This is no longer here." />
    </>
  );
}

/** Saves in the row the page is made from. */
function useRowStore({ kind, id }: WrittenPage, onEmptied?: (before: string) => Promise<unknown>): Store {
  const { pages } = useJournal();
  return {
    page: pageKey({ kind, id }),
    write: (text) => pages.write({ kind, id }, text),
    ...(onEmptied && { waitEmpty: (before: string) => pages.write({ kind, id }, before) }),
    settle: async (text, before) => {
      if (before !== null && onEmptied && !text.trim()) {
        // Undo should bring back all of it, not the last letter that was left.
        await pages.write({ kind, id }, before);
        await onEmptied(before);
      } else {
        await pages.settle({ kind, id }, before === null ? null : titleOf(before));
      }
    },
  };
}

type OneProps<T> = InGame & { saved: T | undefined };

function EntryPage(props: OneProps<Entry>) {
  const { saved } = props;
  return saved ? <OneEntry key={saved.id} {...props} saved={saved} /> : <GonePage {...props} />;
}

/** A note or a to-do. */
function OneEntry({ saved, records, tabs, gameTitle, ...props }: OneProps<Entry> & { saved: Entry }) {
  const { entries: all } = records;
  const actions = useEntryActions(all, true);
  // What is hidden stays so here too, until the player asks to see it.
  const revealed = useRevealed('entry', saved);
  const store = useRowStore({ kind: 'entry', id: saved.id }, () => actions.remove(saved));
  const entry = revealed.record ?? saved;
  const isShown = revealed.isOpen ? Boolean(revealed.record) : !saved.hidden.includes('text');
  const folder = folderLabel(folderOf(entry, tabs), tabs);
  // Messages name what was changed, and they stay after this page.
  const unnamed = (step: Step): Step => (saved.hidden.includes('steps') ? { ...step, text: 'Step' } : step);
  return (
    <PageFrame
      {...props}
      path={`${gameTitle} > ${folder}`}
      text={entry.text}
      store={store}
      read={(text) => readEntry({ ...entry, text }, all)}
      isCode={entry.discoveryType === 'code'}
      canWrite={isShown}
      onMore={() => actions.hold(saved)}
      notice={
        <>
          {actions.menu}
          {actions.failed && <AppText tone="danger">That didn&apos;t save. Try again.</AppText>}
          <HiddenNotice kind="entry" record={saved} revealed={revealed} />
        </>
      }
      mark={
        entry.kind === 'todo' && (
          <View style={{ marginTop: -space.sm }}>
            <Check
              done={Boolean(entry.doneAt)}
              label={`${doneWord(entry)}: ${titleOf(entry.text)}`}
              onPress={() => void actions.toggle(saved)}
            />
          </View>
        )
      }>
      <EntryTools
        entry={entry}
        onToggle={() => void actions.toggle(saved)}
        onCount={(amount) => void actions.count(saved, amount)}
        onStep={(step) => void actions.toggleStep(unnamed(step))}
        onOrder={(order, moved) => void actions.orderSteps(entry, order, unnamed(moved))}
        onRemoveStep={(step) => void actions.remove(unnamed(step))}
      />
      <LinkedFrom {...props} page={{ kind: 'entry', id: saved.id }} records={records} />
    </PageFrame>
  );
}

type NamedProps<K extends 'person' | 'place'> = InGame & {
  kind: K;
  saved: HideableRecords[K] & { name: string; notes: string | null };
  folder: string;
  file: SharedDocument | null;
};

/** A character or a place: the name stays, and the notes about them are the page. */
function NamedPage<K extends 'person' | 'place'>({
  kind,
  saved,
  folder,
  file,
  records,
  gameTitle,
  tabs: _,
  ...props
}: NamedProps<K>) {
  const actions = useNamedActions(props.gameId, kind);
  const revealed = useRevealed(kind as HideableKind, saved);
  const record = (revealed.record ?? saved) as typeof saved;
  const { id } = saved;
  const store = useRowStore({ kind, id });
  return (
    <PageFrame
      {...props}
      path={`${gameTitle} > ${folder}`}
      title={record.name}
      text={record.notes ?? ''}
      store={store}
      read={(text) => {
        const reading = readTexts([['notes', null, text]]);
        const called = { id: 'name', text: `${record.name}.`, source: null };
        const said = reading.statements.length > 0 ? [called, ...reading.statements] : [];
        return { ...reading, statements: said };
      }}
      canWrite={revealed.isOpen ? Boolean(revealed.record) : !saved.hidden.includes('notes')}
      file={file}
      leavesOut={saved.hidden.length > 0}
      menu={actions.itemsFor(saved)}
      notice={<HiddenNotice kind={kind as HideableKind} record={saved} revealed={revealed} />}>
      <LinkedFrom {...props} page={{ kind, id }} records={records} />
    </PageFrame>
  );
}

/** The notes about a character. */
const PersonPage = ({ saved, ...props }: OneProps<Records['people'][number]>) =>
  saved ? (
    <NamedPage
      {...props}
      key={saved.id}
      kind="person"
      saved={saved}
      folder={folderLabel('person', props.tabs)}
      file={personDocument(saved, `${props.gameTitle} · ${personKinds[saved.kind]}`)}
    />
  ) : (
    <GonePage {...props} />
  );

/** The notes about a place. */
const PlacePage = ({ saved, ...props }: OneProps<Records['places'][number]>) =>
  saved ? (
    <NamedPage
      {...props}
      key={saved.id}
      kind="place"
      saved={saved}
      folder={folderLabel('place', props.tabs)}
      file={placeDocument(saved, props.records.places, props.gameTitle)}
    />
  ) : (
    <GonePage {...props} />
  );

/** The free page of a game. */
function NotesPage({ gameTitle, tabs, ...props }: InGame) {
  const notes = useNotes(props.gameId);
  if (notes === undefined) return <PageTop path={gameTitle} corner={props.corner} />;
  return <OneNotesPage {...props} gameTitle={gameTitle} tabs={tabs} notes={notes} />;
}

/** The free page of a game. */
function OneNotesPage({ notes, gameTitle, tabs, records: _, ...props }: InGame & { notes: string }) {
  const store = useRowStore({ kind: 'notes', id: props.gameId });
  return (
    <PageFrame
      {...props}
      path={`${gameTitle} > ${folderLabel('notes', tabs)}`}
      title={gameNotes}
      text={notes}
      store={store}
      read={(text) => readTexts([['text', null, text]])}
      file={gameDocument(gameTitle, gameNotes, readTexts([['text', null, notes]]))}
      canWrite
    />
  );
}

/** One part of a script: what to say, how long that takes, and the notes to use in it. */
function PartPage({ id, ...props }: InGame & { id: string }) {
  const page = useScript(props.gameId, id);
  const choices = useScriptChoices();
  const { scripts } = useJournal();
  const part = page?.script?.parts.find((one) => one.id === id);
  const scriptId = part && page!.scripts.length > 1 ? page!.script!.id : null;
  // A part can be opened from search or a link, and the folders and the tab then show the script it is in.
  useEffect(() => {
    // Only what shows depends on it, and the next tap says it again.
    if (scriptId) scripts.open(scriptId).catch(() => undefined);
  }, [id, scriptId, scripts]);
  if (!page || !choices) return <PageTop path="" corner={props.corner} />;
  if (!part) return <GonePage {...props} />;
  return <OnePart {...props} key={id} part={part} page={page} speed={choices.speed} />;
}

type PartProps = InGame & { part: ScriptPart; page: ScriptPage; speed: TalkSpeed };

/** A part of a script. */
function OnePart({ part, page, speed, gameTitle, records: _, tabs: __, ...props }: PartProps) {
  const { id, title, text } = part;
  const { gameId } = props;
  const kind = page.script?.kind ?? 'blank';
  const store = useRowStore({ kind: 'script', id });
  const { remove, problem } = usePartMoves(page.script);
  return (
    <PageFrame
      {...props}
      path={`${gameTitle} > ${page.scripts.length > 1 ? page.script!.name : 'Script'}`}
      title={title}
      titleNote={(now) => {
        if (!now.trim()) return 'Empty';
        const { shown } = sizeOf(now, kind, speed);
        return scriptKinds[kind].isPoints ? shown : `${shown} to say`;
      }}
      hint={hintFor(title, kind)}
      text={text}
      store={store}
      read={(now) => readTexts([['text', null, now]])}
      file={textDocument(text, { title, about: `${gameTitle} · Script`, name: `${gameTitle} ${title}` })}
      canWrite
      menu={[
        { label: 'Rename', onPress: () => namePart(gameId, id) },
        { label: 'Remove this part', onPress: () => remove(part) },
      ]}
      notice={problem && <AppText tone="danger">{problem}</AppText>}>
      <NotesToUse gameId={gameId} page={page} partId={id} />
    </PageFrame>
  );
}

/** A note without a game. */
function ThoughtPage({ id, ...props }: PageProps & { id: string }) {
  const { inbox } = useJournal();
  const offerUndo = useUndo();
  const [isMoving, setIsMoving] = useState(false);
  const thoughts = useInbox();
  const thought = thoughts?.find((one) => one.id === id);
  // A note without a game. Once it is moved to one, the same page goes on with it there.
  const remove = async () => {
    await inbox.remove(id);
    offerUndo('Deleted', () => inbox.restore(id));
  };
  const store = useRowStore({ kind: 'thought', id }, remove);
  if (!thoughts) return <PageTop path="" corner={props.corner} />;
  if (!thought) return <GonePage {...props} />;
  return (
    <PageFrame
      {...props}
      gameId={null}
      path="No game yet"
      text={thought.text}
      store={store}
      read={(text) => readTexts([['text', null, text]])}
      targets={null}
      file={textDocument(thought.text)}
      canWrite
      menu={[
        { label: 'Move to a game', onPress: () => setIsMoving(true) },
        {
          label: 'Delete',
          onPress: () => void remove().catch(() => offerUndo("That didn't save", remove, 'Try again')),
        },
      ]}
      notice={
        isMoving && (
          <MoveMenu
            note={thought}
            onClose={() => setIsMoving(false)}
            onMoved={(gameId, entry) => props.onBecome({ gameId, page: { kind: 'entry', id: entry } })}
          />
        )
      }
    />
  );
}

/** The box has the newest words, also of a page that is in the journal already. */
const isBox = ({ gameId, page, ...rest }: Opened, box: LentBox) =>
  gameId === box.gameId &&
  (page ? page.kind === box.page?.kind && page.id === box.page.id : !box.page && rest.folder === boxFolder);

/** The words of a text box in the app. Its form is still open underneath, and has them after every letter. */
function BoxPage({ box, ...props }: PageProps & { box: LentBox }) {
  const { gameId, label, isCode, savesItself } = box;
  const game = useGame(gameId ?? '');
  const targets = useTargets(gameId);
  const [first] = useState({ text: box.text, at: Math.min(box.selection.start, box.text.length) });
  // Its form has the words, so nothing may change them underneath.
  const key = box.page && pageKey(box.page);
  useEffect(() => (key ? holdPage(key) : undefined), [key]);
  const store: Store = { write: async (text) => box.write(text), settle: async () => undefined };
  return (
    <PageFrame
      {...props}
      gameId={gameId}
      path={game ? `${game.title} > ${label}` : label}
      text={first.text}
      store={store}
      read={(text) => readTexts([['text', null, text, isCode]])}
      targets={targets}
      isCode={isCode}
      canWrite
      startsWriting
      startsAt={first.at}
      onCursor={(selection) => {
        // eslint-disable-next-line react-hooks/immutability -- it belongs to the box, not to this page
        box.selection = selection;
      }}
      isForm={!savesItself}
    />
  );
}

type NewProps = PageProps & { gameId: string | null; folder: string; start: string };

/** A note that isn't in the journal until it says something. Until then it is a draft. */
function NewPage(props: NewProps) {
  const { gameId, folder, start, corner } = props;
  const game = useGame(gameId ?? '');
  const tabs = useOwnTabs(gameId ?? '');
  const targets = useTargets(gameId);
  const draft = useDraft<string>(`notepad/new/${gameId ?? ''}/${folder}`);
  // What a link asked for is a page of its own, whatever was left here before.
  const [first, setFirst] = useState<string>();
  if (first === undefined && draft.saved !== undefined) setFirst(start || draft.saved || '');
  const path = gameId === null ? 'No game yet' : `${game?.title ?? ''} > ${folderLabel(folder, tabs ?? [])}`;
  if (first === undefined || !tabs || (gameId !== null && !game))
    return <PageTop path={path} corner={corner} />;
  return <OneNewPage {...props} path={path} tabs={tabs} targets={targets} draft={draft} first={first} />;
}

type OneNewProps = NewProps & {
  path: string;
  tabs: OwnTab[];
  targets: Target[] | null;
  draft: ReturnType<typeof useDraft<string>>;
  first: string;
};

/** A page that isn't saved before something is written on it. */
function OneNewPage({ folder, start: _, tabs, draft, first, ...props }: OneNewProps) {
  const { pages } = useJournal();
  const { gameId, onBecome } = props;
  const store: Store = {
    write: async (text) => draft.keep(text),
    settle: async (text, before) => {
      if (before === null) return;
      if (!text.trim()) return draft.clear();
      const page = await draft.save((key) =>
        pages.create({ ...fileAs(folder, tabs), gameId, text, draft: key }),
      );
      onBecome({ gameId, page });
    },
  };
  return (
    <PageFrame
      {...props}
      text={first}
      store={store}
      read={(text) => readTexts([['text', null, text]])}
      canWrite
      startsWriting
    />
  );
}

/** The pages with a link to this one. */
function LinkedFrom({
  gameId,
  page: { kind: ofKind, id: ofId },
  records,
  onOpen,
}: Pick<InGame, 'gameId' | 'records' | 'onOpen'> & { page: PageRef }) {
  const notes = useNotes(gameId);
  const isOn = useScripts();
  const scripts = useScript(gameId)?.scripts;
  const from = useMemo(
    () =>
      linkedFrom(
        { kind: ofKind, id: ofId },
        records,
        notes ?? '',
        isOn ? scripts?.flatMap(({ parts }) => parts) : undefined,
      ),
    [ofKind, ofId, records, notes, isOn, scripts],
  );
  if (from.length === 0) return null;
  return (
    <Panel label="Linked from" note={String(from.length)}>
      <View>
        {from.map(({ kind, id, name, about }) => (
          <LinkRow
            key={`${kind}/${id}`}
            label={name}
            about={about}
            onPress={() => onOpen({ gameId, page: { kind, id: id || gameId } })}
          />
        ))}
      </View>
    </Panel>
  );
}
