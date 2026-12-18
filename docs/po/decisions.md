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
