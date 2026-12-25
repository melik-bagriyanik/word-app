import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Keyboard, KeyboardAvoidingView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { AnswerInput } from '@/components/review/AnswerInput';
import { AnswerStatus, type ReviewStatus } from '@/components/review/AnswerStatus';
import { ANSWER_AREA_HEIGHT, GradeButtons } from '@/components/review/GradeButtons';
import { ReviewSummary } from '@/components/review/ReviewSummary';
import { EmptyState } from '@/components/ui/EmptyState';
import { CircleCheck, X } from '@/components/ui/Icon';
import { Pressable } from '@/components/ui/Pressable';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Screen } from '@/components/ui/Screen';
import { Text } from '@/components/ui/Text';
import { showToast } from '@/components/ui/Toast';
import { WordCard } from '@/components/word/WordCard';
import { getWordById, isNotebookWord } from '@/data/words';
import { db, useLive } from '@/db';
import { dueWordIds, getUserWord, nextDueAt } from '@/db/progress';
import { track } from '@/lib/analytics';
import { formatDue } from '@/lib/format';
import { speak, stopSpeaking } from '@/services/speech';
import { checkAnswer, type AnswerCheck } from '@/srs/answerCheck';
import { REVIEW_CAP } from '@/srs/queue';
import {
  describeNext,
  EMPTY_TALLY,
  parseIdsParam,
  recordGrade,
  reviewQueue,
  summarize,
  type ReviewTally,
} from '@/srs/reviewSession';
import { NEW_STATE } from '@/srs/scheduler';
import {
  advance,
  createSession,
  currentCard,
  distinctWords,
  isFinished,
  upcoming,
  type Session,
} from '@/srs/session';
import { getSettings, useSettingsStore } from '@/store/useSettingsStore';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Grade } from '@/types/srs';

/**
 * The review session (plan §6, screen 8): the same card, a different queue
 * and four grades instead of two. `/review` takes what is due; `/review?ids=
 * a,b,c` takes the given words (a story's, Bilmediklerim, a selection of
 * saved ones).
 *
 * Recall first, in writing: the Turkish meaning stays hidden while the
 * learner types it. "Kontrol et" says right or wrong and shows the card's
 * meaning; then the learner grades how hard it was. Every grade is saved the
 * moment it is given, so closing halfway loses nothing. A word is asked once
 * per sitting: a missed one goes into its drill and comes back on the coming
 * days, not a few cards later.
 */
export default function ReviewScreen() {
  const { ids } = useLocalSearchParams<{ ids?: string }>();
  // Built once: answering changes what is due, and the sitting must not
  // reshuffle under the learner's thumb.
  const [start] = useState(() => startSession(ids));
  const close = useClose();

  if (start.session.cards.length === 0) {
    return <ReviewEmpty requested={start.requested} onClose={close} />;
  }
  return <ReviewRun initial={start.session} requested={start.requested} onClose={close} />;
}

function startSession(raw: string | string[] | undefined): { session: Session; requested: boolean } {
  const requested = parseIdsParam(raw);
  const due = requested.length > 0 ? [] : db.read((sql) => dueWordIds(sql, Date.now(), REVIEW_CAP));
  const queue = reviewQueue({ requested, due, exists: (id) => getWordById(id) !== undefined });
  return { session: createSession(queue, new Set(queue)), requested: requested.length > 0 };
}

/** Back where the review was opened from; on a cold deep link, to the tabs. */
function useClose(): () => void {
  const router = useRouter();
  return () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  };
}

/** Where the current card is: waiting for the typed answer, or checked and waiting for a grade. */
type Phase = { kind: 'ask' } | { kind: 'checked'; typed: string; check: AnswerCheck | null };

/**
 * The last grade or "Bir daha sorma", for "Geri al": the sitting as it was,
 * and the database's own undo for what was written.
 */
type LastGrade = {
  text: string;
  session: Session;
  tally: ReviewTally;
  retired: number;
  phase: Phase;
  undo: () => void;
};

function ReviewRun({
  initial,
  requested,
  onClose,
}: {
  initial: Session;
  requested: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const [session, setSession] = useState(initial);
  const [phase, setPhase] = useState<Phase>({ kind: 'ask' });
  const [tally, setTally] = useState<ReviewTally>(EMPTY_TALLY);
  const [last, setLast] = useState<LastGrade | null>(null);
  /** Words set aside with "Bir daha sorma" this sitting, for the summary. */
  const [retired, setRetired] = useState(0);
  // When the current card came up: hesitation is a difficulty signal (review_events.elapsed_ms).
  const shownAt = useRef(0);
  const completionTracked = useRef(false);

  const haptics = useSettingsStore((s) => s.haptics);
  const showTranslations = useSettingsStore((s) => s.showTranslations);
  const autoPronounce = useSettingsStore((s) => s.autoPronounce);

  const card = currentCard(session);
  const word = card ? getWordById(card.wordId) : undefined;
  const finished = isFinished(session);
  const total = session.cards.length;
  const done = session.position;

  const cardKey = card?.key;
  const headword = word?.word;
  const headwordId = word?.id;
  useEffect(() => {
    shownAt.current = Date.now();
    if (cardKey && autoPronounce && headword && headwordId) {
      speak(headword, `word:${headwordId}`);
    }
  }, [cardKey, autoPronounce, headword, headwordId]);

  useEffect(() => stopSpeaking, []);

  // Decode the next photos before they are needed.
  const prefetchKey = upcoming(session, 4)
    .map((c) => c.wordId)
    .join(',');
  useEffect(() => {
    const urls = prefetchKey
      .split(',')
      .map((id) => getWordById(id)?.imageUrl)
      .filter((u): u is string => Boolean(u));
    if (urls.length > 0) {
      void Image.prefetch(urls, 'memory-disk');
    }
  }, [prefetchKey]);

  function check(typed: string) {
    if (!word) {
      return;
    }
    Keyboard.dismiss();
    const result = checkAnswer(typed, word.meaningTr);
    setPhase({ kind: 'checked', typed, check: result });
    setLast(null);
    if (haptics) {
      void Haptics.notificationAsync(
        result.verdict === 'wrong' ? Haptics.NotificationFeedbackType.Error : Haptics.NotificationFeedbackType.Success,
      );
    }
    AccessibilityInfo.announceForAccessibility(
      `${result.verdict === 'wrong' ? 'Yanlış' : 'Doğru'}. ${word.meaningTr}`,
    );
  }

  function reveal() {
    Keyboard.dismiss();
    setPhase({ kind: 'checked', typed: '', check: null });
    setLast(null);
    if (word) {
      AccessibilityInfo.announceForAccessibility(word.meaningTr);
    }
  }

  function grade(g: Grade) {
    if (!card || phase.kind !== 'checked') {
      return;
    }
    stopSpeaking();
    const now = Date.now();
    const result = db.answer({
      wordId: card.wordId,
      grade: g,
      source: 'review',
      elapsedMs: now - shownAt.current,
      dailyGoal: getSettings().dailyGoal,
    });
    track('card_answered', {
      known: g > 0,
      grade: g,
      kind: card.kind,
      source: 'review',
      verdict: phase.check?.verdict ?? 'revealed',
    });
    if (result.goalJustMet) {
      track('goal_met', { cards: result.day.cards });
    }

    const next = advance(session);
    const nextTally = recordGrade(tally, card.wordId, g);
    const name = getWordById(card.wordId)?.word ?? '';
    const what = describeNext(result.undo.before ?? NEW_STATE, g, result.word, now);
    setLast({
      text:
        what.kind === 'drill'
          ? `“${name}” ${what.days} gün boyunca sorulacak`
          : `“${name}” · sonraki tekrar ${what.label}`,
      session,
      tally,
      retired,
      phase,
      undo: () => db.undo(result.undo),
    });
    setSession(next);
    setTally(nextTally);
    setPhase({ kind: 'ask' });
    onAdvanced(next, nextTally);
  }

  /**
   * "Bir daha sorma": the word is marked learned, as "Öğrendim" on its page
   * does, and leaves every review. Not a grade, so it adds nothing to the
   * tally; "Geri al" puts the word back with its schedule, drill and all.
   */
  function retire() {
    if (!card) {
      return;
    }
    Keyboard.dismiss();
    stopSpeaking();
    const undo = db.setStatus(card.wordId, 'learned');
    track('word_retired', { wordId: card.wordId, from: 'review', checked: phase.kind === 'checked' });
    const next = advance(session);
    const name = getWordById(card.wordId)?.word ?? '';
    setLast({
      text: `“${name}” öğrenildi, bir daha sorulmayacak`,
      session,
      tally,
      retired,
      phase,
      undo: () => db.undoStatus(undo),
    });
    setSession(next);
    setRetired(retired + 1);
    setPhase({ kind: 'ask' });
    onAdvanced(next, tally);
  }

  function onAdvanced(next: Session, nextTally: ReviewTally) {
    if (!isFinished(next)) {
      return;
    }
    if (haptics) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
    if (!completionTracked.current) {
      completionTracked.current = true;
      const { retained, forgotten } = summarize(nextTally);
      track('review_completed', {
        words: nextTally.length,
        retained: retained.length,
        forgotten: forgotten.length,
        requested,
      });
    }
  }

  function undoLast() {
    if (!last) {
      return;
    }
    Keyboard.dismiss();
    last.undo();
    setSession(last.session);
    setTally(last.tally);
    setRetired(last.retired);
    // They had checked it already: straight back to the verdict and the grades.
    setPhase(last.phase);
    setLast(null);
  }

  const status: ReviewStatus =
    phase.kind === 'checked'
      ? { kind: 'verdict', typed: phase.typed, check: phase.check }
      : last
        ? { kind: 'answered', text: last.text, onUndo: undoLast }
        : { kind: 'empty' };

  return (
    <Screen>
      <ReviewHeader words={distinctWords(session)} done={done} total={total} onClose={onClose} />

      {finished ? (
        <View style={styles.fill}>
          {last ? <AnswerStatus status={status} /> : null}
          <ReviewSummary
            tally={tally}
            retired={retired}
            onDone={onClose}
            onStory={(wordIds) =>
              // Back to the tabs and into the story generator: a push from this
              // modal would open the tabs underneath it.
              router.dismissTo({ pathname: '/stories', params: { words: wordIds.join(',') } })
            }
          />
        </View>
      ) : (
        // Edge-to-edge Android no longer resizes the window for the keyboard,
        // so the padding is ours on both platforms (Expo's keyboard guide).
        <KeyboardAvoidingView behavior="padding" style={styles.fill}>
          <View style={styles.cardArea}>
            {card && word ? (
              <Animated.View key={card.key} entering={FadeIn.duration(200)} style={styles.fill}>
                <ReviewCard
                  wordId={word.id}
                  hideAnswer={phase.kind === 'ask'}
                  showTranslation={showTranslations}
                  onRetire={retire}
                />
              </Animated.View>
            ) : null}
          </View>
          <View style={styles.answer}>
            <AnswerStatus status={status} />
            {phase.kind === 'checked' && card ? (
              <GradeButtons wordId={card.wordId} onGrade={grade} haptics={haptics} />
            ) : card ? (
              <AnswerInput key={card.key} onCheck={check} onReveal={reveal} />
            ) : null}
          </View>
        </KeyboardAvoidingView>
      )}
    </Screen>
  );
}

function ReviewHeader({
  words,
  done,
  total,
  onClose,
}: {
  words: number;
  done: number;
  total: number;
  onClose: () => void;
}) {
  const { c } = useTheme();
  return (
    <View style={styles.header}>
      <View style={styles.headerRow}>
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Tekrarı kapat"
          accessibilityHint="Verdiğin cevaplar kaydedildi"
          style={styles.close}>
          <X color={c.text} size={24} strokeWidth={2} />
        </Pressable>
        <Text variant="heading" numberOfLines={1} style={styles.title} accessibilityRole="header">
          Tekrar — {words} kelime
        </Text>
        <Text
          variant="numberSm"
          color="text2"
          style={styles.count}
          accessibilityLabel={`${total} kartın ${done} tanesi bitti`}>
          {done}/{total}
        </Text>
      </View>
      <ProgressBar progress={total > 0 ? done / total : 0} label={`${total} kartın ${done} tanesi bitti`} />
    </View>
  );
}

/** The card, with its own live saved flag. */
function ReviewCard({
  wordId,
  hideAnswer,
  showTranslation,
  onRetire,
}: {
  wordId: string;
  hideAnswer: boolean;
  showTranslation: boolean;
  onRetire: () => void;
}) {
  const word = getWordById(wordId);
  const saved = useLive((sql) => getUserWord(sql, wordId)?.isSaved ?? false, [wordId]);
  if (!word) {
    return null;
  }
  return (
    <WordCard
      word={word}
      saved={saved}
      // A notebook word is already the learner's own list; it has no "Kaydet".
      onToggleSave={
        isNotebookWord(word)
          ? undefined
          : () => {
              db.setSaved(wordId, !saved);
              track('word_saved', { wordId, saved: !saved, from: 'review' });
              showToast(saved ? 'Kaydedilenlerden çıkarıldı' : 'Kaydedildi', { duration: 1800 });
            }
      }
      hideAnswer={hideAnswer}
      showTranslation={showTranslation}
      onRetire={onRetire}
    />
  );
}

function ReviewEmpty({ requested, onClose }: { requested: boolean; onClose: () => void }) {
  const router = useRouter();
  const { c } = useTheme();
  const { next, now } = useLive((sql) => {
    const at = Date.now();
    return { now: at, next: nextDueAt(sql, at) };
  }, []);

  let description: string;
  if (requested) {
    description = 'Seçtiğin kelimeler artık sözlükte yok. Bugünün kelimeleriyle devam edebilirsin.';
  } else if (next !== null) {
    description = `Sıradaki tekrar: ${formatDue(next, now)}. O zamana kadar yeni kelimelerle devam edebilirsin.`;
  } else {
    description = 'Kelime öğrendikçe tekrar zamanı gelenler burada toplanacak.';
  }

  return (
    <Screen>
      <View style={styles.headerRow}>
        <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Kapat" style={styles.close}>
          <X color={c.text} size={24} strokeWidth={2} />
        </Pressable>
      </View>
      <EmptyState
        icon={CircleCheck}
        title={requested ? 'Bu kelimeler bulunamadı' : 'Şu an tekrar bekleyen kelime yok'}
        description={description}
        actionLabel="Yeni kelimelere geç"
        onAction={() => router.dismissTo('/learn')}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { gap: spacing[3], paddingBottom: spacing[4] },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  close: { width: 44, alignItems: 'flex-start' },
  title: { flex: 1, textAlign: 'center' },
  count: { minWidth: 44, textAlign: 'right' },
  cardArea: { flex: 1 },
  fill: { flex: 1 },
  answer: { minHeight: ANSWER_AREA_HEIGHT, paddingTop: spacing[2], paddingBottom: spacing[2] },
});
