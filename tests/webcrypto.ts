/**
 * Stands in for expo-crypto, which is native code, with the real thing from Node. It answers at once: the
 * tests of screens run on a pretend clock, which can run out while a busy computer still locks a box.
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID } from 'node:crypto';

const toBytes = (input: string | Uint8Array) =>
  new Uint8Array(typeof input === 'string' ? Buffer.from(input, 'base64') : input);
const give = (bytes: Uint8Array, form?: string) =>
  form === 'base64' ? Buffer.from(bytes).toString('base64') : bytes;

export const CryptoDigestAlgorithm = { SHA256: 'SHA-256' };
export const digestStringAsync = async (_: string, text: string) =>
  createHash('sha256').update(text).digest('hex');
export const getRandomBytes = (count: number) => new Uint8Array(randomBytes(count));
export { randomUUID };

type Key = Uint8Array;
type Options = { additionalData?: Uint8Array; output?: string };
/** How many bytes at the end say that nobody changed the box. */
const tagSize = 16;

export const AESEncryptionKey = { import: async (bytes: Uint8Array): Promise<Key> => new Uint8Array(bytes) };
const sealed = (all: Uint8Array) => ({ all, combined: async (form?: string) => give(all, form) });
export const AESSealedData = { fromCombined: (all: string | Uint8Array) => sealed(toBytes(all)) };

const kindOf = (key: Key) => (key.length === 32 ? 'aes-256-gcm' : 'aes-128-gcm');
export async function aesEncryptAsync(plain: string | Uint8Array, key: Key, options: Options = {}) {
  const iv = new Uint8Array(randomBytes(12));
  const lock = createCipheriv(kindOf(key), key, iv);
  if (options.additionalData) lock.setAAD(options.additionalData);
  return sealed(
    new Uint8Array(Buffer.concat([iv, lock.update(toBytes(plain)), lock.final(), lock.getAuthTag()])),
  );
}
export async function aesDecryptAsync({ all }: { all: Uint8Array }, key: Key, options: Options = {}) {
  const lock = createDecipheriv(kindOf(key), key, all.slice(0, 12));
  if (options.additionalData) lock.setAAD(options.additionalData);
  lock.setAuthTag(all.slice(-tagSize));
  const plain = Buffer.concat([lock.update(all.slice(12, -tagSize)), lock.final()]);
  return give(new Uint8Array(plain), options.output);
}
