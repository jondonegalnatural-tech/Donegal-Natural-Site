import { Stack } from 'expo-router/stack';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';

import { BRAND } from '@/constants/app';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  return (
    <>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: BRAND.cream },
        }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="coming-soon" />
      </Stack>
    </>
  );
}
