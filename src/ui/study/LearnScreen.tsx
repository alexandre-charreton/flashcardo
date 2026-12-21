/** Learning sessions: Learn cards, untimed checks, result (R10, R43, R48; docs/architecture.md §13.3). */
import type * as React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import type { ProgressEvent } from '../../domain/events';
import type { Item } from '../../domain/items';
import { nextItemsToLearn, planLearningChecks, weakOlderItems } from '../../domain/learning';
import { buildQuestion, type Question } from '../../domain/questions';
import type { AnswerOutcome } from '../../domain/score';
import { useAppServices } from '../appContext';
import { CATEGORY_LABELS } from '../itemText';
import { recordNewUnlocks } from '../reading/unlocks';
import { createCueMemory } from './cueMemory';
import { NotFoundScreen } from '../NotFoundScreen';
import { itemLabel } from './itemLabel';
import { LearnCard } from './LearnCard';
import styles from './Learn.module.css';
import { NeedsPack } from './PracticeScreen';
import { QuestionPlayer } from './QuestionPlayer';
import { createSessionRecorder } from './recorder';
import { SessionHeading } from './SessionHeading';
import sessionStyles from './Session.module.css';
import { useScrollToTop } from './useScrollToTop';
import { studyDataOf } from './useStudyData';
import { isStudyCategory, useSessionSetup, type SessionSetup, type StudyCategory } from './useSessionSetup';

export function LearnScreen(): React.JSX.Element {
  const { category } = useParams();
  if (!isStudyCategory(category)) return <NotFoundScreen />;
  return <Learn key={category} category={category} />;
}

function Learn({ category }: { readonly category: StudyCategory }): React.JSX.Element {
  const setup = useSessionSetup(category);
  const [extra, setExtra] = useState<readonly ProgressEvent[]>([]);
  const [run, setRun] = useState(0);
  const addEvent = useCallback((event: ProgressEvent) => {
    setExtra((list) => [...list, event]);
  }, []);
  if (setup.status === 'loading') return <p>Loading…</p>;
  if (setup.status === 'error') {
    return (
      <p role="alert" className={sessionStyles.alert}>
        Could not read the stored data: {setup.message}
      </p>
    );
  }
  if (setup.items.length === 0) return <NeedsPack mode="learn" category={category} />;
  return (
    <LearnRun
      key={run}
      category={category}
      setup={{ ...setup, events: [...setup.events, ...extra] }}
      onEvent={addEvent}
      onAgain={() => {
        setRun((n) => n + 1);
      }}
    />
  );
}

/** R48.1: Kanjis and Lessons have a start lesson; Kanas has none. */
function startLesson(category: StudyCategory, setup: SessionSetup): number | null {
  if (category === 'kanji') return setup.settings.learnFrom.kanji;
  if (category === 'lesson') return setup.settings.learnFrom.lesson;
  return null;
}

interface Check {
  readonly index: number;
  readonly question: Question;
}

type Phase =
  | { readonly kind: 'cards'; readonly index: number }
  | { readonly kind: 'checks'; readonly check: Check }
  | { readonly kind: 'result' };

function LearnRun({
  category,
  setup,
  onEvent,
  onAgain,
}: {
  readonly category: StudyCategory;
  readonly setup: SessionSetup;
  readonly onEvent: (event: ProgressEvent) => void;
  readonly onAgain: () => void;
}): React.JSX.Element {
  const services = useAppServices();
  const { clock, rng, sync, repository, progress, newId } = services;

  const [start] = useState(() => {
    const data = studyDataOf(setup.events);
    const newItems = nextItemsToLearn(
      setup.items,
      data.progress,
      setup.settings.learnSize,
      startLesson(category, setup),
    );
    const weak = weakOlderItems(setup.items, data.progress);
    const checks = planLearningChecks(
      newItems.map((i) => i.id),
      weak.map((i) => i.id),
      rng,
    );
    const items = new Map<string, Item>(setup.items.map((i) => [i.id, i] as const));
    const cues = createCueMemory(data.progress);
    const build = (from: number): Check | null => {
      for (let index = from; index < checks.length; index++) {
        const item = items.get(checks[index] ?? '');
        const question = item
          ? buildQuestion(
              item,
              { categoryItems: setup.items, isKanjiLearned: data.isKanjiLearned, lastCueOf: cues.lastCueOf },
              rng,
            )
          : null;
        if (question) return { index, question };
      }
      return null;
    };
    const recorder = createSessionRecorder(
      { progress: services.progress, clock, newId: services.newId, device: setup.device, onEvent },
      category,
      'learn',
    );
    return { data, newItems, checks, build, recorder, cues };
  });
  const [phase, setPhase] = useState<Phase>({ kind: 'cards', index: 0 });
  const step = phase.kind === 'checks' ? phase.check.index : phase.kind === 'cards' ? phase.index : 0;
  useScrollToTop(`${phase.kind} ${String(step)}`);
  const [saveError, setSaveError] = useState<string | null>(null);
  const failed = useCallback((error: unknown) => {
    setSaveError(error instanceof Error ? error.message : String(error));
  }, []);

  // The session starts with its first card (ADR-014 §3); once, also under StrictMode's double effects.
  const started = useRef(false);
  useEffect(() => {
    if (started.current || start.newItems.length === 0) return;
    started.current = true;
    start.recorder.start().catch(failed);
  }, [start, failed]);

  // R48.3: the new items become learned when the result screen is reached.
  const learned = useRef(false);
  useEffect(() => {
    if (phase.kind !== 'result' || learned.current) return;
    learned.current = true;
    start.recorder.learned(start.newItems.map((i) => i.id)).catch(failed);
    // Then, once the session's writes have settled, the readings it unlocked (R39) and a sync (ADR-017 §4). A failure to
    // record them is left to the next screen that loads the readings.
    void start.recorder
      .settled()
      .then(() => recordNewUnlocks({ repository, progress, clock, newId }))
      .catch(() => undefined)
      .then(() => {
        sync.requestSync();
      });
  }, [phase.kind, start, failed, sync, repository, progress, clock, newId]);

  const toChecksFrom = useCallback(
    (from: number) => {
      const next = start.build(from);
      setPhase(next ? { kind: 'checks', check: next } : { kind: 'result' });
    },
    [start],
  );

  const onAnswered = useCallback(
    (outcome: AnswerOutcome) => {
      if (phase.kind !== 'checks') return;
      const { itemId, cue } = phase.check.question;
      if (cue !== undefined) start.cues.remember(itemId, cue);
      start.recorder.answer(itemId, outcome, cue).catch(failed);
    },
    [phase, start, failed],
  );

  const onNext = useCallback(() => {
    if (phase.kind === 'checks') toChecksFrom(phase.check.index + 1);
  }, [phase, toChecksFrom]);

  const name = CATEGORY_LABELS[category];
  if (start.newItems.length === 0) {
    return (
      <div className={sessionStyles.screen}>
        <SessionHeading mode="learn" category={category} />
        <p>You have learned every item in {name}.</p>
        <p>
          <Link to="/">Home</Link>
        </p>
      </div>
    );
  }

  const alert = saveError && (
    <p role="alert" className={sessionStyles.alert}>
      Your progress could not be saved: {saveError}
    </p>
  );

  if (phase.kind === 'result') {
    const n = start.newItems.length;
    return (
      <div className={sessionStyles.screen}>
        <h1>Learning finished</h1>
        {alert}
        <p className={sessionStyles.summary}>
          You learned {n} new {n === 1 ? 'item' : 'items'}.
        </p>
        <ol aria-label="Learned items" className={sessionStyles.results}>
          {start.newItems.map((item) => {
            const label = itemLabel(item);
            return (
              <li key={item.id} className={sessionStyles.result}>
                <span lang="ja" className={sessionStyles.resultJp}>
                  {label.jp}
                </span>
                <span className={sessionStyles.resultGloss}>{label.gloss}</span>
              </li>
            );
          })}
        </ol>
        <p className={sessionStyles.actions}>
          <button type="button" className={sessionStyles.primary} onClick={onAgain}>
            Learn more
          </button>
          <Link to="/" className={sessionStyles.secondary}>
            Home
          </Link>
        </p>
      </div>
    );
  }

  if (phase.kind === 'cards') {
    const item = start.newItems[phase.index];
    const last = phase.index === start.newItems.length - 1;
    return (
      <div className={sessionStyles.screen}>
        <SessionHeading mode="learn" category={category} />
        <div className={sessionStyles.bar}>
          <p className={sessionStyles.counter}>
            Card {phase.index + 1} of {start.newItems.length}
          </p>
        </div>
        {alert}
        {item && <LearnCard key={item.id} item={item} isKanjiLearned={start.data.isKanjiLearned} />}
        <p className={styles.next}>
          <button
            type="button"
            className={sessionStyles.primary}
            onClick={() => {
              if (last) toChecksFrom(0);
              else setPhase({ kind: 'cards', index: phase.index + 1 });
            }}
          >
            {last ? 'Start the checks' : 'Next'}
          </button>
        </p>
      </div>
    );
  }

  return (
    <div className={sessionStyles.screen}>
      <SessionHeading mode="learn" category={category} />
      <div className={sessionStyles.bar}>
        <p className={sessionStyles.counter}>
          Check {phase.check.index + 1} of {start.checks.length}
        </p>
      </div>
      {alert}
      <QuestionPlayer
        key={phase.check.index}
        question={phase.check.question}
        allowedMs={null}
        clock={clock}
        isKanjiLearned={start.data.isKanjiLearned}
        onAnswered={onAnswered}
        onNext={onNext}
      />
    </div>
  );
}
