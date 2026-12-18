/** Build identity and the version label (ADR-005; US-1.5.1, US-1.5.2). Pure: no clock, no Date. */

export interface BuildInfo {
  /** package.json version, e.g. "0.1.0" */
  readonly version: string;
  /** ISO 8601 UTC timestamp of the build, e.g. "2026-12-18T16:20:31.123Z" */
  readonly builtAt: string;
  /** first 7 characters of the commit SHA, or "dev" */
  readonly commit: string;
}

const SEPARATOR = ' \u00B7 ';
const BUILT_AT = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/;

/** "v0.1.0 · 2026-12-18 16:20 UTC · 3f2a9c1". Separator: " \u00B7 ".
 *  builtAt must match /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/ ; otherwise the middle part is "unknown date". */
export function formatVersionLabel(info: BuildInfo): string {
  const match = BUILT_AT.exec(info.builtAt);
  const when = match === null ? 'unknown date' : `${match[1]} ${match[2]}:${match[3]} UTC`;
  return [`v${info.version}`, when, info.commit].join(SEPARATOR);
}

/** Normalizes a raw commit value: trimmed, lower-cased, first 7 chars; empty/undefined → "dev". */
export function shortCommit(raw: string | undefined): string {
  const commit = (raw ?? '').trim().toLowerCase().slice(0, 7);
  return commit === '' ? 'dev' : commit;
}
