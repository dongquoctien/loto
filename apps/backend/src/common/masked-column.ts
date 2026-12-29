import { ValueTransformer } from 'typeorm';
import { maskProfanity } from '@loto/shared';

/**
 * The database keeps exactly what was typed; obscene words are masked when it is read.
 * `to` leaves the value alone, so logging in with the typed username still matches, and
 * saving an entity that was only read does not overwrite the original text.
 */
export const maskedColumn: ValueTransformer = {
  to: (value) => value,
  from: (value: string | null) => (value ? maskProfanity(value) : value),
};
