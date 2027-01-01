/** A box for a day, typed any way. */

import { StyleSheet, View } from 'react-native';

import { formatDate, today } from '@/domain/basics/dates';
import { tryDay } from '@/domain/basics/day-words';
import { useToday } from '@/state/today';
import { space } from '@/theme';

import { Chip, Chips } from '@/components/ui/chip';
import { Field } from './field';

type Props = {
  label: string;
  /** As typed. `readDay` turns it into a day when it is saved. */
  value: string;
  onChange: (value: string) => void;
  /** A month or a year is enough. */
  coarse?: boolean;
  /** What an empty day means, such as "Not finished yet". Left out where there has to be one. */
  none?: string;
};

/** A day, tapped or written the way the player likes. It says back which day that is. */
export function DayField({ label, value, onChange, coarse, none }: Props) {
  const now = useToday();
  const yesterday = today(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
  const day = tryDay(value, { coarse, now });
  const choices = [
    ['Today', today(now)],
    ['Yesterday', yesterday],
  ];
  return (
    <View style={styles.field}>
      <Field
        label={label}
        placeholder={coarse ? 'Dec 24, or only 2011' : 'Such as Dec 24'}
        autoCapitalize="sentences"
        autoCorrect={false}
        value={value}
        onChangeText={onChange}
        // Always there, so what is under it doesn't move while typing.
        note={
          day
            ? formatDate(day)
            : value.trim()
              ? 'That isn’t a day yet.'
              : coarse
                ? 'Only a month or a year is fine too.'
                : 'Write it any way you like.'
        }
      />
      <Chips accessibilityRole="radiogroup">
        {choices.map(([name, date]) => (
          <Chip key={name} role="radio" label={name} selected={day === date} onPress={() => onChange(date)} />
        ))}
        {none && <Chip role="radio" label={none} selected={!value.trim()} onPress={() => onChange('')} />}
      </Chips>
    </View>
  );
}

const styles = StyleSheet.create({ field: { gap: space.sm } });
