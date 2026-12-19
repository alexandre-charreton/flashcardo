import { describe, expect, it } from 'vitest';
import { parseRubyHtml } from '../../../../tools/lib/pack/ruby';

// Invented sentences built from common dictionary words (R24).
describe('parseRubyHtml', () => {
  it('R49: ruby groups become segments with their reading', () => {
    expect(parseRubyHtml('<ruby>山<rt>やま</rt></ruby><ruby>川<rt>かわ</rt></ruby>')).toEqual([
      { text: '山', ruby: 'やま' },
      { text: '川', ruby: 'かわ' },
    ]);
    // Upper-case tags, <rb> and <rp> are handled; an empty <rt> gives no ruby key.
    expect(
      parseRubyHtml('<RUBY><rb>雨</rb><rp>(</rp><RT> あ め </RT><rp>)</rp></RUBY><ruby>々<rt></rt></ruby>'),
    ).toEqual([{ text: '雨', ruby: 'あめ' }, { text: '々' }]);
    // A ruby group without base text is dropped; an unclosed group is closed at the end.
    expect(parseRubyHtml('<ruby><rt>から</rt></ruby>あ<ruby>木<rt>き')).toEqual([
      { text: 'あ' },
      { text: '木', ruby: 'き' },
    ]);
  });

  it('R49: the highlighted target word is marked, including ruby inside the highlight', () => {
    expect(
      parseRubyHtml(
        'あの<font color="#ff0000"><ruby>山<rt>やま</rt></ruby>のぼり</font>は<ruby><font color="red">高</font><rt>たか</rt></ruby>い。',
      ),
    ).toEqual([
      { text: 'あの' },
      { text: '山', ruby: 'やま', mark: true },
      { text: 'のぼり', mark: true },
      { text: 'は' },
      { text: '高', ruby: 'たか', mark: true },
      { text: 'い。' },
    ]);
    // Nested fonts keep the mark until the outer one closes; a stray </font> does not go below zero.
    expect(parseRubyHtml('</font>a<font><font>b</font>c</font>d')).toEqual([
      { text: 'a' },
      { text: 'bc', mark: true },
      { text: 'd' },
    ]);
  });

  it('R49: plain text around ruby is kept and adjacent plain text is merged', () => {
    expect(parseRubyHtml('きょうは<span>とても</span><b>いい</b><ruby>天気<rt>てんき</rt></ruby>です。')).toEqual([
      { text: 'きょうはとてもいい' },
      { text: '天気', ruby: 'てんき' },
      { text: 'です。' },
    ]);
    expect(parseRubyHtml('&lt;a&gt; &amp; &#12354;')).toEqual([{ text: '<a> & あ' }]);
  });

  it('R49: line breaks become spaces and unknown tags are dropped', () => {
    expect(parseRubyHtml('  <div>あめ<br>ふる<BR/>ひ</div><!-- note --><img src="x.png">  ')).toEqual([
      { text: 'あめ ふる ひ' },
    ]);
    // Whitespace-only segments at the ends disappear, inner whitespace collapses, a bare '<' is text.
    expect(parseRubyHtml('<br> <font> </font><ruby>山<rt>やま</rt></ruby>  a < b  <br>')).toEqual([
      { text: '山', ruby: 'やま' },
      { text: ' a < b' },
    ]);
    expect(parseRubyHtml('')).toEqual([]);
    expect(parseRubyHtml('<br><br>')).toEqual([]);
  });
});
