import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';

import { LOGIN_URL } from '@/constants/app';
import { StatusScreen } from '@/screens/status-screen';

export default function ComingSoonScreen() {
  return (
    <StatusScreen
      title="Staff access for now"
      body="This iPhone app is open to Donegal Natural admin accounts. Store and salesman access is coming next. Those accounts can still use the wholesale portal in Safari."
      primaryLabel="Back to sign in"
      onPrimary={() => router.replace('/')}
      secondaryLabel="Open the wholesale portal"
      onSecondary={() => {
        WebBrowser.openBrowserAsync(LOGIN_URL).catch(() => {});
      }}
    />
  );
}
