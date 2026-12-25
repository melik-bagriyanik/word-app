import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { masteryColors } from '@/components/tree/masteryColors';
import { MasteryBar } from '@/components/tree/MasteryBar';
import { describeCounts, WordTree, type TreeBranchView } from '@/components/tree/WordTree';
import { Card } from '@/components/ui/Card';
import { categoryIcon, ChevronRight, NotebookPen, type LucideIcon } from '@/components/ui/Icon';
import { Pressable } from '@/components/ui/Pressable';
import { Screen } from '@/components/ui/Screen';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Text } from '@/components/ui/Text';
import { CATEGORY_SLUGS, getCategory, type CategorySlug } from '@/constants/categories';
import { getAllWords, isNotebookWord } from '@/data/words';
import { useLive } from '@/db';
import { listNotebook, toWord } from '@/db/notebook';
import { wordStatuses } from '@/db/progress';
import {
  branchCounts,
  countMastery,
  knownCount,
  MASTERY_LABELS,
  MASTERY_ORDER,
  rankBranches,
  type MasteryCounts,
} from '@/lib/wordTree';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Word } from '@/types/word';

/** The learner's own words grow on a branch of their own, after the topics, once there are any. */
const NOTEBOOK_BRANCH = 'notebook';
type BranchKey = CategorySlug | typeof NOTEBOOK_BRANCH;

type BranchInfo = { name: string; icon: LucideIcon };

function branchInfo(key: BranchKey): BranchInfo {
  const category = key === NOTEBOOK_BRANCH ? undefined : getCategory(key);
  return category
    ? { name: category.nameTr, icon: categoryIcon(category) }
    : { name: 'Defterim', icon: NotebookPen };
}

/**
 * "Kelime ağacım": how many words the learner knows, and how much of each
 * topic. Leads with one figure (known words), then the tree as the picture
 * of it, then the topics as a list with a bar and a figure each: the list is
 * also the tree's table, for anyone who would rather read than look.
 */
export default function TreeScreen() {
  const router = useRouter();
  const { c } = useTheme();
  const [selected, setSelected] = useState<string | null>(null);

  const data = useLive((sql) => {
    const statuses = wordStatuses(sql);
    const dictionary = getAllWords();
    const notebook = listNotebook(sql).map(toWord);
    const words: readonly Word[] = [...dictionary, ...notebook];
    const statusOf = (w: Word) => statuses.get(w.id);
    const keysOf = (w: Word): readonly BranchKey[] => (isNotebookWord(w) ? [NOTEBOOK_BRANCH] : (w.categories ?? []));
    const keys: readonly BranchKey[] = notebook.length > 0 ? [...CATEGORY_SLUGS, NOTEBOOK_BRANCH] : CATEGORY_SLUGS;
    return {
      all: countMastery(words, statusOf),
      dictionarySize: dictionary.length,
      notebookSize: notebook.length,
      branches: branchCounts(words, keysOf, statusOf, keys),
    };
  }, []);

  const views: TreeBranchView[] = data.branches.map((b) => ({
    key: b.key,
    name: branchInfo(b.key).name,
    counts: b.counts,
  }));
  const picked = views.find((v) => v.key === selected) ?? null;
  const ranked = rankBranches(data.branches);
  const open = (key: string) =>
    key === NOTEBOOK_BRANCH
      ? router.push('/notebook')
      : router.push({ pathname: '/category/[slug]', params: { slug: key } });

  return (
    <Screen>
      <ScreenHeader title="Kelime ağacım" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Hero counts={data.all} dictionarySize={data.dictionarySize} notebookSize={data.notebookSize} />

        <Card>
          <WordTree branches={views} selected={selected} onSelect={setSelected} />
          <Legend />
          <View style={[styles.caption, { borderTopColor: c.line }]}>
            {picked ? (
              <>
                <View style={styles.captionText}>
                  <Text variant="heading">
                    {picked.name} · {knownCount(picked.counts)}/{picked.counts.total}
                  </Text>
                  <Text variant="bodySm" color="text2">
                    {describeCounts(picked.counts)}
                  </Text>
                </View>
                <Pressable
                  onPress={() => open(picked.key)}
                  accessibilityRole="button"
                  accessibilityLabel={`${picked.name} kelimelerini aç`}
                  style={styles.captionAction}>
                  <Text variant="button" color="accent">
                    Kelimeler
                  </Text>
                  <ChevronRight color={c.accent} size={18} strokeWidth={2} />
                </Pressable>
              </>
            ) : (
              <Text variant="bodySm" color="text2">
                Her dal bir konu, her yaprak bir kelime. Bir dala dokun, o konuda ne kadar bildiğini gör.
              </Text>
            )}
          </View>
        </Card>

        <View style={styles.section}>
          <Text variant="label" color="text3">
            Konular
          </Text>
          <Text variant="bodySm" color="text2">
            En iyi bildiğin konu en üstte. Sayı, o konuda bildiğin kelimeler.
          </Text>
          <Card padded={false}>
            {ranked.map((branch, i) => {
              const { name, icon: Icon } = branchInfo(branch.key);
              const known = knownCount(branch.counts);
              return (
                <Pressable
                  key={branch.key}
                  scaleOnPress={false}
                  onPress={() => open(branch.key)}
                  accessibilityRole="button"
                  accessibilityLabel={`${name}: ${branch.counts.total} kelimenin ${known} tanesini biliyorsun. ${describeCounts(branch.counts)}.`}
                  style={[
                    styles.row,
                    i < ranked.length - 1 && { borderBottomColor: c.line, borderBottomWidth: StyleSheet.hairlineWidth },
                  ]}>
                  <View style={styles.rowHead}>
                    <Icon color={c.text2} size={18} strokeWidth={2} />
                    <Text variant="body" style={styles.rowName} numberOfLines={1}>
                      {name}
                    </Text>
                    <Text variant="numberSm" color="text2">
                      {known}/{branch.counts.total}
                    </Text>
                  </View>
                  <MasteryBar counts={branch.counts} />
                </Pressable>
              );
            })}
          </Card>
        </View>
      </ScrollView>
    </Screen>
  );
}

function Hero({
  counts,
  dictionarySize,
  notebookSize,
}: {
  counts: MasteryCounts;
  dictionarySize: number;
  notebookSize: number;
}) {
  const known = knownCount(counts);
  const seen = counts.learned + counts.review + counts.learning;
  const sizes =
    notebookSize > 0
      ? `Sözlükte ${dictionarySize}, defterinde ${notebookSize} kelime var`
      : `Sözlükte ${dictionarySize} kelime var`;
  return (
    <View style={styles.hero} accessible accessibilityLabel={`${known} kelime biliyorsun. ${describeCounts(counts)}.`}>
      <Text variant="hero">{known}</Text>
      <Text variant="heading">kelime biliyorsun</Text>
      {seen === 0 ? (
        <Text variant="bodySm" color="text2">
          Henüz başlamadın. Öğren sekmesinde her kelime bu ağaçta bir yaprak; bildikçe yeşerir.
        </Text>
      ) : (
        <>
          <Text variant="bodySm" color="text2">
            {counts.learned} öğrenildi · {counts.review} tekrarda · {counts.learning} öğreniliyor
          </Text>
          <Text variant="caption" color="text3">
            {sizes}; {seen} tanesiyle çalıştın.
            {counts.suspended > 0 ? ` ${counts.suspended} kelime askıda.` : ''}
          </Text>
        </>
      )}
    </View>
  );
}

/** The names of the four leaf colours, in the ramp's order: strongest first. */
function Legend() {
  const { c, scheme } = useTheme();
  const colors = masteryColors(c, scheme);
  return (
    <View style={styles.legend} accessible accessibilityLabel={`Renkler: ${MASTERY_ORDER.map((m) => MASTERY_LABELS[m]).join(', ')}, koyudan açığa.`}>
      {MASTERY_ORDER.map((m) => (
        <View key={m} style={styles.legendItem}>
          <View style={[styles.swatch, { backgroundColor: colors[m] }]} />
          <Text variant="caption" color="text2">
            {MASTERY_LABELS[m]}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { gap: spacing[6], paddingTop: spacing[2], paddingBottom: spacing[7] },
  hero: { gap: spacing[1] },
  legend: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: spacing[4], rowGap: spacing[2], marginTop: spacing[3] },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  swatch: { width: 14, height: 8, borderRadius: radius.pill },
  caption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    marginTop: spacing[4],
    paddingTop: spacing[4],
    borderTopWidth: StyleSheet.hairlineWidth,
    minHeight: 64,
  },
  captionText: { flex: 1, gap: spacing[1] },
  captionAction: { flexDirection: 'row', alignItems: 'center', gap: spacing[1] },
  section: { gap: spacing[3] },
  row: { paddingHorizontal: spacing[5], paddingVertical: spacing[4], gap: spacing[3] },
  rowHead: { flexDirection: 'row', alignItems: 'center', gap: spacing[3] },
  rowName: { flex: 1 },
});
