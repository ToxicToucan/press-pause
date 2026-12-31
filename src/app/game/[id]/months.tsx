/** Corrects the months a game was played in. */

import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { leaveToGame } from '@/components/page/leave-page';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { Dropdown } from '@/components/ui/dropdown';
import { FormScreen, Problem, useSave } from '@/components/page/form-screen';
import { Panel } from '@/components/page/panel';
import { Screen } from '@/components/page/screen';
import { useUndo } from '@/components/ui/undo';
import { formatDate } from '@/domain/basics/dates';
import type { Game } from '@/domain/games/game';
import {
  handChanges,
  monthKey,
  monthName,
  toYears,
  withFinish,
  workedOutMonths,
  type PlayedData,
} from '@/domain/games/year';
import { useJournal } from '@/state/journal-context';
import { useGame, usePlayedData } from '@/state/records';
import { space } from '@/theme';

/** Video games at home are about this old. */
const oldestYear = 1975;
const across = 3;

/** Says in which months a game was played, also long before it was in the journal. */
export default function MonthsScreen() {
  const { id, year } = useLocalSearchParams<{ id: string; year?: string }>();
  const game = useGame(id);
  const data = usePlayedData();
  if (!game || !data) return <Screen />;
  return <MonthsForm game={game} data={data} asked={Number(year) || null} />;
}

type Picked = { months: number[]; isUnsure: boolean };

/** The months one game was played in, filled in from the journal and open to every correction. */
function MonthsForm({ game, data, asked }: { game: Game; data: PlayedData; asked: number | null }) {
  const journal = useJournal();
  const offer = useUndo();
  const { saving, problem, run } = useSave();
  const now = new Date();
  const [thisYear] = useState(now.getFullYear());
  // Kept from when the page opened, so nothing changes under the finger.
  const [start] = useState(() => toYears([game], data));
  const [year, setYear] = useState(asked ?? [...start.keys()].at(0) ?? thisYear);
  const [changed, setChanged] = useState<Record<number, Picked>>({});
  const [finishedOn, setFinishedOn] = useState(game.finishedOn);
  const { id, title } = game;
  const close = () => leaveToGame(id);

  const saved = start.get(year)?.[0];
  const { months, isUnsure }: Picked = changed[year] ?? saved ?? { months: [], isUnsure: false };
  const change = (next: Picked) => setChanged({ ...changed, [year]: next });
  // A game is beaten on one day only, so the month in question can be in another year than the one in view.
  const beatenHere = finishedOn?.startsWith(String(year)) ? finishedOn.slice(0, 7) : '';

  const toggle = (month: number) => {
    const isIn = months.includes(month);
    // Not played then means not beaten then.
    if (isIn && beatenHere === monthKey(year, month)) setFinishedOn(null);
    change({
      months: isIn ? months.filter((other) => other !== month) : [...months, month].sort((a, b) => a - b),
      isUnsure: false,
    });
  };
  const beat = (when: string) => {
    // The day that was there comes back with its month.
    setFinishedOn(when ? (game.finishedOn?.startsWith(when) ? game.finishedOn : when) : null);
    if (when.length === 7) {
      const month = Number(when.slice(5));
      if (!months.includes(month))
        change({ months: [...months, month].sort((a, b) => a - b), isUnsure: false });
    } else if (when && months.length === 0) change({ months, isUnsure: true });
  };

  // Each year that was looked at and changed is saved, and Undo takes them back in the opposite order.
  const save = () =>
    run(async () => {
      const after = withFinish(data, game, finishedOn);
      const undo: (() => Promise<void>)[] = [];
      const years = Object.keys(changed).map(Number);
      for (const each of years.length > 0 ? years : [year]) {
        const picked = changed[each] ?? { months, isUnsure };
        const before = await journal.years.save({
          gameId: id,
          year: each,
          months: handChanges(each, workedOutMonths(game, after, each), picked),
          finishedOn,
        });
        undo.unshift(() => journal.years.undo(before));
      }
      close();
      offer(`Saved when you played ${title}`, async () => {
        for (const back of undo) await back();
      });
    });

  const shown = Array.from({ length: 12 }, (_, index) => index + 1).filter(
    (month) => year < thisYear || month <= now.getMonth() + 1 || months.includes(month),
  );
  const rows = Array.from({ length: Math.ceil(shown.length / across) }, (_, row) =>
    shown.slice(row * across, (row + 1) * across),
  );
  const elsewhere = finishedOn && !beatenHere;
  return (
    <FormScreen
      title={title}
      onCancel={close}
      save={{ problem, disabled: saving, onPress: () => void save() }}>
      <Panel main label="When you played it">
        <View style={styles.row}>
          <Dropdown
            label="Year"
            options={Array.from({ length: thisYear - oldestYear + 1 }, (_, index) => ({
              id: String(thisYear - index),
              label: String(thisYear - index),
            }))}
            value={String(year)}
            onChange={(next) => setYear(Number(next))}
          />
        </View>
        <View style={styles.months}>
          {rows.map((row) => (
            <View key={row[0]} style={styles.row}>
              {Array.from({ length: across }, (_, index) => (
                <View key={index} style={styles.month}>
                  {row[index] !== undefined && (
                    <Chip
                      role="checkbox"
                      label={monthName(row[index], 'short')}
                      accessibilityLabel={`${monthName(row[index])} ${year}`}
                      selected={months.includes(row[index])}
                      onPress={() => toggle(row[index])}
                    />
                  )}
                </View>
              ))}
            </View>
          ))}
        </View>
        <Chip
          role="checkbox"
          label={`In ${year}, not sure when`}
          selected={isUnsure}
          onPress={() => {
            if (isUnsure ? beatenHere.length === 4 : beatenHere.length === 7) {
              setFinishedOn(isUnsure ? null : String(year));
            }
            change({ months: [], isUnsure: !isUnsure });
          }}
        />
        {saved && saved.months.length > 0 && (
          <AppText variant="small">Filled in from what you saved. Tap a month to change it.</AppText>
        )}
        <View style={styles.row}>
          <Dropdown
            label="Beaten"
            options={[
              { id: '', label: elsewhere ? `In ${formatDate(finishedOn.slice(0, 7))}` : 'No' },
              { id: String(year), label: `In ${year}, not sure when` },
              ...shown.map((month) => ({
                id: monthKey(year, month),
                label: formatDate(monthKey(year, month)),
              })),
            ]}
            value={beatenHere}
            onChange={beat}
          />
        </View>
        <Problem text={problem} />
        <Button label="Save" disabled={saving} onPress={() => void save()} />
      </Panel>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.sm },
  months: { gap: space.sm },
  month: { flex: 1 },
});
