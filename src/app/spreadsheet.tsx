/** Excel: writing a file and bringing one in. */

import { useRef, useState } from 'react';
import { View } from 'react-native';

import { countGames } from '@/domain/games/year';
import { leavePage } from '@/components/page/leave-page';
import { isDesktop } from '@/config/desktop';
import { isAndroid } from '@/config/phone';
import { AppText } from '@/components/ui/app-text';
import { BackLink } from '@/components/tabs/back-link';
import { Button } from '@/components/ui/button';
import { LinkRow } from '@/components/ui/link-row';
import { openUrl } from '@/components/writing/links-in-text';
import { NewGames } from '@/components/library/new-games';
import { Panel } from '@/components/page/panel';
import { Row } from '@/components/ui/row';
import { Screen } from '@/components/page/screen';
import { useUndo } from '@/components/ui/undo';
import { today, writesDayFirst } from '@/domain/basics/dates';
import { ValidationError } from '@/domain/basics/errors';
import type { ImportPlan, NewGame } from '@/domain/files/spreadsheet';
import { useJournal } from '@/state/journal-context';
import { nothingPicked, otherWay, readOpened, useOpenedFile } from '@/state/files/opened-files';
import { pickSpreadsheet, shareSpreadsheet } from '@/state/files/spreadsheet-files';
import { createSpreadsheet } from '@/storage/spreadsheet';
import { space } from '@/theme';

type Message = { text: string; problem?: boolean };

/** How to get a list out of Steam or Playnite, and the files that make one. */
const guide = 'https://github.com/ToxicToucan/press-pause/blob/main/docs/IMPORT.md';
const mostShown = 20;

/** Long lists stop somewhere, and say how much is left. */
function Lines({ lines }: { lines: string[] }) {
  return (
    <>
      {lines.slice(0, mostShown).map((line, index) => (
        <AppText key={index} variant="small">
          {line}
        </AppText>
      ))}
      {lines.length > mostShown && (
        <AppText variant="small">{`And ${lines.length - mostShown} more.`}</AppText>
      )}
    </>
  );
}

/** What the file would do to the library, before it does. */
function Preview({
  plan,
  picked,
  onPick,
}: {
  plan: ImportPlan;
  picked: ReadonlySet<NewGame>;
  onPick: (games: ReadonlySet<NewGame>) => void;
}) {
  const { added, changed, same, kept, problems, notes, unused } = plan;
  return (
    <>
      <AppText>Nothing has changed yet.</AppText>
      <View>
        <Row label="New games" value={String(added.length)} />
        <Row label="Games that change" value={String(changed.length)} />
        <Row label="Already the same" value={String(same)} />
      </View>
      <Lines lines={notes} />
      {added.length > 0 && <NewGames games={added} picked={picked} onPick={onPick} />}
      {changed.length > 0 && (
        <>
          <AppText bold>Changes</AppText>
          {changed.slice(0, mostShown).map(({ id, title, lines }) => (
            <View key={id} style={{ gap: space.xs }}>
              <AppText>{title}</AppText>
              <Lines lines={lines} />
            </View>
          ))}
          {changed.length > mostShown && (
            <AppText variant="small">{`And ${countGames(changed.length - mostShown)} more.`}</AppText>
          )}
        </>
      )}
      {kept > 0 && (
        <AppText variant="small">
          {`${countGames(kept)} ${kept === 1 ? 'has' : 'have'} something different in your journal. Yours stays.`}
        </AppText>
      )}
      {problems.length > 0 && (
        <>
          <AppText bold tone="danger">
            Left out, because the app can&apos;t read it
          </AppText>
          <Lines lines={problems} />
        </>
      )}
      {unused.length > 0 && (
        <AppText variant="small">{`Columns the app has no place for: ${unused.join(', ')}.`}</AppText>
      )}
    </>
  );
}

/**
 * Writes the games to an Excel file, and reads one back. A file is first shown as a plan of what would
 * change, and nothing is saved before the player agrees.
 */
export default function SpreadsheetScreen() {
  const journal = useJournal();
  const { spreadsheet } = journal;
  const offerUndo = useUndo();
  const [message, setMessage] = useState<Message | null>(null);
  const [place, setPlace] = useState<'export' | 'import'>('export');
  const [plan, setPlan] = useState<ImportPlan | null>(null);
  const [picked, setPicked] = useState<ReadonlySet<NewGame>>(new Set());
  const [working, setWorking] = useState(false);
  /** The page was opened with a file, from Files or a share sheet. */
  const [cameIn, setCameIn] = useState(false);
  const busy = useRef(false);

  // All work of this page goes through here, one thing at a time.
  async function run(where: typeof place, action: () => Promise<Message | null>, failure: string) {
    if (busy.current) return;
    busy.current = true;
    setWorking(true);
    setMessage(null);
    setPlace(where);
    try {
      setMessage(await action());
    } catch (error) {
      setMessage({ text: error instanceof ValidationError ? error.message : failure, problem: true });
    } finally {
      busy.current = false;
      setWorking(false);
    }
  }

  // Every new game is ticked at first.
  function show(next: ImportPlan) {
    setPicked(new Set(next.added));
    setPlan(next);
  }

  const save = () =>
    run(
      'export',
      async () => {
        await shareSpreadsheet(`games-${today()}`, await createSpreadsheet(journal));
        return null;
      },
      "The Excel file wasn't made. Your journal is fine. Try again.",
    );

  const choose = () =>
    run(
      'import',
      async () => {
        const file = await pickSpreadsheet();
        if (!file) return { text: nothingPicked };
        show(await spreadsheet.preview(file, writesDayFirst()));
        return null;
      },
      "That file couldn't be opened. Your journal hasn't changed.",
    );

  useOpenedFile(busy, (name) => {
    setCameIn(true);
    void run(
      'import',
      async () => {
        setPlan(null);
        const bytes = await readOpened(name, (file) => file.bytes());
        show(await spreadsheet.preview(bytes, writesDayFirst()));
        return null;
      },
      "That file couldn't be opened. Your journal hasn't changed.",
    );
  });

  const apply = (chosen: ImportPlan) =>
    run(
      'import',
      async () => {
        const undo = await spreadsheet.apply(chosen);
        setPlan(null);
        const done = [
          chosen.added.length > 0 && `Added ${countGames(chosen.added.length)}`,
          chosen.changed.length > 0 &&
            `${chosen.added.length > 0 ? 'c' : 'C'}hanged ${countGames(chosen.changed.length)}`,
        ]
          .filter(Boolean)
          .join(' and ');
        offerUndo(done, async () => {
          await undo();
          setMessage(null);
        });
        return { text: `${done}.` };
      },
      "Nothing was brought in. Your journal hasn't changed.",
    );

  const messageIn = (where: typeof place) =>
    message &&
    place === where && (
      <AppText tone={message.problem ? 'danger' : undefined} accessibilityLiveRegion="polite">
        {message.text}
      </AppText>
    );
  const doesNothing = plan !== null && plan.added.length + plan.changed.length === 0;
  /** Without the new games that were left out. */
  const chosen = plan && {
    ...plan,
    added: plan.added.filter((game) => picked.has(game)),
  };

  const importing = (
    <Panel label="Import">
      {messageIn('import')}
      {plan ? (
        <>
          <Preview plan={plan} picked={picked} onPick={setPicked} />
          {working && (
            <AppText accessibilityLiveRegion="polite">
              Bringing them in. A long list takes a while, so keep the app open.
            </AppText>
          )}
          {chosen && !doesNothing && (
            <Button
              label="Bring these games in"
              disabled={working}
              why={chosen.added.length + chosen.changed.length === 0 && 'Tick a game first.'}
              onPress={() => apply(chosen)}
            />
          )}
          <Button
            label={doesNothing ? 'Close' : 'Cancel'}
            kind="quiet"
            disabled={working}
            onPress={() => setPlan(null)}
          />
        </>
      ) : (
        <>
          <AppText>
            Change your games in the exported file and bring it back, or bring in a list you already have. You
            see what would change first.
          </AppText>
          <Button label="Choose a spreadsheet" kind="quiet" disabled={working} onPress={choose} />
          {!isDesktop && !isAndroid && <AppText variant="small">{otherWay('spreadsheet')}</AppText>}
          <LinkRow
            label="From Steam or Playnite"
            about="How to make a list of your games on a PC"
            onPress={() => openUrl(guide)}
          />
          <AppText variant="small">
            Any .xlsx or .csv file with a column called Title works. Platform, Status, Stars, Hours played and
            the other headings from the export are read too. Only the Games sheet is read. A game missing from
            the file is never deleted.
          </AppText>
        </>
      )}
    </Panel>
  );

  return (
    <Screen>
      <BackLink onPress={() => leavePage('/more')} />
      <AppText variant="screenTitle">Excel</AppText>

      {/* A file that was opened with the app is what the player came for. */}
      {cameIn && importing}
      <Panel main label="Export">
        {messageIn('export')}
        <AppText>
          Makes an Excel file with all your games on one sheet. Notes, sessions, characters, places,
          achievements and links each get their own.
        </AppText>
        <Button label="Export to Excel" disabled={working} onPress={save} />
        <AppText variant="small">
          It opens in Google Sheets and Numbers too. Photos, maps, earlier playthroughs and anything hidden or
          deleted aren&apos;t in it, so keep saving backups.
        </AppText>
      </Panel>

      {!cameIn && importing}
    </Screen>
  );
}
