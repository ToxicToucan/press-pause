/** The Windows app checks each download against these lists, so a wrong number would refuse it forever. */

import { pcPacks } from '@/domain/listen/voice-packs';
import hearing from '@/domain/writing/hearing-pack.json';

const voices = Object.values(pcPacks);
const files = [
  ...voices.flatMap((pack) =>
    pack.files.map(({ path, url = pack.url + path, ...file }) => ({ path, url, ...file })),
  ),
  ...hearing.files,
];

it('names every file by its version, size and SHA-256', () => {
  expect(files.length).toBeGreaterThan(10);
  for (const { path, url, bytes, sha256 } of files) {
    // A name such as "main" in place of the version could bring another file one day.
    expect(url).toMatch(/^https:\/\/huggingface\.co\/[\w.-]+\/[\w.-]+\/resolve\/[0-9a-f]{40}\//);
    expect(path).toMatch(/^[\w.-]+(\/[\w.-]+)?$/);
    expect(bytes).toBeGreaterThan(0);
    expect(sha256).toMatch(/^[0-9a-f]{64}$/);
  }
});

it('says how much room a voice takes, and has a file for each speaker', () => {
  for (const pack of voices) {
    expect(pack.files.reduce((sum, { bytes }) => sum + bytes, 0)).toBe(pack.bytes);
    for (const { id } of pack.voices)
      expect(pack.files.map(({ path }) => path)).toContain(`voices/${id}.safetensors`);
  }
});
