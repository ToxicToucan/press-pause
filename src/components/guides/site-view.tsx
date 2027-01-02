/** The website of a guide, inside the app. It shows as the site made it, and comes back to the same spot. */

import { useImperativeHandle, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

import { addressOfSender, isOnSameSite, toPlace, type SitePlace } from '@/domain/journal/reading-place';
import { ValidationError } from '@/domain/basics/errors';
import { toPageLines, type PageLine } from '@/domain/journal/guide-parts';
import { looksLikePdf } from '@/domain/files/pdf';
import { useTheme } from '@/theme';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { NoGuide } from './no-guide';
import type { GuideViewProps } from './guide-view';
import { loadForMs, readScript, type PageWish } from './read-script';
import { siteScript, sizeScript, turnScript, wordSizes } from './site-script';
import { TurnKeys } from './turn-keys';

/** Which of `wordSizes` the player picked last, until the app closes. */
let lastSize = 0;

/** What a page may open. Links into other apps stay shut, because ads use them to leave the guide. */
const canOpen = (url: string) => /^(https?:|about:blank|about:srcdoc)/i.test(url);

/** The page that is open, once all of it has loaded. */
export type OpenSite = { address: string; title: string; lines: PageLine[] };
/** What the page around the website can ask it for. */
export type SiteTools = { ready: (wants: PageWish) => Promise<OpenSite> };
type Asked = { wants: PageWish; give: (site: OpenSite) => void; stop: () => void };

/** Whether the app can look into the website. */
export const canReadSites = true;

const noAnswer = 'The website didn’t answer. Wait until it has loaded, and try again.';

/**
 * A website inside the app. A small script in the page tells where the player is in it. That is all the app
 * hears, unless the player asks to save or read the page.
 */
export function SiteView({ link, onPlace, onOutside, onPdf, tools, keys }: GuideViewProps) {
  const { colors } = useTheme();
  const [start, setStart] = useState(() => (link.place?.in === 'site' ? link.place : null));
  const [failed, setFailed] = useState(false);
  const [isLooking, setIsLooking] = useState(false);
  const [turn, setTurn] = useState(0);
  const [size, setSize] = useState(keys ? lastSize : 0);
  /** How far down the page, for between the arrows. */
  const [share, setShare] = useState(start?.share ?? 0);
  const last = useRef<SitePlace | null>(null);
  const page = useRef<WebView<object>>(null);
  const asked = useRef<Asked | null>(null);
  const [wants, setWants] = useState<PageWish | null>(null);
  useImperativeHandle(tools, () => ({
    // Asks the page for its words. The answer comes later as a message, so a promise waits for it, for as
    // long as `setTimeout` allows.
    ready: async (wish) => {
      if (asked.current || !page.current) throw new ValidationError(noAnswer);
      setWants(wish);
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        return await new Promise<OpenSite>((give, refuse) => {
          const stop = () => refuse(new ValidationError(noAnswer));
          asked.current = { wants: wish, give, stop };
          timer = setTimeout(stop, loadForMs + 8000);
          page.current?.injectJavaScript(readScript(wish));
        });
      } finally {
        clearTimeout(timer);
        asked.current = null;
        setWants(null);
      }
    },
  }));
  if (failed) return <NoGuide words="That page didn’t open." onOutside={onOutside} />;

  // Everything the page says comes in here. A website is a stranger, so nothing it says is trusted before
  // it is checked.
  function hear({ nativeEvent }: WebViewMessageEvent) {
    let said: unknown;
    try {
      said = JSON.parse(nativeEvent.data);
    } catch {
      return;
    }
    if (said && typeof said === 'object' && ('looks' in said || 'found' in said)) {
      return setIsLooking('looks' in said);
    }
    const address = addressOfSender(nativeEvent.url, (said as { url?: unknown } | null)?.url);
    // While it goes down the page by itself, that isn't where the player reads.
    if (asked.current) {
      const { ready, title, lines } = (said ?? {}) as { ready?: unknown; title?: unknown; lines?: unknown };
      if (ready !== asked.current.wants) return;
      return asked.current.give({
        address,
        title: typeof title === 'string' ? title.slice(0, 200) : '',
        lines: toPageLines(lines) ?? [],
      });
    }
    // The page can say anything, so the site it is on comes from the phone and the rest is checked.
    const place = toPlace(said);
    if (place?.in !== 'site' || !isOnSameSite(link.url, address)) return;
    last.current = { ...place, url: address };
    // A page that sent the player on never said that it was done looking.
    setIsLooking(false);
    setShare(place.share);
    onPlace(last.current);
  }
  // A new `turn` makes a new page, which starts where the player was.
  const openAgain = () => {
    asked.current?.stop();
    setStart(last.current ?? start);
    setTurn(turn + 1);
  };
  const resize = (by: number) => {
    lastSize = Math.min(wordSizes.length - 1, Math.max(0, size + by));
    setSize(lastSize);
    page.current?.injectJavaScript(sizeScript(wordSizes[lastSize]));
  };
  return (
    <View style={styles.fill}>
      <WebView
        key={turn}
        ref={page}
        source={{ uri: start?.url ?? link.url }}
        style={styles.paper}
        // Anything that isn't in the list would open another app, so everything is, and `canOpen` decides.
        originWhitelist={['*']}
        onShouldStartLoadWithRequest={({ url, isTopFrame }) => {
          // Android doesn't say which part of the page it is for, and asks for the page itself only.
          if (isTopFrame !== false && /^https?:/i.test(url)) onPdf?.(looksLikePdf(url) ? url : null);
          return canOpen(url);
        }}
        injectedJavaScript={siteScript(start) + (size > 0 ? sizeScript(wordSizes[size]) : '')}
        // Android has its own way. An iPhone doesn't know this, and does it in the page.
        textZoom={wordSizes[size]}
        onMessage={hear}
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction
        mediaCapturePermissionGrantType="deny"
        allowsBackForwardNavigationGestures={false}
        nestedScrollEnabled
        onError={() => setFailed(true)}
        // The phone lets go of a page when memory runs low, and the screen would stay white.
        onContentProcessDidTerminate={openAgain}
        onRenderProcessGone={openAgain}
      />
      {(isLooking || wants) && (
        <View pointerEvents="none" style={[styles.note, { backgroundColor: colors.surface }]}>
          <AppText variant="small" accessibilityLiveRegion="polite">
            {wants
              ? `Loading the whole page to ${wants === 'file' ? 'save' : 'read'} it...`
              : 'Finding your place. A touch stops it.'}
          </AppText>
        </View>
      )}
      {keys && (
        <View style={styles.keys}>
          <TurnKeys
            alone={keys === 'arrows'}
            onTurn={(isDown) => page.current?.injectJavaScript(turnScript(isDown))}>
            <Button
              label="-"
              kind="quiet"
              accessibilityLabel="Smaller words"
              disabled={size === 0}
              onPress={() => resize(-1)}
            />
            <AppText
              variant="small"
              tone="onBackground"
              accessibilityLabel={`${asPercent(share)} down the page`}>
              {asPercent(share)}
            </AppText>
            <Button
              label="+"
              kind="quiet"
              accessibilityLabel="Larger words"
              disabled={size === wordSizes.length - 1}
              onPress={() => resize(1)}
            />
          </TurnKeys>
        </View>
      )}
    </View>
  );
}

const asPercent = (share: number) => `${Math.round(share * 100)}%`;

const styles = StyleSheet.create({
  fill: { flex: 1 },
  /** A site that names no color of its own counts on white, and its black words would be lost on a dark theme. */
  paper: { backgroundColor: '#ffffff' },
  keys: { padding: 8 },
  note: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 8, alignItems: 'center' },
});
