# ADR-015 — Session runtime: question view, timer bar, feedback and dark mode

Status: accepted (2026-12-20, Phase 4) · Requirements: R19–R23, R34–R37, R47, R48.2 · Builds on ADR-002, ADR-012

## Context
A timed question must show a full-width bar that empties and changes colour (R22), time out exactly once (R15, R47.3),
and wait 1.2 s after a correct answer or until a tap after a wrong one (R47). Tests may not wait for real time
(CLAUDE.md). The PC user should be able to answer from the keyboard.

## Decision
1. **Timer bar**: `TimerBar({ allowedMs, startedAt, clock, stopped })` repaints on `requestAnimationFrame`, reading the
   injected clock; width = time left / allowed, colour = `timerColour`, label = `secondsLeftLabel` (ADR from Phase 3).
   The time-out is a single `setTimeout(allowedMs)` owned by the question runner, not by the bar, so it fires even when a
   background tab throttles frames. Answering clears it; it can never fire after an answer. When the bar stops (an
   answer or the time-out) it reads the clock once and keeps that value, not the last frame's, which can be up to a frame
   earlier ("1 s" next to "Time is up", Phase 4 review).
2. **Feedback**: pure `outcomeOf`, `autoAdvanceMs` (1,200 ms after a correct answer, none otherwise) and
   `instructionOf(format)` in `src/ui/study/feedback.ts`. The runner shows "Continue" after a wrong answer or a time-out
   and never advances by itself then.
3. **Faces** render through `FaceView`; words use `WrittenForm` with the real learned-kanji predicate and the face's
   `furigana` flag. Options are `<button>`s; keys 1–4 choose, Enter or Space continues. After an answer every option is
   disabled and carries `data-result` (`correct`, `wrong`, `answer`) and an accessible description.
4. **Testing time**: unit tests use Vitest fake timers with `requestAnimationFrame`, `setTimeout` and `Date` faked; the
   injected clock is `{ now: () => Date.now() }` under fake timers. E2E tests use Playwright's `page.clock` (it fakes
   `Date`, timers and `requestAnimationFrame`), so a 12 s time-out takes no real 12 s.
5. **Dark mode** (ADR-002 tokens): dark values under `[data-theme="dark"]` and under
   `@media (prefers-color-scheme: dark)` for `:root:not([data-theme="light"])`; `color-scheme` follows. Components use
   tokens only. Timer and feedback colours are tokens too, and every text/background pair keeps at least 4.5:1 contrast
   in both themes (checked by a unit test that parses `global.css`).

## Alternatives
- CSS animation (`transition: width linear`) for the bar: smooth for free, but the colour bands and the "N s" label still
  need JavaScript, and CSS transitions are not driven by Playwright's or Vitest's fake clocks. Rejected.
- `setInterval` repaint: drifts and keeps running in background tabs. Rejected.

## Consequences
- The time-out is exact to the event loop; the bar's look can lag a frame, which nobody sees.
- The bar sits above the header with `env(safe-area-inset-top)` padding on phones.
