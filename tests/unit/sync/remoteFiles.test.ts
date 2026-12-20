import { describe, expect, it } from 'vitest';
import type { ProgressEvent } from '../../../src/domain/events';
import { DEFAULT_SETTINGS } from '../../../src/domain/settings';
import {
  decodeEvents,
  decodeSettings,
  encodeEvents,
  encodeSettings,
  eventFileName,
  groupByMonth,
  monthOf,
  PACK_FILE,
  parseRemoteName,
  settingsFileName,
} from '../../../src/sync/remoteFiles';
import { EventLog } from '../../support/make-events';

const DEC_2026 = Date.UTC(2026, 11, 31, 23, 59, 59);
const JAN_2027 = Date.UTC(2027, 0, 1, 0, 0, 0);

describe('remote file names', () => {
  it('D3: event and settings file names round-trip through parseRemoteName, and other names are ignored', () => {
    const device = '0b7c2c4e-4b1a-4f7e-9a51-2f1d7d1c9e10';
    expect(eventFileName(device, '2026-12')).toBe(`events.${device}.2026-12.jsonl`);
    expect(parseRemoteName(eventFileName(device, '2026-12'))).toEqual({ kind: 'events', device, month: '2026-12' });
    expect(settingsFileName(device)).toBe(`settings.${device}.json`);
    expect(parseRemoteName(settingsFileName(device))).toEqual({ kind: 'settings', device });
    expect(parseRemoteName(PACK_FILE)).toEqual({ kind: 'pack' });
    for (const other of ['notes.txt', 'events.json', 'content-pack.json.bak', '']) {
      expect(parseRemoteName(other)).toEqual({ kind: 'other' });
    }
  });

  it('D3: device ids and months that do not match the pattern are not taken as sync files', () => {
    for (const bad of [
      'events.pc 1.2026-12.jsonl',
      'events.../x.2026-12.jsonl',
      `events.${'a'.repeat(65)}.2026-12.jsonl`,
      'events.pc.2026-13.jsonl',
      'events.pc.2026-00.jsonl',
      'events.pc.26-12.jsonl',
      'settings..json',
      'settings.pc/../x.json',
    ]) {
      expect(parseRemoteName(bad), bad).toEqual({ kind: 'other' });
    }
  });
});

describe('event files', () => {
  it('D3: events are grouped by the UTC month of their time, in replay order', () => {
    expect(monthOf(DEC_2026)).toBe('2026-12');
    expect(monthOf(JAN_2027)).toBe('2027-01');
    const log = new EventLog(JAN_2027 - 1500);
    const s = log.start('kana', 'quiz'); // 500 ms before January: December
    log.answer(s, 'kana:あ', 'correct'); // 500 ms into January
    const [first, second] = log.events;
    if (!first || !second) throw new Error('fixture');
    const late: ProgressEvent = { ...first, id: 'e0000', ts: DEC_2026 };
    const groups = groupByMonth([second, first, late]);
    expect([...groups.keys()].sort()).toEqual(['2026-12', '2027-01']);
    expect(groups.get('2026-12')?.map((e) => e.id)).toEqual(['e0000', 'e0001']);
    expect(groups.get('2027-01')).toEqual([second]);
  });

  it('D3: encoded events decode to the same events', () => {
    const log = new EventLog();
    const s = log.start('kanji', 'learn');
    log.answer(s, 'kanji:山', 'wrong').learned(s, ['kanji:山']);
    const text = encodeEvents(log.events);
    expect(text.endsWith('\n')).toBe(true);
    expect(text.split('\n')).toHaveLength(4);
    expect(decodeEvents(text, 'pc')).toEqual({ events: log.events, rejected: 0 });
    expect(decodeEvents('', 'pc')).toEqual({ events: [], rejected: 0 });
  });

  it('D3: a bad line (not JSON, wrong shape, another device) is skipped and counted, and the rest of the file is kept', () => {
    const log = new EventLog();
    const s = log.start('kana', 'revise');
    log.answer(s, 'kana:あ', 'correct');
    const [first, second] = log.events;
    if (!first || !second) throw new Error('fixture');
    const lines = [
      JSON.stringify(first),
      '{not json',
      JSON.stringify({ ...second, outcome: 'maybe' }),
      JSON.stringify({ ...second, device: 'phone' }),
      '',
      JSON.stringify(second),
    ];
    expect(decodeEvents(lines.join('\n'), 'pc')).toEqual({ events: [first, second], rejected: 3 });
  });
});

describe('settings files', () => {
  it('R46: a settings file round-trips with its savedAt; a damaged or invalid one reads as null', () => {
    const record = { settings: { ...DEFAULT_SETTINGS, quizSize: 12 }, savedAt: 1234 };
    expect(decodeSettings(encodeSettings(record))).toEqual(record);
    const file = JSON.parse(encodeSettings(record)) as Record<string, unknown>;
    expect(file).toMatchObject({ format: 'flashcardo-settings', version: 1, savedAt: 1234 });
    for (const bad of [
      '{',
      JSON.stringify({ ...file, format: 'other' }),
      JSON.stringify({ ...file, version: 2 }),
      JSON.stringify({ ...file, savedAt: -1 }),
      JSON.stringify({ ...file, savedAt: 'yesterday' }),
      JSON.stringify({ ...file, settings: { ...DEFAULT_SETTINGS, learnSize: 99 } }),
      JSON.stringify({ ...file, settings: 'none' }),
      'null',
    ]) {
      expect(decodeSettings(bad), bad).toBeNull();
    }
  });
});
