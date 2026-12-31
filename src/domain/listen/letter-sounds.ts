/**
 * Guesses how a word sounds from its letters. This is the small network from g2p_en, by Kyubyong
 * Park and Jongseok Kim (Apache License 2.0), written again for this app. Its numbers are in
 * assets/voices/letters.bin, made by scripts/voice-data.py.
 */
const size = 256;
const phones = (
  '<pad> <unk> <s> </s> AA0 AA1 AA2 AE0 AE1 AE2 AH0 AH1 AH2 AO0 AO1 AO2 AW0 AW1 AW2 AY0 AY1 AY2 B CH D DH ' +
  'EH0 EH1 EH2 ER0 ER1 ER2 EY0 EY1 EY2 F G HH IH0 IH1 IH2 IY0 IY1 IY2 JH K L M N NG OW0 OW1 OW2 OY0 OY1 ' +
  'OY2 P R S SH T TH UH0 UH1 UH2 UW UW0 UW1 UW2 V W Y Z ZH'
).split(' ');
const start = phones.indexOf('<s>');
const end = phones.indexOf('</s>');
const longestAnswer = 20;

/** Numbers are stored small, each list with the one to multiply it by in front. */
export function unpackNumbers(
  bytes: Uint8Array,
  lengths: number[],
  Kind: typeof Int8Array | typeof Int16Array,
) {
  // A copy, because the numbers have to start at an even place in memory.
  const { buffer } = Uint8Array.from(bytes);
  let at = 0;
  return lengths.map((length) => {
    const scale = new DataView(buffer).getFloat32(at, true);
    const list = Float32Array.from(new Kind(buffer, at + 4, length), (value) => value * scale);
    at = Math.ceil((at + 4 + length * Kind.BYTES_PER_ELEMENT) / 4) * 4;
    return list;
  });
}

type Step = { input: Float32Array; memory: Float32Array; addInput: Float32Array; addMemory: Float32Array };

/**
 * One step of a small neural network (a GRU): what it remembered so far, and one more letter, make
 * a new memory.
 */
function remember(from: Float32Array, before: Float32Array, step: Step): Float32Array {
  const row = (weights: Float32Array, at: number, values: Float32Array) => {
    let sum = 0;
    for (let i = 0; i < size; i++) sum += weights[at * size + i] * values[i];
    return sum;
  };
  const a = new Float32Array(size * 3);
  const b = new Float32Array(size * 3);
  for (let at = 0; at < size * 3; at++) {
    a[at] = row(step.input, at, from) + step.addInput[at];
    b[at] = row(step.memory, at, before) + step.addMemory[at];
  }
  const gate = (value: number) => 1 / (1 + Math.exp(-value));
  return Float32Array.from({ length: size }, (_, at) => {
    const reset = gate(a[at] + b[at]);
    const keep = gate(a[at + size] + b[at + size]);
    const fresh = Math.tanh(a[at + size * 2] + reset * b[at + size * 2]);
    return (1 - keep) * fresh + keep * before[at];
  });
}

/**
 * Reads the numbers of the network, and gives back a function that guesses the sounds of a word:
 * first it reads all letters, then it says one sound after another.
 */
export function letterSounds(bytes: Uint8Array): (word: string) => string[] {
  // How many numbers each table has. They lie one after the other in the file, in this order.
  const gru = [size * 3 * size, size * 3 * size, size * 3, size * 3];
  const [letters, eIn, eMem, eAddIn, eAddMem, answers, dIn, dMem, dAddIn, dAddMem, choose, chooseAdd] =
    unpackNumbers(
      bytes,
      [29 * size, ...gru, phones.length * size, ...gru, phones.length * size, phones.length],
      Int8Array,
    );
  // There are two halves: one reads the letters, and one says the sounds.
  const reading: Step = { input: eIn, memory: eMem, addInput: eAddIn, addMemory: eAddMem };
  const saying: Step = { input: dIn, memory: dMem, addInput: dAddIn, addMemory: dAddMem };
  const pick = (table: Float32Array, at: number) => table.subarray(at * size, (at + 1) * size);

  return (word) => {
    // Reading: every letter changes the memory a little. At the end it holds the whole word.
    let memory: Float32Array = new Float32Array(size);
    // 0 is empty, 1 is unknown, 2 is the end, and a starts at 3.
    for (const letter of [...word.toLowerCase()].map((char) => char.charCodeAt(0) - 94).concat(2)) {
      memory = remember(
        pick(letters, letter >= 3 && letter <= 28 ? letter : letter === 2 ? 2 : 1),
        memory,
        reading,
      );
    }
    // Saying: the memory gives the next sound, and that sound is what the next step starts from.
    const said: string[] = [];
    let last = start;
    while (said.length < longestAnswer) {
      memory = remember(pick(answers, last), memory, saying);
      let best = 0;
      let top = -Infinity;
      // Every sound gets a score, and the highest one is said.
      for (let at = 0; at < phones.length; at++) {
        let score = chooseAdd[at];
        for (let i = 0; i < size; i++) score += choose[at * size + i] * memory[i];
        if (score > top) [best, top] = [at, score];
      }
      if (best === end) break;
      if (best > end) said.push(phones[best]);
      last = best;
      if (best < start) break;
    }
    return said;
  };
}
