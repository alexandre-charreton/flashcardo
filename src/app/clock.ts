/** The app's clock (the only place that reads the system time for the study screens, ADR-014 §5). */
import type { Clock } from '../domain/types';

export const systemClock: Clock = { now: () => Date.now() };
