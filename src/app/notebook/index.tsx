import { FlashList } from '@shopify/flash-list';
import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { statusBadgeLabel, WordStatusBadge } from '@/components/browse/WordStatusBadge';
import { Button } from '@/components/ui/Button';
import { Divider } from '@/components/ui/Divider';
import { EmptyState } from '@/components/ui/EmptyState';
import { NotebookPen, Plus, RotateCcw } from '@/components/ui/Icon';
import { Pressable } from '@/components/ui/Pressable';
import { Screen } from '@/components/ui/Screen';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Text } from '@/components/ui/Text';
import { WordImage } from '@/components/word/WordImage';
import { useLive } from '@/db';
import { listNotebook, toWord, type NotebookEntry } from '@/db/notebook';
import { getUserWordMap } from '@/db/progress';
import { REVIEW_CAP } from '@/srs/queue';
import { radius, screenPadding, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { UserWord } from '@/types/srs';

const THUMB = 52;

/**
 * Kelime defterim: words the learner met somewhere else and wrote down
 * (src/db/notebook.ts). Each one is asked in Tekrar like any other word,
 * through the ten-day drill, from the day after it was written down. Newest
 * first; a tap opens the entry to change or delete it.
 */
export default function NotebookScreen() {
  const router = useRouter();
  const { c } = useTheme();
  const live = useLive(
    (sql) => ({ entries: listNotebook(sql), userWords: getUserWordMap(sql), now: Date.now() }),
    [],
  );
  const add = () => router.push('/notebook/edit');
  const addButton = (
    <Pressable onPress={add} accessibilityRole="button" accessibilityLabel="Deftere kelime ekle" style={styles.add}>
      <Plus color={c.text} size={24} strokeWidth={2} />
    </Pressable>
  );

  if (live.entries.length === 0) {
    return (
      <Screen bleed>
        <View style={styles.header}>
          <ScreenHeader title="Kelime defterim" right={addButton} />
        </View>
        <EmptyState
          icon={NotebookPen}
          title="Defterin boş"
          description="Bir yerde gördüğün kelimeyi anlamıyla buraya not et. Ertesi günden başlayarak 10 gün boyunca Tekrar'da sorulur."
          actionLabel="Kelime ekle"
          onAction={add}
        />
      </Screen>
    );
  }

  // The ones still being learned; a word marked learned waits until it is asked for again.
  const studying = live.entries
    .filter((e) => {
      const status = live.userWords.get(e.id)?.status;
      return status === 'learning' || status === 'review';
    })
    .slice(0, REVIEW_CAP);

  return (
    <Screen bleed>
      <View style={styles.header}>
        <ScreenHeader title="Kelime defterim" right={addButton} />
      </View>
      <FlashList
        data={live.entries}
        keyExtractor={(e) => e.id}
        extraData={live}
        renderItem={({ item }) => (
          <NotebookRow
            entry={item}
            row={live.userWords.get(item.id)}
            now={live.now}
            onOpen={() => router.push({ pathname: '/notebook/edit', params: { id: item.id } })}
          />
        )}
        ItemSeparatorComponent={Separator}
        ListHeaderComponent={
          <View style={styles.intro}>
            <Text variant="bodySm" color="text2">
              {live.entries.length} kelime. Eklediğin kelime ertesi gün Tekrar&apos;da sorulur, sonra 2., 4., 7. ve 10.
              günlerde. Defterin bu telefonda saklanır.
            </Text>
            <Button label="Kelime ekle" icon={Plus} size="lg" fullWidth onPress={add} />
            {studying.length > 0 ? (
              <Button
                label="Defterimi çalış"
                icon={RotateCcw}
                variant="secondary"
                size="lg"
                fullWidth
                accessibilityHint={`Defterindeki ${studying.length} kelimeyi şimdi sorar; tekrar takvimi değişmez`}
                onPress={() =>
                  router.push({ pathname: '/review', params: { ids: studying.map((e) => e.id).join(',') } })
                }
              />
            ) : null}
          </View>
        }
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
      />
    </Screen>
  );
}

/** One entry: its cover, the word and meaning, the note, and when it comes back. */
function NotebookRow({
  entry,
  row,
  now,
  onOpen,
}: {
  entry: NotebookEntry;
  row: UserWord | undefined;
  now: number;
  onOpen: () => void;
}) {
  const badge = { status: row?.status ?? null, dueAt: row?.dueAt ?? null, now, show: 'due' as const };
  return (
    <Pressable
      onPress={onOpen}
      scaleOnPress={false}
      accessibilityRole="button"
      accessibilityLabel={`${entry.word}, ${entry.meaningTr}, ${statusBadgeLabel(badge)}`}
      accessibilityHint="Değiştirmek ya da silmek için açar"
      style={styles.row}>
      <WordImage word={toWord(entry)} variant="thumb" style={styles.thumb} />
      <View style={styles.text}>
        <Text variant="heading" numberOfLines={1}>
          {entry.word}
        </Text>
        <Text variant="bodySm" color="text2" numberOfLines={1}>
          {entry.meaningTr}
        </Text>
        {entry.note ? (
          <Text variant="caption" color="text3" numberOfLines={1}>
            {entry.note}
          </Text>
        ) : null}
      </View>
      <WordStatusBadge {...badge} />
    </Pressable>
  );
}

function Separator() {
  return <Divider inset={screenPadding + THUMB + spacing[3]} />;
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: screenPadding },
  add: { width: 44, height: 44, alignItems: 'flex-end', justifyContent: 'center' },
  intro: {
    gap: spacing[3],
    paddingHorizontal: screenPadding,
    paddingTop: spacing[2],
    paddingBottom: spacing[4],
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    paddingHorizontal: screenPadding,
    paddingVertical: spacing[3],
  },
  thumb: { width: THUMB, height: THUMB, borderRadius: radius.thumb },
  text: { flex: 1 },
  list: { paddingBottom: spacing[7] },
});
