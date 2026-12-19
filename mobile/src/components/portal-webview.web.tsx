import { StyleSheet, Text, View } from 'react-native';

import { BRAND, LOGIN_URL } from '@/constants/app';

type PortalWebViewProps = {
  uri: string;
  reloadKey: number;
  onBlockedRole: () => void;
  onOpenExternal: (url: string) => void;
  onLoadError: () => void;
};

export function PortalWebView({ onOpenExternal }: PortalWebViewProps) {
  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>Donegal Natural for iPhone</Text>
      <Text style={styles.body}>
        The admin portal runs inside the iPhone app. This browser preview cannot embed the live
        portal, because the website blocks framing.
      </Text>
      <Text style={styles.link} onPress={() => onOpenExternal(LOGIN_URL)}>
        Open the wholesale login
      </Text>
    </View>
  );
}

export const INITIAL_PORTAL_URI = LOGIN_URL;

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    justifyContent: 'center',
    padding: 24,
    backgroundColor: BRAND.cream,
    gap: 12,
  },
  title: {
    color: BRAND.green,
    fontSize: 24,
    fontWeight: '700',
  },
  body: {
    color: BRAND.brown,
    fontSize: 16,
    lineHeight: 22,
  },
  link: {
    color: BRAND.green,
    fontSize: 16,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
});
