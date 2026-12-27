/** A sound file with one channel and 16 bits, from numbers between -1 and 1. */
export function toWav(parts: Float32Array[], rate: number): Uint8Array {
  const count = parts.reduce((sum, { length }) => sum + length, 0);
  const file = new DataView(new ArrayBuffer(44 + count * 2));
  const write = (at: number, text: string) =>
    [...text].forEach((letter, index) => file.setUint8(at + index, letter.charCodeAt(0)));
  write(0, 'RIFF');
  file.setUint32(4, 36 + count * 2, true);
  write(8, 'WAVEfmt ');
  file.setUint32(16, 16, true);
  file.setUint16(20, 1, true);
  file.setUint16(22, 1, true);
  file.setUint32(24, rate, true);
  file.setUint32(28, rate * 2, true);
  file.setUint16(32, 2, true);
  file.setUint16(34, 16, true);
  write(36, 'data');
  file.setUint32(40, count * 2, true);
  let at = 44;
  for (const part of parts) {
    for (const value of part) {
      file.setInt16(at, Math.max(-1, Math.min(1, value)) * 32767, true);
      at += 2;
    }
  }
  return new Uint8Array(file.buffer);
}

/** The same sound without its first seconds. At least a moment is left, so it can still play to its end. */
export function cutWav(wav: Uint8Array, seconds: number): Uint8Array {
  const from = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);
  const rate = from.getUint32(24, true);
  const count = (wav.byteLength - 44) / 2;
  const skipped = Math.max(0, Math.min(Math.round(seconds * rate), count - Math.round(rate / 10)));
  if (skipped === 0) return wav;
  const file = new Uint8Array(wav.byteLength - skipped * 2);
  file.set(wav.subarray(0, 44));
  file.set(wav.subarray(44 + skipped * 2), 44);
  const header = new DataView(file.buffer);
  header.setUint32(4, file.byteLength - 8, true);
  header.setUint32(40, file.byteLength - 44, true);
  return file;
}
