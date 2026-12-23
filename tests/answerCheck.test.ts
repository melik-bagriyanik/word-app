import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { getAllWords } from '@/data/words';
import { checkAnswer, editDistance, foldAnswer } from '@/srs/answerCheck';

const ACHIEVE = 'başarmak, ulaşmak, elde etmek';

describe('foldAnswer', () => {
  it('lowers the case the Turkish way and folds Turkish letters', () => {
    assert.equal(foldAnswer('  İYİLEŞMEK '), 'iyilesmek');
    assert.equal(foldAnswer('Işık'), 'isik');
    assert.equal(foldAnswer('şikâyet etmek'), 'sikayet etmek');
    assert.equal(foldAnswer('ÇÖĞÜŞ'), 'cogus');
  });

  it('drops punctuation and brackets, and collapses spaces', () => {
    assert.equal(foldAnswer('(yemek)   pişirmek!'), 'yemek pisirmek');
    assert.equal(foldAnswer('“başarmak.”'), 'basarmak');
  });
});

describe('checkAnswer', () => {
  it('accepts any of the senses', () => {
    assert.deepEqual(checkAnswer('başarmak', ACHIEVE), { verdict: 'correct', matched: 'başarmak' });
    assert.deepEqual(checkAnswer('elde etmek', ACHIEVE), { verdict: 'correct', matched: 'elde etmek' });
  });

  it('ignores case, Turkish letters and punctuation', () => {
    assert.equal(checkAnswer('BAŞARMAK', ACHIEVE).verdict, 'correct');
    assert.equal(checkAnswer('basarmak', ACHIEVE).verdict, 'correct');
    assert.equal(checkAnswer('Başarmak.', ACHIEVE).verdict, 'correct');
    assert.equal(checkAnswer('İyileşmek', 'iyileşmek, toparlanmak').verdict, 'correct');
  });

  it('takes a sense with or without the words in brackets', () => {
    const cook = '(yemek) pişirmek, yemek yapmak';
    assert.deepEqual(checkAnswer('pişirmek', cook), { verdict: 'correct', matched: '(yemek) pişirmek' });
    assert.equal(checkAnswer('yemek pişirmek', cook).verdict, 'correct');
    assert.equal(checkAnswer('yemek yapmak', cook).verdict, 'correct');
  });

  it('takes a verb without its auxiliary, or as its stem', () => {
    assert.equal(checkAnswer('teslim', 'teslim etmek, ulaştırmak, dağıtmak').verdict, 'correct');
    assert.equal(checkAnswer('hayran', 'hayran olmak, takdir etmek').verdict, 'correct');
    assert.equal(checkAnswer('kutla', 'kutlamak').verdict, 'correct');
    assert.equal(checkAnswer('bekle', 'beklemek').verdict, 'correct');
  });

  it('counts one slip as close, and says which sense it was', () => {
    assert.deepEqual(checkAnswer('başrmak', ACHIEVE), { verdict: 'close', matched: 'başarmak' });
    assert.equal(checkAnswer('kalabalk', 'kalabalık').verdict, 'close');
    assert.equal(checkAnswer('hediyee', 'hediye').verdict, 'close');
  });

  it('allows two slips in a long answer, not three', () => {
    assert.equal(checkAnswer('hayranlik uyandran', 'etkileyici, hayranlık uyandıran').verdict, 'close');
    assert.equal(checkAnswer('cesaretlndrmek', 'cesaretlendirmek, teşvik etmek').verdict, 'close');
    assert.equal(checkAnswer('csaretlndrmek', 'cesaretlendirmek, teşvik etmek').verdict, 'wrong');
  });

  it('wants short answers exact: "kare" is not "kale"', () => {
    assert.equal(checkAnswer('kare', 'kale, şato').verdict, 'wrong');
    assert.equal(checkAnswer('ad', 'ada').verdict, 'wrong');
  });

  it('does not take the opposite for a typo', () => {
    assert.equal(checkAnswer('dikkatsiz', 'dikkatli').verdict, 'wrong');
    assert.equal(checkAnswer('sağlıksız', 'sağlıklı').verdict, 'wrong');
    assert.equal(checkAnswer('çok mutsuz', 'çok mutlu, çok memnun, sevinçli').verdict, 'wrong');
  });

  it('wants stems exact', () => {
    assert.equal(checkAnswer('kutlu', 'kutlamak').verdict, 'wrong');
  });

  it('accepts a list when any answer in it is right', () => {
    assert.equal(checkAnswer('kaybetmek, başarmak', ACHIEVE).verdict, 'correct');
    assert.equal(checkAnswer('kaybetmek; vazgeçmek', ACHIEVE).verdict, 'wrong');
  });

  it('calls an empty answer wrong', () => {
    assert.deepEqual(checkAnswer('', ACHIEVE), { verdict: 'wrong', matched: null });
    assert.deepEqual(checkAnswer(' , ; ', ACHIEVE), { verdict: 'wrong', matched: null });
  });

  it('accepts every sense of every word in the corpus, typed as the card writes it', () => {
    for (const word of getAllWords()) {
      for (const sense of word.meaningTr.split(/[,;/]/).map((s) => s.trim()).filter(Boolean)) {
        assert.equal(checkAnswer(sense, word.meaningTr).verdict, 'correct', `${word.word}: ${sense}`);
      }
    }
  });
});

describe('editDistance', () => {
  it('counts insertions, deletions and substitutions', () => {
    assert.equal(editDistance('kale', 'kale'), 0);
    assert.equal(editDistance('kale', 'kare'), 1);
    assert.equal(editDistance('basarmak', 'basrmak'), 1);
    assert.equal(editDistance('dikkatli', 'dikkatsiz'), 2);
    assert.equal(editDistance('', 'abc'), 3);
  });

  it('stops early past the limit', () => {
    assert.equal(editDistance('abcdef', 'uvwxyz', 1), 2);
    assert.equal(editDistance('a', 'abcd', 1), 2);
  });
});
