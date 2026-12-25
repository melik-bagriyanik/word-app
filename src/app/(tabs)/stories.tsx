import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { LevelPicker } from '@/components/story/LevelPicker';
import { StoryRow } from '@/components/story/StoryRow';
import {
  describeQuota,
  formatResetTime,
  STORY_GENRES,
  STORY_LENGTHS,
  storyLevelFor,
} from '@/components/story/storyOptions';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Chip';
import { Divider } from '@/components/ui/Divider';
import { EmptyState } from '@/components/ui/EmptyState';
import { BookOpen, CircleAlert, RotateCcw, Sparkles } from '@/components/ui/Icon';
import { Screen } from '@/components/ui/Screen';
import { Skeleton } from '@/components/ui/Skeleton';
import { Text } from '@/components/ui/Text';
import { showToast } from '@/components/ui/Toast';
import { PoolWordRow } from '@/components/word/PoolWordRow';
import { WordSheet } from '@/components/word/WordSheet';
import { MAX_STORY_WORDS, MIN_STORY_WORDS } from '@/constants/story';
import { getWordsByIds as wordsByIds, isNotebookWord } from '@/data/words';
import { useLive } from '@/db';
import { savedWords, strugglingWordIds } from '@/db/progress';
import { track } from '@/lib/analytics';
import {
  fetchStoryQuota,
  generateStory,
  isStoryBackendConfigured,
  STORY_ERROR_MESSAGES,
  StoryGenerationError,
  type StoryQuota,
} from '@/services/storyGenerator';
import { useSettingsStore, useStoryStore } from '@/store';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { StoryLevel } from '@/types/story';
import type { Word } from '@/types/word';

/** The picker offers at most this many of each kind. */
const STRUGGLING_SHOWN = 20;
const SAVED_SHOWN = 20;
/** The recommendation is the default (plan screen 9): the five hardest words. */
const DEFAULT_PICK = 5;

/**
 * The words a story can use. Notebook words stay out: a story leans on a
 * word's example sentence and its translation, and the notebook has neither
 * for most entries.
 */
function getWordsByIds(ids: readonly string[]) {
  return wordsByIds(ids).filter((w) => !isNotebookWord(w));
}

function unique(ids: readonly string[]): string[] {
  return [...new Set(ids)];
}

/** `?words=a,b,c` from the saved list or the review summary. */
function parseIdList(value: string | string[] | undefined): string[] {
  const raw = Array.isArray(value) ? value.join(',') : (value ?? '');
  return unique(
    raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  );
}

/**
 * Tab 3 — the story generator (plan screen 9). Words the learner keeps
 * missing, plus the ones they saved, become a short story at their level.
 * The five hardest are picked already: the recommendation is the default.
 */
export default function StoriesScreen() {
  const router = useRouter();
  const { c } = useTheme();
  const params = useLocalSearchParams<{ words?: string }>();
  const paramKey = params.words ?? '';

  const learnerLevel = useSettingsStore((s) => s.level);
  const length = useSettingsStore((s) => s.storyLength);
  const update = useSettingsStore((s) => s.update);
  const stories = useStoryStore((s) => s.stories);
  const addStory = useStoryStore((s) => s.addStory);

  const sources = useLive(
    (sql) => ({
      struggling: strugglingWordIds(sql, STRUGGLING_SHOWN),
      saved: savedWords(sql)
        .slice(0, SAVED_SHOWN)
        .map((s) => s.wordId),
    }),
    [],
  );

  // Words asked for by the screen that sent the learner here come first, and
  // are the whole selection.
  const requested = getWordsByIds(parseIdList(params.words))
    .slice(0, MAX_STORY_WORDS)
    .map((w) => w.id);
  const strugglingSet = new Set(sources.struggling);
  const savedSet = new Set(sources.saved);
  const defaultIds =
    requested.length > 0
      ? requested
      : getWordsByIds(unique([...sources.struggling, ...sources.saved]))
          .slice(0, DEFAULT_PICK)
          .map((w) => w.id);

  // The learner's own picks, remembered per hand-off: new `?words=` start over.
  const [picked, setPicked] = useState<{ key: string; ids: string[] } | null>(null);
  const selectedIds = picked !== null && picked.key === paramKey ? picked.ids : defaultIds;
  const selectedSet = new Set(selectedIds);
  const selectedWords = getWordsByIds(selectedIds);
  const poolWords = getWordsByIds(unique([...requested, ...sources.struggling, ...sources.saved, ...selectedIds]));

  const [level, setLevel] = useState<StoryLevel | null>(null);
  const storyLevel = level ?? storyLevelFor(learnerLevel);
  const [genre, setGenre] = useState<string | null>(null);
  const [sheetWord, setSheetWord] = useState<Word | null>(null);

  const [generating, setGenerating] = useState(false);
  const [failure, setFailure] = useState<StoryGenerationError | null>(null);
  const inFlight = useRef<AbortController | null>(null);
  // Leaving the screen for good abandons the request.
  useEffect(() => () => inFlight.current?.abort(), []);

  const [quota, setQuota] = useState<StoryQuota | null>(null);
  const [quotaChecked, setQuotaChecked] = useState(!isStoryBackendConfigured);
  const refreshQuota = useCallback(() => {
    let alive = true;
    if (isStoryBackendConfigured) {
      void fetchStoryQuota().then((next) => {
        if (alive) {
          setQuota(next);
          setQuotaChecked(true);
        }
      });
    }
    return () => {
      alive = false;
    };
  }, []);
  useFocusEffect(refreshQuota);

  const quotaInfo = describeQuota({
    configured: isStoryBackendConfigured,
    checked: quotaChecked,
    quota,
    now: Date.now(),
  });
  const tooFew = selectedWords.length < MIN_STORY_WORDS;
  const full = selectedIds.length >= MAX_STORY_WORDS;

  function toggle(id: string) {
    const next = selectedSet.has(id)
      ? selectedIds.filter((x) => x !== id)
      : full
        ? selectedIds
        : [...selectedIds, id];
    setPicked({ key: paramKey, ids: next });
  }

  function cancel() {
    inFlight.current?.abort();
  }

  async function create() {
    if (generating || tooFew || quotaInfo.exhausted) {
      return;
    }
    const controller = new AbortController();
    inFlight.current = controller;
    setGenerating(true);
    setFailure(null);
    const started = Date.now();
    const words = selectedWords;

    try {
      const { story, remaining } = await generateStory({
        words,
        level: storyLevel,
        length,
        genre,
        signal: controller.signal,
      });
      addStory(story);
      track('story_generated', {
        source: story.source,
        sample_reason: story.sampleReason ?? null,
        cached: story.cached ?? false,
        words: words.length,
        level: storyLevel,
        length,
        genre: genre !== null,
        ms: Date.now() - started,
      });
      if (remaining !== null) {
        setQuota((q) => (q ? { ...q, remaining, used: Math.max(q.used, q.limit - remaining) } : q));
      } else {
        refreshQuota();
      }
      if (story.sampleReason === 'not-written') {
        showToast('Yapay zekâ bu kez hikâyeyi yazamadı; yerine örnek bir hikâye açtık. Hakkından düşmedi.', {
          duration: 6000,
        });
      }
      router.push({ pathname: '/story/[id]', params: { id: story.id } });
    } catch (error) {
      const err =
        error instanceof StoryGenerationError
          ? error
          : new StoryGenerationError('server', STORY_ERROR_MESSAGES.server, { cause: error });
      if (err.kind !== 'cancelled') {
        setFailure(err);
        track('story_failed', { kind: err.kind, words: words.length, level: storyLevel, length });
        if (err.kind === 'quota') {
          refreshQuota();
        }
      }
    } finally {
      if (inFlight.current === controller) {
        inFlight.current = null;
      }
      setGenerating(false);
    }
  }

  const failureText =
    failure?.kind === 'quota' && failure.resetsAt !== null
      ? `${failure.message} Yenilenme: ${formatResetTime(failure.resetsAt, Date.now())}.`
      : failure?.message;

  return (
    <Screen edges="top">
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.intro}>
          <Text variant="title">Hikâyeler</Text>
          <Text variant="bodySm" color="text2">
            Zorlandığın kelimeler, seviyene göre yazılmış kısa bir hikâyede karşına çıksın.
          </Text>
        </View>

        {poolWords.length === 0 ? (
          <Card>
            <View style={styles.empty}>
              <EmptyState
                icon={BookOpen}
                title="Hikâye için kelime yok"
                description="Destede “Bilmiyorum” dediğin ve kaydettiğin kelimeler burada toplanır. Birkaç kart çöz, sonra onlarla bir hikâye oluştur."
                actionLabel="Öğrenmeye başla"
                onAction={() => router.navigate('/learn')}
              />
            </View>
          </Card>
        ) : (
          <>
            <View style={styles.section}>
              <View style={styles.sectionHead}>
                <Text variant="heading">Kelimeler</Text>
                <Text
                  variant="numberSm"
                  color={tooFew ? 'text3' : 'accent'}
                  accessibilityLabel={`${selectedWords.length} kelime seçili, en fazla ${MAX_STORY_WORDS}`}>
                  {selectedWords.length}/{MAX_STORY_WORDS}
                </Text>
              </View>
              <Text variant="caption" color="text3">
                Hikâyede geçecek kelimeleri seç. En zorlandıkların seçili geldi.
              </Text>
              <View>
                {poolWords.map((word, i) => {
                  const selected = selectedSet.has(word.id);
                  return (
                    <Fragment key={word.id}>
                      {i > 0 ? <Divider inset={22 + 48 + spacing[3] * 2} /> : null}
                      <PoolWordRow
                        word={word}
                        selected={selected}
                        locked={generating || (!selected && full)}
                        reason={
                          strugglingSet.has(word.id)
                            ? 'Zorlandığın kelime'
                            : savedSet.has(word.id)
                              ? 'Kaydettiğin kelime'
                              : 'Senin seçtiğin'
                        }
                        onToggle={() => toggle(word.id)}
                        onInfo={() => setSheetWord(word)}
                      />
                    </Fragment>
                  );
                })}
              </View>
            </View>

            <Card>
              <View style={styles.options}>
                <View style={styles.option}>
                  <Text variant="label" color="text3">
                    Uzunluk
                  </Text>
                  <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel="Hikâye uzunluğu">
                    {STORY_LENGTHS.map((l) => (
                      <Chip
                        key={l.value}
                        label={l.label}
                        selected={l.value === length}
                        onPress={generating ? undefined : () => update({ storyLength: l.value })}
                      />
                    ))}
                  </View>
                </View>

                <View style={styles.option}>
                  <Text variant="label" color="text3">
                    Seviye
                  </Text>
                  <LevelPicker value={storyLevel} onChange={setLevel} disabled={generating} />
                </View>

                <View style={styles.option}>
                  <Text variant="label" color="text3">
                    Tür · isteğe bağlı
                  </Text>
                  <View style={styles.chips} accessibilityLabel="Hikâye türü">
                    {STORY_GENRES.map((g) => (
                      <Chip
                        key={g.value}
                        label={g.label}
                        selected={g.value === genre}
                        onPress={
                          generating ? undefined : () => setGenre((current) => (current === g.value ? null : g.value))
                        }
                      />
                    ))}
                  </View>
                </View>
              </View>
            </Card>

            {failure && failureText ? (
              <Card>
                <View style={styles.failure} accessibilityLiveRegion="polite">
                  <View style={styles.failureRow}>
                    <CircleAlert color={c.unknown} size={20} strokeWidth={2} />
                    <Text variant="bodySm" style={styles.grow}>
                      {failureText}
                    </Text>
                  </View>
                  {failure.retryable ? (
                    <Button label="Tekrar dene" icon={RotateCcw} variant="secondary" onPress={create} />
                  ) : null}
                </View>
              </Card>
            ) : null}

            {generating ? (
              <Card>
                <View style={styles.generating} accessible accessibilityLiveRegion="polite">
                  <Skeleton width="55%" height={22} />
                  <Skeleton />
                  <Skeleton />
                  <Skeleton width="88%" />
                  <Skeleton width="64%" />
                  <Text variant="bodySm" color="text2">
                    {isStoryBackendConfigured
                      ? 'Hikâyen yazılıyor… Genelde 10–30 saniye sürer.'
                      : 'Örnek hikâye hazırlanıyor…'}
                  </Text>
                  <Button label="İptal" variant="ghost" onPress={cancel} />
                </View>
              </Card>
            ) : (
              <View style={styles.cta}>
                <Button
                  label="Hikâye oluştur"
                  icon={Sparkles}
                  size="lg"
                  fullWidth
                  disabled={tooFew || quotaInfo.exhausted}
                  onPress={create}
                  accessibilityHint={tooFew ? `En az ${MIN_STORY_WORDS} kelime seç` : undefined}
                />
                {tooFew ? (
                  <Text variant="caption" color="learn" center>
                    En az {MIN_STORY_WORDS} kelime seç
                  </Text>
                ) : null}
                <Text variant="caption" color="text3" center>
                  {quotaInfo.text}
                </Text>
              </View>
            )}
          </>
        )}

        {stories.length > 0 ? (
          <View style={styles.section}>
            <Text variant="heading">Hikâyelerin</Text>
            <View>
              {stories.map((story, i) => (
                <Fragment key={story.id}>
                  {i > 0 ? <Divider /> : null}
                  <StoryRow
                    story={story}
                    onPress={() => router.push({ pathname: '/story/[id]', params: { id: story.id } })}
                  />
                </Fragment>
              ))}
            </View>
          </View>
        ) : null}
      </ScrollView>

      <WordSheet word={sheetWord} onClose={() => setSheetWord(null)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { gap: spacing[6], paddingTop: spacing[2], paddingBottom: spacing[7] },
  intro: { gap: spacing[1] },
  empty: { paddingVertical: spacing[5] },
  section: { gap: spacing[2] },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  options: { gap: spacing[5] },
  option: { gap: spacing[2] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2] },
  failure: { gap: spacing[3] },
  failureRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing[3] },
  grow: { flex: 1 },
  generating: { gap: spacing[3] },
  cta: { gap: spacing[2] },
});
