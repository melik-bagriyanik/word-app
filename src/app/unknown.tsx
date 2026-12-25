import { FlashList } from '@shopify/flash-list';
import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { WordListRow } from '@/components/browse/WordListRow';
import { Button } from '@/components/ui/Button';
import { Divider } from '@/components/ui/Divider';
import { EmptyState } from '@/components/ui/EmptyState';
import { ListChecks, RotateCcw } from '@/components/ui/Icon';
import { Screen } from '@/components/ui/Screen';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Text } from '@/components/ui/Text';
import { showToast } from '@/components/ui/Toast';
import { getWordsByIds, isNotebookWord } from '@/data/words';
import { db, useLive } from '@/db';
import { getUserWordMap, strugglingWordIds } from '@/db/progress';
import { REVIEW_CAP } from '@/srs/queue';
import { screenPadding, spacing } from '@/theme/tokens';
import type { Word } from '@/types/word';

const THUMB = 52;

/**
 * Bilmediklerim — where a word goes when it is answered "bilmiyorum", in the
 * deck or a review: it stays for the whole of its ten-day drill (asked on
 * days 1, 2, 4, 7 and 10), hardest first. A word tapped in a story is here
 * too until it is next answered right. The same pool the stories draw on.
 */
export default function UnknownScreen() {
  const router = useRouter();
  const live = useLive(
    (sql) => ({ ids: strugglingWordIds(sql), userWords: getUserWordMap(sql), now: Date.now() }),
    [],
  );
  const words = getWordsByIds(live.ids);

  if (words.length === 0) {
    return (
      <Screen bleed>
        <View style={styles.header}>
          <ScreenHeader title="Bilmediklerim" />
        </View>
        <EmptyState
          icon={ListChecks}
          title="Burası şimdilik boş"
          description="“Bilmiyorum” dediğin kelimeler burada toplanır ve 10 gün boyunca aralıklarla sorulur."
          actionLabel="Öğren'e git"
          onAction={() => router.navigate('/(tabs)/learn')}
        />
      </Screen>
    );
  }

  const toggleSave = (word: Word, isSaved: boolean) => {
    db.setSaved(word.id, !isSaved);
    showToast(isSaved ? 'Kaydedilenlerden çıkarıldı' : 'Kaydedildi', { duration: 1800 });
  };

  const batch = words.slice(0, REVIEW_CAP);

  return (
    <Screen bleed>
      <View style={styles.header}>
        <ScreenHeader title="Bilmediklerim" />
      </View>
      <FlashList
        data={words}
        keyExtractor={(w) => w.id}
        extraData={live}
        renderItem={({ item }) => {
          const row = live.userWords.get(item.id);
          // A word from the notebook opens its entry there, and has no "Kaydet".
          const mine = isNotebookWord(item);
          return (
            <WordListRow
              word={item}
              status={row?.status ?? null}
              dueAt={row?.dueAt ?? null}
              saved={row?.isSaved ?? false}
              now={live.now}
              show="due"
              onOpen={() =>
                mine
                  ? router.push({ pathname: '/notebook/edit', params: { id: item.id } })
                  : router.push({ pathname: '/word/[id]', params: { id: item.id } })
              }
              onToggleSave={mine ? undefined : () => toggleSave(item, row?.isSaved ?? false)}
            />
          );
        }}
        ItemSeparatorComponent={Separator}
        ListHeaderComponent={
          <View style={styles.intro}>
            <Text variant="bodySm" color="text2">
              {words.length} kelime. Her biri 10 gün boyunca aralıklarla (1., 2., 4., 7. ve 10. gün) sorulur; süre
              bitince listeden çıkar. Arada çalışmak sırayı değiştirmez.
            </Text>
            <Button
              label={batch.length < words.length ? `İlk ${batch.length} kelimeyi çalış` : 'Bu kelimeleri çalış'}
              icon={RotateCcw}
              size="lg"
              fullWidth
              onPress={() =>
                router.push({ pathname: '/review', params: { ids: batch.map((w) => w.id).join(',') } })
              }
            />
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
    gap: spacing[3],
    paddingHorizontal: screenPadding,
    paddingTop: spacing[2],
    paddingBottom: spacing[4],
  },
  list: { paddingBottom: spacing[7] },
});
