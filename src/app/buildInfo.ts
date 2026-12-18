import type { BuildInfo } from '../domain/version';

/** The identity of this build, injected by vite.config.ts at build time (ADR-005). */
export const BUILD_INFO: BuildInfo = __BUILD_INFO__;
