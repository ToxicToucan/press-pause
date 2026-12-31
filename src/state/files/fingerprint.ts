/** A short code made from a text. The same text always gives the same one, so two files can be compared by it. */
import { CryptoDigestAlgorithm, digestStringAsync } from 'expo-crypto';

export const fingerprint = (text: string) => digestStringAsync(CryptoDigestAlgorithm.SHA256, text);
