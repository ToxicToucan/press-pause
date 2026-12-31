/** The fields for a copy the player owns. */

import { formats, ownerships, type CopyDetails } from '@/domain/games/game';

import { Choices } from '@/components/ui/choices';
import { Field } from '@/components/writing/field';
import { PlatformField } from './platform-field';

/** A copy as typed. The year becomes a number on Save. */
type TypedCopy = Omit<CopyDetails, 'releaseYear'> & { releaseYear: string };

/**
 * The details of a copy as a form needs them. The year is text there, because it is only half a year while
 * it is being typed.
 */
export const typedCopy = (copy?: CopyDetails): TypedCopy => ({
  platform: copy?.platform ?? null,
  region: copy?.region ?? null,
  releaseYear: copy?.releaseYear ? String(copy.releaseYear) : '',
  ownership: copy?.ownership ?? null,
  format: copy?.format ?? null,
  store: copy?.store ?? null,
});

type Props = { copy: TypedCopy; onChange: (part: Partial<TypedCopy>) => void };

/** What sets one copy of a game apart from another. All of it is optional. */
export function CopyFields({ copy, onChange }: Props) {
  return (
    <>
      <PlatformField value={copy.platform ?? ''} onChange={(platform) => onChange({ platform })} />
      <Field
        label="Release year"
        placeholder="2004"
        keyboardType="number-pad"
        maxLength={4}
        value={copy.releaseYear}
        onChangeText={(releaseYear) => onChange({ releaseYear })}
      />
      <Field
        label="Region"
        placeholder="Japan, Europe"
        value={copy.region ?? ''}
        onChangeText={(region) => onChange({ region })}
      />
      <Choices
        label="Your copy"
        options={ownerships}
        value={copy.ownership}
        onChange={(ownership) => onChange({ ownership })}
      />
      <Choices
        label="Kind of copy"
        options={formats}
        value={copy.format}
        onChange={(format) => onChange({ format })}
      />
      <Field
        label="Where it is"
        placeholder="Steam, top shelf, lent out"
        autoCapitalize="sentences"
        value={copy.store ?? ''}
        onChangeText={(store) => onChange({ store })}
      />
    </>
  );
}
