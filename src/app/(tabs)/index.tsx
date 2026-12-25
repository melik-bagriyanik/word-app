import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';

import { WeekStrip } from '@/components/home/WeekStrip';
import { AccountPrompt } from '@/components/home/AccountPrompt';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Chip';
import { Divider } from '@/components/ui/Divider';
import {
  Bookmark,
  ChevronRight,
  Flame,
  ListChecks,
  categoryIcon,
  NotebookPen,
  RotateCcw,
  Sparkles,
  TreeDeciduous,
  type LucideIcon,
} from '@/components/ui/Icon';
import { Pressable } from '@/components/ui/Pressable';
import { ProgressRing } from '@/components/ui/ProgressRing';
import { Screen } from '@/components/ui/Screen';
import { Text } from '@/components/ui/Text';
import { CATEGORIES } from '@/constants/categories';
import { useLive } from '@/db';
import { notebookCount } from '@/db/notebook';
import { useToday } from '@/hooks/useToday';
import { formatDue, formatLongDate } from '@/lib/format';
import { nextAction, STORY_SUGGEST_POOL, type NextActionKind } from '@/lib/nextAction';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

const ACTION_ICONS: Record<NextActionKind, LucideIcon | undefined> = {
  review: RotateCcw,
  learn: undefined,
  story: Sparkles,
  more: undefined,
};

/** Tab 1 — Bugün: the day's progress and the next step, above the fold. */
export default function HomeScreen() {
  const router = useRouter();
  const { c } = useTheme();
  const today = useToday();
  const notebookSize = useLive((sql) => notebookCount(sql), []);
  const action = nextAction(today);

  return (
    <Screen edges="top">
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.intro}>
          <Text variant="label" color="text3">
            {formatLongDate(Date.now())}
          </Text>
          <Text variant="title">Bugün</Text>
        </View>

        <Card>
          <View style={styles.hero}>
            <ProgressRing progress={today.goal > 0 ? today.cards / today.goal : 0} size={112} stroke={9}>
              <Text variant="number">{Math.min(today.cards, today.goal)}</Text>
              <Text variant="caption" color="text3">
                / {today.goal} kart
              </Text>
            </ProgressRing>

            <View style={styles.heroSide}>
              <View style={styles.streak} accessible accessibilityLabel={`${today.streak.current} günlük seri`}>
                <Flame color={today.streak.current > 0 ? c.streak : c.text3} size={22} strokeWidth={2} />
                <Text variant="numberSm" color={today.streak.current > 0 ? 'streak' : 'text3'}>
                  {today.streak.current} gün
                </Text>
              </View>
              <Text variant="caption" color="text2">
                {today.goalMet
                  ? 'Hedef tamam. Serin güvende.'
                  : today.streak.current > 0
                    ? 'Seriyi sürdürmek için hedefini tamamla.'
                    : 'Hedefini tamamla, serin başlasın.'}
              </Text>
            </View>
          </View>

          <View style={styles.cta}>
            <Button
              label={action.label}
              icon={ACTION_ICONS[action.kind]}
              size="lg"
              fullWidth
              variant={action.kind === 'more' ? 'secondary' : 'primary'}
              onPress={() => router.push(action.href)}
            />
            <Text variant="caption" color="text3" center>
              {action.note}
            </Text>
          </View>
        </Card>

        <AccountPrompt goalMetToday={today.goalMet} />

        <View style={styles.section}>
          <Text variant="heading">Bu hafta</Text>
          <Card>
            <WeekStrip />
          </Card>
        </View>

        <View style={styles.stats}>
          <Stat label="Tekrar bekleyen" value={String(today.due)} />
          <Stat label="Bugün yeni" value={String(today.newLearned)} />
          <Stat
            label="Sonraki tekrar"
            value={today.due > 0 ? 'şimdi' : formatDue(today.nextDue, Date.now())}
            small
          />
        </View>

        {today.storyPool >= STORY_SUGGEST_POOL && action.kind !== 'story' ? (
          <Pressable onPress={() => router.navigate('/(tabs)/stories')} accessibilityRole="button">
            <Card>
              <View style={styles.linkRow}>
                <Sparkles color={c.learn} size={22} strokeWidth={1.75} />
                <View style={styles.grow}>
                  <Text variant="body">Hikâyen hazır olabilir</Text>
                  <Text variant="caption" color="text2">
                    Zorlandığın {today.storyPool} kelimeyle kısa bir hikâye oluştur.
                  </Text>
                </View>
                <ChevronRight color={c.text3} size={20} />
              </View>
            </Card>
          </Pressable>
        ) : null}

        <View style={styles.section}>
          <View style={styles.sectionHead}>
            <Text variant="heading">Kategoriler</Text>
            <Pressable onPress={() => router.push('/categories')} accessibilityRole="button">
              <Text variant="bodySm" color="accent">
                Tümü
              </Text>
            </Pressable>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            {CATEGORIES.map((cat) => {
              const Icon = categoryIcon(cat);
              return (
                <Pressable
                  key={cat.slug}
                  onPress={() => router.push({ pathname: '/category/[slug]', params: { slug: cat.slug } })}
                  accessibilityRole="button"
                  accessibilityLabel={cat.nameTr}
                  style={[styles.catChip, { backgroundColor: c.surface2 }]}>
                  <Icon color={c.text2} size={16} strokeWidth={1.75} />
                  <Text variant="bodySm">{cat.nameTr}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        <Card padded={false}>
          <Pressable onPress={() => router.push('/unknown')} accessibilityRole="button" style={styles.savedRow}>
            <ListChecks color={c.text2} size={20} strokeWidth={1.75} />
            <Text variant="body" style={styles.grow}>
              Bilmediklerim
            </Text>
            {today.struggling > 0 ? (
              <View>
                <Chip label={String(today.struggling)} tone="prose" />
              </View>
            ) : null}
            <ChevronRight color={c.text3} size={20} />
          </Pressable>
          <Divider inset={spacing[4]} />
          <Pressable onPress={() => router.push('/saved')} accessibilityRole="button" style={styles.savedRow}>
            <Bookmark color={c.text2} size={20} strokeWidth={1.75} />
            <Text variant="body" style={styles.grow}>
              Kaydedilenler
            </Text>
            {today.saved > 0 ? (
              // Chip pins itself to the top of its parent; the wrapper lets the row centre it.
              <View>
                <Chip label={String(today.saved)} tone="prose" />
              </View>
            ) : null}
            <ChevronRight color={c.text3} size={20} />
          </Pressable>
          <Divider inset={spacing[4]} />
          <Pressable
            onPress={() => router.push('/notebook')}
            accessibilityRole="button"
            accessibilityHint="Bir yerde gördüğün kelimeleri not ettiğin defter"
            style={styles.savedRow}>
            <NotebookPen color={c.text2} size={20} strokeWidth={1.75} />
            <Text variant="body" style={styles.grow}>
              Kelime defterim
            </Text>
            {notebookSize > 0 ? (
              <View>
                <Chip label={String(notebookSize)} tone="prose" />
              </View>
            ) : null}
            <ChevronRight color={c.text3} size={20} />
          </Pressable>
          <Divider inset={spacing[4]} />
          <Pressable onPress={() => router.push('/tree')} accessibilityRole="button" style={styles.savedRow}>
            <TreeDeciduous color={c.text2} size={20} strokeWidth={1.75} />
            <Text variant="body" style={styles.grow}>
              Kelime ağacım
            </Text>
            <ChevronRight color={c.text3} size={20} />
          </Pressable>
          <Divider inset={spacing[4]} />
          <Pressable onPress={() => router.push('/stats')} accessibilityRole="button" style={styles.savedRow}>
            <Flame color={c.text2} size={20} strokeWidth={1.75} />
            <Text variant="body" style={styles.grow}>
              İstatistikler
            </Text>
            <ChevronRight color={c.text3} size={20} />
          </Pressable>
        </Card>
      </ScrollView>
    </Screen>
  );
}

function Stat({ label, value, small = false }: { label: string; value: string; small?: boolean }) {
  const { c } = useTheme();
  return (
    <View style={[styles.stat, { backgroundColor: c.surface, borderColor: c.line }]}>
      <Text variant={small ? 'numberSm' : 'number'} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text variant="caption" color="text3">
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { gap: spacing[5], paddingTop: spacing[2], paddingBottom: spacing[7] },
  intro: { gap: spacing[1] },
  hero: { flexDirection: 'row', alignItems: 'center', gap: spacing[5] },
  heroSide: { flex: 1, gap: spacing[2] },
  streak: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  cta: { gap: spacing[2], marginTop: spacing[5] },
  section: { gap: spacing[3] },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  stats: { flexDirection: 'row', gap: spacing[3] },
  stat: {
    flex: 1,
    gap: spacing[1],
    padding: spacing[4],
    borderRadius: radius.control,
    borderWidth: StyleSheet.hairlineWidth,
    justifyContent: 'space-between',
  },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[3] },
  chips: { gap: spacing[2] },
  catChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
    paddingHorizontal: spacing[4],
    minHeight: 40,
    borderRadius: radius.pill,
  },
  savedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    paddingHorizontal: spacing[4],
    minHeight: 56,
  },
  grow: { flex: 1 },
});
