import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { PreviewCard } from '@/components/onboarding/PreviewCard';
import { Button } from '@/components/ui/Button';
import { Screen } from '@/components/ui/Screen';
import { Text } from '@/components/ui/Text';
import { getWordById } from '@/data/words';
import { radius, screenPadding, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

/**
 * Three panels made of real cards (plan §6, screen 1): the product shown,
 * not described. Swiping through them is optional; "Başla" is always there.
 */
const PANELS = [
  {
    key: 'swipe',
    wordId: 'achieve',
    stamp: 'know' as const,
    title: 'Kaydır, öğren',
    body: 'Her kart bir kelime: Türkçe anlamı, telaffuzu ve gerçek bir örnek cümleyle. Biliyorsan sağa, bilmiyorsan sola kaydır.',
  },
  {
    key: 'repeat',
    wordId: 'habit',
    stamp: 'unknown' as const,
    title: 'Unutacağın anda geri gelir',
    body: 'Bilmediğin kelime 10 gün boyunca aralıklarla, bildiğin kelime günler sonra yeniden karşına çıkar. Günde birkaç dakika yeter.',
  },
  {
    key: 'story',
    wordId: 'journey',
    stamp: undefined,
    title: 'Zorlandıkların hikâyeye dönüşür',
    body: 'Takıldığın kelimelerle sana özel kısa bir İngilizce hikâye yazılır. Okurken kelimeye dokun, anlamı hemen açılsın.',
  },
];

export default function WelcomeScreen() {
  const { c } = useTheme();
  const { width } = useWindowDimensions();
  const [page, setPage] = useState(0);

  return (
    <Screen bleed>
      <View style={styles.brand}>
        <Text variant="title">Lexio</Text>
      </View>
      <ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}
        style={styles.pager}>
        {PANELS.map((panel) => {
          const word = getWordById(panel.wordId);
          return (
            <View key={panel.key} style={[styles.panel, { width }]}>
              <View style={styles.cardArea}>{word ? <PreviewCard word={word} stamp={panel.stamp} /> : null}</View>
              <View style={styles.copy}>
                <Text variant="title" center>
                  {panel.title}
                </Text>
                <Text variant="body" color="text2" center>
                  {panel.body}
                </Text>
              </View>
            </View>
          );
        })}
      </ScrollView>
      <View style={styles.footer}>
        <View style={styles.dots} accessibilityLabel={`Tanıtım, ${PANELS.length} sayfanın ${page + 1}. sayfası`}>
          {PANELS.map((panel, i) => (
            <View
              key={panel.key}
              style={[styles.dot, { backgroundColor: i === page ? c.accent : c.line, width: i === page ? 20 : 8 }]}
            />
          ))}
        </View>
        <Button label="Başla" size="lg" fullWidth onPress={() => router.push('/(onboarding)/level')} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  brand: { paddingHorizontal: screenPadding, paddingTop: spacing[3] },
  pager: { flex: 1 },
  panel: { paddingHorizontal: screenPadding, justifyContent: 'center', gap: spacing[6] },
  cardArea: { alignItems: 'center' },
  copy: { gap: spacing[3], paddingHorizontal: spacing[3] },
  footer: { paddingHorizontal: screenPadding, paddingBottom: spacing[4], gap: spacing[5] },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: spacing[2] },
  dot: { height: 8, borderRadius: radius.pill },
});
