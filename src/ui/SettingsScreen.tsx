/** Settings (docs/architecture.md §13.3): session sizes (R46), timer (R47), start lessons (R48.1), theme. */
import type * as React from 'react';
import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router';
import {
  DEFAULT_SETTINGS,
  SETTING_LIMITS,
  validateSettings,
  type EngineSettings,
  type SettingKey,
} from '../domain/settings';
import { useAppServices } from './appContext';
import { SyncPanel } from './SyncPanel';
import styles from './SettingsScreen.module.css';
import type { ThemeChoice } from './theme';
import { useSyncRevision } from './useSync';

export interface SettingsForm {
  learnSize: string;
  reviseSize: string;
  quizSize: string;
  t0Seconds: string;
  t10Seconds: string;
  /** '' = From the start. */
  learnFromKanji: string;
  learnFromLesson: string;
}

const formOf = (s: EngineSettings): SettingsForm => ({
  learnSize: String(s.learnSize),
  reviseSize: String(s.reviseSize),
  quizSize: String(s.quizSize),
  t0Seconds: String(s.t0Seconds),
  t10Seconds: String(s.t10Seconds),
  learnFromKanji: s.learnFrom.kanji === null ? '' : String(s.learnFrom.kanji),
  learnFromLesson: s.learnFrom.lesson === null ? '' : String(s.learnFrom.lesson),
});

/** Empty or non-numeric text gives NaN, which validateSettings refuses. */
const numberOf = (text: string): number => (text.trim() === '' ? NaN : Number(text));

export function settingsFromForm(form: SettingsForm): EngineSettings {
  return {
    learnSize: numberOf(form.learnSize),
    reviseSize: numberOf(form.reviseSize),
    quizSize: numberOf(form.quizSize),
    t0Seconds: numberOf(form.t0Seconds),
    t10Seconds: numberOf(form.t10Seconds),
    learnFrom: {
      kanji: form.learnFromKanji === '' ? null : Number(form.learnFromKanji),
      lesson: form.learnFromLesson === '' ? null : Number(form.learnFromLesson),
    },
  };
}

type NumberKey = 'learnSize' | 'reviseSize' | 'quizSize' | 't0Seconds' | 't10Seconds';
type Problems = Partial<Record<SettingKey, string>>;

function NumberField({
  name,
  label,
  limits,
  form,
  problems,
  onChange,
}: {
  readonly name: NumberKey;
  readonly label: string;
  readonly limits: readonly [number, number];
  readonly form: SettingsForm;
  readonly problems: Problems;
  readonly onChange: (name: NumberKey, value: string) => void;
}): React.JSX.Element {
  const id = useId();
  const problem = problems[name];
  return (
    <div className={styles.field}>
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="number"
        inputMode="numeric"
        min={limits[0]}
        max={limits[1]}
        step={1}
        value={form[name]}
        aria-invalid={problem ? true : undefined}
        aria-describedby={problem ? `${id}-problem` : undefined}
        onChange={(e) => {
          onChange(name, e.target.value);
        }}
      />
      <span className={styles.range}>
        {limits[0]}–{limits[1]}
      </span>
      {problem && (
        <span id={`${id}-problem`} className={styles.problem}>
          {problem}
        </span>
      )}
    </div>
  );
}

function LessonSelect({
  label,
  limits,
  value,
  onChange,
}: {
  readonly label: string;
  readonly limits: readonly [number, number];
  readonly value: string;
  readonly onChange: (value: string) => void;
}): React.JSX.Element {
  const id = useId();
  const lessons = Array.from({ length: limits[1] - limits[0] + 1 }, (_, i) => limits[0] + i);
  return (
    <div className={styles.field}>
      <label htmlFor={id}>{label}</label>
      <select
        id={id}
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
        }}
      >
        <option value="">From the start</option>
        {lessons.map((n) => (
          <option key={n} value={String(n)}>
            Lesson {n}
          </option>
        ))}
      </select>
    </div>
  );
}

const THEMES: readonly { readonly value: ThemeChoice; readonly label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

function ThemePicker(): React.JSX.Element {
  const { theme } = useAppServices();
  const [current, setCurrent] = useState<ThemeChoice>(() => theme.current());
  const name = useId();
  return (
    <fieldset className={styles.group} role="radiogroup" aria-labelledby={`${name}-legend`}>
      <legend id={`${name}-legend`}>Theme</legend>
      <p className={styles.help}>Applies at once on this device.</p>
      <div className={styles.choices}>
        {THEMES.map((t) => (
          <label key={t.value} className={styles.choice}>
            <input
              type="radio"
              name={name}
              value={t.value}
              checked={current === t.value}
              onChange={() => {
                theme.choose(t.value);
                setCurrent(t.value);
              }}
            />
            {t.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

type LoadState =
  | { readonly status: 'loading' }
  | { readonly status: 'error'; readonly message: string }
  | { readonly status: 'ready' };

export function SettingsScreen(): React.JSX.Element {
  const { progress, clock, sync } = useAppServices();
  const [load, setLoad] = useState<LoadState>({ status: 'loading' });
  const [form, setForm] = useState<SettingsForm>(() => formOf(DEFAULT_SETTINGS));
  const [problems, setProblems] = useState<Problems>({});
  const [saved, setSaved] = useState<string | null>(null);
  // A sync may store newer settings while the screen is open: they replace the form unless it has unsaved edits, so
  // a later Save does not send old values back with a new save time (R46).
  const revision = useSyncRevision();
  const edited = useRef(false);
  const scoresHeading = useId();

  useEffect(() => {
    let active = true;
    progress.getSettings().then(
      (settings) => {
        if (!active || edited.current) return;
        setForm(formOf(settings));
        setLoad({ status: 'ready' });
      },
      (error: unknown) => {
        if (active) setLoad({ status: 'error', message: error instanceof Error ? error.message : String(error) });
      },
    );
    return () => {
      active = false;
    };
  }, [progress, revision]);

  const change = (patch: Partial<SettingsForm>): void => {
    edited.current = true;
    setForm((f) => ({ ...f, ...patch }));
    setSaved(null);
  };

  const submit = (event: React.FormEvent): void => {
    event.preventDefault();
    const settings = settingsFromForm(form);
    const found = validateSettings(settings);
    const next: Problems = {};
    for (const p of found) next[p.key] ??= p.message;
    setProblems(next);
    if (found.length > 0) {
      setSaved(null);
      return;
    }
    progress.saveSettings(settings, clock.now()).then(
      () => {
        edited.current = false;
        setSaved('Settings saved.');
        sync.requestSync(); // settings sync, the newest save wins (R46, decisions.md 2026-12-20)
      },
      (error: unknown) => {
        setSaved(`The settings could not be saved: ${error instanceof Error ? error.message : String(error)}`);
      },
    );
  };

  const numberField = (name: NumberKey, label: string, limits: readonly [number, number]): React.JSX.Element => (
    <NumberField
      name={name}
      label={label}
      limits={limits}
      form={form}
      problems={problems}
      onChange={(key, value) => {
        change({ [key]: value });
      }}
    />
  );

  return (
    <div className={styles.screen}>
      <h1>Settings</h1>
      {load.status === 'loading' && <p>Loading…</p>}
      {load.status === 'error' && (
        <p role="alert" className={styles.problem}>
          Could not read the stored settings: {load.message}
        </p>
      )}
      {load.status === 'ready' && (
        <form onSubmit={submit} noValidate>
          <fieldset className={styles.group}>
            <legend>Session sizes</legend>
            {numberField('learnSize', 'New items per Learning session', SETTING_LIMITS.learnSize)}
            {numberField('reviseSize', 'Questions per Revision session', SETTING_LIMITS.reviseSize)}
            {numberField('quizSize', 'Questions per Quiz session', SETTING_LIMITS.quizSize)}
          </fieldset>
          <fieldset className={styles.group}>
            <legend>Time per question</legend>
            <p className={styles.help}>A low score gets more time. Grammar questions get twice as long.</p>
            {numberField('t0Seconds', 'Seconds at score 0', SETTING_LIMITS.seconds)}
            {numberField('t10Seconds', 'Seconds at score 10', SETTING_LIMITS.seconds)}
          </fieldset>
          <fieldset className={styles.group}>
            <legend>Learning order</legend>
            <p className={styles.help}>Learning takes new items from this lesson on, then the earlier ones.</p>
            <LessonSelect
              label="Kanjis: learn from"
              limits={SETTING_LIMITS.kanjiLesson}
              value={form.learnFromKanji}
              onChange={(value) => {
                change({ learnFromKanji: value });
              }}
            />
            <LessonSelect
              label="Lessons: learn from"
              limits={SETTING_LIMITS.lessonLesson}
              value={form.learnFromLesson}
              onChange={(value) => {
                change({ learnFromLesson: value });
              }}
            />
          </fieldset>
          <div className={styles.actions}>
            <button type="submit" className={styles.primary}>
              Save settings
            </button>
            <button
              type="button"
              onClick={() => {
                change(formOf(DEFAULT_SETTINGS));
                setProblems({});
              }}
            >
              Restore defaults
            </button>
          </div>
          <p role="status" className={styles.status}>
            {saved}
          </p>
        </form>
      )}
      <ThemePicker />
      <section className={styles.group} aria-labelledby={scoresHeading}>
        <h2 id={scoresHeading} className={styles.heading}>
          Scores
        </h2>
        <p className={styles.help}>
          Set the score of kanas, kanjis and lesson items yourself, or mark them as learned.
        </p>
        <Link to="/scores/kana">Change scores by hand</Link>
      </section>
      <SyncPanel />
    </div>
  );
}
