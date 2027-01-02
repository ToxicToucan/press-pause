/**
 * The page of a game: its banner, its tabs, and the boxes of the open tab. Each box is a component
 * of its own, so this file mostly says which ones there are and in what order.
 */

import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { leavePage } from '@/components/page/leave-page';
import { AchievementsTab } from '@/components/journal/achievements';
import { mainTabs } from '@/config/main-tabs';
import { AppText } from '@/components/ui/app-text';
import { changePicture } from '@/components/pictures/banner-menu';
import { Box } from '@/components/page/box';
import { Button } from '@/components/ui/button';
import { Chip, Chips } from '@/components/ui/chip';
import { Choices } from '@/components/ui/choices';
import { CollectionMark } from '@/components/library/collection-mark';
import { ControlsBox } from '@/components/session/controls-box';
import { Cover } from '@/components/pictures/cover';
import { EntryList } from '@/components/journal/entry-list';
import { AboutGame } from '@/components/game/about-game';
import { Fact } from '@/components/ui/fact';
import { CategoryTab } from '@/components/journal/category-tab';
import { GuidesBox } from '@/components/guides/guides-box';
import { GameBackdrop } from '@/components/game/game-backdrop';
import {
  BackPlate,
  GameBanner,
  MorePlate,
  NotepadPlate,
  useBannerClock,
} from '@/components/game/game-banner';
import { LibraryColumn } from '@/components/library/library-column';
import { ArrangeBar, TapAwayView, useArranging, type TapAway } from '@/components/touch/arrange';
import { coveredBy, FullWindow } from '@/components/page/full-window';
import { useKeptPlace } from '@/components/page/keep-scroll-place';
import { LinkRow } from '@/components/ui/link-row';
import { describeTab, TabColumn, TabRow, useGameTabs } from '@/components/game/game-tabs';
import { GameLinks, WikiButton } from '@/components/journal/links';
import { JournalMaps } from '@/components/maps/maps-box';
import { Menu } from '@/components/ui/menu';
import { openNotepad } from '@/components/notepad/open-state';
import { useNotesTab } from '@/components/journal/notes-page';
import { OwnTabPage } from '@/components/journal/own-tab';
import { MoreBox } from '@/components/game/more-box';
import { MissingGame } from '@/components/ui/missing-game';
import { InPageColors } from '@/components/game/page-colors';
import { Panel } from '@/components/page/panel';
import { PageEnd } from '@/components/page/page-end';
import { liftedPane, Panes } from '@/components/page/panes';
import { PeopleTab } from '@/components/journal/people-tab';
import { PhotoList } from '@/components/pictures/photo-list';
import { PlacesTab } from '@/components/journal/places-tab';
import { Rating } from '@/components/game/rating';
import { RecapBox } from '@/components/session/recap-box';
import { RunRow } from '@/components/game/run-row';
import { SampleRow } from '@/components/tour/sample-row';
import { GoalsBox } from '@/components/session/session-goals';
import { Screen } from '@/components/page/screen';
import { ScriptTab } from '@/components/scripts/script-tab';
import { ShareAs } from '@/components/sharing/share-as';
import { ProgramRow } from '@/components/session/program-row';
import { buttonRow, SessionButtons } from '@/components/session/session-button';
import { StatusBadge, StatusChoices } from '@/components/library/status-menu';
import { StatusTag } from '@/components/library/status-tag';
import { AddTime, TotalTime, useSessionClock } from '@/components/session/timer';
import { useTourTab } from '@/components/tour/tour-spot';
import { BackKey } from '@/components/tabs/strip-back';
import { TrashBin, useBin } from '@/components/touch/trash-bin';
import { useUndo } from '@/components/ui/undo';
import {
  openFocus,
  openLayout,
  openMonths,
  openRuns,
  sendToFriend,
  writeRun,
} from '@/components/journal/game-routes';
import { isFindGroup } from '@/domain/journal/note-categories';
import { textDocument } from '@/domain/writing/document';
import { describeCopy, formats, genres, ownerships, priorities } from '@/domain/games/game';
import { useJournal } from '@/state/journal-context';
import { useRecapOpen, useGameList, useGamePicture, useGameStart, useSections } from '@/state/preferences';
import {
  useCollections,
  useHasControls,
  useCopies,
  useEntries,
  useGame,
  useGames,
  useGoings,
  useMaps,
  usePhotos,
  usePlaces,
  useRuns,
  useSessions,
} from '@/state/records';
import { useClosedBoxes } from '@/state/closed-boxes';
import { isMotionReduced } from '@/state/haptics';
import { keepLastTab } from '@/state/last-tab';
import { photosAbout, wholeGame } from '@/domain/pictures/photo';
import { moveBox, movesFor, placeBox, type DropSpot } from '@/domain/basics/boxes';
import {
  fromSections,
  placeSection,
  sections,
  sideOf,
  splitSections,
  toSections,
  type Section,
  type SectionId,
} from '@/domain/games/sections';
import { isTab, tabFor } from '@/domain/games/tabs';
import { readableCopy } from '@/storage/readable-copy';
import { space, useTheme } from '@/theme';
import { BesideList, useBeside, useLayout } from '@/theme/layout';

const goBack = () => leavePage('/');

const formatDay = (instant: string) =>
  new Date(instant).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });

/** What the More box is called among the others. It is always last. */
const moreId = 'more';

/** The three dots open a short list, and what belongs together is one more tap in. */
const menuNames = { share: 'Share', look: 'Look of this page', copies: 'Playthroughs and copies' };
type GameMenu = 'all' | keyof typeof menuNames;

const sideIn = (list: readonly Section[] | undefined, part: SectionId) =>
  sideOf(list?.find(({ id }) => id === part) ?? { id: part });

type Params = { id: string; tab?: string };

/** A game, with the library beside it where both fit, such as on an open iPhone Duo. */
export default function GameScreen() {
  const { id, tab } = useLocalSearchParams<Params>();
  const { settings } = useJournal();
  const games = useGames();
  const isOn = useGameList();
  const room = useBeside();
  const fits = room !== null && games !== undefined && games.length > 1;
  const beside = fits && isOn ? room : null;
  // The game stays in the same place either way, so folding the phone keeps what is open in it.
  return (
    <View style={[styles.beside, beside?.side === 'right' && styles.besideRight]}>
      {beside && games && (
        <LibraryColumn
          games={games}
          open={id}
          beside={beside}
          onOpen={(next) => router.setParams({ id: next, tab: undefined })}
        />
      )}
      <View style={styles.fill}>
        <BesideList value={beside}>
          <InPageColors gameId={id} setsClock={false}>
            <GamePage
              key={id}
              id={id}
              tab={tab}
              onShowList={fits && isOn === false ? () => void settings.set('gameList', 'on') : undefined}
            />
          </InPageColors>
        </BesideList>
      </View>
    </View>
  );
}

/**
 * The page of a game: its tabs, and in the first one the boxes that can be moved, shut and put in More. It
 * reads from top to bottom like this: which tab is open, how boxes are moved, what may show yet, what can
 * be done here, each box, and last the page they are put on.
 */
function GamePage({ id, tab: linked, onShowList }: Params & { onShowList?: () => void }) {
  const wanted = tabFor(linked);
  const journal = useJournal();
  const { games } = journal;
  const collections = useCollections();
  const copies = useCopies(id);
  const runs = useRuns(id);
  const game = useGame(id);
  const offerUndo = useUndo();
  const { inClockStrip, twoPane } = useLayout();
  const shownTabs = useGameTabs(game);
  const start = useGameStart();
  // Coming back to a game opens the tab from settings, unless a link asked for something else.
  const [choice, setPicked] = useState(wanted);
  const picked = choice ?? start ?? 'journal';
  /** The one box that fills the page, if any. */
  const [full, setFull] = useState<SectionId | null>(null);
  // A tab made just now is opened from its form, over a page that is already here.
  // The address of the page can change while it is open. React allows setting state right here, while
  // drawing, as long as it is behind an `if`. So the new tab shows at once, without the old one flashing
  // by.
  const [asked, setAsked] = useState(wanted);
  if (asked !== wanted) {
    setAsked(wanted);
    setFull(null);
    setPicked(wanted);
  }
  // The tour opens the tab it talks about.
  const tour = useTourTab(id);
  const [toured, setToured] = useState<string>();
  if (toured !== tour?.step) {
    setToured(tour?.step);
    if (tour) setPicked(tour.tab);
  }
  const isThere = Boolean(game);
  useEffect(() => {
    if (!isThere) return;
    const { settings } = journal;
    // Only a different game is worth a save. If it fails, the button opens the game before it.
    settings
      .get('lastGame')
      .then((last) => (last === id ? undefined : settings.set('lastGame', id)))
      .catch(() => undefined);
  }, [isThere, id, journal]);
  const isTabThere = shownTabs?.all.some((tab) => tab.id === picked);
  useEffect(() => keepLastTab(id, isTabThere ? picked : 'journal'), [id, picked, isTabThere]);
  const session = useSessionClock(id);
  const { scroller, place, remember } = useKeptPlace();
  /** Saved where the arrangement came from: this game's own, or the one for every game. */
  const arrange = (next: Section[]) =>
    game?.sections == null
      ? journal.settings.set('gameSections', fromSections(next))
      : games.setSections(id, fromSections(next));
  const shared = useSections();
  const bin = useBin();
  // The rules for dragging a box. `onDrop` puts it in its new place, and `toBin` puts it in More.
  const arranger = useArranging({
    scroller,
    place,
    order: (game?.sections ?? (shared && fromSections(shared))) || '',
    onDrop: (part, spot) => {
      const old = game?.sections == null ? shared : toSections(game.sections);
      // Beside More is the end of its column.
      const next = old && dropped(old, part as SectionId, spot);
      if (!next) return false;
      const save = () => arrange(next);
      save().then(
        () => offerUndo(`Moved ${sections[part as SectionId]}`, () => arrange(old)),
        () => offerUndo("That didn't save", save, 'Try again'),
      );
      return true;
    },
    bin,
    toBin: (part) => {
      const old = game?.sections == null ? shared : toSections(game.sections);
      if (part === 'journal' || !old?.some(({ id: one, shown }) => one === part && shown)) return null;
      const hide = () => arrange(placeSection(old, part as SectionId, false));
      const words = `${sections[part as SectionId]} is in More`;
      const onDrop = () =>
        void hide().then(
          () => offerUndo(words, () => arrange(old)),
          () => offerUndo("That didn't save", hide, 'Try again'),
        );
      return { label: 'Put in More', onDrop };
    },
  });
  const at = useRef<Record<string, number>>({});
  // Each tab keeps its own place.
  useLayoutEffect(() => {
    scroller.current?.scrollTo({ y: at.current[picked] ?? 0, animated: false });
  }, [picked, scroller]);
  // Another playthrough is a different journal and another layout a different page, so both start at the top.
  const currentRun = runs?.find(({ isCurrent }) => isCurrent)?.id;
  const run = currentRun && game && `${currentRun}/${game.startingTabs}`;
  const lastRun = useRef(run);
  useLayoutEffect(() => {
    if (lastRun.current && run && lastRun.current !== run) {
      at.current = {};
      scroller.current?.scrollTo({ y: 0, animated: false });
    }
    if (run) lastRun.current = run;
  }, [run, scroller]);
  const { statusBar } = useTheme();
  const clock = useBannerClock();
  const picture = useGamePicture();
  const [pastBanner, setPastBanner] = useState(false);
  const closed = useClosedBoxes();
  const recapOpen = useRecapOpen();
  const hasControls = useHasControls(id);
  const maps = useMaps(id);
  const places = usePlaces(id);
  // What the Recap is made of, or it comes in later and pushes the rest of the page down.
  const recap = [useSessions(id), useEntries(id), useGoings(id)];
  const photos = usePhotos(id);
  /** Whether a box would only have buttons. */
  const isEmpty = (part: SectionId) =>
    part === 'maps'
      ? maps?.length === 0 && places?.length === 0
      : part === 'photos'
        ? photos !== undefined && photosAbout(photos, wholeGame).length === 0
        : part === 'controls' && hasControls === false;
  const saved = game?.sections == null ? shared : toSections(game.sections);
  // Boxes in front of the player, and those that wait in More. A box with nothing in it waits there too.
  const { front, more } = splitSections(saved ?? [], isEmpty);
  /** Which boxes are in which column. On a narrow page the second one is empty. */
  const columns = {
    left: twoPane ? front.filter((part) => sideIn(saved, part) === 'left') : front,
    right: twoPane ? front.filter((part) => sideIn(saved, part) === 'right') : [],
  };
  // The order after a drop. On a wide page a box can also change to the other column.
  const dropped = (old: Section[], part: SectionId, spot: DropSpot): Section[] | null => {
    const side = spot.id === moreId ? (twoPane ? 'right' : 'left') : columnOf(spot.id as SectionId);
    const last = columns[side].filter((one) => one !== part).at(-1);
    const placed =
      spot.id !== moreId
        ? placeBox(old, part, spot)
        : last
          ? placeBox(old, part, { id: last, side: 'after' })
          : old;
    const isAcross = twoPane && side !== columnOf(part);
    if (!isAcross) return placed === old ? null : placed;
    return placed.map((section) => (section.id === part ? { ...section, side } : section));
  };
  const columnOf = (part: SectionId) => (columns.right.includes(part) ? 'right' : 'left');
  const notes = useNotesTab({
    gameId: id,
    isOpen: picked === 'notes',
    closed: closed ?? [],
    scroller,
    place,
  });
  const [menu, setMenu] = useState<GameMenu | null>(null);
  const [isSharing, setIsSharing] = useState(false);
  const [showLists, setShowLists] = useState(false);
  const [failed, setFailed] = useState(false);
  const [isMoving, setIsMoving] = useState(false);
  /** Set while the tabs can be moved. */
  const [tabsAway, setTabsAway] = useState<TapAway | null>(null);

  if (
    game === undefined ||
    !picture ||
    !start ||
    !shared ||
    !closed ||
    hasControls === undefined ||
    !maps ||
    !places ||
    !photos ||
    (game && (!shownTabs || recap.includes(undefined)))
  )
    return <Screen />;
  if (game === null || !shownTabs) return <MissingGame />;

  async function attempt(save: Promise<unknown>) {
    setFailed(false);
    try {
      await save;
    } catch {
      setFailed(true);
    }
  }

  const set = (change: Parameters<typeof games.setStatus>[1]) => attempt(games.setStatus(id, change));

  const openCopy = (copy?: string) => router.push({ pathname: '/game/[id]/copy', params: { id, copy } });
  const { title } = game;
  const openEdit = () => router.push({ pathname: '/game/[id]/edit', params: { id } });
  const arrangePage = () => router.push({ pathname: '/sections', params: { game: id } });
  const remove = () =>
    attempt(
      games.remove(id).then(() => {
        offerUndo(`Deleted ${title}`, () => games.restore(id));
        goBack();
      }),
    );

  const hasBanner = picture !== 'backdrop';
  // What is known about the game. Lines without an answer are left out.
  const details = [
    ['Platform', game.platform],
    ['Genre', game.genre && genres[game.genre]],
    ['Released', game.releaseYear && String(game.releaseYear)],
    ['Developer', game.developer],
    ['Publisher', game.publisher],
    ['Players', game.players],
    ['Region', game.region],
    ['Official title', game.officialTitle],
    ['Your copy', game.ownership && ownerships[game.ownership]],
    ['Kind of copy', game.format && formats[game.format]],
    ['Where it is', game.store],
    ['Added', formatDay(game.createdAt)],
  ].filter((detail): detail is [string, string] => Boolean(detail[1]));

  // A tab turned off while it was open gives way to the journal.
  const isShown = shownTabs.all.some((tab) => tab.id === picked);
  const open = isShown || ((picked === wanted || picked === tour?.tab) && isTab(picked)) ? picked : 'journal';
  const flip = () => openNotepad(id, open);
  const own = shownTabs.own.find((tab) => tab.id === open);
  // The boxes that can be moved now, and the one that fills the page.
  const boxes = open === 'notes' ? notes.arranger : arranger;
  const isFilled = open === 'notes' ? notes.full !== null : open === 'journal' && full !== null;
  // One that is off still shows while a link has it open.
  const extra = !isShown && isTab(open) && open !== 'journal' ? open : null;
  const tabProps = {
    shown: extra ? [...shownTabs.all, describeTab(extra, shownTabs.counts)] : shownTabs.all,
    order: shownTabs.order,
    game,
    onArranging: setTabsAway,
    bin,
    open,
    onOpen: (next: string) => {
      if (next === open && !isFilled) {
        // The open tab again, as in other apps: back to the top.
        scroller.current?.scrollTo({ y: 0, animated: !isMotionReduced() });
        return;
      }
      at.current[open] = place();
      setFull(null);
      notes.setFull(null);
      boxes.stop();
      setPicked(next);
    },
  };

  const arrangement = saved ?? shared;
  // Most games use none of these, so they wait behind a button until one is set.
  const allLists =
    showLists || game.priority !== null || game.wantsToPlay || game.wantsToBuy || game.wantsReplay;
  /** Taking a game off its last list keeps the lists in view. */
  const setWant = (change: Parameters<typeof set>[0]) => {
    setShowLists(true);
    void set(change);
  };
  // Every box by its name. The order they show in is somewhere else, so a new box only needs a line here
  // and its name in `src/domain/games/sections.ts`.
  const parts: Record<SectionId, ReactNode> = {
    goals: <GoalsBox gameId={id} />,
    journal: <EntryList game={game} />,
    photos: <PhotoList gameId={id} owner={wholeGame} />,
    guides: <GuidesBox gameId={id} />,
    links: <GameLinks gameId={id} />,
    controls: <ControlsBox gameId={id} />,
    stops: <RecapBox gameId={id} />,
    maps: <JournalMaps gameId={id} onPlaces={() => tabProps.onOpen('place')} />,
    rating: <Rating game={game} onChange={set} onAchievements={() => tabProps.onOpen('achievement')} />,
    status: (
      <Panel label="Status">
        {failed && <AppText tone="danger">That didn&apos;t save. Try again.</AppText>}
        <StatusChoices value={game.playState} onChange={(playState) => set({ playState })} />
        <View style={styles.flags}>
          <AppText variant="small">Lists</AppText>
          <Chips>
            <Chip
              role="checkbox"
              label="Up next"
              mark={<StatusTag state="upNext" size={20} />}
              selected={game.queuePosition !== null}
              onPress={() => attempt(games.setQueued(id, game.queuePosition === null))}
            />
            <Chip
              role="checkbox"
              label="Favorite"
              mark={<StatusTag state="favorite" size={20} />}
              selected={game.favorite}
              onPress={() => set({ favorite: !game.favorite })}
            />
            {allLists && (
              <>
                <Chip
                  role="checkbox"
                  label="Want to play"
                  selected={game.wantsToPlay}
                  onPress={() => setWant({ wantsToPlay: !game.wantsToPlay })}
                />
                <Chip
                  role="checkbox"
                  label="Want to buy"
                  selected={game.wantsToBuy}
                  onPress={() => setWant({ wantsToBuy: !game.wantsToBuy })}
                />
                <Chip
                  role="checkbox"
                  label="Want to replay"
                  selected={game.wantsReplay}
                  onPress={() => setWant({ wantsReplay: !game.wantsReplay })}
                />
              </>
            )}
          </Chips>
        </View>
        {/* Without any it would only be a button for something new, so it waits with the rarer lists. */}
        {(allLists || Boolean(collections?.length)) && (
          <View style={styles.flags}>
            <AppText variant="small">Collections</AppText>
            <Chips>
              {collections?.map((collection) => {
                const isIn = game.collectionIds.includes(collection.id);
                return (
                  <Chip
                    key={collection.id}
                    role="checkbox"
                    label={collection.name}
                    mark={<CollectionMark emoji={collection.emoji} size={20} />}
                    selected={isIn}
                    onPress={() => attempt(journal.collections.toggle(collection.id, id, !isIn))}
                  />
                );
              })}
            </Chips>
            <Button
              label="New collection"
              kind="quiet"
              small
              onPress={() => router.push({ pathname: '/collection', params: { games: id } })}
            />
          </View>
        )}
        {!allLists && <Button label="More lists" kind="quiet" small onPress={() => setShowLists(true)} />}
        {allLists && (
          <Choices
            label="Priority"
            options={priorities}
            value={game.priority}
            onChange={(priority) => set({ priority })}
          />
        )}
      </Panel>
    ),
    details: (
      <Panel
        label="Details"
        menu={[
          { label: 'Edit', onPress: openEdit },
          { label: 'Change picture', onPress: () => changePicture(id) },
          { label: 'Send to a friend', onPress: () => sendToFriend(id) },
        ]}>
        <View style={styles.details}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Change the picture"
            onPress={() => changePicture(id)}
            style={({ pressed }) => [styles.cover, pressed && { opacity: 0.6 }]}>
            <Cover game={game} />
          </Pressable>
          <View style={styles.facts}>
            {details.map(([label, value]) => (
              <Fact key={label} label={label} value={value} />
            ))}
            <AddTime gameId={id} />
            <ProgramRow gameId={id} title={game.title} />
          </View>
        </View>
        <AboutGame game={game} />
        {copies && copies.length > 1 && (
          <View>
            <AppText variant="small">Other copies</AppText>
            {copies.slice(1).map((copy) => (
              <LinkRow
                key={copy.id}
                label={describeCopy(copy) || 'Nothing written yet'}
                onPress={() => openCopy(copy.id)}
              />
            ))}
          </View>
        )}
        <View style={buttonRow}>
          <View style={styles.pair}>
            <Button
              label="Edit"
              kind="quiet"
              small
              accessibilityLabel={`Edit ${game.title}`}
              onPress={openEdit}
            />
          </View>
          <View style={styles.pair}>
            <WikiButton gameId={id} />
          </View>
        </View>
      </Panel>
    ),
  };

  // Draws one box with its menu. The same function draws it on the page and filling the screen.
  const section = (part: SectionId, isFull = false) => {
    const isInMore = more.includes(part);
    const column = columns[columnOf(part)];
    const other = columnOf(part) === 'left' ? 'right' : 'left';
    return (
      <Box
        key={part}
        id={`game.${part}`}
        part={part}
        arranger={arranger}
        closed={closed}
        folded={part === 'stops' ? (recapOpen ? 'open' : 'shut') : undefined}
        startsShut={part === 'controls' || (part === 'maps' && isEmpty(part))}
        moves={movesFor(part, column)}
        onMove={(to) => arrange(moveBox(arrangement, part, to, column))}
        across={
          twoPane &&
          !isInMore && {
            label: `Move to the ${other} side`,
            onMove: () =>
              arrange(arrangement.map((one) => (one.id === part ? { ...one, side: other } : one))),
          }
        }
        isHidden={isInMore}
        onHide={part === 'journal' ? undefined : (hide) => arrange(placeSection(arrangement, part, !hide))}
        isFull={isFull}
        onFull={(next) => setFull(next ? part : null)}>
        {parts[part]}
      </Box>
    );
  };
  const moreBox = (
    <Box
      key={moreId}
      id={`game.${moreId}`}
      part={moreId}
      arranger={arranger}
      closed={closed}
      moves={[]}
      onMove={() => Promise.resolve()}
      isHidden={false}
      stays
      isFull={false}>
      <MoreBox game={game} ids={more} onOpen={setFull} />
    </Box>
  );
  // "Keep on the page", for a box that was opened from More.
  const keep = (part: SectionId) => {
    const save = () => arrange(placeSection(arrangement, part, true));
    setFull(null);
    save().then(
      () => offerUndo(`${sections[part]} stays on the page now`, () => arrange(arrangement)),
      () => offerUndo("That didn't save", save, 'Try again'),
    );
  };
  // The page without its frame. How the tabs stand around it depends on the shape of the screen, further
  // below.
  const page = (
    <>
      {menu && (
        <Menu
          title={menu === 'all' ? game.title : menuNames[menu]}
          onClose={() => setMenu(null)}
          items={
            {
              all: [
                { label: 'Edit details', onPress: openEdit },
                { label: menuNames.share, onPress: () => setMenu('share') },
                { label: menuNames.look, onPress: () => setMenu('look') },
                { label: menuNames.copies, onPress: () => setMenu('copies') },
                {
                  label: game.archivedAt ? 'Bring back from archive' : 'Archive',
                  onPress: () => void set({ archived: !game.archivedAt }),
                },
                { label: 'Delete game', onPress: () => void remove() },
              ],
              share: [
                { label: 'Send to a friend', onPress: () => sendToFriend(id) },
                { label: 'Share notes', onPress: () => setIsSharing(true) },
              ],
              look: [
                { label: 'Change picture', onPress: () => changePicture(id) },
                { label: 'Layout', onPress: () => openLayout(id) },
                { label: 'Arrange page', onPress: arrangePage },
              ],
              copies: [
                runs && runs.length > 1
                  ? { label: 'Playthroughs', onPress: () => openRuns(id) }
                  : { label: 'Another playthrough', onPress: () => writeRun(id) },
                { label: 'Another copy', onPress: () => openCopy() },
                { label: 'Months played', onPress: () => openMonths(id) },
              ],
            }[menu]
          }
        />
      )}
      {isSharing && (
        <ShareAs
          document={async () => textDocument(await readableCopy(journal, id), { name: title })}
          note="Photos and whatever you hid stay out of the file."
          onClose={() => setIsSharing(false)}
        />
      )}
      <View
        style={styles.fill}
        {...coveredBy(open === 'notes' ? notes.full : open === 'journal' ? full : null)}>
        <Screen
          wide
          scroller={scroller}
          tabs={
            inClockStrip
              ? undefined
              : (pinned) => <TabRow {...tabProps} onBack={pinned ? goBack : undefined} />
          }
          locked={isMoving || tabsAway !== null || boxes.isLocked}
          banner={
            hasBanner && (
              <GameBanner
                game={game}
                onBack={goBack}
                onMore={() => setMenu('all')}
                onPad={flip}
                isMoving={isMoving}
                onMoving={setIsMoving}
              />
            )
          }
          backdrop={!hasBanner && <GameBackdrop game={game} />}
          under={picture === 'both' && <GameBackdrop game={game} underBanner />}
          onScroll={({ nativeEvent }) => {
            remember(nativeEvent.contentOffset.y);
            setPastBanner(nativeEvent.contentOffset.y > 90);
          }}
          top={
            <>
              {/* The picture is dark behind the clock, whatever the theme. */}
              <Stack.Screen
                options={{
                  statusBarStyle: hasBanner && clock && !pastBanner && !isFilled ? 'light' : statusBar,
                  // Dragging the picture or a box sideways must not go back.
                  gestureEnabled: !isMoving && !tabsAway && !boxes.isOn && !boxes.slid,
                }}
              />
              {!hasBanner && (
                <View style={styles.top}>
                  <BackPlate onPress={goBack} />
                  <View style={styles.plates}>
                    <MorePlate title={title} onPress={() => setMenu('all')} />
                    <StatusBadge game={game} />
                    <NotepadPlate title={game.title} onPress={flip} />
                  </View>
                </View>
              )}
              <View style={styles.top}>
                <View style={styles.title}>
                  <AppText variant="screenTitle">{game.title}</AppText>
                  <TotalTime
                    gameId={id}
                    last={game.lastPlayedAt}
                    tone={hasBanner ? undefined : 'onBackground'}
                  />
                  {game.archivedAt && (
                    // Muted text would be hard to read on the backdrop.
                    <AppText variant="small" tone="onBackground">
                      Archived. Hidden from {mainTabs.index}.
                    </AppText>
                  )}
                </View>
                {onShowList && (
                  <Button
                    label="Show list"
                    accessibilityLabel="Show the list of games"
                    kind="quiet"
                    small
                    onPress={onShowList}
                  />
                )}
              </View>
            </>
          }>
          {open === 'notes' && <View style={styles.notes}>{notes.order.map((part) => notes.box(part))}</View>}
          {open === 'place' && <PlacesTab gameId={id} />}
          {open === 'person' && <PeopleTab gameId={id} />}
          {open === 'script' && <ScriptTab gameId={id} />}
          {open === 'achievement' && <AchievementsTab gameId={id} />}
          {own && <OwnTabPage key={own.id} gameId={id} tab={own} />}
          {isFindGroup(open) && <CategoryTab key={open} gameId={id} group={open} />}
          {/* The journal is long, so it stays ready behind the others and keeps its place. */}
          <View style={open === 'journal' ? styles.journal : styles.behind}>
            <PageEnd off={open !== 'journal'}>
              <Panes
                first={
                  <>
                    <View style={buttonRow}>
                      <SessionButtons small memo game={game} />
                      {/* Only while playing, which is when it helps. */}
                      {session && session.state !== 'none' && (
                        <View style={styles.focus}>
                          <Button
                            label="Focus Mode"
                            kind="quiet"
                            small
                            accessibilityHint="Goals, map and guide, large, for beside the TV"
                            onPress={() => openFocus(id)}
                          />
                        </View>
                      )}
                    </View>
                    <SampleRow gameId={id} />
                    <RunRow gameId={id} />
                    {columns.left.map((part) => section(part))}
                    {!twoPane && moreBox}
                    <Button label="Arrange page" kind="quiet" onPress={arrangePage} />
                  </>
                }
                second={
                  twoPane && (
                    <>
                      {columns.right.map((part) => section(part))}
                      {moreBox}
                    </>
                  )
                }
                lifted={liftedPane(arranger.heldId, columns.left)}
              />
            </PageEnd>
          </View>
        </Screen>
      </View>
      {open === 'journal' && (
        <FullWindow
          full={full}
          onBack={() => setFull(null)}
          // One from More grows out of it.
          viewOf={(part) => arranger.viewOf(part) ?? arranger.viewOf(moreId)}
          top={
            session &&
            session.state !== 'none' && (
              <View style={buttonRow}>
                <SessionButtons small game={game} />
              </View>
            )
          }>
          {(part) => (
            <>
              {section(part, true)}
              {more.includes(part) && (
                <View style={styles.keep}>
                  <Button label="Keep on the page" kind="quiet" onPress={() => keep(part)} />
                </View>
              )}
            </>
          )}
        </FullWindow>
      )}
      {open === 'notes' && (
        <FullWindow full={notes.full} onBack={() => notes.setFull(null)} viewOf={notes.arranger.viewOf}>
          {(part) => notes.box(part, true)}
        </FullWindow>
      )}
    </>
  );
  const arrangeBar = boxes.isOn && !boxes.isOnce && (open === 'journal' || open === 'notes') && (
    <ArrangeBar
      about={open === 'notes' || game.sections === null ? 'On every game' : 'Only on this game'}
      onDone={boxes.stop}
    />
  );
  const away = tabsAway ?? boxes.away;
  const back = isFilled
    ? () => {
        setFull(null);
        notes.setFull(null);
      }
    : goBack;
  // Most phones have the tabs above the page. Beside the clock on iPhone Duo they are a column.
  if (!inClockStrip) {
    return (
      <TapAwayView away={away} style={styles.fill}>
        <BackKey onPress={back} />
        {page}
        {arrangeBar}
        <TrashBin bin={bin} />
      </TapAwayView>
    );
  }
  return (
    <TapAwayView away={away} style={styles.fill}>
      {page}
      {arrangeBar}
      <TabColumn {...tabProps} onBack={back} />
      <TrashBin bin={bin} />
    </TapAwayView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, overflow: 'hidden' },
  beside: { flex: 1, flexDirection: 'row' },
  besideRight: { flexDirection: 'row-reverse' },
  journal: { flexGrow: 1 },
  keep: { paddingTop: space.md },
  // A row of its own where the page is narrow.
  focus: { flexGrow: 1, flexBasis: 180 },
  behind: { display: 'none' },
  notes: { flexGrow: 1, gap: 18 },
  top: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
  },
  title: { flexGrow: 1, flexShrink: 1, flexBasis: 240 },
  plates: { flexDirection: 'row' },
  action: { flexGrow: 1 },
  pair: { flexGrow: 1, flexBasis: '40%' },
  flags: { gap: space.sm },
  details: { flexDirection: 'row', gap: space.md },
  cover: { width: 112 },
  facts: { flex: 1, gap: space.sm },
});
