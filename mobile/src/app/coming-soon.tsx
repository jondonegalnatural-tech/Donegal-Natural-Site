import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';

import { LOGIN_URL } from '@/constants/app';
import { StatusScreen } from '@/screens/status-screen';

export default function ComingSoonScreen() {
  return (
    <StatusScreen
      title="This account cannot use the app"
      body="Sign in with a Donegal Natural admin, salesman, or store account. You can also open the wholesale portal in Safari."
      primaryLabel="Back to sign in"
      onPrimary={() => router.replace('/')}
      secondaryLabel="Open the wholesale portal"
      onSecondary={() => {
        WebBrowser.openBrowserAsync(LOGIN_URL).catch(() => {});
      }}
    />
  );
}
