import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { View } from 'react-native';

import { AppText } from '@/components/app-text';
import { BackLink } from '@/components/back-link';
import { Button } from '@/components/button';
import { Panel } from '@/components/panel';
import { Row } from '@/components/row';
import { Screen } from '@/components/screen';
import { useUndo } from '@/components/undo';
import { today, writesDayFirst } from '@/domain/dates';
import { ValidationError } from '@/domain/errors';
import type { ImportPlan } from '@/domain/spreadsheet';
import { useJournal } from '@/state/journal-provider';
import { nothingPicked, otherWay, readOpened, useOpenedFile } from '@/state/opened-files';
import { pickSpreadsheet, shareSpreadsheet } from '@/state/spreadsheet-files';
import { createSpreadsheet } from '@/storage/spreadsheet';
import { space } from '@/theme';

type Message = { text: string; problem?: boolean };

const mostShown = 20;
const gamesOf = (count: number) => `${count} ${count === 1 ? 'game' : 'games'}`;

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
function Preview({ plan }: { plan: ImportPlan }) {
  const { added, changed, same, kept, problems, notes, unused } = plan;
  return (
    <>
      <AppText>Nothing has changed yet.</AppText>
      <View>
        <Row label="New games" value={String(added.length)} />
        <Row label="Games that change" value={String(changed.length)} />
        <Row label="Already the same" value={String(same)} />
      </View>
      {added.length > 0 && (
        <>
          <AppText bold>New</AppText>
          <Lines
            lines={added.map(({ values, copies }) =>
              [values.title, values.platform, ...copies.map(({ platform }) => platform)]
                .filter(Boolean)
                .join(' · '),
            )}
          />
        </>
      )}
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
            <AppText variant="small">{`And ${gamesOf(changed.length - mostShown)} more.`}</AppText>
          )}
        </>
      )}
      {kept > 0 && (
        <AppText variant="small">
          {`${gamesOf(kept)} ${kept === 1 ? 'has' : 'have'} something different in your journal. Yours stays.`}
        </AppText>
      )}
      <Lines lines={notes} />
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

export default function SpreadsheetScreen() {
  const journal = useJournal();
  const { spreadsheet } = journal;
  const offerUndo = useUndo();
  const [message, setMessage] = useState<Message | null>(null);
  const [place, setPlace] = useState<'export' | 'import'>('export');
  const [plan, setPlan] = useState<ImportPlan | null>(null);
  const [working, setWorking] = useState(false);
  /** The page was opened with a file, from Files or a share sheet. */
  const [cameIn, setCameIn] = useState(false);
  const busy = useRef(false);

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
        setPlan(await spreadsheet.preview(file, writesDayFirst()));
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
        setPlan(await spreadsheet.preview(bytes, writesDayFirst()));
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
          chosen.added.length > 0 && `Added ${gamesOf(chosen.added.length)}`,
          chosen.changed.length > 0 &&
            `${chosen.added.length > 0 ? 'c' : 'C'}hanged ${gamesOf(chosen.changed.length)}`,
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

  const importing = (
    <Panel label="Import">
      {messageIn('import')}
      {plan ? (
        <>
          <Preview plan={plan} />
          {!doesNothing && (
            <Button label="Bring these games in" disabled={working} onPress={() => apply(plan)} />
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
            Change your games in the exported file and bring them back, or bring in a list you already have.
            You see what would change first.
          </AppText>
          <Button label="Choose a spreadsheet" kind="quiet" disabled={working} onPress={choose} />
          <AppText variant="small">{otherWay('spreadsheet')}</AppText>
          <AppText variant="small">
            Any .xlsx or .csv file works if it has a column called Title. Platform, Status, Stars, Hours
            played and the other headings from the export are read too. Only the Games sheet is read, and a
            game missing from the file is never deleted.
          </AppText>
        </>
      )}
    </Panel>
  );

  return (
    <Screen>
      <BackLink onPress={() => (router.canGoBack() ? router.back() : router.replace('/more'))} />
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
          It opens in Google Sheets and Numbers too. Photos, maps, earlier playthroughs and whatever you hid
          or deleted aren&apos;t in it, so keep saving backups as well.
        </AppText>
      </Panel>

      {!cameIn && importing}
    </Screen>
  );
}
