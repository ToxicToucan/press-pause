/** A YouTube guide, in YouTube's own player inside the app. It goes on where the player stopped. */

import { useState } from 'react';
import { WebView } from 'react-native-webview';

import { appInfo } from '@/config/app-info';
import { youtubeVideoIn } from '@/domain/journal/link-address';
import { toPlace } from '@/domain/journal/reading-place';

import { NoGuide } from './no-guide';
import type { GuideViewProps } from './guide-view';
import { cantPlay, startAt, videoPage } from './video-page';

/** YouTube only plays for a page that says whose it is, and asks apps to use their own ID for that. */
const origin = `https://${appInfo.appId.toLowerCase()}`;

/**
 * A YouTube video, in YouTube's own player. It tells how far the player got, so it goes on from there next
 * time.
 */
export function VideoView({ link, onPlace, onOutside }: GuideViewProps) {
  const [start] = useState(() =>
    link.place?.in === 'video' ? startAt(link.place.seconds, link.place.of) : (link.start ?? 0),
  );
  const [failed, setFailed] = useState<'here' | 'net' | null>(null);
  const video = youtubeVideoIn(link.url);
  if (!video || failed) {
    return (
      <NoGuide
        words={
          failed === 'net'
            ? 'The video didn’t load. Check your connection.'
            : 'This video only plays on YouTube itself.'
        }
        label="Open in YouTube"
        onOutside={onOutside}
      />
    );
  }
  return (
    <WebView
      source={{ html: videoPage(video, start, origin), baseUrl: origin }}
      style={{ backgroundColor: '#000000' }}
      originWhitelist={['*']}
      // The player itself is a frame. Anything that would take its place is a link out of it.
      onShouldStartLoadWithRequest={({ url, isTopFrame }) =>
        isTopFrame === false || url === 'about:blank' || url.replace(/\/$/, '') === origin
      }
      onMessage={({ nativeEvent }) => {
        try {
          const said = JSON.parse(nativeEvent.data) as { error?: number; isOffline?: boolean };
          if (said.isOffline) return setFailed('net');
          if (said.error !== undefined && cantPlay.includes(said.error)) return setFailed('here');
          const place = toPlace(said);
          if (place?.in === 'video') onPlace(place);
        } catch {
          // Not from our page.
        }
      }}
      allowsInlineMediaPlayback
      allowsFullscreenVideo
      mediaPlaybackRequiresUserAction={false}
      scrollEnabled={false}
      onError={() => setFailed('net')}
    />
  );
}
