import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { Row, Section } from '@/components/settings/Rows';
import { Card } from '@/components/ui/Card';
import {
  Bookmark,
  ChartColumn,
  Cloud,
  Flame,
  Layers,
  NotebookPen,
  Settings,
  Target,
  TreeDeciduous,
  Trophy,
} from '@/components/ui/Icon';
import { Screen } from '@/components/ui/Screen';
import { Text } from '@/components/ui/Text';
import { useLive } from '@/db';
import { notebookCount } from '@/db/notebook';
import { statusCounts } from '@/db/progress';
import { useToday } from '@/hooks/useToday';
import { goalMinutes } from '@/lib/format';
import { LEVEL_INFO } from '@/lib/placement';
import { accountKind, useAuth } from '@/services/auth';
import { isBackendConfigured } from '@/services/supabase';
import { REASON_LABELS, useSettingsStore } from '@/store/useSettingsStore';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

/** The learner at a glance, and the way into settings, stats and saved words. */
export default function ProfileScreen() {
  const { c } = useTheme();
  const level = useSettingsStore((s) => s.level);
  const dailyGoal = useSettingsStore((s) => s.dailyGoal);
  const reasons = useSettingsStore((s) => s.reasons);
  const today = useToday();
  const counts = useLive((sql) => statusCounts(sql), []);
  const notebookSize = useLive((sql) => notebookCount(sql), []);
  const auth = useAuth();
  const kind = accountKind(auth.session);

  const seen = counts.learning + counts.review + counts.learned;
  const accountLine =
    !isBackendConfigured
      ? 'İlerlemen bu cihazda saklanıyor'
      : kind === 'email'
        ? (auth.session?.user.email ?? 'Hesabın')
        : 'Misafir · ilerlemen henüz bir e-postaya bağlı değil';

  return (
    <Screen edges="top">
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Text variant="title">Profil</Text>
          <Text variant="bodySm" color="text2">
            {accountLine}
          </Text>
        </View>

        <Card>
          <View style={styles.level}>
            <View style={[styles.levelBadge, { backgroundColor: c.accent }]}>
              <Text variant="number" color="accentInk">
                {level}
              </Text>
            </View>
            <View style={styles.levelText}>
              <Text variant="heading">{LEVEL_INFO[level].name}</Text>
              <Text variant="bodySm" color="text2">
                Günde {dailyGoal} kelime · ~{goalMinutes(dailyGoal)} dk
              </Text>
              {reasons.length > 0 ? (
                <Text variant="caption" color="text3">
                  {reasons.map((r) => REASON_LABELS[r]).join(' · ')}
                </Text>
              ) : null}
            </View>
          </View>
          <View style={[styles.stats, { borderTopColor: c.line }]}>
            <Stat icon={<Flame color={c.streak} size={18} />} value={today.streak.current} label="Seri" />
            <Stat icon={<Trophy color={c.text2} size={18} />} value={today.streak.best} label="En iyi seri" />
            <Stat icon={<Target color={c.know} size={18} />} value={counts.learned} label="Öğrenilen" />
            <Stat icon={<Layers color={c.accent} size={18} />} value={seen} label="Görülen" />
          </View>
        </Card>

        {isBackendConfigured && kind !== 'email' ? (
          <Section title="Hesap">
            <Row
              label="İlerlemeni kaydet"
              detail="E-postanla bağla; telefon değişse de kaybolmasın."
              icon={Cloud}
              onPress={() => router.push('/account')}
              last
            />
          </Section>
        ) : null}

        <Section title="İlerleme">
          <Row
            label="Kelime ağacım"
            detail={`${counts.learned + counts.review} kelime biliyorsun · konu konu`}
            icon={TreeDeciduous}
            onPress={() => router.push('/tree')}
          />
          <Row
            label="Kelime defterim"
            detail={notebookSize > 0 ? `${notebookSize} kelime` : 'Bir yerde gördüğün kelimeyi not et'}
            icon={NotebookPen}
            onPress={() => router.push('/notebook')}
          />
          <Row label="İstatistikler" icon={ChartColumn} onPress={() => router.push('/stats')} />
          <Row
            label="Kaydedilenler"
            detail={today.saved > 0 ? `${today.saved} kelime` : undefined}
            icon={Bookmark}
            onPress={() => router.push('/saved')}
          />
          <Row label="Kategoriler" icon={Layers} onPress={() => router.push('/categories')} last />
        </Section>

        <Section title="Uygulama">
          <Row label="Ayarlar" detail="Seviye, hedef, hatırlatma, hesap" icon={Settings} onPress={() => router.push('/settings')} last />
        </Section>
      </ScrollView>
    </Screen>
  );
}

function Stat({ icon, value, label }: { icon: ReactNode; value: number; label: string }) {
  return (
    <View style={styles.stat} accessible accessibilityLabel={`${label}: ${value}`}>
      {icon}
      <Text variant="numberSm">{value}</Text>
      <Text variant="caption" color="text3">
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing[6], paddingBottom: spacing[7] },
  header: { gap: spacing[1], paddingTop: spacing[3] },
  level: { flexDirection: 'row', alignItems: 'center', gap: spacing[4] },
  levelBadge: { width: 56, height: 56, borderRadius: radius.control, alignItems: 'center', justifyContent: 'center' },
  levelText: { flex: 1, gap: spacing[1] },
  stats: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: spacing[5],
    paddingTop: spacing[4],
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  stat: { alignItems: 'center', gap: spacing[1], flex: 1 },
});
