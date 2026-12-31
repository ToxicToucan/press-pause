/** The one menu for sharing words: copied, or as PDF, Text or Markdown. */

import { setStringAsync } from 'expo-clipboard';

import { documentKinds, toTextFile, type DocumentKind, type SharedDocument } from '@/domain/writing/document';
import { shareDocument } from '@/state/files/share-document';

import { AppText } from '@/components/ui/app-text';
import { Menu } from '@/components/ui/menu';
import { useUndo } from '@/components/ui/undo';

type Props = {
  /** Asked for once a kind of file is picked. Null when it is hidden, and then there is nothing to pick. */
  document: SharedDocument | null | (() => Promise<SharedDocument>);
  /** What isn't in the file. */
  note?: string;
  onClose: () => void;
};

/** For something with a part that is hidden. */
export const withoutHidden = 'What you hid stays out of the file.';

const kinds = Object.keys(documentKinds) as DocumentKind[];

/** The one way out of the app for words: copied for a chat, or as a PDF, as text or as Markdown. */
export function ShareAs({ document, note, onClose }: Props) {
  const offer = useUndo();
  // The file is only made once a kind is picked. For a long script that takes a moment.
  const share = async (kind: DocumentKind): Promise<void> => {
    if (!document) return;
    try {
      await shareDocument(typeof document === 'function' ? await document() : document, kind);
    } catch {
      offer("The file wasn't made", () => share(kind), 'Try again');
    }
  };
  const copy = async (): Promise<void> => {
    if (!document) return;
    try {
      const whole = typeof document === 'function' ? await document() : document;
      if (!(await setStringAsync(toTextFile(whole).trim()))) throw new Error('not copied');
      offer('Copied. You can paste it in any app', async () => undefined, 'OK');
    } catch {
      offer("It wasn't copied", copy, 'Try again');
    }
  };
  return (
    <Menu
      title="Share as"
      items={
        document
          ? [
              { label: 'Copy the words', onPress: () => void copy() },
              ...kinds.map((kind) => ({
                label: documentKinds[kind],
                onPress: () => void share(kind),
              })),
            ]
          : []
      }
      onClose={onClose}>
      {!document && (
        <AppText>This is hidden, so it stays in the app. To share it, stop hiding it first.</AppText>
      )}
      {document && 'drawings' in document && document.drawings && (
        <AppText variant="small">Drawings only come along in a PDF.</AppText>
      )}
      {document && note && <AppText variant="small">{note}</AppText>}
    </Menu>
  );
}
