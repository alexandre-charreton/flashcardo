# Vendored skills

Reviewed, unmodified copies, pinned to an upstream commit. Adopted 2026-12-20 (see docs/po/decisions.md
"Process change: single session with skills"). To update: re-download from the pinned paths at a newer commit,
read every file fully, then replace.

| Skill | Upstream | Commit | Licence |
|---|---|---|---|
| test-driven-development (SKILL.md, writing-good-tests.md) | https://github.com/obra/superpowers/tree/main/skills/test-driven-development | 522986dabe61efd8bee711a6ffe30df679cf6195 | MIT (LICENSE) |
| systematic-debugging (SKILL.md, root-cause-tracing.md, defense-in-depth.md, condition-based-waiting.md) | https://github.com/obra/superpowers/tree/main/skills/systematic-debugging | 522986dabe61efd8bee711a6ffe30df679cf6195 | MIT (LICENSE) |
| verification-before-completion | https://github.com/obra/superpowers/tree/main/skills/verification-before-completion | 522986dabe61efd8bee711a6ffe30df679cf6195 | MIT (LICENSE) |
| frontend-design | https://github.com/anthropics/skills/tree/main/skills/frontend-design | c82f95bc9d46711013adb11f692bcd915f559ce0 | Apache-2.0 (LICENSE.txt) |

Not vendored: superpowers' `find-polluter.sh` and `condition-based-waiting-example.ts` (referenced from
systematic-debugging; optional). References to `superpowers:<skill>` mean the skill of that name in this folder.

Project overrides (CLAUDE.md wins on conflict): work stays on `main` (push → CI → Pages); `npm run check` is the
full verification command; vitest single files run with `npx tsx tools/run-vitest.ts run <file>` (ADR-003).
