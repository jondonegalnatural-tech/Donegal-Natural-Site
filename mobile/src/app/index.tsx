import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Linking from 'expo-linking';
import * as SplashScreen from 'expo-splash-screen';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';

import { INITIAL_PORTAL_URI, PortalWebView } from '@/components/portal-webview';
import { BRAND, LOGIN_URL } from '@/constants/app';
import { StatusScreen } from '@/screens/status-screen';

export default function PortalScreen() {
  const [reloadKey, setReloadKey] = useState(0);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
  }, []);

  const openExternal = useCallback((url: string) => {
    if (url.startsWith('mailto:') || url.startsWith('tel:') || url.startsWith('sms:')) {
      Linking.openURL(url).catch(() => {});
      return;
    }
    WebBrowser.openBrowserAsync(url).catch(() => {
      Linking.openURL(url).catch(() => {});
    });
  }, []);

  if (offline) {
    return (
      <StatusScreen
        title="Can't reach Donegal Natural"
        body="Check the internet connection, then try again. The admin portal needs a network connection."
        primaryLabel="Try again"
        onPrimary={() => {
          setOffline(false);
          setReloadKey((value) => value + 1);
        }}
        secondaryLabel="Open login in Safari"
        onSecondary={() => openExternal(LOGIN_URL)}
      />
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <View style={styles.body}>
        <PortalWebView
          uri={INITIAL_PORTAL_URI}
          reloadKey={reloadKey}
          onBlockedRole={() => router.replace('/coming-soon')}
          onOpenExternal={openExternal}
          onLoadError={() => setOffline(true)}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: BRAND.cream,
  },
  body: {
    flex: 1,
  },
});
