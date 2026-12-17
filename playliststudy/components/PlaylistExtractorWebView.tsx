import React, { useMemo } from 'react';
import { StyleSheet } from 'react-native';
import { WebView, WebViewMessageEvent } from 'react-native-webview';

interface PlaylistExtractorWebViewProps {
  playlistId: string;
  height: number;
  onPlaylistLoaded: (videoIds: string[]) => void;
  onError?: (message: string) => void;
}

export function PlaylistExtractorWebView({
  playlistId,
  height,
  onPlaylistLoaded,
  onError,
}: PlaylistExtractorWebViewProps) {
  const html = useMemo(() => {
    const safePlaylistId = playlistId.replace(/[^A-Za-z0-9_-]/g, '');
    return `<!DOCTYPE html>
<html>
  <head>
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0" />
    <style>
      html, body, #player {
        margin: 0;
        padding: 0;
        width: 100%;
        height: 100%;
        background: #000;
        overflow: hidden;
      }
    </style>
  </head>
  <body>
    <div id="player"></div>
    <script src="https://www.youtube.com/iframe_api"></script>
    <script>
      var player;
      var attempts = 0;
      var sent = false;

      function pollPlaylist() {
        if (sent || !player || typeof player.getPlaylist !== 'function') return;
        var ids = player.getPlaylist();
        if (Array.isArray(ids) && ids.length > 0) {
          sent = true;
          window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'playlist', ids: ids }));
          return;
        }
        attempts++;
        if (attempts < 15) {
          setTimeout(pollPlaylist, 500);
        } else {
          window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'error', message: 'Playlist is empty or private.' }));
        }
      }

      function onYouTubeIframeAPIReady() {
        player = new YT.Player('player', {
          width: '100%',
          height: '100%',
          playerVars: {
            listType: 'playlist',
            list: '${safePlaylistId}',
            playsinline: 1
          },
          events: {
            onReady: function() {
              pollPlaylist();
            },
            onError: function(e) {
              window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'error', message: 'YouTube player error: ' + e.data }));
            }
          }
        });
      }
    </script>
  </body>
</html>`;
  }, [playlistId]);

  const handleMessage = (event: WebViewMessageEvent) => {
    try {
      const msg = JSON.parse(event.nativeEvent.data) as {
        type?: string;
        ids?: string[];
        message?: string;
      };
      if (msg.type === 'playlist' && Array.isArray(msg.ids)) {
        onPlaylistLoaded(msg.ids);
      } else if (msg.type === 'error' && msg.message && onError) {
        onError(msg.message);
      }
    } catch {
      // ignore non-JSON WebView messages
    }
  };

  return (
    <WebView
      source={{ html, baseUrl: 'https://www.youtube.com' }}
      style={[styles.webview, { height }]}
      javaScriptEnabled
      domStorageEnabled
      allowsInlineMediaPlayback
      mediaPlaybackRequiresUserAction={false}
      onMessage={handleMessage}
    />
  );
}

const styles = StyleSheet.create({
  webview: {
    width: '100%',
    backgroundColor: '#000000',
  },
});
