/** The website of a guide, inside the app. It shows as the site made it, and comes back to the same spot. */

import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

import { isOnSameSite, toPlace, type SitePlace } from '@/domain/journal/reading-place';
import { useTheme } from '@/theme';

import { AppText } from '@/components/ui/app-text';
import { NoGuide } from './no-guide';
import type { GuideViewProps } from './guide-view';
import { siteScript } from './site-script';

/** What a page may open. Links into other apps stay shut, because ads use them to leave the guide. */
const canOpen = (url: string) => /^(https?:|about:blank|about:srcdoc)/i.test(url);

export function SiteView({ link, onPlace, onOutside }: GuideViewProps) {
  const { colors } = useTheme();
  const [start, setStart] = useState(() => (link.place?.in === 'site' ? link.place : null));
  const [failed, setFailed] = useState(false);
  const [isLooking, setIsLooking] = useState(false);
  const [turn, setTurn] = useState(0);
  const last = useRef<SitePlace | null>(null);
  if (failed) return <NoGuide words="That page didn’t open." onOutside={onOutside} />;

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
    // The page can say anything, so its address comes from iOS and the rest is checked.
    const place = toPlace(said);
    if (place?.in !== 'site' || !isOnSameSite(link.url, nativeEvent.url)) return;
    last.current = { ...place, url: nativeEvent.url };
    onPlace(last.current);
  }
  return (
    <View style={styles.fill}>
      <WebView
        key={turn}
        source={{ uri: start?.url ?? link.url }}
        style={{ backgroundColor: colors.background }}
        // Anything that isn't in the list would open another app, so everything is, and `canOpen` decides.
        originWhitelist={['*']}
        onShouldStartLoadWithRequest={({ url }) => canOpen(url)}
        injectedJavaScript={siteScript(start)}
        onMessage={hear}
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction
        mediaCapturePermissionGrantType="deny"
        allowsBackForwardNavigationGestures={false}
        nestedScrollEnabled
        onError={() => setFailed(true)}
        // iOS lets go of a page when memory runs low, and the screen would stay white.
        onContentProcessDidTerminate={() => {
          setStart(last.current ?? start);
          setTurn(turn + 1);
        }}
      />
      {isLooking && (
        <View pointerEvents="none" style={[styles.note, { backgroundColor: colors.surface }]}>
          <AppText variant="small" accessibilityLiveRegion="polite">
            Finding your place. A touch stops it.
          </AppText>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  note: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 8, alignItems: 'center' },
});
