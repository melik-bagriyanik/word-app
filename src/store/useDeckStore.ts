import { create } from 'zustand';

import { getAllWords } from '@/data/words';
import { db } from '@/db';
import {
  dueWordIds,
  getDay,
  getUserWord,
  seenWordIds,
  type AnswerResult,
  type UndoToken,
} from '@/db/progress';
import { track } from '@/lib/analytics';
import { dayKey } from '@/lib/date';
import { buildQueue, orderNewWords, REVIEW_CAP } from '@/srs/queue';
import {
  advance,
  createSession,
  currentCard,
  extend,
  isFinished,
  prune,
  type Session,
} from '@/srs/session';
import { getSettings } from '@/store/useSettingsStore';

/**
 * The deck's sitting: which cards, in which order, and where the learner is
 * (plan §5: "current deck queue and index" is Zustand's, not the database's).
 *
 * Not persisted. Every answer is already in SQLite, so after a cold start the
 * queue is simply rebuilt from what is due — that is what makes a sitting
 * resumable without saving it.
 */

type LastAnswer = {
  before: Session;
  token: UndoToken;
  wordId: string;
  direction: 1 | -1;
};

type DeckStore = {
  session: Session | null;
  /** Day, level and goal the session was built for; any change rebuilds it. */
  builtFor: string | null;
  last: LastAnswer | null;
  /** Set when today's goal was completed during this sitting, for the banner. */
  goalMetNow: boolean;
  /** Builds the sitting if there is none, or if the day or the settings changed. */
  ensure: () => void;
  rebuild: () => void;
  answer: (known: boolean, elapsedMs: number) => AnswerResult | null;
  undo: () => LastAnswer | null;
  /** Appends `count` more new words; returns how many were found. */
  more: (count: number) => number;
  /** Drops waiting cards answered elsewhere since the sitting was built. */
  refresh: () => void;
  dismissGoalBanner: () => void;
};

function configKey(): string {
  const { level, dailyGoal } = getSettings();
  return `${dayKey(Date.now())}|${level}|${dailyGoal}`;
}

function buildSession(): Session {
  const now = Date.now();
  const { level, dailyGoal } = getSettings();
  return db.read((sql) => {
    const due = dueWordIds(sql, now, REVIEW_CAP);
    const today = getDay(sql, dayKey(now));
    const fresh = orderNewWords(getAllWords(), level, seenWordIds(sql));
    // New words up to the daily goal (plan §10: LIMIT daily_goal − learned_today).
    const newQuota = Math.max(0, dailyGoal - (today?.newLearned ?? 0));
    return createSession(buildQueue({ due, fresh, newQuota }), new Set(due));
  });
}

export const useDeckStore = create<DeckStore>()((set, get) => ({
  session: null,
  builtFor: null,
  last: null,
  goalMetNow: false,

  ensure: () => {
    const key = configKey();
    const { session, builtFor } = get();
    if (!session || builtFor !== key) {
      set({ session: buildSession(), builtFor: key, last: null, goalMetNow: false });
    }
  },

  rebuild: () => set({ session: buildSession(), builtFor: configKey(), last: null, goalMetNow: false }),

  answer: (known, elapsedMs) => {
    const { session } = get();
    const card = session ? currentCard(session) : undefined;
    if (!session || !card) {
      return null;
    }
    const result = db.answer({
      wordId: card.wordId,
      grade: known ? 2 : 0,
      source: 'deck',
      elapsedMs,
      dailyGoal: getSettings().dailyGoal,
    });
    track('card_answered', { known, kind: card.kind });
    if (result.goalJustMet) {
      track('goal_met', { cards: result.day.cards });
    }
    set({
      session: advance(session, !known),
      last: { before: session, token: result.undo, wordId: card.wordId, direction: known ? 1 : -1 },
      goalMetNow: get().goalMetNow || result.goalJustMet,
    });
    return result;
  },

  undo: () => {
    const { last } = get();
    if (!last) {
      return null;
    }
    db.undo(last.token);
    set({ session: last.before, last: null });
    return last;
  },

  more: (count) => {
    const { session } = get();
    if (!session) {
      return 0;
    }
    const pending = new Set(session.cards.slice(session.position).map((c) => c.wordId));
    const ids = db.read((sql) => {
      const seen = seenWordIds(sql);
      pending.forEach((id) => seen.add(id));
      return orderNewWords(getAllWords(), getSettings().level, seen).slice(0, count);
    });
    set({ session: extend(session, ids) });
    return ids.length;
  },

  refresh: () => {
    const { session } = get();
    if (!session || isFinished(session)) {
      return;
    }
    const now = Date.now();
    const next = db.read((sql) =>
      prune(session, (card) => {
        const row = getUserWord(sql, card.wordId);
        if (card.kind === 'new') {
          return row === null || row.status === 'new';
        }
        return (
          row !== null &&
          (row.status === 'learning' || row.status === 'review') &&
          row.dueAt !== null &&
          row.dueAt <= now
        );
      }),
    );
    if (next !== session) {
      set({ session: next });
    }
  },

  dismissGoalBanner: () => set({ goalMetNow: false }),
}));
