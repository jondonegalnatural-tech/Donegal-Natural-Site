import { Host, Button, Column, Text } from '@expo/ui';
import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BRAND } from '@/constants/app';

type StatusScreenProps = {
  title: string;
  body: string;
  primaryLabel: string;
  onPrimary: () => void;
  secondaryLabel?: string;
  onSecondary?: () => void;
};

export function StatusScreen({
  title,
  body,
  primaryLabel,
  onPrimary,
  secondaryLabel,
  onSecondary,
}: StatusScreenProps) {
  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.content}>
        <Image
          source={require('@/assets/images/splash-icon.png')}
          style={styles.logo}
          contentFit="contain"
        />
        <Host matchContents>
          <Column spacing={12}>
            <Text>{title}</Text>
            <Text>{body}</Text>
            <Button
              variant="filled"
              label={primaryLabel}
              onPress={onPrimary}
              style={{ backgroundColor: BRAND.green, borderRadius: 12 }}
            />
            {secondaryLabel && onSecondary ? (
              <Button
                variant="outlined"
                label={secondaryLabel}
                onPress={onSecondary}
                style={{ borderColor: BRAND.brown, borderRadius: 12 }}
              />
            ) : null}
          </Column>
        </Host>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: BRAND.cream,
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
    gap: 20,
  },
  logo: {
    width: '100%',
    height: 140,
  },
});
