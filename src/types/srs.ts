/**
 * Spaced-repetition types, shared by the scheduler, the local database and
 * the sync layer.
 *
 * Grades follow the plan's four-point scale. The deck's two buttons use only
 * 0 and 2; the review session offers all four.
 *   0 again — failed: the word drops back and starts the ten-day drill
 *   1 hard  — recalled with effort: the five-day drill, or a slower one
 *   2 good  — recalled normally
 *   3 easy  — instant, skip ahead
 */
export type Grade = 0 | 1 | 2 | 3;

/**
 * A word that slipped is asked again on set days before it goes back to the
 * interval ladder (DRILLS in src/srs/scheduler.ts):
 *   unknown  after "Bilmiyorum": days 1, 2, 4, 7 and 10
 *   hard     after "Zor": days 1, 3 and 5
 */
export type Drill = 'unknown' | 'hard';

/**
 *   new        never answered
 *   learning   early boxes, or just failed
 *   review     box 3+: established, coming back at growing intervals
 *   learned    graduated (box 5+ with few lapses) or marked learned by hand
 *   suspended  taken out of every queue by the learner
 */
export type WordStatus = 'new' | 'learning' | 'review' | 'learned' | 'suspended';

/** Where an answer came from. Story taps and placement answers do not count toward the daily goal. */
export type ReviewSource = 'deck' | 'review' | 'story_tap' | 'placement';

/** The scheduling half of a user_words row. */
export type SrsState = {
  status: WordStatus;
  /** Index into the interval ladder, 0..7. */
  box: number;
  /** Interval multiplier, clamped 1.3–2.5. */
  ease: number;
  intervalDays: number;
  /** Epoch ms. Null for a word that has never been answered. */
  dueAt: number | null;
  reps: number;
  lapses: number;
  lastGrade: Grade | null;
  /** The drill the word is in; null while it follows the ladder. */
  drill: Drill | null;
  /** Which of the drill's days the word is waiting for: an index into DRILLS[drill]. 0 outside a drill. */
  drillStep: number;
};

/** A whole user_words row. */
export type UserWord = SrsState & {
  wordId: string;
  isSaved: boolean;
  /** When `isSaved` last changed (a save or an unsave); null if it never has. */
  savedAt: number | null;
  firstSeenAt: number | null;
  lastSeenAt: number | null;
  updatedAt: number;
};

/** One row of daily_stats. */
export type DayStats = {
  day: string;
  /** Distinct words answered in the deck or a review session — the daily goal counts these. */
  cards: number;
  /** Words answered for the first time. */
  newLearned: number;
  /** Answers to words that had been seen before. */
  reviewed: number;
  /** Of those, how many were recalled (grade 1+). Retention = correct / reviewed. */
  correct: number;
  /** The goal in force that day, so changing the goal later doesn't rewrite history. */
  goal: number;
  goalMet: boolean;
  secondsActive: number;
};
