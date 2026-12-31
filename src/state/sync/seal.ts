/**
 * Locks everything before it leaves the device. All keys come from the secret in the code, so the
 * server never has one: it sees names that mean nothing and boxes it can't open.
 */

import { hkdf } from '@noble/hashes/hkdf.js';
import { hmac } from '@noble/hashes/hmac.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { AESEncryptionKey, AESSealedData, aesDecryptAsync, aesEncryptAsync } from 'expo-crypto';
import { deflateSync, inflateSync, strFromU8, strToU8 } from 'fflate';

const signs = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/** Base64 as it can stand in an address. */
export function toBase64Url(bytes: Uint8Array): string {
  let text = '';
  for (let at = 0; at < bytes.length; at += 3) {
    const three = (bytes[at] << 16) | ((bytes[at + 1] ?? 0) << 8) | (bytes[at + 2] ?? 0);
    for (let sign = 0; sign < Math.min(4, bytes.length - at + 1); sign++) {
      text += signs[(three >> (18 - 6 * sign)) & 63];
    }
  }
  return text;
}

/**
 * From text back to bytes. Each letter stands for 6 bits and a byte has 8, so the bits are collected until
 * there are enough.
 */
export function fromBase64Url(text: string): Uint8Array {
  const bytes = new Uint8Array(Math.floor((text.length * 3) / 4));
  let bits = 0;
  let count = 0;
  let at = 0;
  for (const sign of text) {
    bits = ((bits << 6) | signs.indexOf(sign)) & 0xffff;
    count += 6;
    if (count < 8) continue;
    count -= 8;
    bytes[at] = (bits >> count) & 255;
    at++;
  }
  return bytes;
}

/** Short words hardly get smaller, and it takes time. */
const worthPacking = 400;

export type Seal = Awaited<ReturnType<typeof makeSeal>>;

/**
 * Locks and opens what is sent to the server. Everything is made from the secret, which only the player's
 * own devices have. So the server keeps boxes that it can't open. docs/SYNC.md explains why it is done this
 * way.
 */
export async function makeSeal(secret: Uint8Array) {
  // Changing one of these words locks everyone out of what they synced before.
  const keyFor = (use: string, size = 32) =>
    hkdf(sha256, secret, undefined, strToU8(`journal-sync/1/${use}`), size);
  const nameKey = keyFor('names');
  const key = await AESEncryptionKey.import(keyFor('content'));

  return {
    /** Which journal on the server. */
    journal: toBase64Url(keyFor('journal', 16)),
    /** What opens it there. */
    token: toBase64Url(keyFor('token')),

    /** The same on every device, and says nothing about what it is. */
    nameOf: (table: string, id: string) =>
      toBase64Url(hmac(sha256, nameKey, strToU8(`${table}\n${id}`)).slice(0, 16)),

    /** The name is part of the lock, so the server can't put one record in the place of another. */
    async close(name: string, text: string): Promise<string> {
      const plain = strToU8(text);
      // Long text is made smaller first. Afterwards it couldn't be, because what is locked looks like
      // chance. The first byte says whether it was done.
      const packed = plain.length > worthPacking;
      const bytes = packed ? deflateSync(plain) : plain;
      const all = new Uint8Array(bytes.length + 1);
      all[0] = packed ? 1 : 0;
      all.set(bytes, 1);
      const sealed = await aesEncryptAsync(all, key, { additionalData: strToU8(name) });
      return sealed.combined('base64');
    },

    async open(name: string, box: string): Promise<string> {
      const all = await aesDecryptAsync(AESSealedData.fromCombined(box), key, {
        output: 'bytes',
        additionalData: strToU8(name),
      });
      const bytes = all.subarray(1);
      return strFromU8(all[0] === 1 ? inflateSync(bytes) : bytes);
    },

    /** A picture is base64 already and can't be packed. */
    closePicture: async (name: string, data: string): Promise<string> =>
      (await aesEncryptAsync(data, key, { additionalData: strToU8(name) })).combined('base64'),
    openPicture: (name: string, box: string): Promise<string> =>
      aesDecryptAsync(AESSealedData.fromCombined(box), key, {
        output: 'base64',
        additionalData: strToU8(name),
      }),
  };
}
