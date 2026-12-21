import { describe, expect, it } from 'vitest';
import { projectProgress } from '../../../src/domain/progress';
import { createCueMemory } from '../../../src/ui/study/cueMemory';
import { EventLog } from '../../support/make-events';

describe('cue memory', () => {
  it('R30: the previous cue comes from the log, then from the answers of this session', () => {
    const log = new EventLog();
    const session = log.start('lesson', 'revise');
    log.answer(session, 'lesson:gr:4-grammar-1', 'correct', 1);
    const memory = createCueMemory(projectProgress(log.events));
    expect(memory.lastCueOf('lesson:gr:4-grammar-1')).toBe(1);
    expect(memory.lastCueOf('lesson:gr:4-grammar-2')).toBeUndefined();
    memory.remember('lesson:gr:4-grammar-1', 3);
    memory.remember('lesson:gr:4-grammar-2', 0);
    expect(memory.lastCueOf('lesson:gr:4-grammar-1')).toBe(3);
    expect(memory.lastCueOf('lesson:gr:4-grammar-2')).toBe(0);
  });
});
