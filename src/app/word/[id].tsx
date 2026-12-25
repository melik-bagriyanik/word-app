import { Redirect, useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { openBrowserAsync } from 'expo-web-browser';
import { useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DetailActions } from '@/components/detail/DetailActions';
import { DetailSection } from '@/components/detail/DetailSection';
import { LemmaChips } from '@/components/detail/LemmaChips';
import { ReportForm } from '@/components/detail/ReportForm';
import { statusLine } from '@/components/detail/statusLine';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { EmptyState } from '@/components/ui/EmptyState';
import { Ban, CircleCheck, Flag, Lightbulb, X } from '@/components/ui/Icon';
import { Pressable } from '@/components/ui/Pressable';
import { SpeakButton } from '@/components/ui/SpeakButton';
import { Text } from '@/components/ui/Text';
import { showToast } from '@/components/ui/Toast';
import { WordImage } from '@/components/word/WordImage';
import { getCategory, type Category, type CategorySlug } from '@/constants/categories';
import { partOfSpeechTr } from '@/constants/story';
import { getWordById } from '@/data/words';
import { db, useLive } from '@/db';
import { isNotebookId } from '@/db/notebook';
import { getUserWord, type StatusUndo } from '@/db/progress';
import { track } from '@/lib/analytics';
import { radius, screenPadding, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Word, WordExample } from '@/types/word';

/** The detail sheet's photo. Short enough that the word and its meaning fit in the 60% detent. */
const HERO_HEIGHT = 168;

/** Plan §6: three examples — the card's own first, then the extra ones. */
const MAX_EXAMPLES = 3;

/**
 * Word detail (plan §6, screen 6). A sheet over the deck at 60%, dragged up
 * to 92%; the root layout registers it as a form sheet. Everything here is
 * bundled with the app, the "explain like I'm 10" text included, so the
 * sheet opens instantly and works offline.
 */
export default function WordDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const word = typeof id === 'string' ? getWordById(id) : undefined;
  const close = useClose();

  // A notebook word has no dictionary page: its entry is where it lives.
  if (typeof id === 'string' && isNotebookId(id)) {
    return <Redirect href={{ pathname: '/notebook/edit', params: { id } }} />;
  }

  if (!word) {
    return (
      <View style={styles.missing}>
        <EmptyState
          icon={Ban}
          title="Bu kelime bulunamadı"
          description="Bağlantı eskimiş olabilir ya da kelime sözlükten çıkarılmış."
          actionLabel="Kapat"
          onAction={close}
        />
      </View>
    );
  }
  return <WordDetail key={word.id} word={word} />;
}

/** Back where the sheet came from; on a cold deep link, to the tabs. */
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

function WordDetail({ word }: { word: Word }) {
  const { c } = useTheme();
  const router = useRouter();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const close = useClose();
  const scroll = useRef<ScrollView>(null);

  const [reporting, setReporting] = useState(false);
  const [reported, setReported] = useState(false);
  /** This sheet's last "Öğrendim" or "Askıya al", for pressing the button again. */
  const lastChange = useRef<StatusUndo | null>(null);

  const { row, now } = useLive((sql) => ({ row: getUserWord(sql, word.id), now: Date.now() }), [word.id]);
  const status = row?.status ?? 'new';
  const saved = row?.isSaved ?? false;

  const categories = (word.categories ?? [])
    .map((slug) => getCategory(slug))
    .filter((cat): cat is Category => cat !== undefined);
  const examples = examplesOf(word);
  const synonyms = word.synonyms ?? [];
  const antonyms = word.antonyms ?? [];

  function openWord(wordId: string) {
    router.push({ pathname: '/word/[id]', params: { id: wordId } });
  }

  /**
   * A category is a full screen, and a screen pushed while sheets are up
   * would open underneath them. So the word sheets on top of the stack (one,
   * or several after following synonyms) close first.
   */
  function openCategory(slug: CategorySlug) {
    const routes = navigation.getState()?.routes ?? [];
    let sheets = 0;
    for (let i = routes.length - 1; i >= 0 && routes[i]?.name === 'word/[id]'; i -= 1) {
      sheets += 1;
    }
    router.dismiss(Math.max(1, sheets));
    router.push({ pathname: '/category/[slug]', params: { slug } });
  }

  function toggleSave() {
    const next = !saved;
    db.setSaved(word.id, next);
    track('word_saved', { wordId: word.id, saved: next, from: 'detail' });
    showToast(next ? 'Kaydedildi' : 'Kaydedilenlerden çıkarıldı', { duration: 1800 });
  }

  /**
   * Pressing "Öğrendim" or "Askıya al" again right after takes back this
   * sheet's own last change exactly, drill included, as the toast's "Geri al"
   * does. On Android the sheet covers the toasts, so the button is the undo
   * people actually reach. Anything older goes through "resume".
   */
  function takeBack(): boolean {
    const undo = lastChange.current;
    lastChange.current = null;
    if (!undo) {
      return false;
    }
    db.undoStatus(undo);
    return true;
  }

  function change(action: 'learned' | 'suspend', text: string) {
    const undo = db.setStatus(word.id, action);
    lastChange.current = undo;
    showToast(text, {
      actionLabel: 'Geri al',
      duration: 4000,
      onAction: () => {
        if (lastChange.current === undo) {
          lastChange.current = null;
        }
        db.undoStatus(undo);
      },
    });
  }

  function toggleLearned() {
    if (status === 'learned') {
      if (!takeBack()) {
        db.setStatus(word.id, 'resume');
      }
      showToast('Tekrarlara geri alındı', { duration: 2400 });
      return;
    }
    change('learned', 'Öğrenildi olarak işaretlendi');
  }

  function toggleSuspend() {
    if (status === 'suspended') {
      if (!takeBack()) {
        db.setStatus(word.id, 'resume');
      }
      showToast('Askıdan çıkarıldı; tekrarlarda yine çıkacak', { duration: 2400 });
      return;
    }
    change('suspend', 'Askıya alındı; tekrarlarda çıkmayacak');
  }

  function startReport() {
    setReporting(true);
    // Let the form lay out, then bring it into view above the keyboard.
    requestAnimationFrame(() => scroll.current?.scrollToEnd({ animated: !reduceMotion }));
  }

  return (
    <ScrollView
      ref={scroll}
      style={[styles.root, { backgroundColor: c.surface }]}
      contentContainerStyle={{ paddingBottom: insets.bottom + spacing[7] }}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      showsVerticalScrollIndicator={false}>
      <View style={[styles.hero, { backgroundColor: c.surface2 }]}>
        <WordImage word={word} variant="detail" style={StyleSheet.absoluteFill} />
        <Pressable
          onPress={close}
          accessibilityRole="button"
          accessibilityLabel="Kapat"
          style={[styles.close, { backgroundColor: c.surface }]}>
          <X color={c.text} size={20} strokeWidth={2} />
        </Pressable>
        {word.imageUrl && word.imageCredit ? (
          // Unsplash's terms: the photographer is credited wherever the photo is shown.
          <Pressable
            scaleOnPress={false}
            accessibilityRole="link"
            accessibilityLabel={`Fotoğraf: ${word.imageCredit.name}, Unsplash. Profili aç`}
            onPress={() => void openBrowserAsync(word.imageCredit!.url)}
            style={[styles.credit, { backgroundColor: c.surface }]}>
            <Text variant="caption" color="text2" numberOfLines={1}>
              {word.imageCredit.name} · Unsplash
            </Text>
          </Pressable>
        ) : null}
      </View>

      <View style={styles.body}>
        <View style={styles.headRow}>
          <View style={styles.grow}>
            <Text variant="displayLg" numberOfLines={1} adjustsFontSizeToFit accessibilityRole="header">
              {word.word}
            </Text>
            <Text variant="ipa" color="text3">
              {word.phonetic}
            </Text>
          </View>
          <SpeakButton
            text={word.word}
            speechKey={`word:${word.id}`}
            label={`${word.word} kelimesinin telaffuzunu dinle`}
          />
        </View>

        <View style={styles.tags}>
          <Chip label={word.level} />
          <Chip label={partOfSpeechTr[word.partOfSpeech]} />
          {categories.map((cat) => (
            <Chip key={cat.slug} tone="prose" label={cat.nameTr} onPress={() => openCategory(cat.slug)} />
          ))}
        </View>

        <Text variant="caption" color="text2">
          {statusLine(row, now)}
        </Text>

        <View style={styles.meaning}>
          <Text variant="body">{word.meaningTr}</Text>
          {word.definitionEn ? (
            <Text variant="bodySm" color="text2">
              {word.definitionEn}
            </Text>
          ) : null}
        </View>

        <DetailActions
          saved={saved}
          status={status}
          onToggleSave={toggleSave}
          onToggleLearned={toggleLearned}
          onToggleSuspend={toggleSuspend}
        />

        <DetailSection title="Örnekler">
          {examples.map((example, i) => (
            <View key={`${i}-${example.en}`} style={styles.example}>
              <View style={styles.exampleRow}>
                <Text variant="example" style={styles.grow}>
                  “{example.en}”
                </Text>
                <SpeakButton
                  size="sm"
                  text={example.en}
                  speechKey={`detail-example:${word.id}:${i}`}
                  label={`${i + 1}. örnek cümleyi dinle`}
                />
              </View>
              <Text variant="bodySm" color="text2">
                {example.tr}
              </Text>
            </View>
          ))}
        </DetailSection>

        {synonyms.length > 0 ? (
          <DetailSection title="Eş anlamlılar">
            <LemmaChips lemmas={synonyms} selfId={word.id} onOpen={openWord} />
          </DetailSection>
        ) : null}

        {antonyms.length > 0 ? (
          <DetailSection title="Zıt anlamlılar">
            <LemmaChips lemmas={antonyms} selfId={word.id} onOpen={openWord} />
          </DetailSection>
        ) : null}

        <DetailSection
          title="10 yaşındaymışım gibi anlat"
          icon={<Lightbulb color={c.streak} size={16} strokeWidth={2} />}>
          <View style={[styles.explainer, { backgroundColor: c.surface2 }]}>
            {word.explainerTr ? (
              <Text variant="body">{word.explainerTr}</Text>
            ) : (
              <Text variant="bodySm" color="text2">
                Bu kelime için henüz sade bir açıklama yazılmadı. Yukarıdaki örnekler anlamını gösteriyor.
              </Text>
            )}
          </View>
        </DetailSection>

        {reporting ? (
          <ReportForm
            wordId={word.id}
            onSent={() => {
              setReporting(false);
              setReported(true);
            }}
            onCancel={() => setReporting(false)}
          />
        ) : reported ? (
          <View style={styles.reported} accessibilityLiveRegion="polite">
            <CircleCheck color={c.know} size={18} strokeWidth={2} />
            <Text variant="bodySm" color="text2" style={styles.grow}>
              Bildirimin alındı. Teşekkürler!
            </Text>
          </View>
        ) : (
          <View style={styles.reportButton}>
            <Button
              label="Kelime bildir"
              icon={Flag}
              variant="ghost"
              accessibilityHint="Çeviri, örnek, görsel ya da telaffuzdaki bir hatayı bildir"
              onPress={startReport}
            />
          </View>
        )}
      </View>
    </ScrollView>
  );
}

/** The card's example first, then the extra ones, without repeats. */
function examplesOf(word: Word): WordExample[] {
  const all: WordExample[] = [{ en: word.example, tr: word.exampleTr }, ...(word.examples ?? [])];
  const seen = new Set<string>();
  return all
    .filter((e) => {
      const key = e.en.trim();
      if (key.length === 0 || seen.has(key)) {
        return false;
      }
      seen.add(key);
      return true;
    })
    .slice(0, MAX_EXAMPLES);
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  missing: { flex: 1, padding: screenPadding },
  hero: { height: HERO_HEIGHT, overflow: 'hidden' },
  close: {
    position: 'absolute',
    top: spacing[4],
    right: spacing[4],
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // 28pt tall; the Pressable's 8pt hit slop makes the target 44.
  credit: {
    position: 'absolute',
    right: spacing[3],
    bottom: spacing[3],
    maxWidth: '70%',
    minHeight: 28,
    paddingHorizontal: spacing[3],
    borderRadius: radius.pill,
  },
  body: { paddingHorizontal: screenPadding, paddingTop: spacing[4], gap: spacing[5] },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[3] },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2], marginTop: -spacing[2] },
  meaning: { gap: spacing[2] },
  example: { gap: spacing[1] },
  exampleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing[3] },
  explainer: { borderRadius: radius.control, padding: spacing[4] },
  reported: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  reportButton: { alignItems: 'flex-start' },
  grow: { flex: 1 },
});
