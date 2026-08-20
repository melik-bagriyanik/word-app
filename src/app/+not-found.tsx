import { Link } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { Screen } from '@/components/ui/Screen';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

export default function NotFoundScreen() {
  const { c } = useTheme();

  return (
    <Screen>
      <View style={styles.root}>
        <Text style={[styles.title, { color: c.text }]}>Bu sayfa yok</Text>
        <Text style={[styles.note, { color: c.text2 }]}>
          Aradığın ekran taşınmış ya da hiç var olmamış olabilir.
        </Text>
        <Link href="/(tabs)" style={[styles.link, { color: c.accent }]}>
          Ana sayfaya dön
        </Link>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing[3] },
  title: { fontSize: 24, fontWeight: '600', letterSpacing: -0.3 },
  note: { fontSize: 15, lineHeight: 22, textAlign: 'center', maxWidth: 280 },
  link: { marginTop: spacing[2], fontSize: 15, fontWeight: '500' },
});
