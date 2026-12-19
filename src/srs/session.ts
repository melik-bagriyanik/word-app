import { MAX_REPEATS, requeueIndex } from '@/srs/queue';

/**
 * One sitting of cards — the deck's or the review screen's.
 *
 * The queue is decided up front (src/srs/queue.ts); this tracks the walk
 * through it. A missed word comes back a few cards later in the same sitting
 * (plan §7: "left-swipes re-queue for ~10 minutes later"), at most
 * MAX_REPEATS times, after which it waits for its due date like any other.
 *
 * Immutable and pure, so undo is "put the previous value back" and the
 * whole thing is unit-tested without React.
 */

export type CardKind = 'review' | 'new' | 'again';

export type SessionCard = {
  /** Unique within the session: the same word can appear twice. */
  key: string;
  wordId: string;
  kind: CardKind;
};

export type Session = {
  cards: readonly SessionCard[];
  /** Index of the current card; equal to cards.length when the sitting is over. */
  position: number;
  /** Requeues so far, per word. */
  repeats: Readonly<Record<string, number>>;
  /** Next key suffix. */
  seq: number;
};

export function createSession(queue: readonly string[], reviewIds: ReadonlySet<string>): Session {
  return {
    cards: queue.map((wordId, i) => ({
      key: `${wordId}:${i}`,
      wordId,
      kind: reviewIds.has(wordId) ? 'review' : 'new',
    })),
    position: 0,
    repeats: {},
    seq: queue.length,
  };
}

export function currentCard(s: Session): SessionCard | undefined {
  return s.cards[s.position];
}

/** The current card and the ones behind it, with their absolute positions. */
export function upcoming(s: Session, n: number): (SessionCard & { position: number })[] {
  return s.cards.slice(s.position, s.position + n).map((card, i) => ({ ...card, position: s.position + i }));
}

export function remainingCount(s: Session): number {
  return Math.max(0, s.cards.length - s.position);
}

export function isFinished(s: Session): boolean {
  return s.position >= s.cards.length;
}

/** Moves past the current card. A miss is queued again REQUEUE_GAP cards later. */
export function advance(s: Session, missed: boolean): Session {
  const card = s.cards[s.position];
  if (!card) {
    return s;
  }
  const position = s.position + 1;
  const count = s.repeats[card.wordId] ?? 0;
  if (!missed || count >= MAX_REPEATS) {
    return { ...s, position };
  }

  const at = position + requeueIndex(s.cards.length - position);
  const again: SessionCard = { key: `${card.wordId}:${s.seq}`, wordId: card.wordId, kind: 'again' };
  return {
    cards: [...s.cards.slice(0, at), again, ...s.cards.slice(at)],
    position,
    repeats: { ...s.repeats, [card.wordId]: count + 1 },
    seq: s.seq + 1,
  };
}

/** "Biraz daha": appends new words that aren't already waiting in the sitting. */
export function extend(s: Session, wordIds: readonly string[]): Session {
  const pending = new Set(s.cards.slice(s.position).map((c) => c.wordId));
  const added = wordIds.filter((id) => !pending.has(id));
  return {
    ...s,
    cards: [
      ...s.cards,
      ...added.map((wordId, i): SessionCard => ({ key: `${wordId}:${s.seq + i}`, wordId, kind: 'new' })),
    ],
    seq: s.seq + added.length,
  };
}

/**
 * Drops waiting cards whose word was answered somewhere else meanwhile (the
 * review screen, a story). Requeued misses stay: they belong to this sitting.
 */
export function prune(s: Session, stillWanted: (card: SessionCard) => boolean): Session {
  const pending = s.cards.slice(s.position);
  const kept = pending.filter((c) => c.kind === 'again' || stillWanted(c));
  if (kept.length === pending.length) {
    return s;
  }
  return { ...s, cards: [...s.cards.slice(0, s.position), ...kept] };
}

/** Distinct words in the sitting, for "12 kelime" headers. */
export function distinctWords(s: Session): number {
  return new Set(s.cards.map((c) => c.wordId)).size;
}
