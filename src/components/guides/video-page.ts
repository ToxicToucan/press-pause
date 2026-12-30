/** The small page that YouTube's own player sits on. YouTube shows it as it wants, with its ads. */

/** YouTube's numbers for a video that its owner only lets play on YouTube, or that is gone. */
export const cantPlay = [2, 5, 100, 101, 150, 153];

/** So close to the end, it starts again from the beginning. */
const nearEnd = 5;

export const startAt = (seconds: number, of: number): number =>
  of > 0 && seconds > of - nearEnd ? 0 : seconds;

/** `video` is an id that was checked, so nothing else gets into the page. `tell` says how words get out. */
export const videoPage = (video: string, start: number, origin: string): string => `<!DOCTYPE html>
<html><head><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="strict-origin-when-cross-origin">
<style>html,body{margin:0;height:100%;background:#000;overflow:hidden}iframe,#player{position:absolute;inset:0;width:100%;height:100%;border:0}</style>
</head><body><div id="player"></div>
<script>
var tell = function (what) { window.ReactNativeWebView.postMessage(JSON.stringify(what)); };
var say = function () {
  var at = Math.floor(player.getCurrentTime() || 0), of = Math.floor(player.getDuration() || 0);
  if (at > 0) tell({ in: 'video', seconds: Math.min(at, of || at), of: of });
};
var player, every;
function onYouTubeIframeAPIReady() {
  player = new YT.Player('player', {
    videoId: '${video}',
    playerVars: { playsinline: 1, rel: 0, start: ${Math.floor(start)}, origin: '${origin}' },
    events: {
      onStateChange: function (event) {
        clearInterval(every);
        if (event.data === 1) every = setInterval(say, 3000);
        if (event.data === 0 || event.data === 2) say();
      },
      onError: function (event) { tell({ error: event.data }); },
    },
  });
}
</script>
<script src="https://www.youtube.com/iframe_api" onerror="tell({ isOffline: true })"></script>
</body></html>`;
