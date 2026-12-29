/**
 * The code that links a second device. It holds the secret everything is locked with, so whoever has
 * the code can read the journal, and nobody can without it.
 */

import { ValidationError } from '@/domain/basics/errors';

/** 32 signs without I, L, O and U, which look like others or make words. */
const signs = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export const secretBytes = 16;
/** 26 for the secret and 2 to notice a typing mistake. */
const secretSigns = 26;
const checkSigns = 2;

/** Every sign counts by where it stands, so one wrong or two swapped give another number. */
const checkOf = (text: string) => {
  let sum = 7;
  for (const sign of text) sum = (sum * 37 + signs.indexOf(sign) + 1) % 1021;
  return signs[sum >> 5] + signs[sum & 31];
};

/** Such as `7KQ2-…`, in seven groups of four. */
export function toCode(secret: Uint8Array): string {
  let bits = 0n;
  for (const byte of secret) bits = (bits << 8n) | BigInt(byte);
  let text = '';
  for (let at = 0; at < secretSigns; at++) {
    text = signs[Number(bits & 31n)] + text;
    bits >>= 5n;
  }
  return (text + checkOf(text)).match(/.{4}/g)!.join('-');
}

/** Takes it in capitals or not, with or without the lines, and with an O for a zero. */
export function readCode(typed: string): Uint8Array {
  const text = typed.toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  if (text.length !== secretSigns + checkSigns) {
    throw new ValidationError('A sync code has 28 letters and numbers. Check that all of it is there.');
  }
  const body = text.slice(0, secretSigns);
  let bits = 0n;
  for (const sign of body) {
    const value = signs.indexOf(sign);
    if (value < 0) throw wrong();
    bits = (bits << 5n) | BigInt(value);
  }
  if (checkOf(body) !== text.slice(secretSigns) || bits >> 128n) throw wrong();
  const secret = new Uint8Array(secretBytes);
  for (let at = secretBytes - 1; at >= 0; at--) {
    secret[at] = Number(bits & 255n);
    bits >>= 8n;
  }
  return secret;
}

const wrong = () => new ValidationError("That isn't a sync code. Look for a letter that is off.");
