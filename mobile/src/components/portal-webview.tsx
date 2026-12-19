import { useRef, type ReactElement } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { WebView, type WebViewMessageEvent, type WebViewNavigation } from 'react-native-webview';
import type { ShouldStartLoadRequest } from 'react-native-webview/lib/WebViewTypes';

import { APP_USER_AGENT_TOKEN, BRAND, LOGIN_URL } from '@/constants/app';
import {
  decideNavigation,
  isAllowedRole,
  PORTAL_BOOTSTRAP_JS,
  PORTAL_SIGNOUT_JS,
} from '@/lib/portal-navigation';

type PortalWebViewProps = {
  uri: string;
  reloadKey: number;
  onBlockedRole: () => void;
  onOpenExternal: (url: string) => void;
  onLoadError: () => void;
};

export function PortalWebView({
  uri,
  reloadKey,
  onBlockedRole,
  onOpenExternal,
  onLoadError,
}: PortalWebViewProps) {
  const webRef = useRef<WebView | null>(null);

  function blockRole(): void {
    webRef.current?.injectJavaScript(PORTAL_SIGNOUT_JS);
    onBlockedRole();
  }

  function allowRequest(url: string): boolean {
    const decision = decideNavigation(url);
    if (decision.action === 'allow') return true;
    if (decision.action === 'external') {
      onOpenExternal(decision.url);
      return false;
    }
    if (decision.action === 'blocked-role') {
      blockRole();
      return false;
    }
    return false;
  }

  return (
    <WebView
      key={reloadKey}
      ref={webRef as never}
      source={{ uri }}
      style={styles.webview}
      originWhitelist={['https://*', 'http://*', 'about:*', 'blob:*', 'data:*']}
      applicationNameForUserAgent={APP_USER_AGENT_TOKEN}
      sharedCookiesEnabled
      thirdPartyCookiesEnabled
      domStorageEnabled
      javaScriptEnabled
      allowsBackForwardNavigationGestures
      allowsInlineMediaPlayback
      setSupportMultipleWindows={false}
      startInLoadingState
      pullToRefreshEnabled
      injectedJavaScript={PORTAL_BOOTSTRAP_JS}
      onShouldStartLoadWithRequest={(request: ShouldStartLoadRequest): boolean => allowRequest(request.url)}
      onNavigationStateChange={(nav: WebViewNavigation): void => {
        if (!nav.url) return;
        const decision = decideNavigation(nav.url);
        if (decision.action === 'blocked-role') blockRole();
      }}
      onMessage={(event: WebViewMessageEvent): void => {
        try {
          const payload = JSON.parse(event.nativeEvent.data) as {
            type?: string;
            role?: string | null;
          };
          if (payload.type === 'session' && payload.role && !isAllowedRole(payload.role)) {
            blockRole();
          }
        } catch {
          // Ignore portal messages that are not session payloads.
        }
      }}
      onError={(): void => onLoadError()}
      renderLoading={(): ReactElement => (
        <View style={styles.loading}>
          <ActivityIndicator color={BRAND.green} size="large" />
        </View>
      )}
      onContentProcessDidTerminate={(): void => {
        webRef.current?.reload();
      }}
    />
  );
}

export const INITIAL_PORTAL_URI = LOGIN_URL;

const styles = StyleSheet.create({
  webview: {
    flex: 1,
    backgroundColor: BRAND.cream,
  },
  loading: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: BRAND.cream,
  },
});
