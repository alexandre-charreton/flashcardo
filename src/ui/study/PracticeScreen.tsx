/** Revision and Quiz sessions (R11–R18, R23, R44–R47; docs/architecture.md §13.3). */
import type * as React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import type { ProgressEvent, SessionMode } from '../../domain/events';
import { isGrammar, type Item } from '../../domain/items';
import { planPractice } from '../../domain/pools';
import { isLearned, scoreOf } from '../../domain/progress';
import { buildQuestion, type Question } from '../../domain/questions';
import { scoreAfterQuizAnswer, type AnswerOutcome } from '../../domain/score';
import { timeAllowedMs } from '../../domain/timer';
import { useAppServices } from '../appContext';
import { CATEGORY_LABELS } from '../itemText';
import { createCueMemory } from './cueMemory';
import { NotFoundScreen } from '../NotFoundScreen';
import { QuestionPlayer } from './QuestionPlayer';
import { createSessionRecorder, type SessionRecorder } from './recorder';
import { SessionHeading } from './SessionHeading';
import styles from './Session.module.css';
import { SessionResult, type AskedResult } from './SessionResult';
import { useScrollToTop } from './useScrollToTop';
import { studyDataOf } from './useStudyData';
import { isStudyCategory, useSessionSetup, type SessionSetup, type StudyCategory } from './useSessionSetup';

type Mode = 'revise' | 'quiz';

export function PracticeScreen({ mode }: { readonly mode: Mode }): React.JSX.Element {
  const { category } = useParams();
  if (!isStudyCategory(category)) return <NotFoundScreen />;
  return <Practice key={`${mode}/${category}`} mode={mode} category={category} />;
}

/** The setup and the run counter ("Again" starts a new run with the events of the previous ones). */
function Practice({ mode, category }: { readonly mode: Mode; readonly category: StudyCategory }): React.JSX.Element {
  const setup = useSessionSetup(category);
  const [extra, setExtra] = useState<readonly ProgressEvent[]>([]);
  const [run, setRun] = useState(0);
  const addEvent = useCallback((event: ProgressEvent) => {
    setExtra((list) => [...list, event]);
  }, []);
  if (setup.status === 'loading') return <p>Loading…</p>;
  if (setup.status === 'error') {
    return (
      <p role="alert" className={styles.alert}>
        Could not read the stored data: {setup.message}
      </p>
    );
  }
  if (setup.items.length === 0) return <NeedsPack mode={mode} category={category} />;
  return (
    <PracticeRun
      key={run}
      mode={mode}
      category={category}
      setup={{ ...setup, events: [...setup.events, ...extra] }}
      onEvent={addEvent}
      onAgain={() => {
        setRun((n) => n + 1);
      }}
    />
  );
}

function isGrammarId(items: ReadonlyMap<string, Item>, itemId: string): boolean {
  const item = items.get(itemId);
  return item !== undefined && isGrammar(item);
}

export function NeedsPack({
  mode,
  category,
}: {
  readonly mode: SessionMode;
  readonly category: StudyCategory;
}): React.JSX.Element {
  return (
    <div className={styles.screen}>
      <SessionHeading mode={mode} category={category} />
      <p>Import a content pack to study {CATEGORY_LABELS[category]}.</p>
      <p>
        <Link to="/import">Import content pack</Link>
      </p>
    </div>
  );
}

interface Current {
  readonly index: number;
  readonly question: Question;
}

/** The next item from `from` on that gives a question (a tiny pack may have none for some items, ADR-012 §5). */
function nextQuestion(
  ids: readonly string[],
  from: number,
  build: (itemId: string) => Question | null,
): Current | null {
  for (let index = from; index < ids.length; index++) {
    const question = build(ids[index] ?? '');
    if (question) return { index, question };
  }
  return null;
}

function emptyMessage(mode: Mode, category: StudyCategory, anyLearned: boolean, anyPlanned: boolean): string {
  if (!anyLearned) return 'Learn some items first.';
  // A tiny pack can plan items that give no question: none has a valid wrong option (ADR-012 §5).
  if (anyPlanned)
    return `No question can be made yet: ${CATEGORY_LABELS[category]} needs more items to give wrong answers.`;
  return mode === 'revise'
    ? 'Nothing to revise right now: every learned item is perfect or resting.'
    : 'Nothing to quiz right now: every learned item is resting.';
}

function PracticeRun({
  mode,
  category,
  setup,
  onEvent,
  onAgain,
}: {
  readonly mode: Mode;
  readonly category: StudyCategory;
  readonly setup: SessionSetup;
  readonly onEvent: (event: ProgressEvent) => void;
  readonly onAgain: () => void;
}): React.JSX.Element {
  const services = useAppServices();
  const { clock, rng, sync } = services;

  // Fixed for the whole run: the progress at its start, its plan, its recorder and its first question.
  const [start] = useState(() => {
    const data = studyDataOf(setup.events);
    const ids = setup.items.map((i) => i.id);
    const plan = planPractice(mode, category, ids, data.progress, setup.settings, rng);
    const items = new Map(setup.items.map((i) => [i.id, i] as const));
    const recorder: SessionRecorder = createSessionRecorder(
      { progress: services.progress, clock, newId: services.newId, device: setup.device, onEvent },
      category,
      mode,
    );
    const cues = createCueMemory(data.progress);
    const build = (itemId: string): Question | null => {
      const item = items.get(itemId);
      return item
        ? buildQuestion(
            item,
            { categoryItems: setup.items, isKanjiLearned: data.isKanjiLearned, lastCueOf: cues.lastCueOf },
            rng,
          )
        : null;
    };
    const planned = plan.kind === 'ready' ? plan.itemIds : [];
    return {
      data,
      items,
      recorder,
      cues,
      build,
      planned,
      first: nextQuestion(planned, 0, build),
      anyLearned: ids.some((id) => isLearned(data.progress, id)),
    };
  });
  const [current, setCurrent] = useState<Current | null>(start.first);
  const [results, setResults] = useState<readonly AskedResult[]>([]);
  const [finished, setFinished] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const failed = useCallback((error: unknown) => {
    setSaveError(error instanceof Error ? error.message : String(error));
  }, []);

  // The session starts when its first question shows (ADR-014 §3). Once, also under StrictMode's double effects.
  const started = useRef(false);
  useEffect(() => {
    if (started.current || start.first === null) return;
    started.current = true;
    start.recorder.start().catch(failed);
  }, [start, failed]);

  // A finished session asks for a sync once its writes have settled (ADR-017 §4).
  const syncAsked = useRef(false);
  const done = finished || current === null;
  useScrollToTop(done ? 'result' : current.index);
  useEffect(() => {
    if (!done || start.first === null || syncAsked.current) return;
    syncAsked.current = true;
    void start.recorder.settled().then(() => {
      sync.requestSync();
    });
  }, [done, start, sync]);

  const onAnswered = useCallback(
    (outcome: AnswerOutcome) => {
      if (!current) return;
      const { itemId, cue } = current.question;
      const before = scoreOf(start.data.progress, itemId);
      const after = mode === 'quiz' ? scoreAfterQuizAnswer(before, outcome) : before;
      setResults((list) => [...list, { itemId, outcome, scoreBefore: before, scoreAfter: after }]);
      // Stored at once: a session left early keeps its answers (R44).
      if (cue !== undefined) start.cues.remember(itemId, cue);
      start.recorder.answer(itemId, outcome, cue).catch(failed);
    },
    [current, start, mode, failed],
  );

  const onNext = useCallback(() => {
    const next = current ? nextQuestion(start.planned, current.index + 1, start.build) : null;
    setCurrent(next);
    if (next === null) setFinished(true);
  }, [current, start]);

  if (start.first === null) {
    return (
      <div className={styles.screen}>
        <SessionHeading mode={mode} category={category} />
        <p>{emptyMessage(mode, category, start.anyLearned, start.planned.length > 0)}</p>
        <p>
          <Link to="/">Home</Link>
        </p>
      </div>
    );
  }
  if (finished || current === null) {
    return <SessionResult mode={mode} results={results} items={start.items} onAgain={onAgain} />;
  }
  const itemId = current.question.itemId;
  return (
    <div className={styles.screen}>
      <SessionHeading mode={mode} category={category} />
      <div className={styles.bar}>
        <p className={styles.counter}>
          Question {current.index + 1} of {start.planned.length}
        </p>
        <button
          type="button"
          className={styles.end}
          onClick={() => {
            setFinished(true);
          }}
        >
          End session
        </button>
      </div>
      {saveError && (
        <p role="alert" className={styles.alert}>
          Your progress could not be saved: {saveError}
        </p>
      )}
      <QuestionPlayer
        key={current.index}
        question={current.question}
        allowedMs={timeAllowedMs(
          scoreOf(start.data.progress, itemId),
          setup.settings,
          // R30.1: grammar questions get double the time.
          isGrammarId(start.items, itemId) ? 'grammar' : 'normal',
        )}
        clock={clock}
        isKanjiLearned={start.data.isKanjiLearned}
        onAnswered={onAnswered}
        onNext={onNext}
      />
    </div>
  );
}
