import { describe, expect, it } from 'vitest';
import { kanaItemById } from '../../../src/content/kana';
import {
  CATEGORY_LABELS,
  PAGE_SIZE,
  isBrowsableCategory,
  itemCount,
  itemPath,
  meaningWithTransitivity,
  sourceLabel,
} from '../../../src/ui/itemText';

describe('itemText', () => {
  it('R35: transitive and intransitive verbs show (tr.) and (intr.) after their meaning', () => {
    expect(meaningWithTransitivity('to open', 'tr')).toBe('to open (tr.)');
    expect(meaningWithTransitivity('to open', 'intr')).toBe('to open (intr.)');
    expect(meaningWithTransitivity('apple')).toBe('apple');
  });

  it('R31: sources are labelled Genki vocabulary list, Useful Expressions and Reading passage', () => {
    expect(sourceLabel('deck')).toBe('Genki vocabulary list');
    expect(sourceLabel('ue')).toBe('Useful Expressions');
    expect(sourceLabel('rw')).toBe('Reading passage');
  });

  it('R1: the four categories are named Kanas, Kanjis, Lessons and Reading', () => {
    expect(CATEGORY_LABELS).toEqual({ kana: 'Kanas', kanji: 'Kanjis', lesson: 'Lessons', reading: 'Reading' });
    expect(['kana', 'kanji', 'lesson', 'reading'].every(isBrowsableCategory)).toBe(true);
    expect(isBrowsableCategory('kanas')).toBe(false);
    expect(isBrowsableCategory('toString')).toBe(false);
    expect(isBrowsableCategory(undefined)).toBe(false);
  });

  it('R25: an item path names its category and encodes its id', () => {
    const kana = kanaItemById('kana:あ');
    expect(kana).toBeDefined();
    if (kana) expect(itemPath(kana)).toBe('/browse/kana/kana%3A%E3%81%82');
    expect(PAGE_SIZE).toBe(50);
  });

  it('R29: item counts read 1 item, 228 items and 1,809 items', () => {
    expect(itemCount(0)).toBe('0 items');
    expect(itemCount(1)).toBe('1 item');
    expect(itemCount(228)).toBe('228 items');
    expect(itemCount(1809)).toBe('1,809 items');
  });
});
