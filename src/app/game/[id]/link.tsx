/** The form for a link. */

import { getStringAsync } from 'expo-clipboard';
import { useLocalSearchParams } from 'expo-router';
import { openBrowserAsync } from 'expo-web-browser';
import { useState } from 'react';
import { Platform } from 'react-native';

import { leaveToGame } from '@/components/page/leave-page';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { Choices } from '@/components/ui/choices';
import { Field } from '@/components/writing/field';
import { Row } from '@/components/ui/row';
import { FormScreen, Problem, SaveBelow, useSave } from '@/components/page/form-screen';
import { HiddenGate, HideButton } from '@/components/journal/spoilers';
import type { LinkParams } from '@/components/journal/links';
import { Panel } from '@/components/page/panel';
import { Screen } from '@/components/page/screen';
import { useUndo } from '@/components/ui/undo';
import { useCancel } from '@/components/page/use-cancel';
import {
  describeStart,
  isGuide,
  linkKinds,
  parseLink,
  parseUrl,
  pdfKinds,
  webSearch,
  type Link,
  type LinkKind,
} from '@/domain/journal/link';
import { pdfIn, youtubeVideoIn } from '@/domain/journal/link-address';
import { pickPdf } from '@/state/files/guide-files';
import { nothingPicked, otherWay } from '@/state/files/opened-files';
import { useDraft } from '@/state/drafts';
import { useJournal } from '@/state/journal-context';
import { useGame, useLinks, useRevealed } from '@/state/records';

const isPhone = Platform.OS === 'ios';

/** Only half of an address can be there while it is typed. */
function isYoutube(typed: string): boolean {
  try {
    return youtubeVideoIn(parseUrl(typed)) !== null;
  } catch {
    return false;
  }
}

type Draft = {
  kind: LinkKind;
  url: string;
  label: string;
  language: string;
  start: string;
  isMain: boolean;
};

/**
 * The form for a link: a wiki, a guide, a video or a PDF. It can belong to the game or to one thing in it.
 */
export default function LinkScreen() {
  const { id, link: linkId, person, place, entry, kind } = useLocalSearchParams<LinkParams>();
  const journal = useJournal();
  const game = useGame(id);
  const links = useLinks(id);
  const saved = links?.find((item) => item.id === linkId);
  const revealed = useRevealed('link', saved);
  const { record: link } = revealed;
  const offerUndo = useUndo();
  const draft = useDraft<Draft>(
    ['link', id, linkId, person, place, entry, kind && `new-${kind}`].filter(Boolean).join('/'),
  );
  const close = () => leaveToGame(id);
  const cancel = useCancel(draft, close);
  if (!game || !links || draft.saved === undefined) return <Screen />;

  if (saved && saved.hidden.length > 0 && !revealed.isOpen) {
    return <HiddenGate title={game.title} kind="link" record={saved} revealed={revealed} onCancel={close} />;
  }
  if (saved && !link) return <Screen />;
  const isAbout = Boolean(person || place || entry);
  // The first wiki of a game becomes its main one, which the Wiki button opens.
  const start: Draft = {
    kind: link?.kind ?? kind ?? 'wiki',
    url: link?.url ?? '',
    label: link?.label ?? '',
    language: link?.language ?? '',
    start: link?.start ? describeStart(link.start) : '',
    isMain: link ? link.isMain : !isAbout && !kind && !links.some(({ isMain }) => isMain),
  };
  return (
    <LinkForm
      key={linkId}
      title={game.title}
      link={link}
      start={draft.saved ?? start}
      search={isAbout || link || kind ? null : `${game.title} wiki`}
      canBeMain={!isAbout && !link?.personId && !link?.placeId && !link?.entryId}
      onDraft={draft.keep}
      onCancel={cancel}
      onSave={async (written) => {
        const details = parseLink(written);
        const isMain = written.isMain && details.kind === 'wiki';
        if (link) await journal.links.edit(id, link.id, details, isMain);
        else {
          const owner = { personId: person ?? null, placeId: place ?? null, entryId: entry ?? null };
          await journal.links.add(id, details, owner, isMain);
        }
        await draft.clear();
        close();
      }}
      onDelete={
        link
          ? async () => {
              await journal.links.remove(link.id);
              await draft.clear();
              offerUndo('Deleted the link', () => journal.links.restore(link.id));
              close();
            }
          : undefined
      }
    />
  );
}

type Props = {
  title: string;
  /** Left out when adding a new one. */
  link?: Link | null;
  start: Draft;
  /** What to search the web for, when there is no page yet. */
  search: string | null;
  canBeMain: boolean;
  onDraft: (draft: Draft) => void;
  onCancel: () => void;
  onSave: (draft: Draft) => Promise<void>;
  onDelete?: () => Promise<void>;
};

/** The form itself. Which boxes it has depends on what kind of link it is. */
function LinkForm({ title, link, start, search, canBeMain, onDraft, onCancel, onSave, onDelete }: Props) {
  const [draft, setDraft] = useState(start);
  const { saving, problem, run, clearProblem } = useSave();
  const [hint, setHint] = useState<string | null>(null);
  /** Something to read in the app, which can also be a PDF. */
  const reads = isGuide(draft);
  function change(part: Partial<Draft>) {
    const next = { ...draft, ...part };
    setDraft(next);
    clearProblem();
    onDraft(next);
  }
  return (
    <FormScreen
      title={title}
      onCancel={onCancel}
      save={{ problem, disabled: saving || !draft.url.trim(), onPress: () => run(() => onSave(draft)) }}>
      <Panel
        main
        label={
          reads
            ? onDelete
              ? linkKinds[draft.kind]
              : `New ${linkKinds[draft.kind].toLowerCase()}`
            : onDelete
              ? 'Link'
              : canBeMain && draft.isMain
                ? 'Find wiki'
                : 'New link'
        }>
        {search && (
          <>
            <Button
              label="Search the web"
              onPress={() => run(async () => void (await openBrowserAsync(webSearch(search))))}
            />
            <AppText variant="small">
              Open the wiki you like, tap Share, then Copy. Come back and paste the link here.
            </AppText>
          </>
        )}
        {reads && (
          <>
            {pdfIn(draft.url) && <Row label="PDF" value="Picked" />}
            <Button
              label={pdfIn(draft.url) ? 'Pick another PDF' : 'Pick a PDF'}
              kind={pdfIn(draft.url) ? 'quiet' : 'primary'}
              disabled={saving}
              onPress={() =>
                run(async () => {
                  const picked = await pickPdf();
                  if (!picked) return setHint(nothingPicked);
                  setHint(null);
                  change({ url: picked.url, label: draft.label.trim() || picked.name });
                })
              }
            />
            {hint && <AppText accessibilityLiveRegion="polite">{hint}</AppText>}
            {isPhone && !draft.url && <AppText variant="small">{otherWay('PDF')}</AppText>}
            {!pdfIn(draft.url) && (
              <AppText variant="small">
                Or add a website or a YouTube video. It opens in the app, where you stopped.
              </AppText>
            )}
          </>
        )}
        <Field
          label="Link"
          placeholder="https://"
          keyboardType="url"
          textContentType="URL"
          autoCapitalize="none"
          // A PDF has no address to show, and a link typed here takes its place.
          value={pdfIn(draft.url) ? '' : draft.url}
          onChangeText={(url) => change({ url })}
        />
        <Button
          label="Paste link"
          kind="quiet"
          disabled={saving}
          onPress={() =>
            run(async () => {
              change({ url: parseUrl(await getStringAsync()) });
            })
          }
        />
        <Problem text={problem} />
        <Button
          label="Save"
          disabled={saving || !draft.url.trim()}
          onPress={() => run(() => onSave(draft))}
        />
      </Panel>
      <Panel label="Details">
        <Choices
          label="What it is"
          options={pdfIn(draft.url) ? (pdfKinds as typeof linkKinds) : linkKinds}
          value={draft.kind}
          onChange={(kind) => change({ kind: kind ?? (pdfIn(draft.url) ? draft.kind : 'wiki') })}
        />
        <Field
          label={pdfIn(draft.url) ? 'Name' : "Name, if the site's own name isn't enough"}
          autoCapitalize="sentences"
          value={draft.label}
          onChangeText={(label) => change({ label })}
        />
        <Field
          label="Language"
          placeholder="English, Japanese"
          autoCapitalize="words"
          value={draft.language}
          onChangeText={(language) => change({ language })}
        />
        {(draft.kind === 'video' || (reads && isYoutube(draft.url))) && (
          <Field
            label="Start at"
            placeholder="12:34"
            keyboardType="numbers-and-punctuation"
            value={draft.start}
            onChangeText={(startAt) => change({ start: startAt })}
          />
        )}
        {draft.kind === 'wiki' && canBeMain && (
          <>
            <Chip
              role="checkbox"
              label="Main wiki"
              selected={draft.isMain}
              onPress={() => change({ isMain: !draft.isMain })}
            />
            <AppText variant="small">Characters and places get looked up in the main wiki.</AppText>
          </>
        )}
        <SaveBelow
          problem={problem}
          disabled={saving || !draft.url.trim()}
          onPress={() => run(() => onSave(draft))}
        />
      </Panel>
      {link && <HideButton kind="link" record={link} />}
      {onDelete && (
        <Button label="Delete link" kind="quiet" disabled={saving} onPress={() => run(onDelete)} />
      )}
    </FormScreen>
  );
}
