import { dropShared, lookForShared, putBack, takeShareLink, useSharedIn } from '@/state/files/share-box';
import { act, renderHook } from '@testing-library/react-native';

/** The files of the phone, by their address. */
const mockFiles = new Set<string>();
jest.mock('expo-file-system', () => {
  class Item {
    uri: string;
    constructor(...parts: (string | Item)[]) {
      this.uri = parts.map((part) => (typeof part === 'string' ? part : part.uri)).join('/');
    }
    get name() {
      return this.uri.split('/').at(-1)!;
    }
  }
  class File extends Item {
    modificationTime = 1;
    get exists() {
      return mockFiles.has(this.uri);
    }
    delete() {
      mockFiles.delete(this.uri);
    }
    async copy(to: File) {
      mockFiles.add(to.uri);
    }
    async move(to: File) {
      await this.copy(to);
      this.delete();
    }
    rename(name: string) {
      const next = this.uri.replace(/[^/]+$/, name);
      // As iOS does.
      if (mockFiles.has(next)) throw new Error('There is a file with that name already');
      this.delete();
      mockFiles.add(next);
    }
  }
  class Directory extends Item {
    create() {}
    get exists() {
      return this.list().length > 0;
    }
    list() {
      return [...mockFiles].filter((uri) => uri.startsWith(`${this.uri}/`)).map((uri) => new File(uri));
    }
  }
  return { File, Directory, Paths: { cache: 'file:///cache', document: 'file:///Documents' } };
});

it('shows a PDF again that is sent again after it was put away', async () => {
  const { result } = await renderHook(useSharedIn);
  const names = () => result.current?.map((shared) => shared.kind === 'pdf' && shared.name);
  const send = async () => {
    const copy = 'file:///Documents/Inbox/Tidewatch_manual.pdf';
    mockFiles.add(copy);
    takeShareLink(copy);
    await act(lookForShared);
  };
  await send();
  expect(names()).toEqual(['Tidewatch manual']);
  const [first] = result.current!;
  await act(async () => dropShared(first.id));
  expect(names()).toEqual([]);

  await send();
  expect(names()).toEqual(['Tidewatch manual 2']);
  const [second] = result.current!;
  await act(async () => dropShared(second.id));
  expect(names()).toEqual([]);
  // Undo still brings back each of them.
  await act(() => putBack(first.id));
  expect(names()).toEqual(['Tidewatch manual']);
});
