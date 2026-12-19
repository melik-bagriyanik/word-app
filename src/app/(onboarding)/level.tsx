import { router } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Check } from '@/components/ui/Icon';
import { Pressable } from '@/components/ui/Pressable';
import { Screen } from '@/components/ui/Screen';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Text } from '@/components/ui/Text';
import { LEVEL_INFO } from '@/lib/placement';
import { LEARNER_LEVELS, useSettingsStore } from '@/store/useSettingsStore';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

/**
 * Level (plan §6, screen 2): each level shown with a real word from it, so
 * the choice is concrete. "Emin değilim" leads to the 10-word placement.
 */
export default function LevelScreen() {
  const { c } = useTheme();
  const level = useSettingsStore((s) => s.level);
  const update = useSettingsStore((s) => s.update);

  return (
    <Screen>
      <ScreenHeader />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.intro}>
          <Text variant="title">İngilizcen ne düzeyde?</Text>
          <Text variant="body" color="text2">
            Yeni kelimeler bu seviyeden gelir. İstediğin zaman Ayarlar’dan değiştirebilirsin.
          </Text>
        </View>

        {LEARNER_LEVELS.map((key) => {
          const info = LEVEL_INFO[key];
          const selected = key === level;
          return (
            <Pressable
              key={key}
              onPress={() => update({ level: key })}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              accessibilityLabel={`${key}, ${info.name}. ${info.description} Örnek kelime: ${info.sample.word}, ${info.sample.meaning}`}
              style={[
                styles.option,
                { backgroundColor: c.surface, borderColor: selected ? c.accent : c.line },
                selected && styles.optionSelected,
              ]}>
              <View style={[styles.badge, { backgroundColor: selected ? c.accent : c.surface2 }]}>
                <Text variant="numberSm" color={selected ? 'accentInk' : 'text'}>
                  {key}
                </Text>
              </View>
              <View style={styles.optionText}>
                <Text variant="heading">{info.name}</Text>
                <Text variant="bodySm" color="text2">
                  {info.description}
                </Text>
                <Text variant="bodySm" color="text3">
                  <Text variant="bodySm" color="text">
                    {info.sample.word}
                  </Text>
                  {` — ${info.sample.meaning}`}
                </Text>
              </View>
              {selected ? <Check color={c.accent} size={20} strokeWidth={2.5} /> : null}
            </Pressable>
          );
        })}
      </ScrollView>
      <View style={styles.footer}>
        <Button label="Devam" size="lg" fullWidth onPress={() => router.push('/(onboarding)/goals')} />
        <Button
          label="Emin değilim, kısa bir test yapalım"
          variant="ghost"
          fullWidth
          onPress={() => router.push('/(onboarding)/placement')}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing[3], paddingBottom: spacing[5] },
  intro: { gap: spacing[2], marginBottom: spacing[3] },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[4],
    padding: spacing[4],
    borderRadius: radius.control,
    borderWidth: 1,
  },
  optionSelected: { borderWidth: 2 },
  badge: { width: 48, height: 48, borderRadius: radius.thumb, alignItems: 'center', justifyContent: 'center' },
  optionText: { flex: 1, gap: spacing[1] },
  footer: { gap: spacing[2], paddingTop: spacing[3], paddingBottom: spacing[3] },
});
