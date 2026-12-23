import { useState } from 'react';
import { View } from 'react-native';

import { fold } from '@/domain/person';
import { space } from '@/theme';

import { AppText } from './app-text';
import { Button } from './button';
import { Chip, Chips } from './chip';
import { Field } from './field';

type Props = {
  label: string;
  /** On the button that opens it while nothing is picked. */
  add: string;
  options: { id: string; name: string }[];
  picked: string[];
  onChange: (picked: string[]) => void;
};

const mostShown = 6;

/** Picks any number of things that are already in the journal. Stays out of the way until it's needed. */
export function PickField({ label, add, options, picked, onChange }: Props) {
  const [open, setOpen] = useState(picked.length > 0);
  const [typed, setTyped] = useState('');
  if (options.length === 0) return null;
  if (!open) return <Button label={add} kind="quiet" small onPress={() => setOpen(true)} />;
  const mine = options.filter(({ id }) => picked.includes(id));
  const matches = options.filter(({ id, name }) => !picked.includes(id) && fold(name).includes(fold(typed)));
  return (
    <View style={{ gap: space.sm }}>
      {options.length > mostShown ? (
        <Field label={label} placeholder="Type to find one" value={typed} onChangeText={setTyped} />
      ) : (
        <AppText variant="small">{label}</AppText>
      )}
      <Chips>
        {[...mine, ...matches.slice(0, mostShown)].map(({ id, name }) => {
          const selected = picked.includes(id);
          return (
            <Chip
              key={id}
              role="checkbox"
              label={name}
              selected={selected}
              onPress={() => onChange(selected ? picked.filter((other) => other !== id) : [...picked, id])}
            />
          );
        })}
      </Chips>
    </View>
  );
}
