/**
 * The small pure pieces of the app layer: placement scoring, reminders,
 * the deck session, Turkish text helpers, formatting, the home screen's next
 * action, the legacy import and the demo seed.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { parseLegacy } from '@/db/legacy';
import { seedDemoHistory } from '@/db/devSeed';
import { goalDays, statusCounts, strugglingWordIds } from '@/db/progress';
import { dayKey } from '@/lib/date';
import { formatDue, formatDuration, formatPercent, goalMinutes, parseClock } from '@/lib/format';
import { compareTr, foldLemma } from '@/lib/locale';
import { nextAction } from '@/lib/nextAction';
import { placementLevel } from '@/lib/placement';
import { planReminders } from '@/services/reminders';
import { advance, createSession, currentCard, extend, isFinished, prune, remainingCount, upcoming } from '@/srs/session';
import { computeStreak } from '@/srs/streak';

import { memorySql } from './helpers/memorySql';

describe('placement', () => {
  const answers = (a2: number, b1: number, b2: number) => [
    ...[0, 1, 2].map((i) => ({ level: 'A2' as const, known: i < a2 })),
    ...[0, 1, 2, 3].map((i) => ({ level: 'B1' as const, known: i < b1 })),
    ...[0, 1, 2].map((i) => ({ level: 'B2' as const, known: i < b2 })),
  ];

  it('climbs band by band while most words are known', () => {
    assert.equal(placementLevel(answers(0, 0, 0)), 'A1');
    assert.equal(placementLevel(answers(2, 1, 0)), 'A2');
    assert.equal(placementLevel(answers(3, 3, 1)), 'B1');
    assert.equal(placementLevel(answers(3, 4, 3)), 'B2');
  });

  it('does not let lucky hard words skip a weak band', () => {
    assert.equal(placementLevel(answers(3, 1, 3)), 'A2');
  });

  it('needs more than half: two of four is not enough', () => {
    assert.equal(placementLevel(answers(3, 2, 3)), 'A2');
  });
});

describe('reminders', () => {
  const now = new Date(2026, 2, 10, 9, 0).getTime(); // a Tuesday morning

  it('plan nothing without a time', () => {
    assert.deepEqual(planReminders({ now, reminderTime: null, goal: 10, goalMetToday: false, dueBy: () => 0 }), []);
  });

  it('cover the next seven evenings, today included when the time is still ahead', () => {
    const plan = planReminders({ now, reminderTime: '19:00', goal: 10, goalMetToday: false, dueBy: () => 0 });
    assert.equal(plan.length, 7);
    assert.equal(new Date(plan[0]!.at).getHours(), 19);
    assert.equal(dayKey(plan[0]!.at), '2026-03-10');
    assert.equal(plan[0]!.url, '/learn');
  });

  it('skip today when the time has passed', () => {
    const plan = planReminders({ now, reminderTime: '08:00', goal: 10, goalMetToday: false, dueBy: () => 0 });
    assert.equal(dayKey(plan[0]!.at), '2026-03-11');
    assert.equal(plan.length, 6);
  });

  it('say how many words are due when some are', () => {
    const plan = planReminders({
      now,
      reminderTime: '19:00',
      goal: 10,
      goalMetToday: true,
      dueBy: (at) => (dayKey(at) === '2026-03-12' ? 12 : 0),
    });
    const due = plan.find((r) => dayKey(r.at) === '2026-03-12');
    assert.equal(due?.body, '12 kelime tekrar için hazır');
    assert.equal(due?.url, '/review');
  });

  it('never nudge a day whose goal is met and that has nothing due', () => {
    const plan = planReminders({ now, reminderTime: '19:00', goal: 10, goalMetToday: true, dueBy: () => 0 });
    assert.equal(plan.some((r) => dayKey(r.at) === '2026-03-10'), false);
  });
});

describe('deck session', () => {
  it('starts at the first card and knows reviews from new words', () => {
    const s = createSession(['a', 'b', 'c'], new Set(['a']));
    assert.equal(currentCard(s)?.wordId, 'a');
    assert.equal(currentCard(s)?.kind, 'review');
    assert.equal(upcoming(s, 2)[1]?.kind, 'new');
    assert.equal(remainingCount(s), 3);
  });

  it('brings a missed word back a few cards later, at most twice', () => {
    let s = createSession(['a', 'b', 'c', 'd', 'e', 'f'], new Set());
    s = advance(s, true);
    const again = s.cards.filter((c) => c.wordId === 'a');
    assert.equal(again.length, 2);
    assert.equal(again[1]!.kind, 'again');
    // Miss it every time it comes back: it stops returning after two repeats.
    for (let i = 0; i < 20 && !isFinished(s); i += 1) {
      s = advance(s, currentCard(s)!.wordId === 'a');
    }
    assert.equal(s.cards.filter((c) => c.wordId === 'a').length, 3);
    assert.ok(isFinished(s));
  });

  it('extends and prunes without losing its place', () => {
    let s = createSession(['a', 'b'], new Set());
    s = advance(s, false);
    s = extend(s, ['c', 'd']);
    assert.equal(remainingCount(s), 3);
    s = prune(s, (card) => card.wordId !== 'c');
    assert.deepEqual(
      upcoming(s, 5).map((c) => c.wordId),
      ['b', 'd'],
    );
  });
});

describe('Turkish text', () => {
  it('folds lemmas the same way whatever the casing or the dots', () => {
    assert.equal(foldLemma('  İstanbul '), 'istanbul');
    assert.equal(foldLemma('ILLUSION'), 'illusion');
    assert.equal(foldLemma('Café   au lait'), 'cafe au lait');
  });

  it('sorts with Turkish letters in their place', () => {
    assert.deepEqual(['zeytin', 'çay', 'cam', 'şeker', 'sabah'].sort(compareTr), ['cam', 'çay', 'sabah', 'şeker', 'zeytin']);
  });
});

describe('formatting', () => {
  const now = new Date(2026, 2, 10, 9, 0).getTime();
  const day = 86_400_000;

  it('says when a word comes back', () => {
    assert.equal(formatDue(null, now), 'yeni');
    assert.equal(formatDue(now - 1, now), 'şimdi');
    assert.equal(formatDue(now + 3_600_000, now), 'bugün');
    assert.equal(formatDue(now + day, now), 'yarın');
    assert.equal(formatDue(now + 4 * day, now), '4 gün sonra');
    assert.equal(formatDue(now + 21 * day, now), '3 hafta sonra');
    assert.equal(formatDue(now + 90 * day, now), '3 ay sonra');
  });

  it('writes numbers the Turkish way', () => {
    assert.equal(formatPercent(0.874), '%87');
    assert.equal(formatDuration(240), '4 dk');
    assert.equal(formatDuration(3900), '1 sa 5 dk');
    assert.equal(goalMinutes(10), 4);
    assert.equal(goalMinutes(1), 1);
  });

  it('reads clock times and rejects nonsense', () => {
    assert.equal(parseClock('19:30'), 19 * 60 + 30);
    assert.equal(parseClock('7:05'), 7 * 60 + 5);
    assert.equal(parseClock('24:00'), null);
    assert.equal(parseClock('aa:bb'), null);
  });
});

describe('next action on the home screen', () => {
  it('puts due reviews first, then the goal, then a story, then more', () => {
    assert.equal(nextAction({ due: 3, goalMet: false, cards: 0, goal: 10, struggling: 9 }).kind, 'review');
    assert.equal(nextAction({ due: 0, goalMet: false, cards: 0, goal: 10, struggling: 9 }).label, 'Bugüne başla');
    assert.equal(nextAction({ due: 0, goalMet: false, cards: 4, goal: 10, struggling: 0 }).label, 'Devam et');
    assert.equal(nextAction({ due: 0, goalMet: true, cards: 10, goal: 10, struggling: 5 }).kind, 'story');
    assert.equal(nextAction({ due: 0, goalMet: true, cards: 10, goal: 10, struggling: 4 }).kind, 'more');
  });
});

describe('legacy import', () => {
  it('reads the old store and drops anything else', () => {
    const raw = JSON.stringify({ state: { answers: { a: 'known', b: 'unknown', c: 'maybe' } }, version: 0 });
    assert.deepEqual(parseLegacy(raw), { a: 'known', b: 'unknown' });
    assert.equal(parseLegacy(null), null);
    assert.equal(parseLegacy('{broken'), null);
    assert.equal(parseLegacy(JSON.stringify({ state: {} })), null);
  });
});

describe('demo seed', () => {
  it('plays a month through the real scheduler', () => {
    const sql = memorySql();
    const now = new Date(2026, 2, 31, 12, 0).getTime();
    const ids = Array.from({ length: 200 }, (_, i) => `w${i}`);
    const result = seedDemoHistory(sql, { wordIds: ids, now, goal: 10 });
    assert.equal(result.days, 28);
    assert.ok(result.answers > 280);
    const counts = statusCounts(sql);
    assert.ok(counts.review + counts.learning > 0);
    assert.ok(strugglingWordIds(sql).length > 0, 'some words end the month as misses');
    const streak = computeStreak(goalDays(sql), dayKey(now));
    assert.ok(streak.best >= 8);
  });

  it('is deterministic', () => {
    const now = new Date(2026, 2, 31, 12, 0).getTime();
    const ids = Array.from({ length: 200 }, (_, i) => `w${i}`);
    const a = seedDemoHistory(memorySql(), { wordIds: ids, now });
    const b = seedDemoHistory(memorySql(), { wordIds: ids, now });
    assert.deepEqual(a, b);
  });
});
