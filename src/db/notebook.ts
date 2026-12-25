import { blankUserWord, getUserWord, writeUserWord, type Clock, type StatusUndo } from '@/db/progress';
import type { Sql } from '@/db/sql';
import { foldLemma } from '@/lib/locale';
import { NEW_STATE, startDrill } from '@/srs/scheduler';
import type { UserWord } from '@/types/srs';
import type { Word } from '@/types/word';

/**
 * "Kelime defterim": words the learner met somewhere else (a film, a sign,
 * a song) and wrote down with their own meaning.
 *
 * An entry is a row here plus an ordinary user_words row under the same id,
 * so the reviews, the drills, "Bilmediklerim" and the statistics treat it
 * like any word of the corpus. A new entry starts the ten-day drill that
 * "Bilmiyorum" starts: it is asked tomorrow, then on days 2, 4, 7 and 10.
 *
 * The notebook stays on this device. Its rows are left out of the sync push
 * (src/sync/local.ts), so another device never receives a schedule for a
 * word it has no text for.
 */

export const NOTEBOOK_ID_PREFIX = 'my-';

export function isNotebookId(id: string): boolean {
  return id.startsWith(NOTEBOOK_ID_PREFIX);
}

/** A WHERE clause that keeps the notebook's rows out, for any table with a word_id. */
export const NOT_NOTEBOOK_ROW = `substr(word_id, 1, ${NOTEBOOK_ID_PREFIX.length}) <> '${NOTEBOOK_ID_PREFIX}'`;

/** In characters. The form enforces them as you type; cleanNotebookInput is the safety net. */
export const NOTEBOOK_LIMITS = { word: 60, meaningTr: 120, note: 160, example: 200 } as const;

export type NotebookEntry = {
  id: string;
  /** The English word or phrase, as the learner wrote it. */
  word: string;
  meaningTr: string;
  /** "Nerede gördün?": where they met it. */
  note: string | null;
  /** A sentence it appeared in. */
  example: string | null;
  createdAt: number;
  updatedAt: number;
};

export type NotebookInput = {
  word: string;
  meaningTr: string;
  note?: string | null;
  example?: string | null;
};

export type CleanNotebookInput = {
  word: string;
  meaningTr: string;
  note: string | null;
  example: string | null;
};

/** What deleteNotebookWord removed, for "Geri al". */
export type NotebookUndo = { entry: NotebookEntry; word: UserWord | null };

type Row = {
  id: string;
  word: string;
  meaning_tr: string;
  note: string | null;
  example: string | null;
  created_at: number;
  updated_at: number;
};

const COLUMNS = 'id, word, meaning_tr, note, example, created_at, updated_at';

function toEntry(r: Row): NotebookEntry {
  return {
    id: r.id,
    word: r.word,
    meaningTr: r.meaning_tr,
    note: r.note,
    example: r.example,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

/** One line, single spaces, cut to `max` characters (code points, so an emoji is never split). */
function tidy(text: string | null | undefined, max: number): string {
  return Array.from((text ?? '').replace(/\s+/g, ' ').trim())
    .slice(0, max)
    .join('')
    .trim();
}

/** Trimmed and cut to length; an empty optional field becomes null. */
export function cleanNotebookInput(input: NotebookInput): CleanNotebookInput {
  const note = tidy(input.note, NOTEBOOK_LIMITS.note);
  const example = tidy(input.example, NOTEBOOK_LIMITS.example);
  return {
    word: tidy(input.word, NOTEBOOK_LIMITS.word),
    meaningTr: tidy(input.meaningTr, NOTEBOOK_LIMITS.meaningTr),
    note: note === '' ? null : note,
    example: example === '' ? null : example,
  };
}

/** Why the entry can't be saved yet, in the form's words; null when it can. */
export function notebookProblem(input: NotebookInput): string | null {
  const clean = cleanNotebookInput(input);
  if (clean.word === '') {
    return 'İngilizce kelimeyi yaz.';
  }
  if (clean.meaningTr === '') {
    return 'Türkçe anlamını yaz.';
  }
  return null;
}

// ─── Reads ────────────────────────────────────────────────────────────────────

/** Newest first. */
export function listNotebook(sql: Sql): NotebookEntry[] {
  return sql.all<Row>(`SELECT ${COLUMNS} FROM notebook ORDER BY created_at DESC, id DESC`).map(toEntry);
}

export function getNotebookEntry(sql: Sql, id: string): NotebookEntry | null {
  const row = sql.first<Row>(`SELECT ${COLUMNS} FROM notebook WHERE id = ?`, [id]);
  return row ? toEntry(row) : null;
}

export function notebookCount(sql: Sql): number {
  return sql.first<{ n: number }>(`SELECT COUNT(*) AS n FROM notebook`)?.n ?? 0;
}

/** An entry already holding this word, however it was capitalised or spaced; `exceptId` is the one being edited. */
export function findNotebookDuplicate(sql: Sql, word: string, exceptId?: string): NotebookEntry | null {
  const key = foldLemma(word);
  if (key === '') {
    return null;
  }
  return listNotebook(sql).find((e) => e.id !== exceptId && foldLemma(e.word) === key) ?? null;
}

/**
 * The entry as a card. A notebook word has no level, part of speech, photo,
 * IPA or translated example: `level` and `partOfSpeech` are placeholders the
 * screens never show for it (they check `source`), and the rest stays empty.
 */
export function toWord(entry: NotebookEntry): Word {
  return {
    id: entry.id,
    word: entry.word,
    phonetic: '',
    partOfSpeech: 'noun',
    level: 'B1',
    meaningTr: entry.meaningTr,
    example: entry.example ?? '',
    exampleTr: '',
    source: 'notebook',
    ...(entry.note ? { note: entry.note } : {}),
  };
}

// ─── Writes ───────────────────────────────────────────────────────────────────

function writeEntry(sql: Sql, e: NotebookEntry): void {
  sql.run(
    `INSERT INTO notebook (${COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (id) DO UPDATE SET
       word = excluded.word, meaning_tr = excluded.meaning_tr, note = excluded.note,
       example = excluded.example, created_at = excluded.created_at, updated_at = excluded.updated_at`,
    [e.id, e.word, e.meaningTr, e.note, e.example, e.createdAt, e.updatedAt],
  );
}

function invalid(input: NotebookInput): Error | null {
  const problem = notebookProblem(input);
  return problem ? new Error(problem) : null;
}

/** Writes the word down and starts its ten-day drill: first asked tomorrow. Throws on an empty word or meaning. */
export function addNotebookWord(sql: Sql, clock: Clock, input: NotebookInput): NotebookEntry {
  const error = invalid(input);
  if (error) {
    throw error;
  }
  const now = clock.now();
  const entry: NotebookEntry = {
    id: `${NOTEBOOK_ID_PREFIX}${clock.newId()}`,
    ...cleanNotebookInput(input),
    createdAt: now,
    updatedAt: now,
  };
  sql.transaction(() => {
    writeEntry(sql, entry);
    writeUserWord(sql, {
      ...blankUserWord(entry.id, now),
      ...startDrill(NEW_STATE, 'unknown', now),
      firstSeenAt: now,
    });
  });
  return entry;
}

/** New text for an entry; its schedule is left as it is. Null when the entry is gone. */
export function updateNotebookWord(sql: Sql, clock: Clock, id: string, input: NotebookInput): NotebookEntry | null {
  const error = invalid(input);
  if (error) {
    throw error;
  }
  const before = getNotebookEntry(sql, id);
  if (!before) {
    return null;
  }
  const entry: NotebookEntry = { ...before, ...cleanNotebookInput(input), updatedAt: clock.now() };
  writeEntry(sql, entry);
  return entry;
}

/**
 * The entry and its schedule, gone; its past answers stay in review_events
 * like every answer does. Returns what "Geri al" needs, or null when there
 * was nothing to delete.
 */
export function deleteNotebookWord(sql: Sql, id: string): NotebookUndo | null {
  const entry = getNotebookEntry(sql, id);
  if (!entry) {
    return null;
  }
  const word = getUserWord(sql, id);
  sql.transaction(() => {
    sql.run(`DELETE FROM notebook WHERE id = ?`, [id]);
    sql.run(`DELETE FROM user_words WHERE word_id = ?`, [id]);
  });
  return { entry, word };
}

/**
 * Asked again from tomorrow, through the ten-day drill once more: for an
 * entry set aside with "Bir daha sorma". (The scheduler's own "resume" would
 * leave a word never answered as new, and new words only come from the
 * corpus, so it would never be asked.) Returns the undo for db.undoStatus.
 */
export function restartNotebookWord(sql: Sql, clock: Clock, id: string): StatusUndo | null {
  if (!getNotebookEntry(sql, id)) {
    return null;
  }
  const now = clock.now();
  const before = getUserWord(sql, id);
  const base = before ?? blankUserWord(id, now);
  writeUserWord(sql, { ...base, ...startDrill(base, 'unknown', now), updatedAt: now });
  return { wordId: id, before };
}

/** Puts a deleted entry back exactly as it was, schedule included. */
export function restoreNotebookWord(sql: Sql, clock: Clock, undo: NotebookUndo): void {
  sql.transaction(() => {
    writeEntry(sql, undo.entry);
    if (undo.word) {
      writeUserWord(sql, { ...undo.word, updatedAt: clock.now() });
    }
  });
}
