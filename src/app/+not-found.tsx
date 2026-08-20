import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Screen } from '@/components/ui/Screen';
import { Text } from '@/components/ui/Text';
import { spacing } from '@/theme/tokens';

export default function NotFoundScreen() {
  const router = useRouter();

  return (
    <Screen>
      <View style={styles.root}>
        <Text variant="title" center>
          Bu sayfa yok
        </Text>
        <Text variant="bodySm" color="text2" center style={styles.note}>
          Aradığın ekran taşınmış ya da hiç var olmamış olabilir.
        </Text>
        <Button label="Ana sayfaya dön" variant="secondary" onPress={() => router.replace('/(tabs)')} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing[3] },
  note: { maxWidth: 280 },
});
