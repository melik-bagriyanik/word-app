import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Ban, BookOpen, CircleAlert, CircleCheck, RotateCcw, Trash2, X } from '@/components/ui/Icon';
import { Pressable } from '@/components/ui/Pressable';
import { Screen } from '@/components/ui/Screen';
import { Text } from '@/components/ui/Text';
import { showToast } from '@/components/ui/Toast';
import { findWordByLemma } from '@/data/words';
import { db, useLive } from '@/db';
import {
  findNotebookDuplicate,
  getNotebookEntry,
  NOTEBOOK_LIMITS,
  notebookProblem,
  type NotebookEntry,
} from '@/db/notebook';
import { getUserWord } from '@/db/progress';
import { track } from '@/lib/analytics';
import { formatDue } from '@/lib/format';
import { family } from '@/theme/fonts';
import { radius, spacing } from '@/theme/tokens';
import { typography } from '@/theme/typography';
import { useTheme } from '@/theme/useTheme';

/**
 * One notebook entry, new (`/notebook/edit`) or existing
 * (`/notebook/edit?id=my-…`): the English word, the learner's own meaning,
 * where they met it and a sentence it was in. A word already written down
 * can't be added twice; one the corpus has is pointed out, with its card a
 * tap away, but can still be written down in the learner's own words.
 */
export default function NotebookEditScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const editing = typeof id === 'string' && id !== '' ? id : null;
  // Read once per entry: from here on the form owns the text. A live read
  // would flash "not found" while the sheet closes after a delete.
  const entry = useMemo(() => (editing ? db.read((sql) => getNotebookEntry(sql, editing)) : null), [editing]);
  const close = useClose();

  if (editing && !entry) {
    return (
      <Screen>
        <CloseButton onPress={close} />
        <EmptyState
          icon={Ban}
          title="Bu kayıt bulunamadı"
          description="Defterinden silinmiş olabilir."
          actionLabel="Kapat"
          onAction={close}
        />
      </Screen>
    );
  }
  return <NotebookForm key={entry?.id ?? 'new'} entry={entry} onClose={close} />;
}

/** Back where the form was opened from; on a cold deep link, to the tabs. */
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

function NotebookForm({ entry, onClose }: { entry: NotebookEntry | null; onClose: () => void }) {
  const { c } = useTheme();
  const router = useRouter();
  const [word, setWord] = useState(entry?.word ?? '');
  const [meaningTr, setMeaningTr] = useState(entry?.meaningTr ?? '');
  const [note, setNote] = useState(entry?.note ?? '');
  const [example, setExample] = useState(entry?.example ?? '');
  const [error, setError] = useState<string | null>(null);
  const wordRef = useRef<TextInput>(null);
  const meaningRef = useRef<TextInput>(null);
  const noteRef = useRef<TextInput>(null);
  const exampleRef = useRef<TextInput>(null);

  const duplicate = useLive((sql) => findNotebookDuplicate(sql, word, entry?.id), [word, entry?.id]);
  const corpusWord = findWordByLemma(word);

  function save() {
    const input = { word, meaningTr, note, example };
    const problem = notebookProblem(input);
    if (problem) {
      setError(problem);
      (word.trim() === '' ? wordRef : meaningRef).current?.focus();
      return;
    }
    if (duplicate) {
      // The notice under the word says why, with the way to the entry.
      wordRef.current?.focus();
      return;
    }
    if (entry) {
      db.updateNotebookWord(entry.id, input);
      showToast('Değişiklikler kaydedildi', { duration: 1800 });
    } else {
      const added = db.addNotebookWord(input);
      track('notebook_word_added', { inCorpus: corpusWord !== undefined });
      showToast(`“${added.word}” defterine eklendi. Yarın Tekrar'da sorulacak.`, { duration: 3000 });
    }
    onClose();
  }

  function remove() {
    if (!entry) {
      return;
    }
    const undo = db.deleteNotebookWord(entry.id);
    track('notebook_word_deleted');
    onClose();
    if (undo) {
      showToast(`“${entry.word}” defterden silindi`, {
        actionLabel: 'Geri al',
        duration: 5000,
        onAction: () => db.restoreNotebookWord(undo),
      });
    }
  }

  const inputStyle = [
    styles.input,
    typography.body,
    { fontFamily: family.body, color: c.text, backgroundColor: c.surface, borderColor: c.line },
  ];
  const common: TextInputProps = {
    placeholderTextColor: c.text3,
    autoCapitalize: 'none',
    autoCorrect: false,
    spellCheck: false,
    autoComplete: 'off',
    style: inputStyle,
  };

  return (
    <Screen>
      {/* Edge-to-edge Android no longer resizes the window for the keyboard, so the padding is ours. */}
      <KeyboardAvoidingView behavior="padding" style={styles.fill}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.content}>
          <CloseButton onPress={onClose} />
          <Text variant="title" accessibilityRole="header">
            {entry ? 'Kelimeyi düzenle' : 'Deftere kelime ekle'}
          </Text>
          {entry ? null : (
            <Text variant="body" color="text2">
              Bir yerde gördüğün kelimeyi yaz. Yarından başlayarak 10 gün boyunca Tekrar&apos;da sorulur.
            </Text>
          )}

          <Field label="İngilizce">
            <TextInput
              {...common}
              ref={wordRef}
              value={word}
              onChangeText={(t) => {
                setWord(t);
                setError(null);
              }}
              placeholder="ör. serendipity"
              autoFocus={!entry}
              maxLength={NOTEBOOK_LIMITS.word}
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => meaningRef.current?.focus()}
              accessibilityLabel="İngilizce kelime"
            />
            {duplicate ? (
              <Notice
                icon={<CircleAlert color={c.unknown} size={18} strokeWidth={2} />}
                text="Bu kelime defterinde zaten var."
                action="Kaydı aç"
                onAction={() => router.replace({ pathname: '/notebook/edit', params: { id: duplicate.id } })}
              />
            ) : corpusWord ? (
              <Notice
                icon={<BookOpen color={c.text2} size={18} strokeWidth={2} />}
                text={`Sözlükte de var: ${corpusWord.meaningTr}. Kendi notunla yine de ekleyebilirsin.`}
                action="Kartı aç"
                onAction={() => router.push({ pathname: '/word/[id]', params: { id: corpusWord.id } })}
              />
            ) : null}
          </Field>

          <Field label="Türkçe anlamı" hint="Birden fazla anlamı virgülle ayır; Tekrar'da hangisini yazsan doğru sayılır.">
            <TextInput
              {...common}
              ref={meaningRef}
              value={meaningTr}
              onChangeText={(t) => {
                setMeaningTr(t);
                setError(null);
              }}
              placeholder="ör. mutlu tesadüf"
              maxLength={NOTEBOOK_LIMITS.meaningTr}
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => noteRef.current?.focus()}
              accessibilityLabel="Türkçe anlamı"
            />
          </Field>

          <Field label="Nerede gördün? (isteğe bağlı)">
            <TextInput
              {...common}
              ref={noteRef}
              value={note}
              onChangeText={setNote}
              placeholder="ör. bir dizide, bir kitapta, bir tabelada"
              autoCapitalize="sentences"
              maxLength={NOTEBOOK_LIMITS.note}
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => exampleRef.current?.focus()}
              accessibilityLabel="Nerede gördün"
            />
          </Field>

          <Field label="Geçtiği cümle (isteğe bağlı)">
            <TextInput
              {...common}
              ref={exampleRef}
              value={example}
              onChangeText={setExample}
              placeholder="ör. Meeting you was pure serendipity."
              autoCapitalize="sentences"
              multiline
              maxLength={NOTEBOOK_LIMITS.example}
              returnKeyType="done"
              submitBehavior="blurAndSubmit"
              onSubmitEditing={save}
              accessibilityLabel="Geçtiği cümle"
              style={[inputStyle, styles.multiline]}
            />
          </Field>

          {error ? (
            <Text variant="bodySm" color="unknown" accessibilityRole="alert">
              {error}
            </Text>
          ) : null}

          <Button label={entry ? 'Kaydet' : 'Deftere ekle'} size="lg" fullWidth onPress={save} />

          {entry ? <EntryActions entry={entry} onRemove={remove} /> : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

/** Where an existing entry stands in the reviews, the switch between asked and set aside, and delete. */
function EntryActions({ entry, onRemove }: { entry: NotebookEntry; onRemove: () => void }) {
  const { c } = useTheme();
  const { row, now } = useLive((sql) => ({ row: getUserWord(sql, entry.id), now: Date.now() }), [entry.id]);
  const asked = row?.status === 'learning' || row?.status === 'review';

  let line: string;
  if (asked) {
    const due = formatDue(row.dueAt, now);
    line = due === 'şimdi' ? 'Tekrar zamanı geldi.' : `Sıradaki tekrar: ${due}.`;
  } else if (row?.status === 'learned') {
    line = 'Öğrenildi; artık sorulmuyor.';
  } else {
    line = 'Şu an tekrarlarda sorulmuyor.';
  }

  return (
    <View style={[styles.actions, { borderTopColor: c.line }]}>
      <Text variant="bodySm" color="text2">
        {line}
      </Text>
      {asked ? (
        <Button
          label="Öğrendim, artık sorma"
          icon={CircleCheck}
          variant="secondary"
          fullWidth
          onPress={() => {
            const undo = db.setStatus(entry.id, 'learned');
            showToast(`“${entry.word}” öğrenildi, bir daha sorulmayacak`, {
              actionLabel: 'Geri al',
              duration: 4000,
              onAction: () => db.undoStatus(undo),
            });
          }}
        />
      ) : (
        <Button
          label="Yeniden sor"
          icon={RotateCcw}
          variant="secondary"
          fullWidth
          accessibilityHint="Yarından başlayarak 10 gün boyunca Tekrar'da sorulur"
          onPress={() => {
            const undo = db.restartNotebookWord(entry.id);
            if (undo) {
              showToast('Yarından başlayarak 10 gün boyunca sorulacak', {
                actionLabel: 'Geri al',
                duration: 4000,
                onAction: () => db.undoStatus(undo),
              });
            }
          }}
        />
      )}
      <Button label="Defterden sil" icon={Trash2} variant="ghost" fullWidth onPress={onRemove} />
    </View>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <View style={styles.field}>
      <Text variant="bodySm" color="text2">
        {label}
      </Text>
      {children}
      {hint ? (
        <Text variant="caption" color="text3">
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

function Notice({
  icon,
  text,
  action,
  onAction,
}: {
  icon: ReactNode;
  text: string;
  action: string;
  onAction: () => void;
}) {
  const { c } = useTheme();
  return (
    <View style={[styles.notice, { backgroundColor: c.surface2 }]}>
      {icon}
      <Text variant="bodySm" style={styles.grow}>
        {text}
      </Text>
      <Pressable onPress={onAction} accessibilityRole="button" style={styles.noticeAction}>
        <Text variant="bodySm" color="accent">
          {action}
        </Text>
      </Pressable>
    </View>
  );
}

function CloseButton({ onPress }: { onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel="Kapat" style={styles.close}>
      <X color={c.text2} size={22} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { gap: spacing[4], paddingBottom: spacing[7] },
  close: { width: 44, height: 44, alignItems: 'flex-start', justifyContent: 'center' },
  field: { gap: spacing[2] },
  input: {
    borderWidth: 1,
    borderRadius: radius.control,
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[3],
    minHeight: 52,
  },
  multiline: { minHeight: 88, textAlignVertical: 'top' },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
    borderRadius: radius.thumb,
    paddingLeft: spacing[3],
  },
  noticeAction: { minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing[3] },
  grow: { flex: 1, paddingVertical: spacing[2] },
  actions: { gap: spacing[3], borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing[4] },
});
