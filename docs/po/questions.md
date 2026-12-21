# Open questions for the user (written by product-owner)

Kickoff round, 2026-12-18. These are the 16 questions still needed to freeze requirements v1. They are grouped in batches of at most 4,
with the most product-shaping first. The first option of each question is the recommended default. Each answer
replaces a "[pending Q-n]" marker in `docs/requirements.md`.
Batch 5 (Q-17 … Q-19) was added after the kickoff answers: three consequences of Q-3 and Q-4 that the user must decide.

## Batch 1 — What content goes into the app

### Q-1 [answered 2026-12-18, see decisions.md] Extra vocabulary in Lessons
Question: The Anki deck holds only Genki's main lesson word lists (1,240 words, lessons 0–23). Genki also has "Useful Expressions" lists (222 entries not in the deck), about 870 words from the reading passages and about 620 kanji-table example words (partly overlapping). All of them are available with English glosses and lesson numbers from the Genki Study Resources dictionary. Which of these should the Lessons category contain?
Why it matters: It sets the size of Lessons (from 1,240 up to about 2,900 items) and how well prepared you are for the readings.
Options: 1) Deck + Useful Expressions + reading-passage words, about 2,300 items (Recommended) 2) All of option 1 + kanji-table words 3) Deck + Useful Expressions only 4) Deck only

### Q-2 [answered 2026-12-18, see decisions.md] Where English kanji meanings come from
Question: The Kanjis category will hold the 317 kanji Genki teaches (lessons 3–23) in Genki order, with Genki's own readings. In the French fork you cloned, the meanings for lessons 3–12 are in French, so English meanings must come from somewhere else. Which source do you prefer?
Why it matters: It decides the wording of every kanji meaning you will see and whether one more download is needed on your PC.
Options: 1) The original English Genki Study Resources, one more repository that Claude downloads into your private content folder, with a public kanji dictionary filling any gaps (Recommended) 2) A public kanji dictionary only (no extra download, but the meanings are longer and less Genki-like) 3) Translations of the French meanings that you check yourself in an overrides file

### Q-3 [answered 2026-12-18, see decisions.md] Grammar in Lessons
Question: The deck contains no grammar at all. Genki Study Resources has 218 grammar exercise pages for lessons 1–23, with about 2,200 hand-written 4-option multiple-choice questions in total (e.g. pick the right particle or conjugation for a sentence). How should grammar enter the Lessons category?
Why it matters: It decides whether Phase 7 builds grammar and how grammar counts in the Lessons known / total.
Options: 1) Use these multiple-choice questions: one exercise page = one item (218 items), and each question draws one of its sentences (Recommended) 2) Same source, but each question is its own item (about 2,200 items) 3) Defer grammar until after v1 4) Drop grammar

### Q-4 [answered 2026-12-18, see decisions.md] How words are written in questions
Question: The deck gives a kanji spelling for 875 of its 1,240 words, but its lists use kanji long before Genki teaches them: only 203 of these words use kanji taught by the word's own lesson, and 386 contain a kanji Genki never teaches. How should a word be written on cards and answer options? (In "written form → reading" questions the furigana is always hidden.)
Why it matters: It decides how much kanji you see from day one and whether Japanese answer options stay readable.
Options: 1) Kanji spelling, with furigana above any kanji you have not learned yet in Kanjis (Recommended) 2) Kanji only once you have learned all its kanji, otherwise kana 3) Always kanji spelling, with a furigana on/off toggle 4) Always kana

## Batch 2 — The Reading category

### Q-5 [answered 2026-12-18, see decisions.md] When a reading unlocks
Question: The rule "a reading must not use any kanji or word you have not seen" unlocks 0 of the 30 Genki readings if applied literally, because every passage has a few words outside the lists: names, glossary words and kanji printed with furigana. When should the readings of lesson N become available?
Why it matters: It decides how early you can read and how predictable unlocking is.
Options: 1) When all kana and every Kanjis and Lessons item of lessons 1 to N have been learned (Recommended) 2) Checked per passage: every word and every kanji without furigana in it must be learned, with names, glossary words and furigana kanji exempt, and manual fixes where the automatic check is wrong 3) When every item of lessons 1 to N is known (score 8 or more)

### Q-6 [answered 2026-12-18, see decisions.md] Grading typed reading answers
Question: The 30 readings ask 230 typed questions. 59 % expect Japanese (58 of them a full sentence), 32 % a letter a–d, 4 % English free text, and the rest a number or a free note. Exact matching rejects many correct sentence answers, even with the accepted variants the source provides. How should answers be graded?
Why it matters: It decides whether a reading score can be trusted or feels unfair.
Options: 1) Letters, numbers and short Japanese answers graded automatically; for sentences and English the model answer is shown and you mark yourself right or wrong (Recommended) 2) Everything graded automatically against the accepted variants 3) Always self-marked after seeing the model answer

### Q-7 [answered 2026-12-18, see decisions.md] How the Reading tile counts and works
Question: The Reading category has 30 reading pages (1 to 3 per lesson). What is an item, when is it "known", and what do its buttons do?
Why it matters: It defines the Reading tile's known / total and its daily use.
Options: 1) One page = one item (total 30); known = latest attempt 80 % correct or better; untimed; no effect on word or kanji scores; buttons "New reading" and "Redo" (Recommended) 2) Same as option 1, but known = any attempt ever 80 % correct or better 3) Each question is an item (total 230), and "Redo" brings back the questions you got wrong

### Q-8 [answered 2026-12-18, see decisions.md] Which readings are included
Question: Of the 30 Genki readings, 2 (lessons 1 and 2) are written only in kana, and 6 have questions that refer to a picture or a graph. The pictures would be stored only in your private content pack, never in the public app. Which readings should the app include?
Why it matters: It decides whether some readings are incomplete or missing.
Options: 1) All 30, with their pictures (Recommended) 2) All 30, but skip the questions that need a picture 3) Skip the 2 kana-only readings and the picture questions

## Batch 3 — Scoring and session rhythm

### Q-9 [answered 2026-12-18, see decisions.md] Starting score of a newly learned item
Question: An item's score goes from 0 to 10 and the item is "known" at 8 or more. In a quiz, a correct answer gives +1 and a wrong or missed answer −2. What score should an item get when you first learn it?
Why it matters: It decides how many correct quiz answers an item needs before it counts as known.
Options: 1) 0: known after at least 8 correct answers (Recommended) 2) 2: at least 6 correct answers 3) 3: at least 5 correct answers

### Q-10 [answered 2026-12-18, see decisions.md] Which sessions count for the spacing rule
Question: Your rule says an item with score 8 or more must not reappear if it was in any of "the last 4 revisions" of its category. Which sessions count as those 4?
Why it matters: It decides how often items you already know come back.
Options: 1) The last 4 Revision or Quiz sessions of that category (Recommended) 2) Only the last 4 Revision sessions 3) The last 4 sessions of any mode, Learning included

### Q-11 [answered 2026-12-18, see decisions.md] Session sizes
Question: How long should a session be? The proposal: Learning presents 5 new items, Revision asks 15 questions and Quiz asks 20 questions, all adjustable later in Settings.
Why it matters: It sets the length of a daily session on the phone.
Options: 1) 5 new / 15 / 20 (Recommended) 2) 5 new / 15 / a Quiz covers every learned item of the category (can reach hundreds of questions) 3) 10 new / 20 / 30 4) 3 new / 10 / 15

### Q-12 [answered 2026-12-18, see decisions.md] Timer speed and feedback pause
Question: In timed questions, the time allowed shrinks as an item's score grows. The proposal is 12 seconds at score 0 down to 4 seconds at score 10, adjustable in Settings. After a correct answer the next question comes after 1.2 seconds. Which pacing do you want?
Why it matters: It sets the pressure of Revision and Quiz and how you learn from mistakes.
Options: 1) 12 s down to 4 s, and after a wrong or missed answer the correct answer stays until you tap (Recommended) 2) 12 s down to 4 s, and the correct answer shows for 2.5 s, then the next question starts on its own 3) Relaxed: 16 s down to 6 s, and the correct answer stays until you tap

## Batch 4 — Item details and extras

### Q-13 [answered 2026-12-18, see decisions.md] Kanji → reading questions
Question: For each of the 317 kanji, Genki teaches one or more readings: 237 kanji have both on'yomi and kun'yomi, 65 have several on'yomi, and kun'yomi are given as stems without okurigana (e.g. た for 食べる). How should a "kanji → reading" question work?
Why it matters: It decides what you practise for each kanji and how hard the reading question is.
Options: 1) Ask one reading at a time, on'yomi in katakana and kun'yomi in hiragana, and never offer another valid reading of that kanji as a wrong option (Recommended) 2) Same as option 1, but every reading in hiragana, as in Genki Study Resources 3) The answer is the kanji's full reading set as one option (e.g. "しょく ｜ た")

### Q-14 [answered 2026-12-18, see decisions.md] Which kana are taught
Question: The Kanas category teaches hiragana and katakana from a built-in chart. Which kana should it include?
Why it matters: It sets the size of the Kanas category, from about 92 to about 230 items.
Options: 1) For both scripts: the 46 basic kana, the voiced ones (が, ぱ…) and the combined sounds (きゃ…), about 104 per script (Recommended) 2) Same as option 1, plus the extended katakana for loanwords (ファ, ティ…) 3) Only the 46 basic kana of each script

### Q-15 [answered 2026-12-18, see decisions.md] Choosing what to learn next
Question: Learning presents new items in Genki order, lesson by lesson, in the book's list order. Do you want to choose where you learn from?
Why it matters: It decides whether you can follow your actual progress in the book, for example jump to the lesson you are studying.
Options: 1) Genki order, with a lesson picker in Settings to jump to any lesson (Recommended) 2) Strict Genki order only 3) Choose the lesson each time you press Learn

### Q-16 [answered 2026-12-18, see decisions.md] Example sentences, audio and pictures
Question: For almost every word, the deck has an example sentence (Japanese with furigana, plus English), audio of the word and of the sentence, and a picture. The media total about 160 MB. Which of these should the app use in v1?
Why it matters: Media make the content pack much bigger, and it must be stored and synced through your Google Drive to the phone.
Options: 1) Example sentence as text on Learn cards; no audio and no pictures (Recommended) 2) Nothing extra 3) Example sentences + word audio with a play button 4) Example sentences, audio and pictures

## Batch 5 — Follow-up questions raised by the kickoff answers (2026-12-18)

### Q-17 [answered 2026-12-18, see decisions.md] Reading questions for words whose kanji you have not learned
Question: 875 Lessons words have a kanji spelling, and each could be asked as "written form → reading" with the furigana hidden (your Q-4 answer). But 386 of them contain a kanji Genki never teaches, and most of the others use kanji you learn only in later lessons, so this question would often ask you to read kanji you have never studied. When should a word get the "written form → reading" question?
Why it matters: It decides whether word-reading questions test kanji you know or become guesses.
Options: 1) Only once you have learned every kanji of the word in Kanjis; at most 489 words can ever qualify (Recommended) 2) Once you have learned at least one kanji of the word, with furigana kept over its kanji you have not learned 3) Always, for all 875 words

### Q-18 [answered 2026-12-18, see decisions.md] Time allowed for grammar questions
Question: Grammar items (the 218 GSR grammar pages, in Lessons) are asked as timed 4-option questions: an English instruction and a short cue, and every option is a full Japanese sentence (one correct, three with a wrong particle, conjugation or word order). With your timer (12 s at score 0 down to 4 s at score 10), you would have 4 seconds to read four sentences once a grammar item is well known. How much time should grammar questions allow?
Why it matters: It decides whether grammar questions test grammar or reading speed.
Options: 1) Double the normal time: 24 s at score 0 down to 8 s at score 10, following your timer settings (Recommended) 2) The same time as other questions: 12 s down to 4 s 3) No timer for grammar questions (in Quiz they can never be missed)

### Q-19 [answered 2026-12-18, see decisions.md] What a grammar Learn card shows
Question: Every item is presented once on a Learn card before it is checked and quizzed. For a grammar item (one GSR grammar exercise page), the material available is the page's English instruction, its cues with their correct sentences, and, for many pages, a link to one of the 198 English grammar explanations of GSR's grammar index (written by GSR contributors, kept only in your private content pack). What should a grammar Learn card show?
Why it matters: It decides whether the app teaches the grammar point or only drills it.
Options: 1) The grammar point's name, GSR's English explanation when the page links one, and 2 worked examples (cue → correct sentence) (Recommended) 2) The page's instruction and 2 worked examples, without explanation 3) The page's instruction and 1 worked example

---

## Traceability (for agents; not shown to the user)
| Source | Handled by |
| --- | --- |
| PLAN §5 Q1 initial score | Q-9 |
| PLAN §5 Q2 "last 4 revisions" | Q-10 |
| PLAN §5 Q3 revision pool | settled by R11 + R17 + R18 → R45 (no question) |
| PLAN §5 Q4 session sizes | Q-11 |
| PLAN §5 Q5 timer + feedback | Q-12 |
| PLAN §5 Q6 kana scope | Q-14 |
| PLAN §5 Q7 kanji item | Q-2 (meaning source), Q-13 (reading shape); one item / one score settled → R27 |
| PLAN §5 Q8 meaning → JP form | Q-4 (incl. gsr finding 11, apkg finding 6) |
| PLAN §5 Q9 reading category | Q-5, Q-6, Q-7, Q-8 |
| PLAN §5 Q10 learning order | Q-15 |
| PLAN §5 Q11 grammar | Q-3 (incl. apkg finding 1, gsr finding 7) |
| PLAN §5 Q12 audio | Q-16 (incl. apkg finding 7) |
| apkg 2 / gsr 5 kanji source | Q-2 |
| apkg 3 expressions | settled → R31 (automatic, no user review) |
| apkg 4 counters / frames | settled → R34 |
| apkg 5 duplicates | settled → R32 + R33 |
| apkg 8 transitivity | settled → R35 |
| gsr 1 grading | Q-6 |
| gsr 2 R8 unlock | Q-5 |
| gsr 3 R&W vocabulary, gsr 4 Useful Expressions | Q-1 |
| gsr 6 kanji item content | Q-13 |
| gsr 8 readings with images, gsr 9 kana-only readings | Q-8 |
| gsr 10 reading granularity | Q-7 |
| Q-4 answer × R37 (written form → reading on unlearned / never-taught kanji, F4) | Q-17 → R37 |
| Q-3 + Q-12 answers (sentence options under a 4 s timer) | Q-18 → R30.1, R47 |
| Q-3 answer × R48 (what a grammar item's Learn card shows) | Q-19 → R52.4 |
| Q-6 answer, "short" vs "sentence" boundary | settled → R41 (≤ 15 characters auto, matching the 58 "full sentences" shown in Q-6) |
| Q-5 answer × Phase 6 before Phase 7 (grammar added later) | settled → R39 (an unlocked reading stays unlocked) |
| Q-14 answer, exact extended katakana list | settled → R25 (20 items, total 228) |

## Phase 1

Phase 1 refinement, 2026-12-18 (Skeleton: deployment chain). Four questions about where the app is published and when new
versions reach your devices. Each answer replaces a "[pending Q-n]" marker in `docs/requirements.md` §17.

### Q-20 [answered 2026-12-18, see decisions.md] Where the app is published
Question: The app is published with GitHub Pages from a GitHub repository, and you open and install it on the PC and the phone at https://<your-GitHub-username>.github.io/<repository-name>/. The repository holds code only, never Genki or deck content. How should the repository be set up?
Why it matters: It fixes the app address you install on both devices; changing it later means installing again and losing the installed app's local data.
Options: 1) Public repository named "flashcardo" on my personal account, address …github.io/flashcardo/ (Recommended) 2) Private repository named "flashcardo" (GitHub Pages for a private repository needs a paid GitHub plan; the app address is public either way) 3) Public repository with another name (I will type it)

### Q-21 [answered 2026-12-18, see decisions.md] Your GitHub username
Question: What is your GitHub username? It becomes the first part of the app address (https://<username>.github.io/…) that you open and install on the PC and on the phone.
Why it matters: Without it the app address, and so the install and update criteria of Phase 1, cannot be written down or checked.
Options: 1) I will type my GitHub username (Recommended) 2) I have no GitHub account yet: I will create one first, then type the username

### Q-22 [answered 2026-12-18, see decisions.md] Who creates the repository
Question: Before the first deployment, the GitHub repository must exist, have Pages set to "GitHub Actions", and this PC must be allowed to push to it. Who does this one-time setup?
Why it matters: Phase 1 cannot reach its demo (app installed and updated on both devices) until it is done, and it needs your GitHub login.
Options: 1) I create the empty repository on github.com, set Pages to "GitHub Actions" (PLAN §6 step 2) and sign git in on this PC; Claude then connects the project and pushes (Recommended) 2) I install and sign in to the GitHub command-line tool on this PC, and Claude creates and configures the repository with it 3) I do everything myself, pushes included

### Q-23 [answered 2026-12-18, see decisions.md] When new versions reach your devices
Question: Once the chain works, every version pushed to the main branch is checked, deployed, and offered on both devices with an "Update available" banner. When should new versions be pushed?
Why it matters: It decides how often you see "Update available" and whether you can try finished pieces before a phase demo.
Options: 1) After each ticket the PO accepts, Claude commits and pushes right away (Recommended) 2) Only at the end of each phase, just before the demo 3) Only when I push myself

## Phase 1, review of T-1-07 (2026-12-18)

### Q-24 [answered 2026-12-18, see decisions.md] No "Update available" banner after a forced reload
Question: Normally, when a new version is published while the app is open, an "Update available" banner appears within a minute and the new version only starts when you tap "Update" or reopen the app. In two rare cases on the PC, the banner does not appear: (a) you force-reload the app's only window with Ctrl+Shift+R, or (b) a new version is published during the few seconds of the very first time you open the app on a device. In both cases nothing breaks: the app keeps running the version you see, never reloads on its own, and the next time you open it, it runs the new version. Is that acceptable?
Why it matters: Fixing it would make updating less safe (the app could switch version in the middle of a session) for a case a learner almost never hits. Accepting it adds one "out of scope" line to the update requirements.
Options: 1) Yes, accept it: in those two cases the new version simply starts at the next open (Recommended) 2) No, the banner must also appear in those cases, even if it costs more work

### Traceability, Phase 1 (for agents; not shown to the user)
| Source | Handled by |
| --- | --- |
| PLAN §6 step 2 (repository, Pages), step 7 (address on Android) | Q-20, Q-21, Q-22 → §17 "App address" |
| CLAUDE.md "commit after each accepted ticket" + PLAN §2.1 "push to main deploys" | Q-23 |
| Placeholder home (tiles or not) | settled by the PO → §17 "Home screen in Phase 1" (no tiles) |
| Browsers to support | settled → §17 (Chrome on Android; Chrome and Edge on the PC) |
| Update behaviour (PLAN §7 prompt banner) | settled → US-1.4 (banner, "Update" / "Later", never reloads on its own) |

## Final review (2026-12-21, docs/reviews/R-final.md)

### Q-25 [answered 2026-12-21: keep it as it is] Japanese font on the PC
Question: On this PC, Japanese text in Flashcardo shows in a plain sans-serif style (like Yu Gothic), because Windows does not have the book-style (mincho) font the app asks for first. Your phone normally shows the book style. Is the PC look fine for you?
Why it matters: It decides how every kana, kanji and sentence looks on the PC. The characters are correct either way.
Options: 1) Keep it as it is: clear to read, nothing to install (Recommended) 2) I install Windows' free "Japanese Supplemental Fonts" on this PC, and the app then shows the book style by itself 3) Put a Japanese font in the app, so both devices look the same (the app becomes several MB larger to download)
