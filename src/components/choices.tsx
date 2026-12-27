import type { ReactNode } from "react";
import { View } from "react-native";

import { space } from "@/theme";

import { AppText } from "./app-text";
import { Chip, Chips } from "./chip";
import { usePickedFirst } from "./picked-first";

/** A few keep their own order, such as low to high. In a long list the picked one comes first. */
const few = 6;

/** Pick one, or tap it again to clear it. `none` names the empty choice and lists it first. */
export function Choices<Id extends string>(props: {
  label: string;
  none?: string;
  options: Record<Id, string>;
  value: Id | null;
  onChange: (value: Id | null) => void;
  /** A small mark before a name. */
  markFor?: (id: Id) => ReactNode;
}) {
  const { label, none, options, value, onChange, markFor } = props;
  const pickedFirst = usePickedFirst(value ? [value] : []);
  const all = (Object.keys(options) as Id[]).map((id) => ({ id }));
  return (
    <View style={{ gap: space.xs }}>
      <AppText variant="small">{label}</AppText>
      <Chips>
        {none && (
          <Chip
            role="checkbox"
            label={none}
            selected={value === null}
            onPress={() => onChange(null)}
          />
        )}
        {(all.length > few ? pickedFirst(all) : all).map(({ id }) => (
          <Chip
            key={id}
            role="checkbox"
            label={options[id]}
            mark={markFor?.(id)}
            selected={value === id}
            onPress={() => onChange(value === id ? null : id)}
          />
        ))}
      </Chips>
    </View>
  );
}
