import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { Screen } from '@/components/ui/Screen';
import { Text } from '@/components/ui/Text';
import { spacing } from '@/theme/tokens';

export default function ProfileScreen() {
  const router = useRouter();

  return (
    <Screen edges="top">
      <View style={styles.root}>
        <Text variant="title" center>
          Profil
        </Text>
        <Text variant="bodySm" color="text2" center style={styles.note}>
          Seviye, hedef, hatırlatma ve hesap ayarları.
        </Text>
        <Chip label="Adım 16" />

        {__DEV__ ? (
          <View style={styles.dev}>
            <Button
              label="Tasarım sistemi"
              variant="ghost"
              onPress={() => router.push('/dev/tokens')}
            />
          </View>
        ) : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing[3] },
  note: { maxWidth: 300 },
  dev: { marginTop: spacing[6] },
});
