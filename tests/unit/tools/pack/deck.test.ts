import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readApkg } from '../../../../tools/lib/apkg-reader';
import {
  DECK_FIELDS,
  deckNotesOf,
  orderDeckWords,
  parseDeckNote,
  type DeckField,
  type DeckNote,
  type DeckWord,
} from '../../../../tools/lib/pack/deck';
import { PackBuildError } from '../../../../tools/lib/pack/errors';
import { writeApkg } from '../../../support/make-apkg';

// Synthetic notes only: common dictionary words with invented glosses, tags and media names (R24).
let nextId = 1_700_000_000_000;

function note(
  fields: Partial<Record<DeckField, string>>,
  tags: readonly string[] = ['genki-L03'],
  id?: number,
): DeckNote {
  const empty = Object.fromEntries(DECK_FIELDS.map((name) => [name, ''])) as Record<DeckField, string>;
  return { id: id ?? ++nextId, tags, fields: { ...empty, English: 'syn gloss', Japanese: 'やま', ...fields } };
}

function word(fields: Partial<Record<DeckField, string>>, tags?: readonly string[], id?: number): DeckWord {
  return parseDeckNote(note(fields, tags, id));
}

function buildError(n: DeckNote): PackBuildError {
  try {
    parseDeckNote(n);
  } catch (e) {
    if (e instanceof PackBuildError) return e;
    throw e;
  }
  throw new Error('expected a PackBuildError');
}

describe('parseDeckNote: lesson and order', () => {
  it('R28: the lesson comes from the genki-LNN tag', () => {
    expect(word({}, ['noun', 'genki-L07', 'syn']).lesson).toBe(7);
    expect(word({}, ['GENKI-l00']).lesson).toBe(0);
    expect(word({}, ['genki-L23']).lesson).toBe(23);
    // Other tags that look alike are not lesson tags.
    expect(word({}, ['genki-L3', 'genki-L007', 'L05', 'genki-L12']).lesson).toBe(12);
  });

  it('R28: a note without a lesson tag or with two lesson tags fails the build with its note id', () => {
    const none = buildError(note({}, ['noun'], 1_700_000_000_901));
    expect(none.message).toBe('no lesson tag');
    expect(none.ref).toBe('note 1700000000901');
    const two = buildError(note({}, ['genki-L03', 'genki-L04'], 1_700_000_000_902));
    expect(two.message).toBe('several lesson tags');
    expect(two.ref).toBe('note 1700000000902');
    const outOfRange = buildError(note({}, ['genki-L24'], 1_700_000_000_903));
    expect(outOfRange.message).toBe('lesson 24 out of range');
    expect(outOfRange.ref).toBe('note 1700000000903');
  });

  it('R28: words are ordered by lesson, then list index from the audio name, then note id', () => {
    const words = [
      word({ Audio: '[sound:mds_L04_1.mp3]' }, ['genki-L04'], 10),
      word({}, ['genki-L03'], 5),
      word({ Audio: '[sound:mds_L03_12.mp3]' }, ['genki-L03'], 3),
      word({ Audio: '[sound:mds_L03_2.mp3]' }, ['genki-L03'], 9),
      word({ Audio: '[sound:mds_L03_2.mp3]' }, ['genki-L03'], 4),
      word({}, ['genki-L03'], 1),
      word({ Audio: '[sound:syn_other_1.mp3]' }, ['genki-L03'], 2),
    ];
    expect(words[2]?.audioIndex).toBe(12);
    expect(words[1]?.audioIndex).toBeNull();
    expect(words[6]?.audioIndex).toBeNull();
    const ordered = orderDeckWords(words);
    expect(ordered.map((w) => w.noteId)).toEqual([4, 9, 3, 1, 2, 5, 10]);
    // A new array; the input is untouched.
    expect(ordered).not.toBe(words);
    expect(words.map((w) => w.noteId)).toEqual([10, 5, 3, 9, 4, 1, 2]);
  });

  it('R28: greetings audio names (G) give the list index too', () => {
    expect(word({ Audio: '[sound:mds_G_7.mp3]' }, ['genki-L00']).audioIndex).toBe(7);
    expect(word({ Audio: '<div>[sound:mds_L00_3.mp3]</div>' }, ['genki-L00']).audioIndex).toBe(3);
  });

  it('R32: the same word in two lessons gives two words with different note ids', () => {
    const fields = { English: 'mountain (syn)', Japanese: 'やま', UKanji: '山', Part: 'noun' };
    const words = orderDeckWords([word(fields, ['genki-L09'], 21), word(fields, ['genki-L03'], 22)]);
    expect(words.map((w) => [w.noteId, w.lesson, w.written])).toEqual([
      [22, 3, '山'],
      [21, 9, '山'],
    ]);
  });
});

describe('parseDeckNote: meanings and hints', () => {
  it('R28: meanings are the English gloss split on semicolons', () => {
    expect(word({ English: '<b>big</b>, large; tall/high;; huge&nbsp;' }).meanings).toEqual([
      'big, large',
      'tall/high',
      'huge',
    ]);
  });

  it('R28: a note without any English meaning fails the build', () => {
    const error = buildError(note({ English: ' ; <br>after' }, ['genki-L03'], 1_700_000_000_904));
    expect(error.message).toBe('no English meaning');
    expect(error.ref).toBe('note 1700000000904');
  });

  it('R34: the text after a line break in the gloss becomes a hint, not a meaning', () => {
    const w = word({ English: 'syn tree; syn wood<br/><i>used for syn tests</i><BR>more' });
    expect(w.meanings).toEqual(['syn tree', 'syn wood']);
    expect(w.hints).toEqual(['used for syn tests more']);
    expect(word({ English: 'syn tree<br>  ' }).hints).toEqual([]);
  });

  it('R34: a usage hint in the reading is removed from the answer text and kept as a hint', () => {
    const w = word({
      English: 'not yet (syn) ＋ negative; still (syn)',
      Japanese: 'まだ ＋ negative',
      UKanji: '未だ + negative',
    });
    expect(w.reading).toBe('まだ');
    expect(w.written).toBe('未だ');
    expect(w.meanings).toEqual(['not yet (syn)', 'still (syn)']);
    // From reading, written and senses, in that order, distinct.
    expect(w.hints).toEqual(['+ negative']);
    const ordered = word({ English: 'a (syn) + c', Japanese: 'あ + a', UKanji: '亜 + b' });
    expect(ordered.hints).toEqual(['+ a', '+ b', '+ c']);
    // A sense that is only a hint is not a meaning.
    expect(word({ English: 'syn sense; + hint only' }).meanings).toEqual(['syn sense']);
  });

  it('R34: an empty reading fails the build', () => {
    const error = buildError(note({ Japanese: ' <br> ＋ negative' }, ['genki-L03'], 1_700_000_000_905));
    expect(error.message).toBe('empty reading');
    expect(error.ref).toBe('note 1700000000905');
  });
});

describe('parseDeckNote: written form and reading', () => {
  it('R36: the written form is the kanji spelling, or the kana when there is none', () => {
    const withKanji = word({ Japanese: 'やま', UKanji: '<span>山</span>' });
    expect([withKanji.written, withKanji.reading]).toEqual(['山', 'やま']);
    const kanaOnly = word({ Japanese: 'カメラ', UKanji: '' });
    expect([kanaOnly.written, kanaOnly.reading]).toEqual(['カメラ', 'カメラ']);
    const blank = word({ Japanese: 'これ', UKanji: ' &nbsp; ' });
    expect(blank.written).toBe('これ');
  });

  it('R34: decorations ～, ＿＿, parentheses and ／ are kept in the written form and the reading', () => {
    const counter = word({ Japanese: '～さい', UKanji: '～歳' });
    expect([counter.written, counter.reading]).toEqual(['～歳', '～さい']);
    const slot = word({ Japanese: '＿＿をください', UKanji: '' });
    expect([slot.written, slot.reading]).toEqual(['＿＿をください', '＿＿をください']);
    const optional = word({ Japanese: '（お）さけ／やま', UKanji: '（お）酒／山' });
    expect([optional.written, optional.reading]).toEqual(['（お）酒／山', '（お）さけ／やま']);
  });
});

describe('parseDeckNote: transitivity and part of speech', () => {
  it('R35: the intransitive marker in the gloss sets intr', () => {
    const w = word({ English: '<ruby class="intransitive">to syn-open<rt>intr</rt></ruby>', Part: 'u-verb' });
    expect(w.transitivity).toBe('intr');
    expect(w.meanings).toEqual(['to syn-open']);
    expect(w.pos).toBe('u-verb');
    const plain = word({ English: 'to syn-open', Part: 'u-verb' });
    expect(plain.transitivity).toBeUndefined();
    expect('transitivity' in plain).toBe(false);
  });

  it('R35: (transitive) and (intransitive) in the part of speech set tr and intr and are removed from it', () => {
    const tr = word({ English: '<span class="intransitive">to syn-close</span>', Part: 'U-Verb  (Transitive)' });
    expect(tr.transitivity).toBe('tr'); // the part of speech wins over the gloss marker
    expect(tr.pos).toBe('u-verb');
    const intr = word({ English: 'to syn-close', Part: 'ru-verb (intransitive)' });
    expect(intr.transitivity).toBe('intr');
    expect(intr.pos).toBe('ru-verb');
    const markerInPart = word({ English: 'to syn-close', Part: '<span class="intransitive">ru-verb</span>' });
    expect(markerInPart.transitivity).toBe('intr');
    expect(markerInPart.pos).toBe('ru-verb');
    const onlyMarker = word({ English: 'syn', Part: '(transitive)' });
    expect(onlyMarker.pos).toBeUndefined();
    expect('pos' in onlyMarker).toBe(false);
  });
});

describe('parseDeckNote: subtype', () => {
  it('R31: a simple phrase is an expression', () => {
    expect(word({ English: 'syn greeting', Part: 'Simple  Phrase' }).subtype).toBe('expression');
  });

  it('R31: a word with no part of speech is an expression when it has a slot, a hint or a sentence-like gloss', () => {
    expect(word({ English: 'syn suffix', Japanese: '～じん', UKanji: '～人' }).subtype).toBe('expression');
    expect(word({ English: 'syn slot', Japanese: '＿＿まで' }).subtype).toBe('expression');
    expect(word({ English: 'syn wave', Japanese: '〜さん' }).subtype).toBe('expression');
    expect(word({ English: 'not at all (syn)', Japanese: 'ぜんぜん ＋ negative' }).subtype).toBe('expression');
    expect(word({ English: 'syn thanks.' }).subtype).toBe('expression');
    expect(word({ English: 'syn wow!' }).subtype).toBe('expression');
    expect(word({ English: 'syn really?; syn indeed' }).subtype).toBe('expression');
    expect(word({ English: 'syn mountain' }).subtype).toBe('vocab');
    expect(word({ English: 'syn mountain; syn hill.' }).subtype).toBe('vocab'); // only the first sense counts
  });

  it('R31: a word with a part of speech is vocab', () => {
    expect(word({ English: 'syn thanks.', Japanese: '～さい', Part: 'noun' }).subtype).toBe('vocab');
    expect(word({ English: 'syn not yet', Japanese: 'まだ ＋ negative', Part: 'adverb' }).subtype).toBe('vocab');
  });
});

describe('parseDeckNote: example sentence', () => {
  it('R49: the example sentence keeps its furigana, highlight and English translation', () => {
    const w = word({
      JpSentence: 'あの<font color="#0000ff"><ruby>山<rt>やま</rt></ruby></font>は<ruby>高<rt>たか</rt></ruby>い。',
      EnSentence: '<i>That syn mountain is tall.</i>',
    });
    expect(w.example).toEqual({
      jp: [
        { text: 'あの' },
        { text: '山', ruby: 'やま', mark: true },
        { text: 'は' },
        { text: '高', ruby: 'たか' },
        { text: 'い。' },
      ],
      en: 'That syn mountain is tall.',
    });
  });

  it('R49: a note without a sentence has no example', () => {
    expect('example' in word({})).toBe(false);
    expect('example' in word({ JpSentence: 'やまです。', EnSentence: ' <br> ' })).toBe(false);
    expect('example' in word({ JpSentence: '<ruby><rt>やま</rt></ruby>', EnSentence: 'syn' })).toBe(false);
  });
});

describe('deckNotesOf', () => {
  let dir: string;

  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), 'flashcardo-deck-'));
  });

  afterAll(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('R28: deckNotesOf maps fields by name from a generated .apkg and ignores other note types', async () => {
    // Field order differs from DECK_FIELDS and has extra fields, so only a by-name mapping gets this right.
    const fieldNames = ['Audio', 'Note', 'UKanji', 'EnSentence', 'Japanese', 'Part', 'Extra', 'JpSentence', 'English'];
    const path = await writeApkg(dir, 'deck', {
      kind: 'anki21b',
      fieldNames,
      notes: [
        {
          id: 1_700_000_000_502,
          tags: ['genki-L05'],
          fields: { English: 'syn river', Japanese: 'かわ', UKanji: '川', Part: 'noun', Note: 'syn note' },
        },
        {
          id: 1_700_000_000_501,
          tags: ['genki-L03', 'noun'],
          fields: {
            English: 'syn mountain',
            Japanese: 'やま',
            UKanji: '山',
            Part: 'noun',
            Audio: '[sound:mds_L03_4.mp3]',
            JpSentence: '<ruby>山<rt>やま</rt></ruby>です。',
            EnSentence: 'It is a syn mountain.',
            Extra: 'x',
          },
        },
      ],
    });
    const apkg = await readApkg(path);
    // A second note type without the deck fields, with one note: it is ignored.
    const other = { id: '99', name: 'Other', kind: 0, fields: [{ ord: 0, name: 'Front' }], templates: [] };
    const { notes, ignored } = deckNotesOf({
      ...apkg,
      noteTypes: [other, ...apkg.noteTypes],
      notes: [...apkg.notes, { id: 7, noteTypeId: '99', fields: ['syn front'], tags: [] }],
    });
    expect(ignored).toBe(1);
    expect(notes).toEqual([
      {
        id: 1_700_000_000_501,
        tags: ['genki-L03', 'noun'],
        fields: {
          English: 'syn mountain',
          Japanese: 'やま',
          UKanji: '山',
          Part: 'noun',
          Audio: '[sound:mds_L03_4.mp3]',
          JpSentence: '<ruby>山<rt>やま</rt></ruby>です。',
          EnSentence: 'It is a syn mountain.',
        },
      },
      {
        id: 1_700_000_000_502,
        tags: ['genki-L05'],
        fields: {
          English: 'syn river',
          Japanese: 'かわ',
          UKanji: '川',
          Part: 'noun',
          Audio: '',
          JpSentence: '',
          EnSentence: '',
        },
      },
    ]);
    const words = orderDeckWords(notes.map(parseDeckNote));
    expect(words.map((w) => [w.lesson, w.audioIndex, w.written, w.reading, w.meanings])).toEqual([
      [3, 4, '山', 'やま', ['syn mountain']],
      [5, null, '川', 'かわ', ['syn river']],
    ]);
  });

  it('R28: deckNotesOf fails the build when no note type has the deck fields', async () => {
    const path = await writeApkg(dir, 'basic', {
      kind: 'anki2',
      fieldNames: ['Front', 'Back'],
      notes: [{ id: 1, tags: [], fields: { Front: 'syn', Back: 'syn' } }],
    });
    const apkg = await readApkg(path);
    expect(() => deckNotesOf(apkg)).toThrow(PackBuildError);
    expect(() => deckNotesOf(apkg)).toThrow(/no note type of the deck has the fields English, Japanese/);
  });

  it('R28: a missing field value in a note row reads as empty text', () => {
    const fields = DECK_FIELDS.map((name, ord) => ({ ord, name }));
    const { notes } = deckNotesOf({
      noteTypes: [{ id: '1', name: 'Deck', kind: 0, fields, templates: [] }],
      notes: [{ id: 3, noteTypeId: '1', fields: ['syn'], tags: ['genki-L01'] }],
    } as unknown as Parameters<typeof deckNotesOf>[0]); // only the two members deckNotesOf reads
    expect(notes[0]?.fields).toEqual({
      English: 'syn',
      Japanese: '',
      UKanji: '',
      Part: '',
      Audio: '',
      JpSentence: '',
      EnSentence: '',
    });
  });
});
