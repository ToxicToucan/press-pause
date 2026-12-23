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
