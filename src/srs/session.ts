/**
 * One sitting of cards — the deck's or the review screen's.
 *
 * The queue is decided up front (src/srs/queue.ts); this tracks the walk
 * through it. Every word is asked once per sitting: a missed word is not
 * queued again a few cards later, it is scheduled into its drill and asked
 * on the coming days (src/srs/scheduler.ts).
 *
 * Immutable and pure, so undo is "put the previous value back" and the
 * whole thing is unit-tested without React.
 */

export type CardKind = 'review' | 'new';

export type SessionCard = {
  /** Unique within the session. */
  key: string;
  wordId: string;
  kind: CardKind;
};

export type Session = {
  cards: readonly SessionCard[];
  /** Index of the current card; equal to cards.length when the sitting is over. */
  position: number;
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

/** Moves past the current card. */
export function advance(s: Session): Session {
  if (!s.cards[s.position]) {
    return s;
  }
  return { ...s, position: s.position + 1 };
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

/** Drops waiting cards whose word was answered somewhere else meanwhile (the review screen, a story). */
export function prune(s: Session, stillWanted: (card: SessionCard) => boolean): Session {
  const pending = s.cards.slice(s.position);
  const kept = pending.filter(stillWanted);
  if (kept.length === pending.length) {
    return s;
  }
  return { ...s, cards: [...s.cards.slice(0, s.position), ...kept] };
}

/** Distinct words in the sitting, for "12 kelime" headers. */
export function distinctWords(s: Session): number {
  return new Set(s.cards.map((c) => c.wordId)).size;
}
