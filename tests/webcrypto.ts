/** Stands in for expo-crypto, which is native code, with the real thing from Node. */
import { createHash, randomBytes, randomUUID, webcrypto } from 'node:crypto';

const toBytes = (input: string | Uint8Array) =>
  new Uint8Array(typeof input === 'string' ? Buffer.from(input, 'base64') : input);
const give = (bytes: Uint8Array, form?: string) =>
  form === 'base64' ? Buffer.from(bytes).toString('base64') : bytes;

export const CryptoDigestAlgorithm = { SHA256: 'SHA-256' };
export const digestStringAsync = async (_: string, text: string) =>
  createHash('sha256').update(text).digest('hex');
export const getRandomBytes = (count: number) => new Uint8Array(randomBytes(count));
export { randomUUID };

type Key = webcrypto.CryptoKey;
type Options = { additionalData?: Uint8Array; output?: string };

export const AESEncryptionKey = {
  import: (bytes: Uint8Array) =>
    webcrypto.subtle.importKey('raw', new Uint8Array(bytes), 'AES-GCM', false, ['encrypt', 'decrypt']),
};
const sealed = (all: Uint8Array) => ({ all, combined: async (form?: string) => give(all, form) });
export const AESSealedData = { fromCombined: (all: string | Uint8Array) => sealed(toBytes(all)) };

const settings = (iv: Uint8Array, { additionalData }: Options) => ({
  name: 'AES-GCM',
  iv: new Uint8Array(iv),
  ...(additionalData && { additionalData: new Uint8Array(additionalData) }),
});
export async function aesEncryptAsync(plain: string | Uint8Array, key: Key, options: Options = {}) {
  const iv = new Uint8Array(randomBytes(12));
  const box = await webcrypto.subtle.encrypt(settings(iv, options), key, toBytes(plain));
  return sealed(new Uint8Array(Buffer.concat([iv, new Uint8Array(box)])));
}
export async function aesDecryptAsync({ all }: { all: Uint8Array }, key: Key, options: Options = {}) {
  const plain = await webcrypto.subtle.decrypt(settings(all.slice(0, 12), options), key, all.slice(12));
  return give(new Uint8Array(plain), options.output);
}
