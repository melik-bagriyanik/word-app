import { FlashList } from '@shopify/flash-list';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { SavedFilters } from '@/components/saved/SavedFilters';
import { SAVED_THUMB, SavedRow } from '@/components/saved/SavedRow';
import { SelectionBar } from '@/components/saved/SelectionBar';
import { Divider } from '@/components/ui/Divider';
import { EmptyState } from '@/components/ui/EmptyState';
import { Bookmark, SearchX } from '@/components/ui/Icon';
import { Pressable } from '@/components/ui/Pressable';
import { Screen } from '@/components/ui/Screen';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Text } from '@/components/ui/Text';
import { showToast } from '@/components/ui/Toast';
import { getWordById, LEVEL_ORDER } from '@/data/words';
import { db, useLive } from '@/db';
import { savedUserWords } from '@/db/progress';
import {
  arrangeSaved,
  isFiltered,
  NO_FILTER,
  savedFacets,
  STORY_MAX_WORDS,
  type SavedEntry,
  type SavedFilter,
} from '@/lib/savedList';
import { screenPadding, spacing } from '@/theme/tokens';

/**
 * Saved words (plan §6, screen 7): the learner's own shortlist, and the main
 * road into the story feature — pick a few, "Bu kelimelerle hikâye".
 */
export default function SavedScreen() {
  const router = useRouter();
  const [filter, setFilter] = useState<SavedFilter>(NO_FILTER);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  // An undone unsave puts the word back where it was in the list, not on top.
  const [restoredAt, setRestoredAt] = useState<Record<string, number>>({});

  const live = useLive((sql) => ({ rows: savedUserWords(sql), now: Date.now() }), []);
  const entries: SavedEntry[] = live.rows.flatMap((row) => {
    const word = getWordById(row.wordId);
    return word
      ? [{ word, savedAt: restoredAt[row.wordId] ?? row.savedAt ?? 0, status: row.status, dueAt: row.dueAt }]
      : [];
  });

  const facets = savedFacets(entries, LEVEL_ORDER);
  // A filter whose last word was unsaved stops filtering rather than hiding everything.
  const effective: SavedFilter = {
    sort: filter.sort,
    level: filter.level !== null && facets.levels.includes(filter.level) ? filter.level : null,
    category: filter.category !== null && facets.categories.includes(filter.category) ? filter.category : null,
  };
  const visible = arrangeSaved(entries, effective);
  const picked = selected.filter((id) => entries.some((e) => e.word.id === id));

  const stopSelecting = () => {
    setSelecting(false);
    setSelected([]);
  };

  const toggle = (id: string) => {
    if (picked.includes(id)) {
      setSelected(picked.filter((x) => x !== id));
    } else if (picked.length >= STORY_MAX_WORDS) {
      showToast(`Bir hikâye en fazla ${STORY_MAX_WORDS} kelimeyle yazılır.`, { duration: 2400 });
    } else {
      setSelected([...picked, id]);
    }
  };

  const unsave = (entry: SavedEntry) => {
    const { id, word } = entry.word;
    db.setSaved(id, false);
    showToast(`“${word}” kaydedilenlerden çıkarıldı`, {
      actionLabel: 'Geri al',
      onAction: () => {
        db.setSaved(id, true);
        setRestoredAt((prev) => ({ ...prev, [id]: entry.savedAt }));
      },
    });
  };

  const startStory = () => {
    const ids = picked;
    stopSelecting();
    // Back to the tabs rather than a second tab bar on top of this screen; the generator
    // starts over for each new ?words= hand-off.
    router.dismissTo({ pathname: '/stories', params: { words: ids.join(',') } });
  };

  const headerRight =
    entries.length > 0 ? (
      <Pressable
        onPress={selecting ? stopSelecting : () => setSelecting(true)}
        accessibilityRole="button"
        accessibilityLabel={selecting ? 'Seçimi bitir' : 'Hikâye için kelime seç'}
        style={styles.headerButton}>
        <Text variant="button" color="accent">
          {selecting ? 'Vazgeç' : 'Seç'}
        </Text>
      </Pressable>
    ) : null;

  return (
    <Screen bleed>
      <View style={styles.header}>
        <ScreenHeader title="Kaydedilenler" right={headerRight} />
      </View>

      {entries.length === 0 ? (
        <View style={styles.empty}>
          <EmptyState
            icon={Bookmark}
            title="Henüz kaydettiğin kelime yok"
            description="Bir kartın köşesindeki yer imine dokunarak kelimeyi buraya ekle. Kaydettiklerinden seçip onlarla kısa bir hikâye de oluşturabilirsin."
            actionLabel="Kelime öğrenmeye başla"
            // Back to the tabs underneath, not a second tab bar on top.
            onAction={() => router.dismissTo('/learn')}
          />
        </View>
      ) : (
        <>
          <SavedFilters
            filter={effective}
            levels={facets.levels}
            categories={facets.categories}
            onChange={setFilter}
          />
          <Text variant="caption" color="text3" style={styles.count}>
            {isFiltered(effective)
              ? `${entries.length} kelimeden ${visible.length} tanesi`
              : `${entries.length} kelime`}
            {selecting ? '' : ' · kaldırmak için sola kaydır'}
          </Text>
          <FlashList
            data={visible}
            keyExtractor={(e) => e.word.id}
            extraData={{ selecting, picked, now: live.now }}
            renderItem={({ item }) => (
              <SavedRow
                // Keyed by word so a recycled row never shows another word's swipe state.
                key={item.word.id}
                entry={item}
                now={live.now}
                selecting={selecting}
                selected={picked.includes(item.word.id)}
                onOpen={() => router.push({ pathname: '/word/[id]', params: { id: item.word.id } })}
                onToggleSelect={() => toggle(item.word.id)}
                onStartSelect={() => {
                  setSelecting(true);
                  setSelected([item.word.id]);
                }}
                onUnsave={() => unsave(item)}
              />
            )}
            ItemSeparatorComponent={Separator}
            ListEmptyComponent={
              <View style={styles.filteredEmpty}>
                <EmptyState
                  icon={SearchX}
                  title="Bu filtreye uyan kelime yok"
                  actionLabel="Filtreleri temizle"
                  onAction={() => setFilter({ ...NO_FILTER, sort: filter.sort })}
                />
              </View>
            }
            contentContainerStyle={styles.list}
            showsVerticalScrollIndicator={false}
          />
          {selecting ? <SelectionBar count={picked.length} onStory={startStory} /> : null}
        </>
      )}
    </Screen>
  );
}

function Separator() {
  return <Divider inset={screenPadding + SAVED_THUMB + spacing[3]} />;
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: screenPadding },
  headerButton: { minWidth: 44, alignItems: 'flex-end' },
  empty: { flex: 1, paddingHorizontal: screenPadding },
  count: { paddingHorizontal: screenPadding, paddingBottom: spacing[2] },
  list: { paddingBottom: spacing[7] },
  filteredEmpty: { paddingTop: spacing[7], paddingHorizontal: screenPadding },
});
