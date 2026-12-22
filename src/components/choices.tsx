import { View } from 'react-native';

import { space } from '@/theme';

import { AppText } from './app-text';
import { Chip, Chips } from './chip';

/** Pick one, or tap it again to clear it. `none` names the empty choice and lists it first. */
export function Choices<Id extends string>(props: {
  label: string;
  none?: string;
  options: Record<Id, string>;
  value: Id | null;
  onChange: (value: Id | null) => void;
}) {
  const { label, none, options, value, onChange } = props;
  return (
    <View style={{ gap: space.xs }}>
      <AppText variant="small">{label}</AppText>
      <Chips>
        {none && (
          <Chip role="checkbox" label={none} selected={value === null} onPress={() => onChange(null)} />
        )}
        {(Object.keys(options) as Id[]).map((id) => (
          <Chip
            key={id}
            role="checkbox"
            label={options[id]}
            selected={value === id}
            onPress={() => onChange(value === id ? null : id)}
          />
        ))}
      </Chips>
    </View>
  );
}
