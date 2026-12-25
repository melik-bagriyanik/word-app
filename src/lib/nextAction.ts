/**
 * The home screen's one primary button (plan §6, screen 4): its label is the
 * next right action. Reviews first — they protect what is already invested —
 * then the day's goal, then a story, then, only if asked for, more.
 */

export type NextActionKind = 'review' | 'learn' | 'story' | 'more';

export type NextAction = {
  kind: NextActionKind;
  label: string;
  href: '/review' | '/(tabs)/learn' | '/(tabs)/stories';
  note: string;
};

export type DayState = {
  due: number;
  goalMet: boolean;
  cards: number;
  goal: number;
  /** Words a story can be made of (useToday's storyPool). */
  storyPool: number;
};

/** Words in the pool before a story is suggested (plan §1: "5+ struggling words"). */
export const STORY_SUGGEST_POOL = 5;

export function nextAction(t: DayState): NextAction {
  if (t.due > 0) {
    return {
      kind: 'review',
      label: `${t.due} kelime tekrar`,
      href: '/review',
      note: 'Unutmadan önce yakala: tekrarlar önce gelir.',
    };
  }
  if (!t.goalMet) {
    return {
      kind: 'learn',
      label: t.cards > 0 ? 'Devam et' : 'Bugüne başla',
      href: '/(tabs)/learn',
      note: `Bugünkü hedef ${t.goal} kart; ${Math.max(0, t.goal - t.cards)} kaldı.`,
    };
  }
  if (t.storyPool >= STORY_SUGGEST_POOL) {
    return {
      kind: 'story',
      label: 'Hikâye oluştur',
      href: '/(tabs)/stories',
      note: 'Zorlandığın kelimeler sana özel bir hikâyede buluşsun.',
    };
  }
  return {
    kind: 'more',
    label: 'Biraz daha öğren',
    href: '/(tabs)/learn',
    note: 'Hedefin tamam. Yarın kaldığın yerden devam edersin.',
  };
}
