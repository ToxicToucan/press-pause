/** Reads what Pokka gives while it talks. modules/pokka/ios/PokkaVoice.swift writes it. */

/** From one letter of the text to another, and from one second to another. */
export type HeardWord = [fromLetter: number, toLetter: number, from: number, to: number];

const headSize = 5;

/**
 * Puts the parts together. Each is a letter, a length in 4 bytes, and what it is: sound, the times of words,
 * or the end. They arrive cut anywhere, so half a part waits for the rest.
 */
export class PokkaPieces {
  private rest = new Uint8Array(0);
  private readonly sounds: Int16Array[] = [];
  private readonly words = new Map<number, HeardWord>();
  isEnded = false;

  take(bytes: Uint8Array): void {
    const all = new Uint8Array(this.rest.length + bytes.length);
    all.set(this.rest);
    all.set(bytes, this.rest.length);
    const view = new DataView(all.buffer);
    let at = 0;
    while (all.length - at >= headSize) {
      const end = at + headSize + view.getUint32(at + 1, true);
      if (end > all.length) break;
      const body = all.slice(at + headSize, end);
      const kind = String.fromCharCode(all[at]);
      if (kind === 'S') this.sounds.push(new Int16Array(body.buffer, 0, body.length >> 1));
      else if (kind === 'W') this.hear(JSON.parse(String.fromCharCode(...body)) as HeardWord[]);
      else if (kind === 'E') this.isEnded = true;
      else throw new Error('Pokka gave something this app doesn’t know.');
      at = end;
    }
    this.rest = all.slice(at);
  }

  /** It guesses when a word comes, and says it again exactly at the end of the sentence. The last one counts. */
  private hear(words: HeardWord[]) {
    for (const word of words) this.words.set(word[0], word);
  }

  /** The whole sound, as numbers from -1 to 1, and its words in the order they are said. */
  result(): { samples: Float32Array; words: HeardWord[] } {
    const samples = new Float32Array(this.sounds.reduce((sum, { length }) => sum + length, 0));
    let at = 0;
    for (const sound of this.sounds) for (const value of sound) samples[at++] = value / 32_767;
    return { samples, words: [...this.words.values()].sort((a, b) => a[2] - b[2]) };
  }
}
