/** Picks the place a note is about. */

import { useState } from 'react';
import { View } from 'react-native';

import { placePath, placeTree } from '@/domain/world/place';
import { usePlaces } from '@/state/records';
import { space } from '@/theme';

import { AppText } from '@/components/ui/app-text';
import { Chip, Chips } from '@/components/ui/chip';
import { Field } from '@/components/writing/field';
import { usePickedFirst } from '@/components/ui/picked-first';

type PlaceValue = { place: string | null; placeId: string | null };

type Props = PlaceValue & {
  gameId: string;
  label?: string;
  placeholder?: string;
  onChange: (value: PlaceValue) => void;
};

const mostShown = 6;

/** Type a place, new or not, or tap one that is already there. */
export function PlaceField({
  gameId,
  place,
  placeId,
  label = 'Place',
  placeholder = 'Castle > East Hall',
  onChange,
}: Props) {
  const places = usePlaces(gameId) ?? [];
  const pickedFirst = usePickedFirst(placeId ? [placeId] : []);
  const [typing, setTyping] = useState(false);
  // What was typed only narrows the list while the player types. After a pick, all places are offered
  // again.
  const typed = (typing && !placeId ? (place ?? '') : '').trim().toLowerCase();
  const matches = pickedFirst(
    placeTree(places).map((item) => ({
      id: item.place.id,
      path: placePath(item.place.id, places) ?? '',
      aliases: item.place.aliases,
    })),
  ).filter(({ path, aliases }) => [path, ...aliases].some((name) => name.toLowerCase().includes(typed)));
  const first = matches.slice(0, mostShown);
  // One that was typed can be further down.
  const beyond = matches.slice(mostShown).filter(({ id }) => id === placeId);
  const shown = [...beyond, ...first].slice(0, mostShown);
  return (
    <View style={{ gap: space.sm }}>
      <Field
        label={label}
        placeholder={placeholder}
        autoCapitalize="sentences"
        value={place ?? ''}
        onChangeText={(text) => {
          setTyping(true);
          onChange({ place: text, placeId: null });
        }}
      />
      {shown.length > 0 && (
        <Chips>
          {shown.map(({ id, path }) => (
            <Chip
              key={id}
              role="checkbox"
              label={path}
              selected={id === placeId}
              onPress={() =>
                onChange(id === placeId ? { place: null, placeId: null } : { place: path, placeId: id })
              }
            />
          ))}
        </Chips>
      )}
      {matches.length > shown.length && (
        <AppText variant="small">{`${matches.length - shown.length} more. Type to find them.`}</AppText>
      )}
    </View>
  );
}
