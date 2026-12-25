import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';

import { SwipeDeck, type SwipeDeckHandle } from '@/components/deck/SwipeDeck';
import { Button } from '@/components/ui/Button';
import { Check, CircleCheck, ListChecks, Plus, RotateCcw, Sparkles, Undo2, X } from '@/components/ui/Icon';
import { Pressable } from '@/components/ui/Pressable';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Screen } from '@/components/ui/Screen';
import { Text } from '@/components/ui/Text';
import { showToast } from '@/components/ui/Toast';
import { WordCard } from '@/components/word/WordCard';
import { getWordById } from '@/data/words';
import { db, useLive } from '@/db';
import { getUserWord } from '@/db/progress';
import { useToday } from '@/hooks/useToday';
import { speak, stopSpeaking } from '@/services/speech';
import { currentCard, isFinished, remainingCount, upcoming } from '@/srs/session';
import { useDeckStore } from '@/store/useDeckStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

/** Cards that show the "dokun: ayrıntı · kaydır: cevapla" hint (plan §6: first 3 only). */
const HINT_CARDS = 3;

/** How long the line under the buttons offers to undo the last answer. */
const UNDO_MS = 5000;

/**
 * Tab 2 — the deck (plan §6, screen 5). New words only, swiped right for
 * "biliyorum" and left for "bilmiyorum"; either way the word leaves the deck,
 * and a missed one goes to Bilmediklerim (/unknown) and its ten-day drill.
 * Two buttons under the stack do the same for one-handed and assistive-tech
 * use. Every answer is a local transaction, undoable for a few seconds from
 * the line under the buttons.
 */
export default function LearnScreen() {
  const router = useRouter();
  const { c } = useTheme();
  const deck = useRef<SwipeDeckHandle>(null);

  const session = useDeckStore((s) => s.session);
  const goalMetNow = useDeckStore((s) => s.goalMetNow);
  const ensure = useDeckStore((s) => s.ensure);
  const refresh = useDeckStore((s) => s.refresh);
  const answer = useDeckStore((s) => s.answer);
  const undo = useDeckStore((s) => s.undo);
  const dismissGoalBanner = useDeckStore((s) => s.dismissGoalBanner);

  const showTranslations = useSettingsStore((s) => s.showTranslations);
  const haptics = useSettingsStore((s) => s.haptics);
  const autoPronounce = useSettingsStore((s) => s.autoPronounce);
  const hintsShown = useSettingsStore((s) => s.cardHintsShown);
  const noteHint = useSettingsStore((s) => s.noteCardHintShown);

  const today = useToday();
  const [returnFrom, setReturnFrom] = useState<1 | -1 | undefined>(undefined);
  // The last answer and its undo, shown in the line under the buttons. A
  // floating toast here sat on the buttons' edge and caught the next tap.
  const [lastAnswer, setLastAnswer] = useState<{ id: number; text: string } | null>(null);
  const answerCount = useRef(0);
  useEffect(() => {
    if (!lastAnswer) {
      return;
    }
    const timer = setTimeout(() => setLastAnswer(null), UNDO_MS);
    return () => clearTimeout(timer);
  }, [lastAnswer]);

  // Build the sitting on first focus, and drop cards answered elsewhere since.
  useFocusEffect(
    useCallback(() => {
      ensure();
      refresh();
    }, [ensure, refresh]),
  );

  const front = session ? currentCard(session) : undefined;
  const frontWord = front ? getWordById(front.wordId) : undefined;
  const items = session ? upcoming(session, 3) : [];

  // When the card came up, for the hesitation signal in review_events.
  const shownAt = useRef(Date.now());
  const frontKey = front?.key;
  useEffect(() => {
    shownAt.current = Date.now();
    if (frontKey && autoPronounce && frontWord) {
      speak(frontWord.word, `word:${frontWord.id}`);
    }
    // Only when the front card changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frontKey]);

  // Warm the next few photos so they are decoded before they reach the front.
  const prefetchKey = session ? upcoming(session, 6).map((card) => card.wordId).join(',') : '';
  useEffect(() => {
    const urls = prefetchKey
      .split(',')
      .map((id) => getWordById(id)?.imageUrl)
      .filter((u): u is string => Boolean(u));
    if (urls.length > 0) {
      void Image.prefetch(urls, 'memory-disk');
    }
  }, [prefetchKey]);

  function onCommit(direction: 1 | -1) {
    const word = frontWord;
    stopSpeaking();
    const result = answer(direction === 1, Date.now() - shownAt.current);
    if (!result || !word) {
      return;
    }
    if (hintsShown < HINT_CARDS) {
      noteHint();
    }
    setReturnFrom(undefined);
    answerCount.current += 1;
    setLastAnswer({
      id: answerCount.current,
      text: direction === 1 ? `“${word.word}” — biliyorum` : `“${word.word}” Bilmediklerim'e eklendi`,
    });
  }

  function undoLast() {
    setLastAnswer(null);
    const last = undo();
    if (last) {
      setReturnFrom(last.direction);
    }
  }

  const finished = !session || isFinished(session);
  const left = session ? remainingCount(session) : 0;

  return (
    <Screen edges="top">
      <View style={styles.header}>
        <View style={styles.headerRow}>
          <Text variant="title">Öğren</Text>
          <View style={styles.headerMeta}>
            {today.struggling > 0 ? (
              <Pressable
                onPress={() => router.push('/unknown')}
                hitSlop={12}
                style={styles.headerLink}
                accessibilityRole="button"
                accessibilityLabel={`Bilmediklerim: ${today.struggling} kelime`}>
                <Text variant="bodySm" color="accent">
                  Bilmediklerim · {today.struggling}
                </Text>
              </Pressable>
            ) : null}
            <Text
              variant="numberSm"
              color={today.goalMet ? 'know' : 'text2'}
              accessibilityLabel={`Günlük hedef: ${today.goal} kartın ${Math.min(today.cards, today.goal)} tanesi`}>
              {Math.min(today.cards, today.goal)} / {today.goal}
            </Text>
          </View>
        </View>
        <ProgressBar progress={today.goal > 0 ? today.cards / today.goal : 0} tone={today.goalMet ? 'know' : 'accent'} />
      </View>

      {goalMetNow && !finished ? (
        <Animated.View
          entering={FadeIn.duration(200)}
          exiting={FadeOut.duration(180)}
          style={[styles.banner, { backgroundColor: c.surface2, borderColor: c.line }]}>
          <CircleCheck color={c.know} size={20} strokeWidth={2} />
          <Text variant="bodySm" style={styles.grow}>
            Günlük hedef tamam. İstersen devam et.
          </Text>
          <Pressable
            onPress={dismissGoalBanner}
            accessibilityRole="button"
            accessibilityLabel="Bildirimi kapat"
            style={styles.bannerClose}>
            <X color={c.text3} size={18} strokeWidth={2} />
          </Pressable>
        </Animated.View>
      ) : null}

      {finished ? (
        <>
          <DeckComplete
            goalMet={today.goalMet}
            due={today.due}
            struggling={today.struggling}
            storyPool={today.storyPool}
            streak={today.streak.current}
          />
          {lastAnswer ? <DeckFooter left={0} lastAnswer={lastAnswer} onUndo={undoLast} /> : null}
        </>
      ) : (
        <>
          <View style={styles.deck}>
            <SwipeDeck
              ref={deck}
              items={items}
              position={session?.position ?? 0}
              returnFrom={returnFrom}
              haptics={haptics}
              onCommit={onCommit}
              renderCard={(key) => {
                const card = items.find((i) => i.key === key);
                const word = card ? getWordById(card.wordId) : undefined;
                if (!card || !word) {
                  return null;
                }
                return (
                  <DeckWordCard
                    wordId={word.id}
                    showHint={card.key === front?.key && hintsShown < HINT_CARDS}
                    showTranslation={showTranslations}
                    onOpen={() => router.push({ pathname: '/word/[id]', params: { id: word.id } })}
                  />
                );
              }}
            />
          </View>

          <View style={styles.actions}>
            <View style={styles.action}>
              <Button
                label="Bilmiyorum"
                tone="unknown"
                icon={X}
                size="lg"
                fullWidth
                accessibilityHint="Kelime Bilmediklerim listesine eklenir ve 10 gün boyunca aralıklarla sorulur"
                onPress={() => deck.current?.swipe(-1)}
              />
            </View>
            <View style={styles.action}>
              <Button
                label="Biliyorum"
                tone="know"
                icon={Check}
                size="lg"
                fullWidth
                accessibilityHint="Kelime daha sonra tekrar sorulur"
                onPress={() => deck.current?.swipe(1)}
              />
            </View>
          </View>
          <DeckFooter left={left} lastAnswer={lastAnswer} onUndo={undoLast} />
        </>
      )}
    </Screen>
  );
}

/**
 * The line under the answer buttons: how many cards are left, or for a few
 * seconds after an answer, what happened and "Geri al". It is part of the
 * layout, not an overlay, so the buttons above it always take the tap. The
 * undo has no extra touch slop for the same reason.
 */
function DeckFooter({
  left,
  lastAnswer,
  onUndo,
}: {
  left: number;
  lastAnswer: { id: number; text: string } | null;
  onUndo: () => void;
}) {
  const { c } = useTheme();
  if (!lastAnswer) {
    return (
      <View style={styles.footer}>
        <Text variant="caption" color="text3" center style={styles.grow}>
          Bu turda {left} kart kaldı
        </Text>
      </View>
    );
  }
  return (
    <Animated.View key={lastAnswer.id} entering={FadeIn.duration(160)} style={styles.footer} accessibilityLiveRegion="polite">
      <Text variant="bodySm" color="text2" numberOfLines={1} style={styles.grow}>
        {lastAnswer.text}
      </Text>
      <Pressable
        onPress={onUndo}
        hitSlop={0}
        accessibilityRole="button"
        accessibilityLabel="Son cevabı geri al"
        style={styles.undo}>
        <Undo2 color={c.accent} size={16} strokeWidth={2} />
        <Text variant="button" color="accent">
          Geri al
        </Text>
      </Pressable>
    </Animated.View>
  );
}

/** One card in the stack, with its own live saved flag. */
function DeckWordCard({
  wordId,
  showHint,
  showTranslation,
  onOpen,
}: {
  wordId: string;
  showHint: boolean;
  showTranslation: boolean;
  onOpen: () => void;
}) {
  const word = getWordById(wordId);
  const saved = useLive((sql) => getUserWord(sql, wordId)?.isSaved ?? false, [wordId]);
  if (!word) {
    return null;
  }
  return (
    <WordCard
      word={word}
      onOpen={onOpen}
      saved={saved}
      onToggleSave={() => {
        db.setSaved(wordId, !saved);
        showToast(saved ? 'Kaydedilenlerden çıkarıldı' : 'Kaydedildi', { duration: 1800 });
      }}
      showHint={showHint}
      showTranslation={showTranslation}
    />
  );
}

function DeckComplete({
  goalMet,
  due,
  struggling,
  storyPool,
  streak,
}: {
  goalMet: boolean;
  due: number;
  struggling: number;
  /** Bilmediklerim without the notebook's words, which a story can't use. */
  storyPool: number;
  streak: number;
}) {
  const router = useRouter();
  const { c } = useTheme();
  const more = useDeckStore((s) => s.more);

  let title: string;
  let description: string;
  if (goalMet) {
    title = 'Bugünlük bu kadar';
    description =
      streak > 1
        ? `Hedefini tamamladın; serin ${streak} gün oldu. Yarın kaldığın yerden devam edersin.`
        : 'Hedefini tamamladın. Yarın kaldığın yerden devam edersin.';
  } else {
    title = 'Bu tur bitti';
    description = 'Bu turdaki kartları bitirdin. İstersen birkaç yeni kelimeyle devam et.';
  }

  function addMore() {
    const added = more(5);
    if (added === 0) {
      showToast('Şimdilik yeni kelime kalmadı.');
    }
  }

  return (
    <View style={styles.complete}>
      <Sparkles color={goalMet ? c.know : c.accent} size={36} strokeWidth={1.5} />
      <Text variant="title" center>
        {title}
      </Text>
      <Text variant="bodySm" color="text2" center style={styles.completeText}>
        {description}
      </Text>
      <View style={styles.completeActions}>
        {due > 0 ? (
          <Button label={`${due} kelime tekrar zamanı geldi`} icon={RotateCcw} size="lg" fullWidth onPress={() => router.push('/review')} />
        ) : null}
        {struggling > 0 ? (
          <Button
            label={`Bilmediklerim (${struggling})`}
            icon={ListChecks}
            variant={due > 0 ? 'secondary' : 'primary'}
            size="lg"
            fullWidth
            onPress={() => router.push('/unknown')}
          />
        ) : null}
        {storyPool >= 5 ? (
          <Button
            label="Zorlandıklarınla hikâye oluştur"
            icon={Sparkles}
            variant="secondary"
            size="lg"
            fullWidth
            onPress={() => router.navigate('/(tabs)/stories')}
          />
        ) : null}
        <Button label="Biraz daha (5 kelime)" icon={Plus} variant="ghost" size="lg" fullWidth onPress={addMore} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { gap: spacing[3], paddingTop: spacing[2], paddingBottom: spacing[4] },
  headerRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  headerMeta: { flexDirection: 'row', alignItems: 'baseline', gap: spacing[4] },
  headerLink: { minHeight: 0 },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    paddingLeft: spacing[4],
    borderRadius: radius.control,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: spacing[3],
  },
  bannerClose: { width: 44, alignItems: 'center' },
  deck: { flex: 1 },
  actions: { flexDirection: 'row', gap: spacing[3], paddingTop: spacing[4] },
  action: { flex: 1 },
  // Fixed: the line changes between the count and the undo without moving the deck.
  footer: { height: 44, flexDirection: 'row', alignItems: 'center', gap: spacing[3], marginTop: spacing[1] },
  undo: { flexDirection: 'row', alignItems: 'center', gap: spacing[1], paddingHorizontal: spacing[2] },
  complete: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing[3] },
  completeText: { maxWidth: 320 },
  completeActions: { alignSelf: 'stretch', gap: spacing[3], marginTop: spacing[4] },
  grow: { flex: 1 },
});
