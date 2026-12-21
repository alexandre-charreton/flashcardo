/**
 * The previous grammar cue of each item during one session (R30, ADR-021 §2). It starts from the log; answers of this
 * session are remembered at once, since the screen plans from the progress at its start. Pure.
 */
import { lastCueOf, type Progress } from '../../domain/progress';

export interface CueMemory {
  readonly lastCueOf: (itemId: string) => number | undefined;
  readonly remember: (itemId: string, cue: number) => void;
}

export function createCueMemory(progress: Progress): CueMemory {
  const session = new Map<string, number>();
  return {
    lastCueOf: (itemId) => session.get(itemId) ?? lastCueOf(progress, itemId),
    remember: (itemId, cue) => {
      session.set(itemId, cue);
    },
  };
}
