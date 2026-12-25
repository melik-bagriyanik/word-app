import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  addNotebookWord,
  cleanNotebookInput,
  deleteNotebookWord,
  findNotebookDuplicate,
  getNotebookEntry,
  isNotebookId,
  listNotebook,
  notebookCount,
  notebookProblem,
  NOTEBOOK_LIMITS,
  restartNotebookWord,
  restoreNotebookWord,
  toWord,
  updateNotebookWord,
} from '@/db/notebook';
import {
  answer,
  countDue,
  dueWordIds,
  getUserWord,
  resetProgress,
  setStatus,
  strugglingWordIds,
  undoStatus,
} from '@/db/progress';
import { addDays, startOfDay } from '@/lib/date';
import { dirtyWords, unsyncedEvents } from '@/sync/local';

import { memorySql, testClock } from './helpers/memorySql';

const START = new Date(2026, 11, 24, 20, 30); // a Thursday evening

function setup() {
  const sql = memorySql();
  const clock = testClock(START);
  const add = (word: string, meaningTr = 'bir anlam', extra: { note?: string; example?: string } = {}) =>
    addNotebookWord(sql, clock, { word, meaningTr, ...extra });
  return { sql, clock, add };
}

describe('notebook input', () => {
  it('is trimmed to one line and cut to length; empty optional fields become null', () => {
    const clean = cleanNotebookInput({
      word: '  take   off ',
      meaningTr: ' havalanmak,\n kalkmak ',
      note: '   ',
      example: 'x'.repeat(NOTEBOOK_LIMITS.example + 20),
    });
    assert.equal(clean.word, 'take off');
    assert.equal(clean.meaningTr, 'havalanmak, kalkmak');
    assert.equal(clean.note, null);
    assert.equal(clean.example?.length, NOTEBOOK_LIMITS.example);
  });

  it('needs the word and its meaning, and says which is missing', () => {
    assert.equal(notebookProblem({ word: ' ', meaningTr: 'anlam' }), 'İngilizce kelimeyi yaz.');
    assert.equal(notebookProblem({ word: 'word', meaningTr: '  ' }), 'Türkçe anlamını yaz.');
    assert.equal(notebookProblem({ word: 'word', meaningTr: 'kelime' }), null);
    const { add } = setup();
    assert.throws(() => add('', 'anlam'), /İngilizce kelimeyi yaz/);
  });
});

describe('addNotebookWord', () => {
  it('writes the word down and starts its ten-day drill, first asked tomorrow', () => {
    const { sql, clock, add } = setup();
    const entry = add('Serendipity', 'mutlu tesadüf', { note: 'Bir dizide', example: 'Pure serendipity.' });

    assert.ok(isNotebookId(entry.id));
    assert.deepEqual(getNotebookEntry(sql, entry.id), entry);
    assert.equal(notebookCount(sql), 1);

    const w = getUserWord(sql, entry.id)!;
    assert.equal(w.status, 'learning');
    assert.equal(w.drill, 'unknown');
    assert.equal(w.drillStep, 0);
    assert.equal(w.dueAt, addDays(startOfDay(clock.now()), 1));
    assert.equal(w.firstSeenAt, clock.now());

    assert.equal(countDue(sql, clock.now()), 0, 'not asked again the evening it was written down');
    assert.deepEqual(dueWordIds(sql, addDays(startOfDay(clock.now()), 1)), [entry.id]);
    assert.deepEqual(strugglingWordIds(sql), [entry.id], 'in "Bilmediklerim" while its drill runs');
  });

  it('lists newest first', () => {
    const { sql, clock, add } = setup();
    const first = add('first');
    clock.advance(1000);
    const second = add('second');
    assert.deepEqual(
      listNotebook(sql).map((e) => e.id),
      [second.id, first.id],
    );
  });
});

describe('findNotebookDuplicate', () => {
  it('matches however the word was capitalised or spaced, and skips the entry being edited', () => {
    const { sql, add } = setup();
    const entry = add('Give  Up');
    assert.equal(findNotebookDuplicate(sql, ' give up ')?.id, entry.id);
    assert.equal(findNotebookDuplicate(sql, 'GİVE UP')?.id, entry.id, 'a Turkish keyboard capital İ');
    assert.equal(findNotebookDuplicate(sql, 'give up', entry.id), null);
    assert.equal(findNotebookDuplicate(sql, 'give in'), null);
    assert.equal(findNotebookDuplicate(sql, '   '), null);
  });
});

describe('updateNotebookWord', () => {
  it('changes the text and leaves the schedule alone', () => {
    const { sql, clock, add } = setup();
    const entry = add('wander', 'dolaşmak');
    const schedule = getUserWord(sql, entry.id);
    clock.advance(60_000);

    const updated = updateNotebookWord(sql, clock, entry.id, {
      word: 'wander',
      meaningTr: 'amaçsızca dolaşmak',
      note: 'şarkı sözü',
    })!;
    assert.equal(updated.meaningTr, 'amaçsızca dolaşmak');
    assert.equal(updated.note, 'şarkı sözü');
    assert.equal(updated.createdAt, entry.createdAt);
    assert.equal(updated.updatedAt, clock.now());
    assert.deepEqual(getNotebookEntry(sql, entry.id), updated);
    assert.deepEqual(getUserWord(sql, entry.id), schedule);
    assert.equal(updateNotebookWord(sql, clock, 'my-gone', { word: 'x', meaningTr: 'y' }), null);
  });
});

describe('deleteNotebookWord', () => {
  it('removes the entry and its schedule, and "Geri al" puts both back', () => {
    const { sql, clock, add } = setup();
    const entry = add('brittle', 'kırılgan');
    clock.advance(24 * 3600_000);
    answer(sql, clock, { wordId: entry.id, grade: 2, source: 'review', dailyGoal: 10 });
    const schedule = getUserWord(sql, entry.id)!;

    const undo = deleteNotebookWord(sql, entry.id)!;
    assert.equal(getNotebookEntry(sql, entry.id), null);
    assert.equal(getUserWord(sql, entry.id), null);
    assert.equal(countDue(sql, Number.MAX_SAFE_INTEGER), 0);
    assert.equal(deleteNotebookWord(sql, entry.id), null, 'nothing left to delete');

    restoreNotebookWord(sql, clock, undo);
    assert.deepEqual(getNotebookEntry(sql, entry.id), entry);
    assert.deepEqual(getUserWord(sql, entry.id), { ...schedule, updatedAt: clock.now() });
  });
});

describe('restartNotebookWord', () => {
  it('brings back a word set aside with "Bir daha sorma": the ten-day drill again, from tomorrow', () => {
    const { sql, clock, add } = setup();
    const entry = add('wistful', 'özlemli');
    setStatus(sql, clock, entry.id, 'learned');
    assert.equal(getUserWord(sql, entry.id)!.status, 'learned');
    clock.advance(3 * 24 * 3600_000);

    const undo = restartNotebookWord(sql, clock, entry.id)!;
    const w = getUserWord(sql, entry.id)!;
    assert.equal(w.status, 'learning', 'not "new", which only the corpus deck would ever ask');
    assert.equal(w.drill, 'unknown');
    assert.equal(w.dueAt, addDays(startOfDay(clock.now()), 1));

    undoStatus(sql, clock, undo);
    assert.equal(getUserWord(sql, entry.id)!.status, 'learned');
    assert.equal(restartNotebookWord(sql, clock, 'airport'), null, 'only for notebook entries');
  });
});

describe('the notebook and the rest of the data', () => {
  it('is cleared by "İlerlemeyi sıfırla"', () => {
    const { sql, add } = setup();
    add('fleeting');
    resetProgress(sql);
    assert.equal(notebookCount(sql), 0);
  });

  it('stays on the device: its schedules and answers are never pushed', () => {
    const { sql, clock, add } = setup();
    const entry = add('linger', 'oyalanmak');
    answer(sql, clock, { wordId: entry.id, grade: 2, source: 'review', dailyGoal: 10 });
    answer(sql, clock, { wordId: 'airport', grade: 2, source: 'deck', dailyGoal: 10 });

    assert.deepEqual(
      dirtyWords(sql, 100).map((w) => w.word_id),
      ['airport'],
    );
    assert.deepEqual(
      unsyncedEvents(sql, 100).map((e) => e.word_id),
      ['airport'],
    );
  });

  it('reads as a card: its own text, and no level, IPA or translation to show', () => {
    const { add } = setup();
    const word = toWord(add('kindle', 'tutuşturmak', { note: 'Bir romanda' }));
    assert.equal(word.source, 'notebook');
    assert.equal(word.word, 'kindle');
    assert.equal(word.meaningTr, 'tutuşturmak');
    assert.equal(word.note, 'Bir romanda');
    assert.equal(word.phonetic, '');
    assert.equal(word.example, '');
    assert.equal(word.exampleTr, '');
    assert.equal('note' in toWord(add('ember')), false);
  });
});
