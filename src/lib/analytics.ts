/**
 * Product analytics, behind one function (plan §2: PostHog decides Phase 2).
 *
 * The events are the funnel the plan cares about — first swipe, goal met,
 * story generated, day-7 return — and they carry counts and ids, never the
 * learner's text. Until a key is configured this is a no-op; wiring PostHog
 * means replacing `send` below.
 */

export type AnalyticsEvent =
  | 'onboarding_completed'
  | 'placement_completed'
  | 'card_answered'
  | 'goal_met'
  | 'review_completed'
  | 'story_generated'
  | 'story_failed'
  | 'word_saved'
  | 'word_retired'
  | 'notebook_word_added'
  | 'notebook_word_deleted'
  | 'word_reported'
  | 'account_linked';

type Props = Record<string, string | number | boolean | null>;

let send: (event: AnalyticsEvent, props: Props) => void = (event, props) => {
  if (__DEV__ && process.env.EXPO_PUBLIC_ANALYTICS_DEBUG === '1') {
    console.log('[analytics]', event, props);
  }
};

export function track(event: AnalyticsEvent, props: Props = {}): void {
  try {
    send(event, props);
  } catch {
    // Analytics must never break a user action.
  }
}

export function setAnalyticsSink(next: (event: AnalyticsEvent, props: Props) => void): void {
  send = next;
}
