import { describe, expect, it } from 'vitest';
import {
  cleanText,
  decodeEntities,
  hasSlotDecoration,
  splitHint,
  splitMeanings,
  wordKey,
} from '../../../../tools/lib/pack/clean';
import { PackBuildError } from '../../../../tools/lib/pack/errors';

// Synthetic strings only (R24).
describe('clean', () => {
  it('R28: cleanText strips tags, decodes entities and collapses whitespace', () => {
    expect(cleanText('  <div><b>big</b>&nbsp;&amp;\n\t<i>tall</i></div>  ')).toBe('big & tall');
    expect(cleanText('caf&#233; &#x2014; &#X41;')).toBe('café — A');
    expect(cleanText('<ruby>山<rt>やま</rt></ruby>のぼり')).toBe('山のぼり');
    // NFC: e + combining acute → é.
    expect(cleanText('cafe\u0301')).toBe('café');
    // Out-of-range or zero code points are kept as written.
    expect(cleanText('&#0; &#x110000;')).toBe('&#0; &#x110000;');
    expect(cleanText('')).toBe('');
  });

  it('R49: decodeEntities decodes named and numeric entities and keeps unknown ones', () => {
    expect(decodeEntities('&lt;a&gt; &quot;b&quot; &apos;c&apos; &nbsp;&#12354;&#x3044; &unknown;')).toBe(
      '<a> "b" \'c\'  あい &unknown;',
    );
  });

  it('R34: splitHint moves "＋ negative" into a hint and leaves the word', () => {
    expect(splitHint('まだ ＋ negative')).toEqual({ text: 'まだ', hint: '+ negative' });
    expect(splitHint('not yet +  negative ')).toEqual({ text: 'not yet', hint: '+ negative' });
    expect(splitHint('ぜんぜん＋ないform + more')).toEqual({ text: 'ぜんぜん', hint: '+ ないform + more' });
    expect(splitHint('word +')).toEqual({ text: 'word', hint: '+' });
  });

  it('R34: splitHint leaves text without a plus sign unchanged', () => {
    const result = splitHint('～じん (person)');
    expect(result).toEqual({ text: '～じん (person)' });
    expect('hint' in result).toBe(false);
  });

  it('R28: splitMeanings splits on semicolons only, keeping commas and slashes inside a sense', () => {
    expect(splitMeanings('big, large; tall/high ;  ; huge')).toEqual(['big, large', 'tall/high', 'huge']);
    expect(splitMeanings('')).toEqual([]);
  });

  it('R29: wordKey ignores width, spaces and katakana versus hiragana', () => {
    expect(wordKey('ｶﾒﾗ', 'ｶﾒﾗ')).toBe(wordKey('かめら', 'かめら'));
    expect(wordKey('山 のぼり', 'やま　のぼり')).toBe('山のぼり|やまのぼり');
    expect(wordKey('テスト', 'テスト')).toBe('てすと|てすと');
    expect(wordKey('山', 'やま')).not.toBe(wordKey('山', 'さん'));
  });

  it('R34: hasSlotDecoration finds ～, 〜 and ＿ only', () => {
    expect(hasSlotDecoration('～じん')).toBe(true);
    expect(hasSlotDecoration('〜さい')).toBe(true);
    expect(hasSlotDecoration('＿＿をください')).toBe(true);
    expect(hasSlotDecoration('（お）さけ／やま')).toBe(false);
  });

  it('R28: PackBuildError carries the source reference', () => {
    const error = new PackBuildError('no lesson tag', 'note 42');
    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe('PackBuildError');
    expect(error.message).toBe('no lesson tag');
    expect(error.ref).toBe('note 42');
    expect(new PackBuildError('plain').ref).toBeUndefined();
  });
});
