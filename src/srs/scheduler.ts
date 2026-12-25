import { addDays, startOfDay } from '@/lib/date';
import type { Drill, Grade, SrsState, WordStatus } from '@/types/srs';

/**
 * SM-2 Lite: a banded interval ladder with an ease multiplier (plan §10),
 * and drills for the words that slipped.
 *
 * Pure — no I/O, no clock, no randomness of its own — so the test suite can
 * pin every branch: the ladder, the drills, the lapse handling and the ease
 * clamps. Every answer is also logged to review_events, so an FSRS upgrade
 * later can be fitted on real history.
 *
 * Intervals are whole days and a due date is a local midnight: the review
 * asks "what is due today", so a word scheduled "+1 day" at 23:50 must not
 * come back ten minutes later, and one scheduled at 00:10 must not wait 47
 * hours.
 *
 * Drills. "Bilmiyorum" does not bring a word back ten minutes later. It
 * starts a drill: the word is asked again on days 1, 2, 4, 7 and 10 after
 * the answer. "Zor" outside a drill does the same over five days: days 1, 3
 * and 5. Inside a drill the grade sets the pace:
 *   Bilmiyorum  the ten-day drill starts over
 *   Zor         the same gap once more
 *   Biliyorum   the drill's next day
 *   Çok kolay   skips one of the drill's days
 * After the drill's last day the word goes back to the ladder at box 3 or
 * higher: recalled on several days in a row, it has earned more than a
 * one-day gap. An answer before the drill's next day (a run through
 * "Bilmediklerim" the same evening) is practice: logged, but it moves
 * nothing, or a few runs in one sitting would use up ten days.
 */

/** Days until the next review, by box. */
export const LADDER = [0, 1, 2, 4, 8, 16, 35, 90] as const;
export const MAX_BOX = LADDER.length - 1;

export const EASE_START = 2.5;
export const EASE_MIN = 1.3;
export const EASE_MAX = 2.5;

/** The days after the answer that starts a drill on which the word is asked again. */
export const DRILLS: Readonly<Record<Drill, readonly number[]>> = {
  unknown: [1, 2, 4, 7, 10],
  hard: [1, 3, 5],
};

/** A word leaves its drill for this box of the ladder, or its own if that is higher. */
export const DRILL_EXIT_BOX = 3;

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
  drill: null,
  drillStep: 0,
};

/** How many days a drill lasts: 10 for "Bilmiyorum", 5 for "Zor". */
export function drillLength(drill: Drill): number {
  const days = DRILLS[drill];
  return days[days.length - 1]!;
}

function clampEase(ease: number): number {
  return Math.min(EASE_MAX, Math.max(EASE_MIN, Math.round(ease * 100) / 100));
}

function statusFor(box: number, lapses: number): WordStatus {
  if (box >= 5 && lapses <= 2) {
    return 'learned';
  }
  return box >= 3 ? 'review' : 'learning';
}

/** Days between two of a drill's steps; step -1 is the answer that started it. */
function drillGap(drill: Drill, from: number, to: number): number {
  const days = DRILLS[drill];
  return days[to]! - (from < 0 ? 0 : days[from]!);
}

/** Into a drill at its first day: tomorrow. Also how a word written into the notebook starts. */
export function startDrill(state: SrsState, drill: Drill, now: number): SrsState {
  const days = DRILLS[drill][0]!;
  return {
    ...state,
    status: 'learning',
    drill,
    drillStep: 0,
    intervalDays: days,
    dueAt: addDays(startOfDay(now), days),
  };
}

/** Onto the ladder at `box`: the interval is the box's, scaled by ease, with ±10% jitter. */
function toLadder(state: SrsState, box: number, grade: Grade, now: number, random: () => number): SrsState {
  const base = ((LADDER[box] ?? 0) * state.ease) / EASE_MAX; // ease 2.5 ⇒ the ladder as written
  const factor = grade === 3 ? 1.3 : 1;
  const jitter = 0.9 + random() * 0.2;
  const days = Math.max(1, Math.round(base * factor * jitter));
  return {
    ...state,
    status: statusFor(box, state.lapses),
    box,
    drill: null,
    drillStep: 0,
    intervalDays: days,
    dueAt: addDays(startOfDay(now), days),
  };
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
    return startDrill(
      {
        ...state,
        box: Math.max(0, state.box - 2),
        ease: clampEase(state.ease - 0.2),
        lapses: state.lapses + 1,
        reps,
        lastGrade: 0,
      },
      'unknown',
      now,
    );
  }

  if (state.drill !== null && state.dueAt !== null && now < state.dueAt) {
    return { ...state, reps, lastGrade: grade };
  }

  const ease =
    grade === 1 ? clampEase(state.ease - 0.15) : grade === 3 ? clampEase(state.ease + 0.15) : state.ease;
  const answered: SrsState = { ...state, ease, reps, lastGrade: grade };

  if (state.drill === null) {
    if (grade === 1) {
      return startDrill(answered, 'hard', now);
    }
    return toLadder(answered, Math.min(MAX_BOX, state.box + (grade === 3 ? 2 : 1)), grade, now, random);
  }

  const drill = state.drill;
  const length = DRILLS[drill].length;
  const step = Math.min(Math.max(0, state.drillStep), length - 1);
  if (grade === 1) {
    const gap = drillGap(drill, step - 1, step);
    return { ...answered, status: 'learning', drillStep: step, intervalDays: gap, dueAt: addDays(startOfDay(now), gap) };
  }
  const next = step + (grade === 3 ? 2 : 1);
  if (next < length) {
    const gap = drillGap(drill, step, next);
    return { ...answered, status: 'learning', drillStep: next, intervalDays: gap, dueAt: addDays(startOfDay(now), gap) };
  }
  const box = Math.min(MAX_BOX, Math.max(state.box, DRILL_EXIT_BOX) + (grade === 3 ? 1 : 0));
  return toLadder(answered, box, grade, now, random);
}

/**
 * Tapping a highlighted word in a story is a failed recall at reduced weight:
 * one box back instead of two, a small ease cut, and the word is due again by
 * tomorrow at the latest. Lapses are not counted — reading is not a test —
 * and a drill keeps its step.
 */
export function storyTap(state: SrsState, now: number): SrsState {
  if (state.status === 'new' || state.status === 'suspended') {
    return state;
  }
  const box = Math.max(0, state.box - 1);
  const tomorrow = addDays(startOfDay(now), 1);
  return {
    ...state,
    status: box >= 3 && state.drill === null ? 'review' : 'learning',
    box,
    ease: clampEase(state.ease - 0.05),
    dueAt: state.dueAt === null ? tomorrow : Math.min(state.dueAt, tomorrow),
    lastGrade: 0,
  };
}

/** "Öğrendim" by hand: out of every queue and out of its drill, kept for the statistics. */
export function markLearned(state: SrsState): SrsState {
  return { ...state, status: 'learned', drill: null, drillStep: 0 };
}

export function suspend(state: SrsState): SrsState {
  return { ...state, status: 'suspended' };
}

/** Undo a suspension or a manual "learned": back to wherever the ladder, or the drill, says it is. */
export function resume(state: SrsState): SrsState {
  if (state.reps === 0) {
    return { ...state, status: 'new' };
  }
  return { ...state, status: state.drill !== null ? 'learning' : statusFor(state.box, state.lapses) };
}

export function isLeech(state: Pick<SrsState, 'lapses'>): boolean {
  return state.lapses >= LEECH_LAPSES;
}
