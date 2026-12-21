---
version: 1.0
status: frozen (2026-12-18)
phase-0: ready
phase-1: ready
---

# Flashcardo — Requirements v1.0 (frozen 2026-12-18)

Legend: **[decided]** = user decision (docs/po/decisions.md, "Q-n" = the question it answered). **[settled]** = settled by
the PO from the discovery facts or from existing decisions, with no question needed. Every question Q-1 … Q-23 is answered;
nothing in this file waits for an answer.

R-numbers are stable. R1–R23 come from the seed (v0.1), R24–R51 from v0.2, R52 was added in v0.3.
Every R-number is a behaviour rule and must be referenced by at least one test name.
Frozen: any change after 2026-12-18 needs a user decision in `docs/po/decisions.md` and a new change-log line here.

Change log
- v0.1 — seed requirements (R1–R23).
- v0.2 (2026-12-18) — discovery facts integrated, R24–R51 added, questions Q-1 … Q-16 opened.
- v0.3 (2026-12-18) — answers Q-1 … Q-16 integrated and turned into firm rules; R52 (Learn card content) added; follow-up
  questions Q-17 … Q-19 opened (R30, R37, R52).
- v1.0 (2026-12-18) — answers Q-17 (R37), Q-18 (R30, R47) and Q-19 (R52) integrated; final testability pass (R22 colour bands,
  R45 weights, R48 older items, R50 nearby lessons made concrete; grammar text in English only, R30); requirements frozen.
- v1.0, Phase 1 refinement (2026-12-18) — §17 added: Phase 1 user stories US-1.1 … US-1.7 with acceptance criteria, and
  questions Q-20 … Q-23 opened. **No R-rule was changed and none was added**: the deployment behaviour is covered by D1–D4 and
  R24 and is made testable by the US-1.x criteria.
- v1.0, Phase 1 ready (2026-12-18) — answers Q-20 … Q-23 integrated in §17 conventions (public repo `flashcardo`, GitHub
  Pages, address `https://<github-user>.github.io/flashcardo/`, user does the one-time setup, push after each accepted
  ticket); criteria US-1.1.5 (served under `/flashcardo/`) and US-1.7.6 (push after acceptance) added. No R-rule changed.
- v1.0, Phase 1 design review (2026-12-18, `docs/reviews/R-design-phase-1.md`) — §17 wording clarified, ids unchanged:
  US-1.4.4 (no banner again on foreground return in the same session after "Later"), US-1.5.1 (label includes the 7-character
  commit id), US-1.7.2 (applies from the push that adds the checks), US-1.7.3 (demo → auto, proven by the workflow
  structure), US-1.7.6 (deployment timing once it exists; the single PO-approved demo release commit). No R-rule changed.
- v1.0, Phase 1 T-1-07 review (2026-12-18, `docs/reviews/R-T-1-07.md`) — answer Q-24 integrated: US-1.4 gains an
  "Out of scope" line (no banner after a forced reload of the only window, or for a deployment during a device's first
  seconds; the new version starts at the next open). No criterion id added, removed or retagged. No R-rule changed.
- v1.0, Phase 2 blocking point (2026-12-19, decisions.md "GSR source after the English GSR takedown") — the original English
  GSR removed its exercise pages and grammar index; by user decision every GSR text comes from the French fork as is.
  D5 relaxed for GSR content (UI stays English); sources changed in R26 (kanji meanings: fork, public dictionary only as
  fallback), R30 / R30.2 (instruction and page text: fork, English or French), R52.2 / R52.4 (no "English" qualifier on
  kanji meaning source, grammar title, explanation and instruction); §15 lines on French removed. R-numbers unchanged.
- v1.0, Phase 7 decision (2026-12-20, decisions.md "Phase 7: grammar options and scope") — R30: a grammar question shows
  the cue's hand-written options as authored (usually 4; 2–6 in the source), instead of exactly 4. R50's "4 options"
  does not apply to grammar. R52.4.1: the grammar point's name is the heading of the linked grammar-index section (the
  link labels are mostly sentence fragments such as "Click here"). No R-number added or removed.
- v1.0, T-7-02 decision (2026-12-20, decisions.md "Grammar cues with several correct options") — R30: a cue may have
  several correct options (166 of 2,222 cues in the source); picking any of them is a correct answer, as in GSR.
- v1.1 (2026-12-21, user request after the final demo, decisions.md "Scores page") — **R53 added**: scores set by hand. R13
  and the glossary's "Learned" now name that exception.

## 1. Vision
An interactive Japanese learning and spaced-repetition app, similar to Memrise around 2015: you learn a few new
symbols or words at a time, and older items are mixed into reviews to keep the memory in good shape.
Content follows the user's **GENKI 3rd edition** books (Genki I + II, lessons 0–23). The vocabulary comes from the AnkiWeb deck
`189316464` ("Genki 1+2"), completed by the Genki Study Resources (GSR) English dictionary. The kanji curriculum, the reading
exercises and the grammar exercises come from GSR (3rd-edition section). See §11 for exactly what each source provides.

## 2. Platforms & deployment [decided]
- D1. Must run on an **Android smartphone** and on a **PC**.
- D2. Built on the user's **personal PC** (full install rights), used on both devices.
- D3. Progress is synced between the devices through a **file in the user's Google Drive**.
- D4. Deployment between PC and phone must be smooth (no manual APK juggling).

## 3. Language [decided]
- D5. The interface and meanings are in **English**. Consequence [settled]: no French text from the GSR fork is ever
  shown in the app (see R26, R29). **Relaxed 2026-12-19** [decided, user, "GSR source after the English GSR takedown"]:
  the app's own interface stays in English, but text that comes from the GSR French fork (kanji meanings, grammar
  instructions, titles and explanations, reading pages) is shown **as the fork gives it, English or French**, with no
  language check and no translation. The user accepts English and French mixed in the app.

## 4. Main screen
- R1. Four categories: **Kanas**, **Kanjis**, **Lessons**, **Reading**.
- R2. Each category shows the learning status: **known items / total items** in the category.
- R3. Each category shows **when the last learning or review was done** in it (any session of that category, R51).
- R4. An item is **known** when its score is **≥ 8** [decided]. (Reading: see R42.)

## 5. Categories
- R5. **Kanas**: hiragana and katakana. Scope and total (228 items): R25.
- R6. **Kanjis**: kanji. Source and content (317 items): R26, R27.
- R7. **Lessons**: vocabulary, expressions, reading-passage vocabulary and grammar from the Genki lessons. Content: R28–R32.
- R8. **Reading**: the 30 reading exercises from Genki, offered according to the learning status. The original wish ("a
  reading must not use any kanji or vocabulary that hasn't been seen") is implemented by the lesson-based unlock rule **R39**
  [decided Q-5], because a word-by-word check unlocks 0 of the 30 readings (F9).
- R9. Reading questions use **typed answers** (Japanese keyboard), as in the source exercises [decided]. Grading: R40, R41.

## 6. Modes (per category)
- R10. **Learning**: offers a few new items to learn (older items are mixed into the checks). Details: R48.
- R11. **Revision**: a timed multiple-choice quiz focused on items that don't have a perfect score. Pool: R45.
- R12. **Quiz**: a timed multiple-choice quiz on all the items learned so far. Pool: R45.

## 7. Scoring
- R13. Revisions **do not** change an item's score. Only quizzes do, and the user by hand (R53). (Learning does not either: R48.)
- R14. In a quiz, a correct answer adds **1 point** and a wrong answer removes **2 points**.
- R15. A question **not answered** before its time runs out in a quiz counts as a wrong answer (−2).
- R16. An item's score is always between **0 and 10** (clamped: +1 at 10 stays 10, −2 at 1 gives 0).
- R17. An item with a score **≤ 7** appears **more frequently** in revision than an item with a score of 8 or 9 (R45).
- R18. An item with a score **≥ 8** must not appear too often in quizzes or revisions: if it was asked in **any of the
  last 4 Revision or Quiz sessions of its category**, it is not asked again (R44) [decided Q-10].

## 8. Question formats [decided]
- R19. Japanese → meaning.
- R20. Meaning → Japanese.
- R21. Kanji → reading. Applies to kanji items (R27) and, as "written form → reading", to Lessons words (R37). For kana the
  formats are kana → rōmaji and rōmaji → kana (R25). Grammar items have their own format (R30).
- (Audio questions: not requested.)

## 9. Timer
- R22. During every timed multiple-choice question, a **loading bar** at the top of the screen empties from full width to zero
  as the time runs out, and its colour goes from **green to yellow to orange to red** (green at the start, red at the end).
  [settled] Colour by the share of the allowed time still left: green above 75 %, yellow above 50 % up to 75 %, orange above
  25 % up to 50 %, red at 25 % or less.
  A small text shows the **number of seconds** left before the next question, in whole seconds rounded up (e.g. "7 s").
- R23. The time allowed depends on the item's score: a **low score gives more time** and a high score less. Values: R47.

## 10. Glossary [settled]
- **Learned** (= "seen" in R8, R12): the item has been presented in a Learning session that reached its result screen
  (R48), or the user gave it a score by hand (R53). Learning an item happens once, unless the user resets it (R53).
- **Known**: score ≥ 8 (R4). An item can lose "known" status when its score drops.
- **Session**: one run of Learning, Revision, Quiz or Reading in one category, from its start to its result screen.
- **Genki order**: lesson number first, then the order of the book's list (vocabulary list, kanji list, kana chart; R25,
  R26, R28–R30).

## 11. Content baseline (discovery facts, 2026-12-18)
Facts, not rules. Sources: `docs/discovery/apkg-report.md`, `docs/discovery/gsr-report.md`.
- F1. **Deck**: one note type, **1,240 vocabulary notes**. Each note has exactly one lesson tag L00–L23 (0 untagged, 0 with
  several tags). The book's list order within each lesson is recoverable. English glosses, kana reading, kanji spelling for
  875 notes, part of speech for most. There is a transitivity flag on 30 verbs.
- F2. The deck has **no kanji notes** (no on/kun readings), **no grammar** and **no "expression" marker**. About 215 notes are
  expression candidates (set phrases, greetings, counters/affixes written with `～`, frames with a slot). 7 words appear
  twice, as re-introductions in a later lesson or with another sense.
- F3. The deck also has an example sentence pair (JP with furigana + EN) for 1,234 notes, word and sentence audio for all,
  and a picture for 1,239 (about 160 MB of media in total).
- F4. The deck's kanji spellings are not linked to when Genki teaches the kanji. Only 203 of the 875 kanji-spelled words use
  kanji that are all taught by the word's own lesson, 489 use only kanji that Genki teaches at some point, and 386 contain at
  least one kanji Genki never teaches.
- F5. **GSR kanji curriculum**: **317 kanji**, lessons L3–L23 (14–16 per lesson), in Genki order, with the readings Genki
  teaches (on and kun, all in hiragana, kun'yomi without okurigana). Meanings in the fork are **French for L3–L12**, English
  for most of L13–L23. The original English GSR has the same files in English.
- F6. **GSR readings**: **30 reading pages** in L1–L23 (1–3 per lesson, none in L0). 2 are kana-only (L1, L2) and 6 refer to
  a picture or graph. They contain 230 typed blanks: Japanese 136 (59 %; by length of the first accepted answer: 27 of 1–5
  characters, 51 of 6–15, 58 of 16 or more = full sentences), letter a–d 74 (32 %), English 9 (4 %), number 8 (3.5 %),
  ungraded 3 (1.3 %). Questions are in English. Accepted alternates are authored for most blanks.
- F7. **GSR grammar**: 218 grammar exercise pages for L1–L23. Most have a hand-written 4-option multiple-choice variant
  (about 2,200 MCQ questions in total) and a typed variant. Many pages link to one of the 198 grammar-point explanations of
  GSR's grammar index.
- F8. **GSR dictionary (English)** contains words the deck lacks: 222 "Useful Expressions" entries, about 870
  reading-passage words and about 620 kanji-table example words (the last two partly overlap with each other and with the deck).
- F9. The literal R8 check against the deck unlocks **0/30** readings. Adding the passage glossary and the reading-section
  vocabulary still gives 0/30, because names, ruby-annotated kanji and tokenizer artefacts remain.

## 12. Content requirements
- R24. [settled] The app contains only code. The user's content is built on the PC into a private **content pack**, imported into
  the app and synced through the user's Google Drive. No Genki, deck or GSR text or picture appears in the public app, in git
  or in tests.
- R25. **Kanas** [decided Q-14]. The items are generated from a built-in kana table: **228 items** in total.
  1. Hiragana, 104 items: the 46 basic kana (あ … ん, including を), the 25 voiced/half-voiced kana (が … ぽ) and the 33
     combined sounds (きゃ … ぴょ, without ぢゃ/ぢゅ/ぢょ).
  2. Katakana, 104 items: the same 104 sounds in katakana.
  3. Extended katakana for loanwords, 20 items: ウィ wi, ウェ we, ウォ wo, ヴァ va, ヴィ vi, ヴ vu, ヴェ ve, ヴォ vo, シェ she,
     ジェ je, チェ che, ティ ti, ディ di, トゥ tu, ドゥ du, デュ dyu, ファ fa, フィ fi, フェ fe, フォ fo.
  Rōmaji is Hepburn, as used in Genki: し shi, ち chi, つ tsu, ふ fu, じ and ぢ ji, ず and づ zu, を o, ん n (same for katakana).
  Formats: kana → rōmaji and rōmaji → kana. Order: hiragana (basic, voiced, combined, each in gojūon chart order), then
  katakana in the same order, then the extended katakana in the order listed above. Kanas items have no lesson.
- R26. **Kanjis** [decided Q-2]. The items are the **317 kanji of Genki's kanji curriculum (L3–L23)**, each with its Genki lesson,
  its Genki order, and the on/kun readings Genki teaches. Meanings [decided 2026-12-19, supersedes Q-2's source]: taken **as is
  from the GSR French fork's kanji meaning pages** (French for L3–L12, English for L13–L23, F5); a kanji with no meaning
  there gets its meaning from a public English kanji dictionary. French meanings are allowed (D5 relaxed).
  Kanji spellings in the deck do not create kanji items.
- R27. **Kanji question formats** [decided Q-13]. One item per kanji with one shared score. Formats: kanji → meaning,
  meaning → kanji, kanji → reading. In kanji → reading, the prompt is the kanji and the correct option is **one** of the
  readings Genki teaches for it (on'yomi or kun'yomi), chosen at random. **Every reading is written in hiragana**, on'yomi
  included, as in GSR; kun'yomi are shown as Genki gives them (stem without okurigana). The 3 wrong options are readings of
  other kanji, in hiragana, and **never any valid reading of the prompt kanji**.
- R28. **Lessons vocabulary** [settled]. The 1,240 deck words are Lessons items. Each gets its lesson from the deck tag (L0–L23),
  its order from the book's list order within the lesson, and English meanings from the deck gloss (senses split on `;`).
- R29. **Extra Lessons vocabulary** [decided Q-1]. Lessons also contains, from the GSR English dictionary, with their English
  gloss and their lesson number:
  1. the **Useful Expressions** entries that are not in the deck (222), subtype "expression";
  2. the **reading-passage vocabulary** (Reading and Writing passages I/II/III, about 870 entries), subtype "vocab".
  Within a lesson the order is: the deck's main list, then the Useful Expressions, then the reading-passage words, each in
  source order. An entry with the same written form and reading as a deck word (any lesson) is not added again; an entry
  listed in several lessons is added once, in its earliest lesson. The **kanji-table example words (about 620) are not
  included**. Lessons size: about **2,330 word and expression items + 218 grammar items (R30), about 2,550 items**. The exact
  totals are listed by the content-pack build report, and the Lessons tile total (R2) equals the number of Lessons items in
  the imported pack.
- R30. **Grammar** [decided Q-3, Q-18; source 2026-12-19]. Each GSR grammar exercise page with a multiple-choice variant is **one
  Lessons item** of subtype "grammar" (218 items; a page without a multiple-choice variant is left out and named in the build
  report). It belongs to the page's lesson and comes after all words of that lesson, in GSR page order. It has one score,
  scored like every other item (R13–R16). Its only question format: the page's instruction, then **one of the page's
  cues** chosen at random (not the same cue as the previous question on this item when the page has more than one), with
  that cue's **hand-written options** as authored (usually 4, from 2 to 6 in the source) [decided 2026-12-20]. One or
  more of them are correct, as GSR marks them; picking any correct one is a correct answer [decided 2026-12-20]. These options replace the generated wrong options of R50.
  1. **Time allowed** [decided Q-18]: **double the normal time** of R47 for the same score, i.e. 2 × (T0 − (T0 − T10) × s / 10)
     seconds. With the default T0 = 12 s and T10 = 4 s: **24 s at score 0, 16 s at score 5, 8 s at score 10**. Changing T0 or
     T10 in Settings changes grammar times the same way. The timer bar and countdown of R22 apply unchanged.
  2. **Source** [decided 2026-12-19, supersedes "English only"]: the instruction and every other text of a grammar page come
     from the **GSR French fork** as is, English or French (D5 relaxed); no language check, no translation. A page with no
     instruction there shows the cue without instruction and is named in the build report.
  3. Learn card: R52. Built in Phase 7.
- R31. **Expressions** [settled]. Set phrases are Lessons items of subtype "expression". All Useful Expressions entries (R29) are
  expressions; deck words are classified automatically, and the user does not review the classification. The subtype only
  affects which wrong options are offered (R50) and a small "expression" label on the card.
- R32. **Repeated words** [settled]. A word that the deck lists in two lessons stays two items (one per lesson and sense).
  The no-ambiguity rule R33 applies between them.
- R33. [settled] A wrong option is **never also a correct answer** to the prompt. It cannot have the same written form, the
  same reading or the same meaning as the correct answer, or as another item that matches the prompt (e.g. for the prompt
  "ji", じ and ぢ are never both offered).
- R34. **Word decorations** [settled]. Affixes and counters are shown with `～`, and slots as `～` or `＿＿`. Optional parts are
  shown in parentheses. Usage hints (e.g. "+ negative") are shown as a hint, never as part of an answer option.
- R35. **Transitivity** [settled]. A verb that the deck flags as intransitive or transitive shows "(intr.)" or "(tr.)" after its
  meaning, so that pairs like "to open" and "to be opened" can be told apart.
- R36. **Written form of words** [decided Q-4]. A Lessons word is written in its kanji spelling when the source has one,
  otherwise in kana. **Furigana** is shown above every kanji of the word that the user has **not yet learned in Kanjis**
  (always for kanji Genki never teaches) and disappears once that kanji is learned. When the reading cannot be split per kanji
  (e.g. 今日), the furigana covers the whole word as long as any of its kanji is not learned. This applies to Learn cards,
  prompts and answer options. In "written form → reading" questions (R37), **no furigana** is shown.
- R37. **Written form → reading for words** [decided Q-4, Q-17]. A Lessons word with a kanji spelling can be asked
  as "written form → reading" (R21): the prompt is the written form without furigana, the options are kana readings, and the
  wrong options are readings of other words (R33, R50). A kana-only word, an expression without kanji and a grammar item never
  get this format.
  1. A kanji-spelled word or expression gets this format **only when every kanji in its written form is a Kanjis item that
     the user has learned** (R26, glossary "Learned"). Kana, `～` and punctuation in the written form are ignored; `々`
     counts as the kanji before it [settled].
  2. A word with at least one kanji Genki never teaches **never** gets this format (of the 875 deck words with a kanji
     spelling, at most 489 can ever qualify, F4; extra words of R29 follow the same rule, and the build report gives the
     count).
  3. The check is made each time a question is built (Learning checks R48, Revision, Quiz): the format becomes available as
     soon as the word's last kanji is learned. Until then the word is asked only in its other formats (R19, R20).

## 13. Reading requirements
- R38. **Reading content** [decided Q-8]. The items are the **30 GSR reading pages of lessons 1–23**, including the 2 kana-only
  readings (L1, L2) and the 6 readings whose questions use a picture or graph. Each reading shows the passage (Japanese, with
  the source's furigana and Japanese section instructions), the passage glossary with English glosses, the English questions
  and the pictures. The pictures come only from the private content pack (R24).
- R39. **Unlock rule** (refines R8) [decided Q-5]. The readings of lesson N (N = 1 … 23) unlock when **all 228 Kanas items** and
  **every Kanjis and Lessons item of lessons 1 to N** (vocabulary, expressions, reading-passage words and grammar) have been
  learned. Lesson-0 items are not required. Once unlocked, a reading stays unlocked, even if a later content pack adds items
  to those lessons. A locked reading shows how many items are still to learn per category (e.g. "Kanas: 20, Kanjis: 12,
  Lessons: 40 to learn").
- R40. **Typed-answer matching** [settled]. A typed answer is accepted when it matches any accepted alternate from the
  source. Before comparison, both sides ignore full-width vs half-width, letter case, Japanese punctuation (。、),
  surrounding spaces and katakana vs hiragana. An empty answer is wrong.
- R41. **Grading** [decided Q-6]. The user types all answers of a reading, then submits.
  1. Graded automatically (R40): letter answers (a–d), number answers, and Japanese answers whose first accepted form has
     **at most 15 characters** (78 of the 136). A wrong automatic answer shows the accepted answer(s); it cannot be overridden.
  2. Self-marked: Japanese answers of **16 characters or more** (the 58 full sentences) and English answers (9). After submit,
     the app shows the user's answer next to the model answer, and the user taps "I was right" or "I was wrong".
  3. Ungraded blanks (3) are free inputs and do not count.
  The attempt's result is correct answers / counted answers, in %. It is shown at the end of the reading.
- R42. **Reading tile and sessions** [decided Q-7]. One reading page = one item: the Reading total is **30**. A reading is
  **known** when its **latest finished attempt is ≥ 80 %**. Readings are **untimed** and **never change any Kanas, Kanjis or
  Lessons score**. An attempt is finished when every counted answer is graded; a reading left before that records nothing.
  The Reading tile shows the name, known / 30, a progress bar, the last activity (R51) and two buttons:
  1. **"New reading"**: opens the first unlocked reading, in Genki order, that has no finished attempt. With none, it shows
     a message instead (e.g. what the next locked reading still needs, R39).
  2. **"Redo"**: lists the readings with a finished attempt, with their latest %, and opens the chosen one. With none, it is
     disabled.

## 14. Engine requirements
- R43. **Initial score** [decided Q-9]. A newly learned item has score **0**.
- R44. **Spacing sessions** (refines R18) [decided Q-10]. "The last 4 revisions" are the **last 4 Revision or Quiz sessions
  of the same category** (Learning and Reading sessions do not count). The rule applies when building both Revision and
  Quiz sessions. An interrupted Revision or Quiz session counts with the items asked before it was left, and the quiz answers
  already given keep their score change.
- R45. **Pools** [settled from R11, R12, R17, R18]. Revision draws from the learned items of the category with score < 10,
  weighted so that an item with score ≤ 7 is **3 times as likely** to be drawn as an item with score 8 or 9. Quiz draws
  from all learned items of
  the category. In both, items with score ≥ 8 are subject to R18/R44. An item is asked at most once per session. A pool with
  no eligible item shows a message instead of an empty session.
- R46. **Session sizes** [decided Q-11]. Defaults: **Learning 5 new items, Revision 15 questions, Quiz 20 questions**. Settings
  lets the user change them (Learning 1–20, Revision 5–50, Quiz 5–50). A session is shorter when the pool is smaller.
- R47. **Timer values and feedback** [decided Q-12]. The time for an item with score s is **12 − 0.8 × s seconds** (12 s at
  score 0, 8 s at score 5, 4 s at score 10), i.e. linear from T0 = 12 s to T10 = 4 s. Settings lets the user change T0 and
  T10 (whole seconds, 2–60, T10 ≤ T0). Grammar questions get double these times (R30.1). Feedback in Revision and Quiz:
  1. Correct answer: the chosen option is shown as correct, and the next question starts after **1.2 s**.
  2. Wrong answer: the chosen option is shown as wrong, the correct option is highlighted, and the screen **stays until the
     user taps**.
  3. Time out: the correct option is highlighted and the screen stays until the user taps. In Revision this changes no score
     (R13); in Quiz it is a wrong answer (R15).
- R48. **Learning session** [decided Q-15]. Learning shows the next N (R46) **not yet learned** items of the category in
  **Genki order**, one Learn card each (R52).
  1. Kanjis and Lessons each have a **lesson picker in Settings**: "From the start" (default, strict Genki order) or a lesson
     L0–L23 (Kanjis: L3–L23). With a lesson chosen, Learning takes the unlearned items from that lesson onwards; when none
     remain up to the last lesson, it continues with the earliest unlearned items. Kanas has no picker.
  2. After the cards, untimed checks (same formats as R19–R21, R25, R27, R30, R37) ask each new item at least once, mixed with
     **3 weak older items** of the category: the 3 learned items with the lowest scores (ties: the least recently asked
     first, then Genki order), or all learned items when fewer than 3 are learned [settled]. A wrong check answer
     shows the correct one. No score changes (R13).
  3. When the session reaches its result screen, the new items become learned with score 0 (R43). A Learning session left
     before that learns nothing.
- R49. **Extras on cards** [decided Q-16]. The Learn card of a deck word shows the deck's **example sentence as text**
  (Japanese with the deck's furigana, plus English). Words without a deck sentence (R29) show none. **No audio and no pictures
  from the deck** in v1.
- R50. **Answer options** [settled]. Each multiple-choice question has 4 options (grammar: R30). Wrong options come from the same subtype and
  format, never duplicated, and always obey R33. They are taken from the nearest lessons first: the item's own lesson, then
  lessons ±1, then ±2, and so on, until 3 valid options are found. For Kanas, wrong options come from the same script
  (hiragana for hiragana items; basic and extended katakana together). Exception: grammar uses its authored options
  (R30). The format is chosen at random among the formats valid for the item (R37.1), and all formats update the item's one
  score.
- R51. **Category tile** [settled]. A tile shows the name, known / total (R2), a progress bar, the time since the last activity
  (R3, e.g. "2 days ago"; "Never" before the first session) and the buttons Learn / Revise / Quiz. The Reading tile buttons
  are set by R42.
- R52. **Learn card content** [settled; grammar decided Q-19]. A Learn card shows:
  1. Kana: the kana (large) and its rōmaji (R25).
  2. Kanji: the kanji (large), its meaning (R26, English or French), and the readings Genki teaches in
     hiragana, listed under "On" and "Kun" labels, and its lesson.
  3. Word or expression: the written form (R36), the kana reading, the English meaning(s) with hints (R34) and "(intr.)" /
     "(tr.)" (R35), the "expression" label when it applies (R31), the lesson, and the example sentence (R49).
  4. Grammar [decided Q-19], in this order:
     1. the **grammar point's name**: the heading of the grammar-index section the page links to (without its number and
        page reference) [decided 2026-12-20], or, for a page without a link, the page's title without its "Exercice:" /
        "Lesson n" prefix [settled];
     2. **GSR's explanation** of that grammar point (the linked grammar-index section of the GSR French fork, as is,
        English or French [decided 2026-12-19], from the private content pack, R24) when the page links one; with several
        links, the first one [settled]; a page without a link shows no explanation;
     3. the page's instruction (R30.2) [settled: it gives the examples their context];
     4. **2 worked examples**: the page's first 2 cues in source order, each shown as "cue → correct sentence" (1 example
        when the page has only 1 cue);
     5. the lesson.
     A long explanation scrolls; the card's "Next" control stays reachable.
- R53. **Scores set by hand** [decided 2026-12-21]. A Scores page, opened from Settings, lists the items of Kanas, Kanjis and
  Lessons with their score, and lets the user change it. Readings are not on it.
  1. The user picks a score from **0 to 10** for one item, or for a selection ("Select all" takes every item that matches the
     lesson, or for Kanas the script, and the search). A change of more than one item asks for a confirmation first.
  2. Giving a score to an item not yet learned also marks it as **learned**. An item can be put back to **not learned**
     (score 0): Learning offers it again (R48).
  3. A change by hand is not a session: it does not count as activity (R3) or for spacing (R44). Readings it completes unlock
     (R39), and a reading that is unlocked stays unlocked.
  4. It syncs like every answer (D3). Later quiz answers go on from the new score (R14).

## 15. Out of scope for v1
- GSR exercises other than the readings and the grammar multiple-choice variant: typed grammar variant, workbook drills,
  vocabulary and kanji drill pages, culture quizzes, drag-and-drop, handwriting, stroke order. [decided Q-3, Q-8]
- The GSR kanji-table example words (about 620). [decided Q-1]
- Audio and pictures from the deck; audio questions. [decided Q-16]
- A furigana on/off toggle (furigana follows R36 only). [decided Q-4]
- "Written form → reading" questions for words with an unlearned or never-taught kanji, with or without furigana. [decided Q-17]
- Untimed grammar questions, or a grammar timer independent of T0/T10. [decided Q-18]
- Grammar explanations other than GSR's grammar index (the fork's, R52.4). [decided Q-19]
- Several users or learner profiles in one app. [settled]
- Translating GSR text, or checking its language (D5 relaxed 2026-12-19).
- Editing items or content inside the app; any textbook other than Genki 3rd edition. [settled]

## 16. Phase 0 user story
**US-0.1** As the learner, I want frozen requirements v1 that match my Genki material, so that every later phase builds
exactly what I asked for.
1. Given the questions Q-1 … Q-19, when the user has answered them all, then each answer is recorded, dated, in
   `docs/po/decisions.md`, and each question is marked answered in `docs/po/questions.md`.
2. Given an answered question, when the PO updates this file, then every open item that waited for it becomes a firm rule
   (the chosen option replaces it), and no open-question marker remains.
3. Given requirements v1, when the PO reads each R-number, then every rule is testable: it states an observable result
   with concrete numbers or names, and no rule refers to an unanswered question.
4. Given requirements v1, when the user reviews them at the Phase 0 demo gate, then the user confirms them, and the header
   reads `version: 1.0`, `status: frozen`, `phase-0: ready`.

Status at v1.0 (2026-12-18):
- Criterion 1: met. Q-1 … Q-19 are recorded, dated, in `docs/po/decisions.md` and marked answered in `docs/po/questions.md`.
- Criterion 2: met. Q-17 → R37, Q-18 → R30.1 / R47, Q-19 → R52.4; no open-question marker remains in this file.
- Criterion 3: met. Final pass done on R1–R52; the last vague rules were made concrete (R22 colour bands, R45 3:1 weight,
  R48.2 three older items, R50 nearest lessons first).
- Criterion 4: header set to `version: 1.0`, `status: frozen`, `phase-0: ready`; the user's confirmation happens at the
  Phase 0 demo gate.

## 17. Phase 1 — Skeleton: user stories
Phase goal (PLAN §3): prove the deployment chain. Demo gate: "Hello Flashcardo" installed on Android and on the PC, and it
updates after a push. Rules covered: D1, D2, D4, R24. Phase 1 adds no R-number.

Conventions for this phase [settled]:
- **Hosting** [decided Q-20]: the code lives in the **public** GitHub repository **`flashcardo`** and the app is published
  with **GitHub Pages** (Pages source: "GitHub Actions"). The repository holds code only (US-1.6).
- **App address** [decided Q-21]: `https://<github-user>.github.io/flashcardo/`; below written "the app address". The exact
  GitHub username is recorded in `docs/po/decisions.md` when the user supplies the repository URL; it changes no behaviour.
  The app lives under the `/flashcardo/` path, not at the site root.
- **Setup** [decided Q-22]: the user creates the empty repository and sets Pages to "GitHub Actions" once; Claude adds the
  remote and pushes. No other manual step is part of deploying.
- **Push timing** [decided Q-23]: a new version is pushed to the main branch right after each ticket the PO accepts (commit,
  then push). Unaccepted work is never pushed to main.
- **Devices and browsers**: the phone is the user's Android smartphone with **Chrome**; the PC is the user's Windows PC with
  **Chrome or Edge** (both must work). Other browsers are not required.
- **Automated proof**: every criterion marked (auto) is proven by a test whose name starts with its id, e.g.
  `it('US-1.4.3: tapping Update shows the new version')`, run in a phone-sized and a desktop-sized window. Criteria marked
  (demo) are checked by the user on the real devices at the Phase 1 demo gate; the PO checks them on the PC before.
- **Home screen in Phase 1** [settled by the PO]: only the title "Hello Flashcardo" and the version label (US-1.5). No
  category tiles, buttons, settings or content: those come in Phases 2–4, and placeholder tiles would show numbers that mean
  nothing yet.
- **Not in Phase 1**: content import, category tiles, Learning/Revision/Quiz/Reading, Settings, dark mode, Google sign-in
  and sync.

**US-1.1 Open the app from its address.** As the learner, I want to open Flashcardo from one web address on my PC and on my
phone, so that I need no app store and no file copying between devices (D1, D4).
1. (auto, demo) Given the latest version is deployed, when I open the app address in Chrome on Android or in Chrome or Edge on
   the PC, then the page shows the title "Hello Flashcardo" and the version label (US-1.5).
2. (auto) Given the app is open, then the browser tab or window title reads "Flashcardo".
3. (auto) Given a phone-sized window (portrait, 412 px wide) and a desktop window (1280 × 800), when the home page is shown,
   then all its text is visible without horizontal scrolling or zooming.
4. (auto) Given the home page, then no error is shown on the page and none is reported in the browser console.
5. (auto) Given the app is served under the `/flashcardo/` path (Q-21), when the home page, its icon and its install
   information load, then every file the app needs is found under that path (no missing file), and installing or opening
   the app offline starts at `/flashcardo/`.

**US-1.2 Install the app.** As the learner, I want to install Flashcardo like an app on both devices, so that I open it from
an icon in one tap, without a browser address bar.
1. (demo) Given the app address is open in Chrome on Android, when I choose menu → "Install app" (or "Add to Home screen" →
   Install), then an app named "Flashcardo" with the Flashcardo icon appears on the home screen and in the app drawer.
2. (demo) Given the app is installed on Android, when I tap its icon, then it opens full screen in its own window, with no
   browser address bar, and shows the home page.
3. (demo) Given the app address is open in Chrome or Edge on the PC, when I use the browser's "Install Flashcardo" control,
   then Flashcardo opens in its own window titled "Flashcardo" and can be started again from the Windows Start menu.
4. (auto) Given the app address, then the app declares what the browsers need to offer installation: the name "Flashcardo",
   its own icon in a phone size and a large size (including a version that Android can crop to a circle or rounded square),
   and opening as a standalone window at the app's home page.
5. (auto) Given the icon, then it is an original Flashcardo design: no picture, logo or text from Genki, the deck or GSR
   (R24).

**US-1.3 Work offline.** As the learner, I want the app to open without a network once I have used it, so that I can rely on
it on the phone anywhere (D1).
1. (auto, demo) Given the app has been opened once online on a device, when the device is offline (airplane mode or network
   off) and I open the app, from its icon or from the app address, then the home page with "Hello Flashcardo" and the version
   label appears, not the browser's "No internet" page.
2. (auto) Given the app opened offline, then no error message is shown and the version label is the one last loaded online.
3. (demo) Criterion 1 holds on the Android phone and on the PC.
   Out of scope: opening the app offline on a device where it was never opened online.

**US-1.4 Get new versions after a push.** As the learner, I want a pushed version to reach both devices by itself, and to
choose when it takes over, so that deploying is smooth (D4) and a later Learning or Quiz session is never cut by a reload.
1. (demo) Given a new version is pushed to the main branch and its checks pass (US-1.7), when the automatic deployment
   finishes, then the app address serves the new version **within 15 minutes of the push**, with no manual step other than
   the push.
2. (auto, demo) Given the app runs an older version and a newer one is deployed, when I open the app online, or bring it back
   to the foreground, or keep it open for one hour, then a banner **"Update available"** appears **within 1 minute** of that
   moment, with two buttons, **"Update"** and **"Later"**, and the app keeps showing the old version until I choose.
3. (auto, demo) Given the "Update available" banner, when I tap "Update", then the app reloads once and shows the new version
   label within 10 seconds, and the banner is gone.
4. (auto) Given the "Update available" banner, when I tap "Later", then the banner closes and the app keeps working on the old
   version; while that session goes on, bringing the app back to the foreground does not show the banner again for the same
   version; the next time I open the app, either the banner appears again or the new version is already running.
5. (auto) Given the app is open, then it **never reloads or changes version on its own**: only "Update" (criterion 3) or
   opening the app again after "Later" (criterion 4) brings in a new version.
6. (auto) Given no newer version is deployed, then no banner appears.
7. (auto) Given the device is offline, when I open the app, then it runs the last version it loaded, shows no banner and no
   error.
8. (demo) Given a version with a different version label is pushed, then criteria 2 and 3 are observed on the Android phone
   and on the PC.
   Out of scope [decided Q-24]: in two cases, a new version deployed while the app is open shows no "Update available"
   banner and starts at the next open instead: (a) after a forced reload of the app's only window (Ctrl+Shift+R on the
   PC), (b) when the version is deployed during the first seconds of a device's very first open. Criteria 4 and 5 still
   hold in both cases.

**US-1.5 See which version runs.** As the learner, I want to see the version I am running, so that I can tell whether an
update arrived and report problems precisely.
1. (auto) Given the home page, then a version label shows the **version number, the build date and time (UTC) and the
   7-character commit id**, e.g. "v0.1.0 · 2026-12-18 16:20 UTC · 3f2a9c1".
2. (auto) Given two deployments from two different pushes, then their version labels differ.
3. (demo) Given the PC and the phone run the same deployment, then they show the same version label.

**US-1.6 Keep copyrighted content out of the public app.** As the owner of the books, I want the public repository and the
public app to contain only code, so that my personal-use content is never published (R24).
1. (auto) Given the public repository, then it contains no file from `content-src/`, no content pack (`content-pack*.json`)
   and no Anki deck file (`.apkg`).
2. (auto) Given a push that adds such a file, then the quality gate (US-1.7) fails and that version is not deployed.
3. (auto) Given the published app, then it contains only the app's code, its original icon (US-1.2.5) and texts written for
   the app: no Genki, deck or GSR word list, sentence, passage, explanation or picture.
4. Given the documents in the repository (`docs/`), then they contain only statistics, structure descriptions and synthetic
   examples, never copied source text (checked by the PO when reviewing each ticket that adds or changes a document).
5. (auto) Given the tests, then every test fixture is synthetic, written for the tests.

**US-1.7 Every version is checked before it reaches my devices.** As the learner, I want each pushed version checked
automatically, so that a broken push never replaces a working app on my phone.
1. (auto) Given the project on the PC, when `npm run check` is run, then it runs the code style checks, the type checks, the
   unit tests and the end-to-end tests (phone-sized and desktop-sized windows), and it succeeds only if all of them pass.
2. (demo) Given any push to the GitHub repository, on any branch, from the push that adds the automatic checks onwards
   (earlier commits predate them), then the same checks run automatically, and their result (passed or failed) is visible
   on the repository's page for that push.
3. (auto) Given a push to the main branch whose checks fail, then nothing is deployed: the app address keeps serving the
   previous version, and no device shows "Update available". Proven by the structure of the automatic workflow (deployment
   only after passing checks), because failing checks on main on purpose would break criterion 6; at the demo the PO also
   shows any failed run of Phase 1 whose deployment was skipped, if one occurred.
4. (demo) Given a push to the main branch whose checks pass, then it is deployed (US-1.4.1).
5. Given the end of Phase 1, then every (auto) criterion of US-1.1 … US-1.7 is cited by at least one passing test name, and
   the PO's ticket reviews list the test for each criterion.
6. Given a ticket the PO accepts during Phase 1, then its commit is pushed to the main branch right after the acceptance
   (Q-23), so the app address serves it within 15 minutes (US-1.4.1) once the automatic deployment exists; a ticket not yet
   accepted is never on main (checked by the PO in each ticket review against `git log` of the main branch). The only other
   commit allowed on main in Phase 1 is the demo release "Phase 1 demo: v0.1.1" (demo gate): it changes only the version
   number, `npm run check` passes on it, and the PO approves its diff in writing in `docs/reviews/` before it is pushed.

Demo gate (PLAN §3, phase 1): the user installs the app on the Android phone (US-1.2.1–2) and on the PC (US-1.2.3), opens it
offline on both (US-1.3.3), then a version with a new version label is pushed and the user sees "Update available" and
updates on both devices (US-1.4.8).
