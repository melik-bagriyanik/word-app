import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { ActivityHeatmap } from '@/components/stats/ActivityHeatmap';
import { LevelBars, type LevelRow } from '@/components/stats/LevelBars';
import { StatTile } from '@/components/stats/StatTile';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Brain, CircleCheck, Clock, Flame, Layers, Sprout } from '@/components/ui/Icon';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Screen } from '@/components/ui/Screen';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Text } from '@/components/ui/Text';
import { getAllWords, LEVEL_ORDER } from '@/data/words';
import { useLive } from '@/db';
import { goalDays, listDays, retention, statusCounts, totals, wordStatuses } from '@/db/progress';
import { DAY_MS, dayKey } from '@/lib/date';
import { formatDuration, formatPercent } from '@/lib/format';
import { buildHeatmap, groupProgress, heatmapStart } from '@/lib/stats';
import { computeStreak } from '@/srs/streak';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

/** Below this many days of practice the charts would mostly be empty space. */
const DAYS_FOR_CHARTS = 7;
const RETENTION_DAYS = 30;

/**
 * Statistics (plan §6, screen 11). Every number is a local SQLite read, so
 * the screen renders complete on its first frame: no spinner, works offline.
 */
export default function StatsScreen() {
  const router = useRouter();
  const data = useLive((sql) => {
    const now = Date.now();
    const today = dayKey(now);
    const statuses = wordStatuses(sql);
    const byLevel = groupProgress(getAllWords(), (w) => [w.level], (w) => statuses.get(w.id));
    return {
      counts: statusCounts(sql),
      streak: computeStreak(goalDays(sql), today),
      heatmap: buildHeatmap(listDays(sql, heatmapStart(today), today), today),
      levels: LEVEL_ORDER.flatMap((level): LevelRow[] => {
        const g = byLevel.get(level);
        return g && g.total > 0 ? [{ level, ...g }] : [];
      }),
      recall: retention(sql, now - RETENTION_DAYS * DAY_MS),
      totals: totals(sql),
    };
  }, []);

  const { counts, streak, totals: t, recall } = data;
  const early = t.days < DAYS_FOR_CHARTS;
  const seen = data.levels.reduce((sum, l) => sum + l.seen, 0);

  return (
    <Screen>
      <ScreenHeader title="İstatistikler" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.tiles}>
          <StatTile icon={CircleCheck} tone="know" value={String(counts.learned)} label="Öğrenilen kelime" />
          <StatTile
            icon={Flame}
            tone={streak.current > 0 ? 'streak' : 'text3'}
            value={`${streak.current} gün`}
            label="Seri"
            caption={`En uzun: ${streak.best} gün`}
          />
        </View>
        <View style={styles.tiles}>
          <StatTile icon={Layers} value={String(t.answers)} label="Toplam kart" />
          <StatTile
            icon={Clock}
            value={formatDuration(t.seconds)}
            label="Çalışma süresi"
            caption={`${t.days} gün çalıştın`}
          />
        </View>

        {early ? (
          <KeepGoing days={t.days} onStart={() => router.dismissTo('/learn')} />
        ) : (
          <>
            <Section title="Son 12 hafta">
              <Card>
                <ActivityHeatmap map={data.heatmap} />
              </Card>
            </Section>
            <Section title="Hatırlama">
              <Recall reviews={recall.reviews} correct={recall.correct} />
            </Section>
          </>
        )}

        {seen > 0 ? (
          <Section title="Seviyelere göre">
            <Card>
              <LevelBars rows={data.levels} />
            </Card>
          </Section>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text variant="heading">{title}</Text>
      {children}
    </View>
  );
}

function Recall({ reviews, correct }: { reviews: number; correct: number }) {
  const { c } = useTheme();
  const has = reviews > 0;

  return (
    <Card>
      <View style={styles.recall}>
        <View style={[styles.badge, { backgroundColor: c.surface2 }]}>
          <Brain color={c.accent} size={22} strokeWidth={1.75} />
        </View>
        <View style={styles.grow}>
          <Text variant="number">{has ? formatPercent(correct / reviews) : '—'}</Text>
          <Text variant="bodySm" color="text2">
            {has
              ? `Son ${RETENTION_DAYS} günde daha önce gördüğün kelimeleri tekrar ettiğin ${reviews} seferin ${correct} tanesinde hatırladın.`
              : `Son ${RETENTION_DAYS} günde tekrar ettiğin kelime yok. Tekrarlar geldikçe hatırlama oranın burada görünecek.`}
          </Text>
        </View>
      </View>
    </Card>
  );
}

/** Fewer than seven days of practice: encouragement and a clear finish line, not empty charts. */
function KeepGoing({ days, onStart }: { days: number; onStart: () => void }) {
  const { c } = useTheme();

  return (
    <Card>
      <View style={styles.keepGoing}>
        <View style={styles.recall}>
          <View style={[styles.badge, { backgroundColor: c.surface2 }]}>
            <Sprout color={c.know} size={22} strokeWidth={1.75} />
          </View>
          <View style={styles.grow}>
            <Text variant="heading">{days === 0 ? 'Henüz başlamadın' : 'İyi gidiyorsun'}</Text>
            <Text variant="bodySm" color="text2">
              7 gün çalıştıktan sonra burada ısı haritan ve hatırlama oranın görünecek.
            </Text>
          </View>
        </View>
        <ProgressBar
          progress={days / DAYS_FOR_CHARTS}
          tone="know"
          label={`Çalıştığın gün: ${days} / ${DAYS_FOR_CHARTS}`}
        />
        <Text variant="caption" color="text3">
          Çalıştığın gün: {days} / {DAYS_FOR_CHARTS}
        </Text>
        {days === 0 ? <Button label="İlk kartlara başla" onPress={onStart} variant="secondary" /> : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  scroll: { gap: spacing[5], paddingTop: spacing[2], paddingBottom: spacing[7] },
  tiles: { flexDirection: 'row', gap: spacing[3] },
  section: { gap: spacing[3] },
  recall: { flexDirection: 'row', gap: spacing[4], alignItems: 'flex-start' },
  badge: { width: 44, height: 44, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  grow: { flex: 1, gap: spacing[1] },
  keepGoing: { gap: spacing[3] },
});
