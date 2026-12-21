# Answers from the user, append-only, dated.

## 2026-12-18 — Initial interview
- Sync: Google Drive file.
- Build on personal PC, use on PC + Android.
- Reading source: Genki Study Resources FR fork (3rd ed.).
- Deck: AnkiWeb 189316464 (Genki 1+2).
- Language: English.
- Formats: JP→meaning, meaning→JP, kanji→reading.
- Known = score >= 8.
- Reading answers: typed.

## 2026-12-18 — Kickoff round (Phase 0, questions Q-1 … Q-16 in docs/po/questions.md)
Asked by the orchestrator with AskUserQuestion, in 4 batches. "Option n" refers to the numbered options in questions.md.
- Q-1 Extra vocabulary in Lessons → option 1: deck + Useful Expressions + reading-passage words (about 2,300 items). Kanji-table example words not included.
- Q-2 English kanji meanings → option 1: the original English Genki Study Resources, downloaded into content-src/ (private), with a public kanji dictionary filling the gaps.
- Q-3 Grammar → option 1: GSR multiple-choice grammar questions; one exercise page = one item (218 items); each question draws one of the page's sentences.
- Q-4 Written form of words → option 1: kanji spelling, with furigana over any kanji not yet learned in Kanjis (furigana always hidden in "written form → reading" questions).
- Q-5 Reading unlock → option 1: readings of lesson N unlock when all kana and every Kanjis and Lessons item of lessons 1 to N have been learned.
- Q-6 Reading grading → option 1: letters, numbers and short Japanese answers graded automatically; sentences and English answers self-marked after seeing the model answer.
- Q-7 Reading tile → option 1: one page = one item (total 30); known = latest attempt ≥ 80 % correct; untimed; no effect on word/kanji scores; buttons "New reading" and "Redo".
- Q-8 Readings included → option 1: all 30, with their pictures (pictures only in the private content pack).
- Q-9 Initial score → option 1: 0.
- Q-10 Spacing rule sessions → option 1: the last 4 Revision or Quiz sessions of the same category.
- Q-11 Session sizes → option 1: Learning 5 new items, Revision 15 questions, Quiz 20 questions (adjustable in Settings).
- Q-12 Timer and feedback → option 1: 12 s at score 0 down to 4 s at score 10; 1.2 s pause after a correct answer; after a wrong or missed answer the correct answer stays until tap.
- Q-13 Kanji → reading → **option 2**: one reading at a time, **every reading in hiragana** (on'yomi too, as in GSR); another valid reading of the same kanji is never offered as a wrong option.
- Q-14 Kana scope → **option 2**: for both scripts, the 46 basic kana + voiced + combined sounds, **plus the extended katakana** for loanwords (ファ, ティ…), about 230 items.
- Q-15 Learning order → option 1: Genki order by default, with a lesson picker in Settings.
- Q-16 Extras → option 1: example sentence as text on Learn cards; no audio, no pictures in v1.

## 2026-12-18 — Follow-up round (Phase 0, Batch 5: Q-17 … Q-19)
- Q-17 Word "written form → reading" questions → option 1: only once every kanji of the word has been learned in Kanjis (at most 489 words can ever qualify).
- Q-18 Grammar question timer → option 1: double the normal time (24 s at score 0 down to 8 s at score 10), following the user's timer settings.
- Q-19 Grammar Learn card → option 1: the grammar point's name, GSR's English explanation when the page links one, and 2 worked examples (cue → correct sentence).

## 2026-12-18 — Phase 0 demo gate
- The user approved requirements v1.0 (frozen 2026-12-18), including the details the PO settled without asking, and gave the OK to start Phase 1 (Skeleton).

## 2026-12-18 — Phase 1 round (Q-20 … Q-23 in docs/po/questions.md)
- Q-20 Where the app is published → option 1: **public** GitHub repository named **`flashcardo`**, published with **GitHub Pages** (Pages source: "GitHub Actions"). The user was told the alternatives (private + GitHub Pro, private + Cloudflare Pages) and chose public.
- Q-21 GitHub username / app address → the address is `https://<github-user>.github.io/flashcardo/`. The user creates the repo and gives the URL to the orchestrator; the username is recorded here when received. The app must therefore be served under the `/flashcardo/` path.
- Q-22 Who does the one-time GitHub setup → the user creates the empty repo and sets Pages to "GitHub Actions"; Claude adds the remote and pushes (git sign-in through Git Credential Manager on first push).
- Q-23 When new versions are pushed → option 1: right after each ticket the PO accepts (commit, then push to main).

## 2026-12-18 — Phase 1: repository created (completes Q-21)
- The user created the public repository https://github.com/alexandre-charreton/flashcardo (GitHub username `alexandre-charreton`).
- App address: https://alexandre-charreton.github.io/flashcardo/

## 2026-12-18 — Phase 1: Q-24 (raised in the T-1-07 review)
- Q-24 No "Update available" banner after a forced reload → option 1: **accepted**. In the two rare cases — (a) Ctrl+Shift+R on the PC's only app window, (b) a new version published during the first seconds of the very first open on a device — no banner appears; the app keeps running the version shown, never reloads on its own, and runs the new version at the next open.

## 2026-12-19 — Process change: fast track to Phase 7 (user instruction)
The user asked to speed things up: "everything done up to phase 7, only blocking points are submitted to the product owner. Everything is tested, pushed and then only it's checked by the product owner for a few rounds of corrections."
From now on (supersedes the per-ticket/per-phase gates of CLAUDE.md and PLAN §4.2 for Phases 2–7):
- Per phase: architect designs (architecture, ADRs, tickets) from the frozen requirements v1.0 and decisions.md → developer implements the tickets one by one. No PO refine round, no PO design review, no per-ticket PO review, no per-phase demo gate.
- Each ticket: `npm run check` green → orchestrator commits `T-<id>: <summary>` and pushes to main (CI deploys). US-1.7.6 ("unaccepted work never reaches main") is waived for this fast track.
- Only blocking points go to the PO (ambiguous or contradictory requirements, infeasible rules). The PO decides from requirements/decisions; only what the PO cannot decide goes to the user.
- After Phase 7: PO reviews everything phase by phase against the requirements, with a few rounds of corrections (developer fixes, pushed).
- The Phase 1 demo gate and the v0.1.1 demo-release procedure are folded into the final review/demo. Phase 1's 8 tickets were all PO-accepted before this change.
- Things only the user can provide are still asked when needed (e.g. the Google OAuth client ID for Phase 5).

## 2026-12-19 — GSR source after the English GSR takedown (user instruction)
Context: the original English GSR removed its exercise pages and grammar index (publisher request); only jisho.js remains.
- The user decided: **use the French fork** (https://brice.github.io/genki-study-resources-fr/lessons-3rd/, cloned at
  `content-src/gsr/`) as the source for everything GSR provides: kanji meanings (R26), grammar instructions and
  explanations (R30.2, R52.4), reading pages (Phase 6), and any other GSR text.
- **Mixed English and French in the app is acceptable** to the user. This relaxes D5 ("interface and meanings in English")
  for content that comes from GSR: French text from the fork is used as is; no English-language check, no translation.
  The app's own interface stays in English. KANJIDIC2 is only a fallback where the fork has no meaning at all.
- This supersedes Q-2's "original English GSR" source and the "no French text anywhere" rule.

## 2026-12-19 — PO decisions (fast track, Phase 2 blocking points)
Decided by the PO within its authority, from the user's decisions above. Not asked to the user.
- **Q-A (architecture §11, grammar text R30.2 / R52.4)**: settled by the user's decision "GSR source after the English GSR
  takedown": grammar instructions, page titles and grammar-index explanations come from the French fork as is (English or
  French), no language check. A page title prefix "Lesson n" or "Leçon n" is removed for the grammar point's name (R52.4.1).
  Reading pages (R38, Phase 6) also come from the fork.
- **Kanji meanings (R26)**: fork meanings as is for all 317 kanji (L3–L12 French, L13–L23 English: the PO checked the 172
  L13–L23 meanings, all English, which is the upstream Genki-style wording the user chose in Q-2); KANJIDIC2 only for a
  kanji with no meaning in the fork; the private override file stays and still wins. ADR-007's "fork meanings never read"
  is reversed.
- **N-1 (R29 Lessons count)**: no change. R29's "about 870" / "about 2,330" were discovery estimates; the rule (Useful
  Expressions + reading-passage words `読L<n>-I/II/III`, deduplicated) is unchanged and fully honours Q-1. The PO checked the
  dictionary: the other `読` labels are kanji-table words (`読L<n>-漢字表`, excluded by Q-1) and Workbook words
  (`ワークブック読L<n>`, not reading passages, excluded). About 1,810 words and expressions is accepted; the build report gives
  the exact totals, which the final review will check against the pack.

## 2026-12-20 — Process change: single session with skills (user instruction)
The user asked: "no more need for multiple agents doing separate things"; use Anthropic official skills or widely
recognised, safe open-source skills for the development and the architecture. Supersedes the agent roles of the fast track
(2026-12-19); the fast track itself (no per-ticket/per-phase PO gates until the end of Phase 7) stays.
- The main session designs, writes tickets, implements, commits and pushes. The architect and developer agents are removed.
- Skills: vendored, reviewed and pinned copies in `.claude/skills/` (see VENDORED.md): obra/superpowers
  test-driven-development, systematic-debugging and verification-before-completion (MIT), and Anthropic frontend-design
  (Apache-2.0). Also the built-in /code-review (per phase), /security-review (Phase 5) and /simplify. Not adopted:
  superpowers' full plugin (its session hook and subagent workflow), executing-plans (it requires branches off main and its
  own scripts) and brainstorming (the requirements are frozen).
- T-2-05: the code written before this change is kept. Its tests are written now, and each one is proven able to fail by
  temporarily breaking the code it covers. Strict test-first applies from T-2-06 on.
- The final review after Phase 7 stays with the **product-owner** agent (user's choice: an independent second pair of eyes).

## 2026-12-20 — Kanas browse chart in gojūon grids (user request)
The user asked for the Kanas tab to show the kana "by vowel": one row per consonant (a, ka, sa, ta, na, ha, ma, ya, ra,
wa, n) and one column per vowel (a i u e o), with gaps where no kana exists (ya _ yu _ yo, wa _ _ _ wo).
- Display only: the R25 item order (Learning, quizzes) and the rōmaji are unchanged. The rōmaji stays Hepburn as in
  Genki (R25: chi, fu, を = o). The user's sketch wrote "tchi", "hu" and "wo"; changing the rōmaji would be a
  requirement change, so it is not done unless the user asks.
- All 228 kana are shown at once (no "Show more"): Hiragana then Katakana, each Basic, Voiced and Combined (3 columns:
  ya yu yo), then the 20 extended katakana, also placed by vowel. Architecture §10.6 updated.
- Follow-up the same day: the user keeps the Genki spelling (no rōmaji change). Hiragana and katakana go on separate
  pages, with a Hiragana | Katakana switch on the Kanas tab and Hiragana as the default. The extended katakana are on
  the Katakana page.

## 2026-12-20 — Phase 5 sync: client ID in CI, settings sync (user answers)
Asked at the start of the Phase 5 design (AskUserQuestion).
- **OAuth client ID in CI**: a GitHub **repository variable** `VITE_GOOGLE_CLIENT_ID` (Settings → Secrets and variables
  → Actions → Variables), read by the build step as `vars.VITE_GOOGLE_CLIENT_ID`. Nothing about the user's Google setup
  goes into git. The user adds the variable once; until then the deployed app shows sync as not configured and works
  without it. Locally the value stays in the git-ignored `.env.local`.
- **Settings sync**: the engine settings (session sizes, timer, start lessons) **sync** between devices; the most recent
  save wins. The theme stays per device (`localStorage`, ADR-014 §4).

## 2026-12-20 — Phase 7: grammar options and scope (user answers)
Asked at the start of the Phase 7 design, after a probe of the GSR fork's grammar pages (214 of 218 pages have a
multiple-choice variant; 2,222 cues; options per cue: 4 for 2,046 cues, 3 for 112, 2 for 36, 6 for 18, 5 for 10).
- **Grammar options**: a grammar question shows the cue's hand-written options **as authored** (usually 4, from 2 to 6),
  shuffled. Nothing is invented or dropped. R30 amended (change log v1.0, Phase 7 decision); R50's "4 options" does not
  apply to grammar.
- **Phase 7 scope**: **grammar only** (R30, R52.4), plus an accessibility and performance check of the existing screens.
  No stats screen and no JSON backup (PLAN.md §3 listed them; the frozen requirements do not, and Drive sync already keeps
  a copy of the progress).
- **Grammar point name (R52.4.1)**: the heading of the linked grammar-index section, without its number and page
  reference; a page without a link uses its title without the "Exercice:" / "Lesson n" prefix. Reason: the link labels
  are mostly sentence fragments ("Click here" on 33 pages, "combine them using te-forms", "Grammar 1"). R52.4.1 amended.

## 2026-12-20 — Grammar cues with several correct options (user answer)
Asked while building T-7-02: the GSR source marks 2 or 3 options as correct (`A` prefix) in 166 of the 2,222 grammar
cues, on 30 pages. They are real alternatives (two spellings or readings of the same answer, or two acceptable word
orders), and GSR counts a click on any of them as right. R30 said "one correct".
- **Any marked option is right**, as in GSR: the cue shows all its options, picking any marked one is a correct answer,
  and the feedback shows every right option. R30 amended ("one or more correct"). The pack keeps the indexes of all
  marked options (ADR-020 §2); a cue needs at least one marked and at least one unmarked option.

## 2026-12-21 — Final demo: Japanese font (user answer, Q-25)
- **Font**: keep it as it is. The user finds the fonts "perfect" on the PC and on the phone. No web font, nothing to install.
- **Google sign-in on the phone**: works from the normal web page in Firefox. Opened from the "Add to home screen" shortcut,
  Google's window stays white after the login. The user connects from the web page and is fine with that; no change asked.

## 2026-12-21 — Scores page (user request and answers)
The user asked for "an admin page allowing me to manually change the scoring of the items (kanas, kanjis etc.)". Answers
(AskUserQuestion), now R53:
- **New items**: giving a score to an item not yet learned marks it as learned; an item can also be reset to not learned.
- **Bulk change**: one item, or a selection with "select all", after a confirmation.
- **Readings**: not on the page. They still unlock by themselves.
- Also said: the Google sign-in limitation of the Firefox shortcut needs no change.
