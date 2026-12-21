/** Scores set by hand (R53, ADR-022 §5): `#/scores/:category`, opened from Settings. */
import type * as React from 'react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link, NavLink, useParams } from 'react-router';
import type { Item } from '../../domain/items';
import { isLearned, projectProgress, scoreOf, type Progress } from '../../domain/progress';
import { SCORE_MAX, SCORE_MIN } from '../../domain/score';
import { useAppServices } from '../appContext';
import { CATEGORY_LABELS, itemCount, PAGE_SIZE } from '../itemText';
import { NotFoundScreen } from '../NotFoundScreen';
import { useSyncRevision } from '../useSync';
import { changeScores } from './changeScores';
import { matchesSearch, rowText, stateText } from './scoreRows';
import styles from './ScoresScreen.module.css';

const CATEGORIES = ['kana', 'kanji', 'lesson'] as const;
type ScoredCategory = (typeof CATEGORIES)[number];
const isScored = (value: string | undefined): value is ScoredCategory => CATEGORIES.some((c) => c === value);

/** The value of the "New score" list for "Not learned"; '' is "Choose…", the others are the scores. */
const NOT_LEARNED = 'none';
const SCORES = Array.from({ length: SCORE_MAX - SCORE_MIN + 1 }, (_, i) => String(SCORE_MIN + i));

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/** Kanas are filtered by script, the other categories by lesson. */
const groupOf = (item: Item): string => (item.category === 'kana' ? item.subtype : String(item.lesson));
const groupLabel = (group: string): string =>
  group === 'hiragana' ? 'Hiragana' : group === 'katakana' ? 'Katakana' : `Lesson ${group}`;

type Load =
  | { readonly status: 'loading' }
  | { readonly status: 'error'; readonly message: string }
  | { readonly status: 'ready'; readonly items: readonly Item[]; readonly progress: Progress };

/** The category's items with their progress; read again after a sync that changed something, and after `reload`. */
function useScoredItems(category: ScoredCategory): { readonly load: Load; readonly reload: () => void } {
  const { repository, progress } = useAppServices();
  const revision = useSyncRevision();
  const [changes, setChanges] = useState(0);
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  useEffect(() => {
    let active = true;
    Promise.all([repository.listAllItems(category), progress.listEvents()]).then(
      ([items, events]) => {
        if (active) setLoad({ status: 'ready', items, progress: projectProgress(events) });
      },
      (error: unknown) => {
        if (active) setLoad({ status: 'error', message: messageOf(error) });
      },
    );
    return () => {
      active = false;
    };
  }, [repository, progress, category, revision, changes]);
  return {
    load,
    reload: () => {
      setChanges((n) => n + 1);
    },
  };
}

function Row({
  item,
  state,
  checked,
  onToggle,
}: {
  readonly item: Item;
  readonly state: string;
  readonly checked: boolean;
  readonly onToggle: (id: string) => void;
}): React.JSX.Element {
  const { jp, reading, text } = rowText(item);
  return (
    <li>
      <label className={styles.row}>
        <input
          type="checkbox"
          checked={checked}
          onChange={() => {
            onToggle(item.id);
          }}
        />{' '}
        <span className={styles.jp} lang="ja">
          {jp}
        </span>{' '}
        <span className={styles.text}>
          {reading !== '' && (
            <span className={styles.reading} lang="ja">
              {reading}
            </span>
          )}{' '}
          <span>{text}</span>
        </span>{' '}
        <span className={styles.state}>{state}</span>
      </label>
    </li>
  );
}

type Message = { readonly kind: 'done' | 'problem'; readonly text: string };

function confirmText(count: number, fresh: number, score: number | null): string {
  if (score === null) {
    return `Put ${itemCount(count)} back to not learned? Their scores are lost, and Learning offers them again.`;
  }
  const some = `${fresh.toLocaleString('en-US')} of them ${fresh === 1 ? 'is' : 'are'}`;
  const learns =
    fresh === 0 ? '' : ` ${fresh === count ? 'They are' : some} not learned yet and will count as learned.`;
  return `Set ${itemCount(count)} to score ${String(score)}?${learns}`;
}

const doneText = (count: number, score: number | null): string =>
  score === null
    ? `${itemCount(count)} put back to not learned.`
    : `${itemCount(count)} set to score ${String(score)}.`;

/** The bar under the list: the new score, the button, and the confirmation of a change of several items. */
function ChangeBar({
  selected,
  isNew,
  onChanged,
}: {
  readonly selected: ReadonlySet<string>;
  readonly isNew: (id: string) => boolean;
  readonly onChanged: () => void;
}): React.JSX.Element {
  const services = useAppServices();
  const scoreId = useId();
  const [choice, setChoice] = useState('');
  /** The selection the question is about: any other selection takes the question away for good. */
  const [askedFor, setAskedFor] = useState<ReadonlySet<string> | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);
  const setButton = useRef<HTMLButtonElement>(null);
  const confirmButton = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef(false);
  const score = choice === NOT_LEARNED ? null : Number(choice);
  const confirming = askedFor === selected;

  // The focus goes to the question, and back to the button that asked it once it is answered. A question that a new search
  // or selection takes away leaves the focus where the user is.
  useEffect(() => {
    if (confirming) confirmButton.current?.focus();
    else if (returnFocus.current) setButton.current?.focus();
    returnFocus.current = false;
  }, [confirming]);

  const apply = (): void => {
    if (busy) return;
    const ids = [...selected];
    returnFocus.current = confirming;
    setBusy(true);
    setMessage(null);
    changeScores(services, ids, score)
      .then(
        () => {
          setMessage({ kind: 'done', text: doneText(ids.length, score) });
          onChanged();
        },
        (error: unknown) => {
          setMessage({ kind: 'problem', text: `The scores could not be saved: ${messageOf(error)}` });
        },
      )
      .finally(() => {
        setBusy(false);
        setAskedFor(null);
      });
  };

  const start = (): void => {
    setMessage(null);
    if (selected.size === 0) setMessage({ kind: 'done', text: 'Tick at least one item first.' });
    else if (choice === '') setMessage({ kind: 'done', text: 'Choose a score first.' });
    else if (selected.size > 1) setAskedFor(selected);
    else apply();
  };

  return (
    <section className={styles.bar} aria-label="Change the scores">
      {confirming ? (
        <>
          <p className={styles.question}>{confirmText(selected.size, [...selected].filter(isNew).length, score)}</p>
          <div className={styles.actions}>
            <button type="button" ref={confirmButton} className={styles.primary} onClick={apply}>
              Change {itemCount(selected.size)}
            </button>
            <button
              type="button"
              onClick={() => {
                returnFocus.current = true;
                setAskedFor(null);
              }}
            >
              Cancel
            </button>
          </div>
        </>
      ) : (
        <div className={styles.actions}>
          <p className={styles.selected}>{selected.size.toLocaleString('en-US')} selected</p>
          <label htmlFor={scoreId}>New score</label>
          <select
            id={scoreId}
            value={choice}
            onChange={(event) => {
              setChoice(event.target.value);
              setMessage(null);
            }}
          >
            <option value="">Choose…</option>
            <option value={NOT_LEARNED}>Not learned</option>
            {SCORES.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
          <button type="button" ref={setButton} className={styles.primary} onClick={start}>
            Set score
          </button>
        </div>
      )}
      <p role="status" className={styles.message}>
        {message?.kind === 'done' && message.text}
      </p>
      {message?.kind === 'problem' && (
        <p role="alert" className={styles.alert}>
          {message.text}
        </p>
      )}
    </section>
  );
}

const NOTHING: ReadonlySet<string> = new Set();

function ScoreList({
  items,
  progress,
  onChanged,
}: {
  readonly items: readonly Item[];
  readonly progress: Progress;
  readonly onChanged: () => void;
}): React.JSX.Element {
  const [group, setGroup] = useState('');
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [ticked, setSelected] = useState<ReadonlySet<string>>(NOTHING);
  const groups = useMemo(() => [...new Set(items.map(groupOf))], [items]);
  const matching = useMemo(
    () => items.filter((item) => (group === '' || groupOf(item) === group) && matchesSearch(item, query)),
    [items, group, query],
  );
  // A synced pack can take items out of the list while the page is open: they are not changed (ADR-022 §5).
  const selected = useMemo(
    () => new Set(matching.filter((item) => ticked.has(item.id)).map((item) => item.id)),
    [matching, ticked],
  );
  const byScript = items[0]?.category === 'kana';

  /** A new filter or search starts again: nothing that is out of the list stays selected (ADR-022 §5). */
  const narrow = (change: () => void): void => {
    change();
    setSelected(NOTHING);
    setLimit(PAGE_SIZE);
  };
  const toggle = (id: string): void => {
    setSelected((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  };

  return (
    <>
      <div className={styles.filters}>
        <label className={styles.filter}>
          <span>{byScript ? 'Script' : 'Lesson'}</span>
          <select
            value={group}
            onChange={(event) => {
              narrow(() => {
                setGroup(event.target.value);
              });
            }}
          >
            <option value="">{byScript ? 'Both scripts' : 'All lessons'}</option>
            {groups.map((g) => (
              <option key={g} value={g}>
                {groupLabel(g)}
              </option>
            ))}
          </select>
        </label>
        <label className={styles.filter}>
          <span>Search</span>
          <input
            type="search"
            value={query}
            onChange={(event) => {
              narrow(() => {
                setQuery(event.target.value);
              });
            }}
          />
        </label>
      </div>
      {matching.length === 0 ? (
        <p>No item matches.</p>
      ) : (
        <>
          <div className={styles.actions}>
            <button
              type="button"
              onClick={() => {
                setSelected(new Set(matching.map((item) => item.id)));
              }}
            >
              Select all {itemCount(matching.length)}
            </button>
            <button
              type="button"
              onClick={() => {
                setSelected(NOTHING);
              }}
            >
              Clear selection
            </button>
          </div>
          <ul aria-label="Items" className={styles.list}>
            {matching.slice(0, limit).map((item) => (
              <Row
                key={item.id}
                item={item}
                state={stateText(isLearned(progress, item.id), scoreOf(progress, item.id))}
                checked={selected.has(item.id)}
                onToggle={toggle}
              />
            ))}
          </ul>
          {matching.length > limit && (
            <button
              type="button"
              className={styles.more}
              onClick={() => {
                setLimit((n) => n + PAGE_SIZE);
              }}
            >
              Show more
            </button>
          )}
        </>
      )}
      <ChangeBar
        selected={selected}
        isNew={(id) => !isLearned(progress, id)}
        onChanged={() => {
          setSelected(NOTHING);
          onChanged();
        }}
      />
    </>
  );
}

function CategoryScores({ category }: { readonly category: ScoredCategory }): React.JSX.Element {
  const { load, reload } = useScoredItems(category);
  if (load.status === 'loading') return <p>Loading…</p>;
  if (load.status === 'error') {
    return (
      <p role="alert" className={styles.alert}>
        Could not read the stored content: {load.message}
      </p>
    );
  }
  if (load.items.length === 0) {
    return (
      <p>
        Import a content pack to see these items. <Link to="/import">Import</Link>
      </p>
    );
  }
  return <ScoreList items={load.items} progress={load.progress} onChanged={reload} />;
}

export function ScoresScreen(): React.JSX.Element {
  const { category } = useParams();
  if (!isScored(category)) return <NotFoundScreen />;
  return (
    <div className={styles.screen}>
      <h1 className={styles.title}>Scores</h1>
      <p className={styles.help}>
        Tick items and give them a score from {SCORE_MIN} to {SCORE_MAX}. An item with a score counts as learned.
      </p>
      <nav aria-label="Categories" className={styles.tabs}>
        {CATEGORIES.map((c) => (
          <NavLink key={c} to={`/scores/${c}`} className={styles.tab}>
            {CATEGORY_LABELS[c]}
          </NavLink>
        ))}
      </nav>
      <CategoryScores key={category} category={category} />
    </div>
  );
}
