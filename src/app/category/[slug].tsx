import { FlashList } from '@shopify/flash-list';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { WordListRow } from '@/components/browse/WordListRow';
import { Divider } from '@/components/ui/Divider';
import { EmptyState } from '@/components/ui/EmptyState';
import { categoryIcon, Layers, SearchX } from '@/components/ui/Icon';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Screen } from '@/components/ui/Screen';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Text } from '@/components/ui/Text';
import { showToast } from '@/components/ui/Toast';
import { getAllWords, getWordsByCategory } from '@/data/words';
import { db, useLive } from '@/db';
import { getUserWordMap } from '@/db/progress';
import { resolveBrowseSlug, type BrowseTarget } from '@/lib/browse';
import { radius, screenPadding, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Word } from '@/types/word';

const THUMB = 52;

function wordsFor(target: BrowseTarget): Word[] {
  return target.kind === 'category'
    ? getWordsByCategory(target.category.slug)
    : getAllWords().filter((w) => w.level === target.level);
}

/** Every word in one category, or at one level, in the corpus's teaching order. */
export default function CategoryScreen() {
  const router = useRouter();
  const { c } = useTheme();
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const target = resolveBrowseSlug(typeof slug === 'string' ? slug : undefined);
  const words = target ? wordsFor(target) : [];
  const live = useLive((sql) => ({ userWords: getUserWordMap(sql), now: Date.now() }), []);

  const header = (title?: string) => (
    <View style={styles.header}>
      <ScreenHeader title={title} />
    </View>
  );

  if (!target) {
    return (
      <Screen bleed>
        {header()}
        <EmptyState
          icon={SearchX}
          title="Bu liste bulunamadı"
          description="Bağlantı eskimiş olabilir. Kategorilerden birini seç."
          actionLabel="Kategorilere git"
          onAction={() => router.replace('/categories')}
        />
      </Screen>
    );
  }

  const title = target.kind === 'category' ? target.category.nameTr : `${target.level} kelimeleri`;
  const Icon = target.kind === 'category' ? categoryIcon(target.category) : Layers;
  const learned = words.filter((w) => live.userWords.get(w.id)?.status === 'learned').length;
  const saved = words.filter((w) => live.userWords.get(w.id)?.isSaved).length;

  if (words.length === 0) {
    return (
      <Screen bleed>
        {header(title)}
        <EmptyState
          icon={Icon}
          title="Burada henüz kelime yok"
          description="Yeni kelimeler eklendikçe bu listede görünecek."
          actionLabel="Kategorilere dön"
          onAction={() => router.back()}
        />
      </Screen>
    );
  }

  const toggleSave = (word: Word, isSaved: boolean) => {
    db.setSaved(word.id, !isSaved);
    showToast(isSaved ? 'Kaydedilenlerden çıkarıldı' : 'Kaydedildi', { duration: 1800 });
  };

  const summary = [
    `${words.length} kelime`,
    learned > 0 ? `${learned} öğrenildi` : null,
    saved > 0 ? `${saved} kaydedildi` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <Screen bleed>
      {header(title)}
      <FlashList
        data={words}
        keyExtractor={(w) => w.id}
        extraData={live}
        renderItem={({ item }) => {
          const row = live.userWords.get(item.id);
          return (
            <WordListRow
              word={item}
              status={row?.status ?? null}
              dueAt={row?.dueAt ?? null}
              saved={row?.isSaved ?? false}
              now={live.now}
              onOpen={() => router.push({ pathname: '/word/[id]', params: { id: item.id } })}
              onToggleSave={() => toggleSave(item, row?.isSaved ?? false)}
            />
          );
        }}
        ItemSeparatorComponent={Separator}
        ListHeaderComponent={
          <View style={styles.intro}>
            <View style={[styles.icon, { backgroundColor: c.surface2 }]}>
              <Icon color={c.accent} size={22} strokeWidth={1.75} />
            </View>
            <View style={styles.introText}>
              <Text variant="bodySm" color="text2">
                {summary}
              </Text>
              <ProgressBar
                progress={learned / words.length}
                tone="know"
                label={`${words.length} kelimeden ${learned} öğrenildi`}
              />
            </View>
          </View>
        }
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
      />
    </Screen>
  );
}

function Separator() {
  return <Divider inset={screenPadding + THUMB + spacing[3]} />;
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: screenPadding },
  intro: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    paddingHorizontal: screenPadding,
    paddingTop: spacing[2],
    paddingBottom: spacing[4],
  },
  icon: { width: 44, height: 44, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  introText: { flex: 1, gap: spacing[2] },
  list: { paddingBottom: spacing[7] },
});
