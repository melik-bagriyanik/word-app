import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';

import { BrowseTile } from '@/components/browse/BrowseTile';
import { categoryIcon } from '@/components/ui/Icon';
import { Screen } from '@/components/ui/Screen';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Text } from '@/components/ui/Text';
import { CATEGORIES, type Category } from '@/constants/categories';
import { getAllWords, LEVEL_ORDER } from '@/data/words';
import { useLive } from '@/db';
import { wordStatuses } from '@/db/progress';
import { levelSlug } from '@/lib/browse';
import { groupProgress, type GroupProgress } from '@/lib/stats';
import { spacing } from '@/theme/tokens';
import type { CefrLevel } from '@/types/word';

const EMPTY: GroupProgress = { total: 0, seen: 0, learned: 0 };

/** The usual Turkish names of the CEFR bands. */
const LEVEL_NAME: Record<CefrLevel, string> = {
  A1: 'Başlangıç',
  A2: 'Temel',
  B1: 'Orta',
  B2: 'Orta üstü',
  C1: 'İleri',
  C2: 'Ustalık',
};

/** Two per row, so tiles share the width evenly whatever the screen size. */
function pairs<T>(items: readonly T[]): T[][] {
  const rows: T[][] = [];
  for (let i = 0; i < items.length; i += 2) {
    rows.push(items.slice(i, i + 2));
  }
  return rows;
}

/** Browse the corpus by topic (12 categories) or by CEFR level (plan §11). */
export default function CategoriesScreen() {
  const router = useRouter();
  const progress = useLive((sql) => {
    const statuses = wordStatuses(sql);
    const words = getAllWords();
    return {
      byCategory: groupProgress(words, (w) => w.categories ?? [], (w) => statuses.get(w.id)),
      byLevel: groupProgress(words, (w) => [w.level], (w) => statuses.get(w.id)),
    };
  }, []);

  const levels = LEVEL_ORDER.filter((l) => (progress.byLevel.get(l)?.total ?? 0) > 0);

  return (
    <Screen>
      <ScreenHeader title="Kategoriler" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.section}>
          <Text variant="label" color="text3">
            Konular
          </Text>
          {pairs<Category>(CATEGORIES).map((row) => (
            <View key={row.map((c) => c.slug).join('+')} style={styles.row}>
              {row.map((cat) => (
                <BrowseTile
                  key={cat.slug}
                  title={cat.nameTr}
                  icon={categoryIcon(cat)}
                  progress={progress.byCategory.get(cat.slug) ?? EMPTY}
                  onPress={() => router.push({ pathname: '/category/[slug]', params: { slug: cat.slug } })}
                />
              ))}
              {row.length === 1 ? <View style={styles.spacer} /> : null}
            </View>
          ))}
        </View>

        {levels.length > 0 ? (
          <View style={styles.section}>
            <Text variant="label" color="text3">
              Seviyeler
            </Text>
            <Text variant="bodySm" color="text2">
              Kelimeler Avrupa Ortak Dil Çerçevesi (CEFR) seviyelerine göre.
            </Text>
            {pairs(levels).map((row) => (
              <View key={row.join('+')} style={styles.row}>
                {row.map((level) => (
                  <BrowseTile
                    key={level}
                    title={level}
                    subtitle={LEVEL_NAME[level]}
                    progress={progress.byLevel.get(level) ?? EMPTY}
                    onPress={() =>
                      router.push({ pathname: '/category/[slug]', params: { slug: levelSlug(level) } })
                    }
                  />
                ))}
                {row.length === 1 ? <View style={styles.spacer} /> : null}
              </View>
            ))}
          </View>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { gap: spacing[6], paddingTop: spacing[2], paddingBottom: spacing[7] },
  section: { gap: spacing[3] },
  row: { flexDirection: 'row', gap: spacing[3] },
  spacer: { flex: 1 },
});
