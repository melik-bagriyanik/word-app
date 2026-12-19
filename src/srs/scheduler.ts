import { addDays, MINUTE_MS, startOfDay } from '@/lib/date';
import type { Grade, SrsState, WordStatus } from '@/types/srs';

/**
 * SM-2 Lite: a banded interval ladder with an ease multiplier (plan §10).
 *
 * Pure — no I/O, no clock, no randomness of its own — so the test suite can
 * pin every branch: the ladder, the lapse handling, the ease clamps and the
 * day-8 curve. Every answer is also logged to review_events, so an FSRS
 * upgrade later can be fitted on real history.
 *
 * Intervals are whole days and a due date is a local midnight: the deck asks
 * "what is due today", so a word scheduled "+1 day" at 23:50 must not come
 * back ten minutes later, and one scheduled at 00:10 must not wait 47 hours.
 */

/** Days until the next review, by box. */
export const LADDER = [0, 1, 2, 4, 8, 16, 35, 90] as const;
export const MAX_BOX = LADDER.length - 1;

export const EASE_START = 2.5;
export const EASE_MIN = 1.3;
export const EASE_MAX = 2.5;

/** A failed word comes back this many minutes later, in the same session. */
export const RELEARN_MINUTES = 10;

/** After this many lapses a word is a leech, and the review screen offers to suspend it. */
export const LEECH_LAPSES = 8;

export const NEW_STATE: SrsState = {
  status: 'new',
  box: 0,
  ease: EASE_START,
  intervalDays: 0,
  dueAt: null,
  reps: 0,
  lapses: 0,
  lastGrade: null,
};

function clampEase(ease: number): number {
  return Math.min(EASE_MAX, Math.max(EASE_MIN, Math.round(ease * 100) / 100));
}

function statusFor(box: number, lapses: number): WordStatus {
  if (box >= 5 && lapses <= 2) {
    return 'learned';
  }
  return box >= 3 ? 'review' : 'learning';
}

/**
 * The next state after an answer.
 *
 * `random` supplies the ±10% jitter that keeps a cohort of words learned on
 * the same day from all falling due on the same later day. Tests pass a
 * constant.
 */
export function schedule(
  state: SrsState,
  grade: Grade,
  now: number,
  random: () => number = Math.random,
): SrsState {
  const reps = state.reps + 1;

  if (grade === 0) {
    // Drop back two boxes rather than to zero: a single slip shouldn't erase
    // weeks of progress, but the word has to be relearned.
    return {
      ...state,
      status: 'learning',
      box: Math.max(0, state.box - 2),
      ease: clampEase(state.ease - 0.2),
      lapses: state.lapses + 1,
      reps,
      intervalDays: 0,
      dueAt: now + RELEARN_MINUTES * MINUTE_MS,
      lastGrade: 0,
    };
  }

  let { box, ease } = state;
  if (grade === 1) {
    ease = clampEase(ease - 0.15); // hold the box, shorten the interval
  } else if (grade === 2) {
    box = Math.min(MAX_BOX, box + 1);
  } else {
    box = Math.min(MAX_BOX, box + 2);
    ease = clampEase(ease + 0.15);
  }

  const base = ((LADDER[box] ?? 0) * ease) / EASE_MAX; // ease 2.5 ⇒ the ladder as written
  const factor = grade === 1 ? 0.6 : grade === 3 ? 1.3 : 1;
  const jitter = 0.9 + random() * 0.2;
  const days = Math.max(1, Math.round(base * factor * jitter));

  return {
    ...state,
    status: statusFor(box, state.lapses),
    box,
    ease,
    reps,
    intervalDays: days,
    dueAt: addDays(startOfDay(now), days),
    lastGrade: grade,
  };
}

/**
 * Tapping a highlighted word in a story is a failed recall at reduced weight:
 * one box back instead of two, a small ease cut, and the word is due again by
 * tomorrow at the latest. Lapses are not counted — reading is not a test.
 */
export function storyTap(state: SrsState, now: number): SrsState {
  if (state.status === 'new' || state.status === 'suspended') {
    return state;
  }
  const box = Math.max(0, state.box - 1);
  const tomorrow = addDays(startOfDay(now), 1);
  return {
    ...state,
    status: box >= 3 ? 'review' : 'learning',
    box,
    ease: clampEase(state.ease - 0.05),
    dueAt: state.dueAt === null ? tomorrow : Math.min(state.dueAt, tomorrow),
    lastGrade: 0,
  };
}

/** "Öğrendim" by hand: out of every queue, kept for the statistics. */
export function markLearned(state: SrsState): SrsState {
  return { ...state, status: 'learned' };
}

export function suspend(state: SrsState): SrsState {
  return { ...state, status: 'suspended' };
}

/** Undo a suspension or a manual "learned": back to wherever the ladder says it is. */
export function resume(state: SrsState): SrsState {
  if (state.reps === 0) {
    return { ...state, status: 'new' };
  }
  return { ...state, status: statusFor(state.box, state.lapses) };
}

export function isLeech(state: Pick<SrsState, 'lapses'>): boolean {
  return state.lapses >= LEECH_LAPSES;
}
