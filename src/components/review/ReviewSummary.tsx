import { ScrollView, StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { CircleCheck, Sparkles } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { showToast } from '@/components/ui/Toast';
import { getWordById } from '@/data/words';
import { db, useLive } from '@/db';
import { getUserWord, nextDueAt } from '@/db/progress';
import { formatDue } from '@/lib/format';
import { summarize, type ReviewTally } from '@/srs/reviewSession';
import { drillLength, isLeech, LEECH_LAPSES } from '@/srs/scheduler';
import type { ColorToken } from '@/theme/tokens';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

/** A story needs a handful of words to be worth writing (plan §6, screen 9). */
const STORY_MIN_FORGOTTEN = 3;

type Props = {
  tally: ReviewTally;
  /** Words set aside with "Bir daha sorma": marked learned, not graded. */
  retired: number;
  onDone: () => void;
  onStory: (wordIds: string[]) => void;
};

/**
 * The end of a review (plan §6, screen 8): what stayed, what slipped, when
 * the next review is. Words forgotten eight times or more are leeches; the
 * honest offer is to set them aside rather than fail them again tomorrow.
 */
export function ReviewSummary({ tally, retired, onDone, onStory }: Props) {
  const { c } = useTheme();
  const { retained, forgotten } = summarize(tally);
  const ids = tally.map((e) => e.wordId);

  const { next, now, leeches } = useLive(
    (sql) => {
      const at = Date.now();
      return {
        now: at,
        next: nextDueAt(sql, at),
        leeches: ids.flatMap((id) => {
          const row = getUserWord(sql, id);
          return row && isLeech(row) ? [{ wordId: row.wordId, suspended: row.status === 'suspended' }] : [];
        }),
      };
    },
    [ids.join(',')],
  );

  const graded =
    tally.length === 0
      ? ''
      : forgotten.length === 0
        ? 'Hepsini hatırladın.'
        : `${retained.length} kelimeyi hatırladın; ${forgotten.length} kelime ${drillLength('unknown')} gün boyunca aralıklarla sorulacak.`;
  const set = retired > 0 ? `${retired} kelime öğrenildi olarak işaretlendi, bir daha sorulmayacak.` : '';
  const headline = [graded, set].filter(Boolean).join(' ') || 'Tekrar bitti.';

  return (
    <ScrollView contentContainerStyle={styles.root} showsVerticalScrollIndicator={false}>
      <View style={styles.top}>
        <Sparkles color={forgotten.length === 0 ? c.know : c.accent} size={36} strokeWidth={1.5} />
        <Text variant="title" center accessibilityRole="header">
          Tekrar bitti
        </Text>
        <Text variant="bodySm" color="text2" center style={styles.headline}>
          {headline}
        </Text>
      </View>

      <View style={styles.stats}>
        <Stat label="Hatırladın" value={String(retained.length)} color="know" />
        <Stat label="Unuttun" value={String(forgotten.length)} color="unknown" />
        <Stat label="Sonraki tekrar" value={next === null ? '—' : formatDue(next, now)} color="text" small />
      </View>

      {leeches.length > 0 ? (
        <Card>
          <View style={styles.leechHead}>
            <Text variant="heading">Sık unutulanlar</Text>
            <Text variant="bodySm" color="text2">
              Bu kelimeler en az {LEECH_LAPSES} kez unutuldu. Askıya alırsan tekrarlarda çıkmaz; kelimenin sayfasından
              istediğin zaman geri alabilirsin.
            </Text>
          </View>
          {leeches.map(({ wordId, suspended }) => {
            const word = getWordById(wordId);
            if (!word) {
              return null;
            }
            return (
              <View key={wordId} style={[styles.leech, { borderTopColor: c.line }]}>
                <View style={styles.grow}>
                  <Text variant="body">{word.word}</Text>
                  <Text variant="caption" color="text2" numberOfLines={1}>
                    {word.meaningTr}
                  </Text>
                </View>
                {suspended ? (
                  <View style={styles.done} accessible accessibilityLabel={`${word.word} askıya alındı`}>
                    <CircleCheck color={c.know} size={18} strokeWidth={2} />
                    <Text variant="caption" color="text2">
                      Askıda
                    </Text>
                  </View>
                ) : (
                  <Button
                    label="Askıya al"
                    variant="secondary"
                    accessibilityLabel={`${word.word} kelimesini askıya al`}
                    onPress={() => {
                      db.setStatus(wordId, 'suspend');
                      showToast(`“${word.word}” askıya alındı`, {
                        actionLabel: 'Geri al',
                        duration: 4000,
                        onAction: () => db.setStatus(wordId, 'resume'),
                      });
                    }}
                  />
                )}
              </View>
            );
          })}
        </Card>
      ) : null}

      <View style={styles.actions}>
        {forgotten.length >= STORY_MIN_FORGOTTEN ? (
          <Button
            label="Bu kelimelerle hikâye"
            icon={Sparkles}
            variant="secondary"
            size="lg"
            fullWidth
            accessibilityHint="Unuttuğun kelimelerle bir hikâye oluşturmaya geçer"
            onPress={() => onStory(forgotten)}
          />
        ) : null}
        <Button label="Bitti" size="lg" fullWidth onPress={onDone} />
      </View>
    </ScrollView>
  );
}

function Stat({
  label,
  value,
  color,
  small = false,
}: {
  label: string;
  value: string;
  color: ColorToken;
  small?: boolean;
}) {
  const { c } = useTheme();
  return (
    <View
      style={[styles.stat, { backgroundColor: c.surface, borderColor: c.line }]}
      accessible
      accessibilityLabel={`${label}: ${value}`}>
      <Text variant={small ? 'numberSm' : 'number'} color={color} center numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text variant="caption" color="text2" center>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexGrow: 1, justifyContent: 'center', gap: spacing[5], paddingVertical: spacing[5] },
  top: { alignItems: 'center', gap: spacing[3] },
  headline: { maxWidth: 320 },
  stats: { flexDirection: 'row', gap: spacing[3] },
  stat: {
    flex: 1,
    minHeight: 88,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing[1],
    padding: spacing[3],
    borderRadius: radius.control,
    borderWidth: StyleSheet.hairlineWidth,
  },
  leechHead: { gap: spacing[2], marginBottom: spacing[3] },
  leech: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    paddingVertical: spacing[3],
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  done: { flexDirection: 'row', alignItems: 'center', gap: spacing[1], minHeight: 44 },
  actions: { gap: spacing[3] },
  grow: { flex: 1 },
});
