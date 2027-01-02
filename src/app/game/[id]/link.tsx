/** The form for a link. */

import { getStringAsync } from 'expo-clipboard';
import { useLocalSearchParams } from 'expo-router';
import { openBrowserAsync } from 'expo-web-browser';
import { useEffect, useRef, useState } from 'react';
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
  isToPage,
  linkKinds,
  parseLink,
  parseUrl,
  pdfKinds,
  webSearch,
  type Link,
  type LinkKind,
} from '@/domain/journal/link';
import { looksLikePdf, titleOfAddress } from '@/domain/files/pdf';
import { pdfIn, youtubeVideoIn } from '@/domain/journal/link-address';
import { fetchPdf, pickPdf } from '@/state/files/guide-files';
import { nothingPicked, otherWay } from '@/state/files/opened-files';
import { useDraft } from '@/state/drafts';
import { useJournal } from '@/state/journal-context';
import { useGame, useLinks, useRevealed } from '@/state/records';

const isPhone = Platform.OS === 'ios';

/** Only half of an address can be there while it is typed. */
function whatIsTyped(typed: string): 'video' | 'pdf' | null {
  try {
    const address = parseUrl(typed);
    return youtubeVideoIn(address) ? 'video' : looksLikePdf(address) ? 'pdf' : null;
  } catch {
    return null;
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

/** Gets the PDF behind a link, and says how much of it is there. Leaving the page stops it. */
function useFetchPdf() {
  const [bytes, setBytes] = useState<number | null>(null);
  const going = useRef<AbortController | null>(null);
  const stop = () => going.current?.abort();
  useEffect(() => stop, []);
  return {
    /** Megabytes, in words. Null while nothing is on its way. */
    size: bytes === null ? null : bytes > 0 ? ` ${(bytes / 1e6).toFixed(1)} MB` : '',
    stop,
    get: async (address: string): Promise<string | null> => {
      going.current = new AbortController();
      setBytes(0);
      try {
        return await fetchPdf(address, going.current.signal, setBytes);
      } finally {
        setBytes(null);
      }
    },
  };
}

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
    start: !link?.start ? '' : isToPage(link) ? String(link.start) : describeStart(link.start),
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
  const pdf = useFetchPdf();
  /** An address that gave no PDF. It can still be added as a website. */
  const [asSite, setAsSite] = useState<string | null>(null);
  const isNewPdf = reads && whatIsTyped(draft.url) === 'pdf';
  function change(part: Partial<Draft>) {
    const next = { ...draft, ...part };
    setDraft(next);
    clearProblem();
    onDraft(next);
  }
  /** A time in a video means nothing in a PDF, and a page nothing in a video. */
  const changeUrl = (url: string, label = draft.label) =>
    change({ url, label, start: Boolean(pdfIn(url)) === Boolean(pdfIn(draft.url)) ? draft.start : '' });
  /** A link to a PDF is fetched first, so it is there without internet and keeps its place. */
  const save = (isSite = false) =>
    run(async () => {
      if (!isNewPdf || isSite) return onSave(draft);
      const address = parseUrl(draft.url);
      setAsSite(address);
      const url = await pdf.get(address);
      if (!url) return setAsSite(null);
      const next = { ...draft, url, label: draft.label.trim() || titleOfAddress(address), start: '' };
      // Kept in the form too. When saving fails, it isn't fetched again.
      change(next);
      await onSave(next);
    });
  return (
    <FormScreen
      title={title}
      onCancel={onCancel}
      save={{ problem, disabled: saving || !draft.url.trim(), onPress: () => void save() }}>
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
                  changeUrl(picked.url, draft.label.trim() || picked.name);
                })
              }
            />
            {hint && <AppText accessibilityLiveRegion="polite">{hint}</AppText>}
            {isPhone && !draft.url && <AppText variant="small">{otherWay('PDF')}</AppText>}
            {!pdfIn(draft.url) && (
              <AppText variant="small">
                Or paste a link below: to a PDF, a website or a YouTube video. It opens in the app, where you
                stopped.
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
          onChangeText={(url) => changeUrl(url)}
        />
        <Button
          label="Paste link"
          kind="quiet"
          disabled={saving}
          onPress={() =>
            run(async () => {
              changeUrl(parseUrl(await getStringAsync()));
            })
          }
        />
        {isNewPdf && pdf.size === null && !problem && (
          <AppText variant="small">
            This looks like a PDF. Save gets a copy, so you can read it without internet.
          </AppText>
        )}
        {pdf.size !== null && (
          <>
            <AppText accessibilityLiveRegion="polite">{`Getting the PDF...${pdf.size}`}</AppText>
            <Button label="Stop" kind="quiet" onPress={pdf.stop} />
          </>
        )}
        <Problem text={problem} />
        {problem && isNewPdf && asSite && (
          <Button
            label="Add it as a website"
            kind="quiet"
            disabled={saving}
            onPress={() => void save(true)}
          />
        )}
        <Button label="Save" disabled={saving || !draft.url.trim()} onPress={() => void save()} />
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
        {(draft.kind === 'video' || (reads && whatIsTyped(draft.url) === 'video')) && (
          <Field
            label="Start at"
            placeholder="12:34"
            keyboardType="numbers-and-punctuation"
            value={draft.start}
            onChangeText={(startAt) => change({ start: startAt })}
          />
        )}
        {pdfIn(draft.url) && (!canBeMain || (link && isToPage(link)) || draft.start) && (
          <Field
            label="Page"
            placeholder="Empty opens it where you stopped"
            keyboardType="number-pad"
            value={draft.start}
            onChangeText={(page) => change({ start: page })}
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
        <SaveBelow problem={problem} disabled={saving || !draft.url.trim()} onPress={() => void save()} />
      </Panel>
      {link && <HideButton kind="link" record={link} />}
      {onDelete && (
        <Button label="Delete link" kind="quiet" disabled={saving} onPress={() => run(onDelete)} />
      )}
    </FormScreen>
  );
}
