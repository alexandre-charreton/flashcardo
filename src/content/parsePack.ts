/**
 * Safe parser for a content pack file chosen by the user (docs/architecture.md §10.2, ADR-006; R24).
 * Never throws: every failure becomes a PackError with a plain-English message.
 */
import {
  ContentPackSchema,
  MAX_PACK_BYTES,
  PACK_FORMAT,
  PACK_SCHEMA_VERSION,
  SUPPORTED_SCHEMA_VERSIONS,
  type ContentPack,
} from './schema';

export type PackErrorKind = 'too-large' | 'not-json' | 'not-a-pack' | 'wrong-version' | 'invalid';
export interface PackError {
  readonly kind: PackErrorKind;
  readonly message: string;
  readonly details: readonly string[];
}
export type ParsePackResult =
  { readonly ok: true; readonly pack: ContentPack } | { readonly ok: false; readonly error: PackError };

const MAX_DETAILS = 5;

function fail(kind: PackErrorKind, message: string, details: readonly string[] = []): ParsePackResult {
  return { ok: false, error: { kind, message, details } };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Never throws. `byteLength` is the file size, checked before parsing. */
export function parseContentPack(text: string, byteLength: number): ParsePackResult {
  if (byteLength > MAX_PACK_BYTES) return fail('too-large', 'This file is too large to be a Flashcardo content pack.');

  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return fail('not-json', 'This file is not a Flashcardo content pack (it is not valid JSON).');
  }

  if (!isRecord(value) || value.format !== PACK_FORMAT) {
    return fail('not-a-pack', 'This file is not a Flashcardo content pack.');
  }

  // A missing or non-numeric version is a damaged pack: the schema check below reports it.
  const version = value.schemaVersion;
  if (typeof version === 'number' && !SUPPORTED_SCHEMA_VERSIONS.includes(version)) {
    return fail(
      'wrong-version',
      `This content pack has schema version ${version}; this app needs version ${PACK_SCHEMA_VERSION}. ` +
        'Rebuild it on the PC with "npm run build-content-pack" and import the new file.',
    );
  }

  const parsed = ContentPackSchema.safeParse(value);
  if (parsed.success) return { ok: true, pack: parsed.data };

  const issues = parsed.error.issues;
  const details = issues.slice(0, MAX_DETAILS).map((issue) => {
    const path = issue.path.length === 0 ? '(root)' : issue.path.map(String).join('.');
    return `${path}: ${issue.message}`;
  });
  const count = issues.length === 1 ? '1 problem' : `${issues.length} problems`;
  return fail('invalid', `This content pack is damaged or incomplete (${count} found).`, details);
}
