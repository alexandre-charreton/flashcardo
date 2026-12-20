/**
 * Import screen (docs/architecture.md §10.6; R24): choose the content-pack file, check its summary, confirm, store it.
 * A rejected file or a failed import leaves the stored pack untouched.
 */
import type * as React from 'react';
import { useReducer, useRef } from 'react';
import { Link, useLocation } from 'react-router';
import { MAX_PACK_BYTES, type ContentPack } from '../content/schema';
import { parseContentPack, type PackError, type ParsePackResult } from '../content/parsePack';
import type { PackInfo } from '../data/contentRepository';
import styles from './ImportScreen.module.css';
import { useAppServices, useRepository } from './appContext';
import { summarizePack, summarizePackInfo, utcDay, type PackSummary } from './packSummary';
import { usePackInfo } from './usePackInfo';

type ImportState =
  | { readonly status: 'idle' }
  | { readonly status: 'reading' }
  | { readonly status: 'chosen'; readonly pack: ContentPack; readonly summary: PackSummary }
  | { readonly status: 'rejected'; readonly error: PackError }
  | { readonly status: 'importing'; readonly pack: ContentPack; readonly summary: PackSummary }
  | { readonly status: 'done'; readonly info: PackInfo }
  | {
      readonly status: 'failed';
      readonly pack: ContentPack;
      readonly summary: PackSummary;
      readonly message: string;
    };

type ImportAction =
  | { readonly type: 'read' }
  | { readonly type: 'parsed'; readonly pack: ContentPack }
  | { readonly type: 'rejected'; readonly error: PackError }
  | { readonly type: 'cancel' }
  | { readonly type: 'import' }
  | { readonly type: 'stored'; readonly info: PackInfo }
  | { readonly type: 'failed'; readonly message: string };

function reducer(state: ImportState, action: ImportAction): ImportState {
  switch (action.type) {
    case 'read':
      return { status: 'reading' };
    case 'parsed':
      return { status: 'chosen', pack: action.pack, summary: summarizePack(action.pack) };
    case 'rejected':
      return { status: 'rejected', error: action.error };
    case 'cancel':
      return { status: 'idle' };
    case 'import':
      return state.status === 'chosen' || state.status === 'failed'
        ? { status: 'importing', pack: state.pack, summary: state.summary }
        : state;
    case 'stored':
      return { status: 'done', info: action.info };
    case 'failed':
      // The chosen pack stays, so Import can be tried again.
      return state.status === 'importing'
        ? { status: 'failed', pack: state.pack, summary: state.summary, message: action.message }
        : state;
  }
}

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

function ReplaceWarning(): React.JSX.Element | null {
  const current = usePackInfo();
  if (current.status !== 'ready' || current.info === null) return null;
  const { shortId } = summarizePackInfo(current.info);
  return (
    <p className={styles.warning}>
      This replaces the pack imported on {utcDay(current.info.importedAt)} (pack {shortId}).
    </p>
  );
}

export function ImportScreen(): React.JSX.Element {
  // Keyed by the navigation: choosing Import again (e.g. from the menu after an import) starts a new import.
  const { key } = useLocation();
  return <ImportFlow key={key} />;
}

function ImportFlow(): React.JSX.Element {
  const repository = useRepository();
  const { sync } = useAppServices();
  const [state, dispatch] = useReducer(reducer, { status: 'idle' });
  const input = useRef<HTMLInputElement>(null);
  // Only the latest file choice may update the screen (a slow read must not overwrite a newer one).
  const choice = useRef(0);

  const clearInput = (): void => {
    if (input.current) input.current.value = '';
  };

  const onChoose = (event: React.ChangeEvent<HTMLInputElement>): void => {
    const file = event.target.files?.[0];
    const ticket = ++choice.current;
    if (!file) {
      dispatch({ type: 'cancel' });
      return;
    }
    // Cleared at once, so choosing the same file again (after a fix or a failure) is a new choice.
    clearInput();
    const settle = (result: ParsePackResult): void => {
      dispatch(result.ok ? { type: 'parsed', pack: result.pack } : { type: 'rejected', error: result.error });
    };
    // The parser's size check, before anything is read: a huge file is never loaded into memory.
    if (file.size > MAX_PACK_BYTES) {
      settle(parseContentPack('', file.size));
      return;
    }
    dispatch({ type: 'read' });
    file.text().then(
      (text) => {
        if (ticket === choice.current) settle(parseContentPack(text, file.size));
      },
      (error: unknown) => {
        if (ticket !== choice.current) return;
        dispatch({
          type: 'rejected',
          error: { kind: 'not-json', message: `The file could not be read: ${messageOf(error)}`, details: [] },
        });
      },
    );
  };

  const onCancel = (): void => {
    choice.current += 1;
    clearInput();
    dispatch({ type: 'cancel' });
  };

  const onImport = (pack: ContentPack): void => {
    dispatch({ type: 'import' });
    repository.replacePack(pack).then(
      (info) => {
        dispatch({ type: 'stored', info });
        sync.requestSync(); // send the new pack to the other devices (R24)
      },
      (error: unknown) => {
        dispatch({ type: 'failed', message: messageOf(error) });
      },
    );
  };

  const busy = state.status === 'importing';

  return (
    <div className={styles.screen}>
      <h1>Import content pack</h1>
      {state.status === 'done' ? (
        <>
          <p role="status">Content pack imported.</p>
          <p className={styles.actions}>
            <Link to="/browse/kanji">Browse items</Link>
            <Link to="/">Home</Link>
          </p>
        </>
      ) : (
        <>
          <p>
            Choose the content-pack.json file you built on your PC with &quot;npm run build-content-pack&quot;. It stays
            on this device.
          </p>
          <label className={styles.field}>
            <span>Content pack file</span>
            <input ref={input} type="file" accept=".json,application/json" onChange={onChoose} disabled={busy} />
          </label>
          {state.status === 'reading' && <p>Reading the file…</p>}
          {state.status === 'rejected' && (
            <div role="alert" className={styles.alert}>
              <p>{state.error.message}</p>
              {state.error.details.length > 0 && (
                <ul>
                  {state.error.details.map((detail) => (
                    <li key={detail}>{detail}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
          {(state.status === 'chosen' || state.status === 'importing' || state.status === 'failed') && (
            <section aria-label="Pack summary" className={styles.summary}>
              <ul>
                <li>Kanji: {state.summary.kanji}</li>
                <li>
                  Lessons items: {state.summary.lessonItems} ({state.summary.vocab} words, {state.summary.expressions}{' '}
                  expressions
                  {state.summary.grammar > 0 && `, ${String(state.summary.grammar)} grammar exercises`})
                </li>
                <li>Built: {state.summary.builtOn}</li>
                <li>Pack: {state.summary.shortId}</li>
              </ul>
              <ReplaceWarning />
              <p className={styles.actions}>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    onImport(state.pack);
                  }}
                >
                  Import
                </button>
                <button type="button" disabled={busy} onClick={onCancel}>
                  Cancel
                </button>
              </p>
            </section>
          )}
          {state.status === 'failed' && (
            <p role="alert" className={styles.alert}>
              Import failed: {state.message}. Your previous content is unchanged.
            </p>
          )}
        </>
      )}
    </div>
  );
}
