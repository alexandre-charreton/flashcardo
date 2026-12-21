/** One reading (`#/reading/:id`; R9, R38, R40–R42; ADR-019 §4–§5): the passage, a typed field at each blank, the
 *  check, self-marking and the result. The finished attempt is written once; leaving earlier writes nothing. Untimed. */
import type * as React from 'react';
import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import type { ReadingBlank, ReadingEntry } from '../../content/schema';
import type { ReadingAttemptEvent } from '../../domain/events';
import { attemptResult, gradeAuto, needsMark, type SelfMark } from '../../domain/readingGrade';
import { useAppServices, useRepository } from '../appContext';
import { NotFoundScreen } from '../NotFoundScreen';
import styles from './Reading.module.css';
import { lockText } from './lockText';
import { RichText, richTextClass } from '../RichText';
import { useReadingData } from './useReadingData';

type EntryState =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly entry: ReadingEntry | null }
  | { readonly status: 'error'; readonly message: string };

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

export function ReadingScreen(): React.JSX.Element {
  const { id } = useParams();
  if (id === undefined) return <NotFoundScreen />;
  // Keyed by the id: another reading starts from a clean attempt.
  return <ReadingLoader key={id} id={id} />;
}

function ReadingLoader({ id }: { readonly id: string }): React.JSX.Element {
  const repository = useRepository();
  const data = useReadingData();
  const [entry, setEntry] = useState<EntryState>({ status: 'loading' });

  useEffect(() => {
    let active = true;
    repository.getReading(id).then(
      (found) => {
        if (active) setEntry({ status: 'ready', entry: found });
      },
      (error: unknown) => {
        if (active) setEntry({ status: 'error', message: messageOf(error) });
      },
    );
    return () => {
      active = false;
    };
  }, [repository, id]);

  if (data.status === 'error' || entry.status === 'error') {
    const message = data.status === 'error' ? data.message : entry.status === 'error' ? entry.message : '';
    return (
      <div className={styles.screen}>
        <p role="alert" className={styles.alert}>
          Could not read the stored content: {message}
        </p>
        <HomeLink />
      </div>
    );
  }
  if (data.status === 'loading' || entry.status === 'loading') return <p>Loading…</p>;
  const state = data.states.find((s) => s.id === id);
  if (entry.entry === null || state === undefined) {
    return (
      <div className={styles.screen}>
        <h1 className={styles.title}>This reading is not in the content pack.</h1>
        <HomeLink />
      </div>
    );
  }
  if (state.state === 'locked') {
    return (
      <div className={styles.screen}>
        <h1 className={styles.title}>{entry.entry.title}</h1>
        <p className={styles.locked}>{lockText(entry.entry.lesson, state.left)}</p>
        <HomeLink />
      </div>
    );
  }
  return <ReadingAttempt entry={entry.entry} />;
}

function HomeLink(): React.JSX.Element {
  return (
    <p>
      <Link to="/">Go to the home page</Link>
    </p>
  );
}

function ReadingAttempt({ entry }: { readonly entry: ReadingEntry }): React.JSX.Element {
  const { progress, clock, newId, sync } = useAppServices();
  const [given, setGiven] = useState<readonly string[]>(() => entry.blanks.map(() => ''));
  const [checked, setChecked] = useState(false);
  const [marks, setMarks] = useState<ReadonlyMap<number, SelfMark>>(() => new Map());
  const [saveError, setSaveError] = useState<string | null>(null);
  // The result shows once the attempt is stored (or could not be), so a screen opened next already counts it.
  const [saved, setSaved] = useState(false);
  const result = checked ? attemptResult(entry.blanks, given, marks) : null;
  const finished = result?.finished === true;
  const correct = result?.correct ?? 0;
  const counted = result?.counted ?? 0;

  // R42: the attempt is written once, when it is finished; then a sync, as after a session (ADR-017 §4).
  const recorded = useRef(false);
  useEffect(() => {
    if (!finished || recorded.current) return;
    recorded.current = true;
    const ts = clock.now();
    progress
      .deviceId()
      .then(async (device) => {
        const event: ReadingAttemptEvent = {
          id: newId(),
          ts,
          device,
          kind: 'readingAttempt',
          readingId: entry.id,
          correct,
          counted,
        };
        await progress.appendEvent(event);
        setSaved(true);
        sync.requestSync();
      })
      .catch((error: unknown) => {
        setSaveError(messageOf(error));
        setSaved(true);
      });
  }, [finished, correct, counted, clock, progress, newId, sync, entry.id]);

  const setAnswer = (n: number, value: string): void => {
    setGiven((current) => current.map((v, i) => (i === n ? value : v)));
  };
  const mark = (n: number, value: SelfMark): void => {
    setMarks((current) => new Map(current).set(n, value));
  };

  const renderBlank = (n: number): React.ReactNode => {
    const blank = entry.blanks[n];
    if (blank === undefined) return null;
    return (
      <BlankField
        n={n}
        blank={blank}
        value={given[n] ?? ''}
        checked={checked}
        mark={marks.get(n)}
        onChange={setAnswer}
        onMark={mark}
      />
    );
  };

  return (
    <div className={styles.screen}>
      <h1 className={styles.title}>{entry.title}</h1>
      <p className={styles.ref}>{entry.ref}</p>
      <div className={`${richTextClass} ${styles.instructions}`} lang="ja">
        <RichText nodes={entry.instructions} images={entry.images} />
      </div>
      <div className={`${richTextClass} ${styles.body}`} lang="ja">
        <RichText nodes={entry.body} images={entry.images} renderBlank={renderBlank} />
      </div>
      {!checked && (
        <div className={styles.actions}>
          <button
            type="button"
            className={styles.primary}
            onClick={() => {
              setChecked(true);
            }}
          >
            Check answers
          </button>
        </div>
      )}
      {result !== null && (
        <div className={styles.outcome} aria-live="polite">
          {result.finished && !saved ? (
            <p className={styles.note}>Saving your result…</p>
          ) : result.finished ? (
            <>
              <p className={styles.result}>
                Result: {result.percent} % ({result.correct} of {result.counted})
              </p>
              <HomeLink />
            </>
          ) : (
            <p className={styles.note}>Mark each of your long answers as right or wrong to finish.</p>
          )}
        </div>
      )}
      {saveError !== null && (
        <p role="alert" className={styles.alert}>
          Could not save the result: {saveError}
        </p>
      )}
    </div>
  );
}

interface BlankFieldProps {
  readonly n: number;
  readonly blank: ReadingBlank;
  readonly value: string;
  readonly checked: boolean;
  readonly mark: SelfMark | undefined;
  readonly onChange: (n: number, value: string) => void;
  readonly onMark: (n: number, mark: SelfMark) => void;
}

/** A typed field (R9): Japanese input hints, no autocorrection. Self-marked and free blanks take longer answers. */
function BlankField({ n, blank, value, checked, mark, onChange, onMark }: BlankFieldProps): React.JSX.Element {
  const label = `Answer ${String(n + 1)}`;
  const common = {
    'aria-label': label,
    lang: 'ja',
    autoComplete: 'off',
    autoCorrect: 'off',
    autoCapitalize: 'off',
    spellCheck: false,
    readOnly: checked,
    value,
    placeholder: blank.hint,
    // The source's width suits a short answer; a long one takes the whole line (Reading.module.css).
    style: blank.kind !== 'auto' || blank.width === undefined ? undefined : { width: `${String(blank.width)}px` },
  } as const;
  return (
    <span className={styles.blank} data-kind={blank.kind}>
      {blank.furigana !== undefined && <span className={styles.furigana}>{blank.furigana}</span>}
      {blank.kind === 'auto' ? (
        <input
          type="text"
          className={styles.field}
          {...common}
          onChange={(e) => {
            onChange(n, e.target.value);
          }}
        />
      ) : (
        <textarea
          rows={2}
          className={styles.field}
          {...common}
          onChange={(e) => {
            onChange(n, e.target.value);
          }}
        />
      )}
      {checked && <Feedback n={n} blank={blank} value={value} mark={mark} onMark={onMark} />}
    </span>
  );
}

function Feedback({
  n,
  blank,
  value,
  mark,
  onMark,
}: Omit<BlankFieldProps, 'checked' | 'onChange'>): React.JSX.Element | null {
  if (blank.kind === 'free') return null;
  const model = blank.accepted[0] ?? '';
  if (blank.kind === 'auto') {
    return gradeAuto(blank, value) ? (
      <span className={styles.mark} data-outcome="correct">
        ✓ Right
      </span>
    ) : (
      <span className={styles.mark} data-outcome="wrong">
        ✗ Accepted: {blank.accepted.join(', ')}
      </span>
    );
  }
  if (!needsMark(blank, value)) {
    return (
      <span className={styles.mark} data-outcome="wrong">
        ✗ No answer. Model answer: {model}
      </span>
    );
  }
  return (
    <span role="group" aria-label={`Answer ${String(n + 1)}: mark it yourself`} className={styles.compare}>
      <span className={styles.pair}>
        <span className={styles.term}>Your answer</span>
        <span>{value.trim()}</span>
      </span>
      <span className={styles.pair}>
        <span className={styles.term}>Model answer</span>
        <span>{model}</span>
      </span>
      {mark === undefined ? (
        <span className={styles.markButtons}>
          <button
            type="button"
            className={styles.secondary}
            onClick={() => {
              onMark(n, 'right');
            }}
          >
            I was right
          </button>
          <button
            type="button"
            className={styles.secondary}
            onClick={() => {
              onMark(n, 'wrong');
            }}
          >
            I was wrong
          </button>
        </span>
      ) : (
        <span className={styles.mark} data-outcome={mark === 'right' ? 'correct' : 'wrong'}>
          {mark === 'right' ? 'Marked right' : 'Marked wrong'}
        </span>
      )}
    </span>
  );
}
