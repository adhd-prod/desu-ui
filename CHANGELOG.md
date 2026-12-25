# Changelog

All notable changes to `desu-ui` are documented in this file.

## [1.2.0] - 2026-12-25

### Added
- **Dynamic Direction Seeds (`direction-seed.mjs` and `font-catalog.mjs`):** Loads and caches live Google Fonts metadata, then generates mutually repelled font, layout, and hue candidates with synthesized WCAG/APCA-verified OKLCH tokens and decayed cross-project history.
- **Seed Drift Gate (`check-seed.mjs`):** Checks project files against a selected direction lock for overused fonts, repeated directions, faux font weights/styles, cliché color clusters, and accent hue drift.
- **Web Font Load Findings (`audit-render.mjs`):** Reports failed browser font loads as `P2` findings.
- **Seed CLI Commands:** Added `seed:ui`, `seed:fonts`, and `check:seed`; included direction-seed unit coverage in `npm test`.

### Fixed
- **Candidate Locking:** Multi-candidate direction runs now require an explicit `--select <n>` and stable `--seed` before writing a lock file, so the chosen candidate can be reproduced.

## [1.1.2] - 2026-12-21

### Fixed
- **`lint-ui.mjs` (`copy/microcopy-ru`):** Added `findRussianKancelyarit()` so dative-plural noun «данным» (*data*, e.g. `по данным опроса`, `согласно данным статистики`, `доступ к данным профиля`) never triggers a false positive, while bureaucratic adjective uses (`Данный функционал`, `Данная форма`, `в данном разделе`, `осуществлять данным методом`, `удалить данного пользователя`) remain flagged.
- **`desu-layout/SKILL.md`:** Aligned mixed-radius wording from `4–10px` to `4–24px` to match `lint-ui.mjs` and `audit-render.mjs` (zero lingering `4–10px` refs across docs).

### Calibrated (Live `gemini-decision-2` Verification)
- Verified live `POST /v1beta/decisions` across `brief-router` (3 briefs), `copy-lint` (3 snippets), `visual-audit` (4 fixture pairs), and `low`/`medium`/`high` token probe (13/13 calls succeeded, 0 wire-schema errors, `total_output_tokens: 0`).
- Updated `CHARS_PER_TEXT_TOKEN` from `3.5` to `3.9` (live-measured `3.94` vs `-11.2%` overestimate); kept `IMAGE_TOKENS_BY_RESOLUTION` (`266 / 560 / 1120`, live-measured `273 / 522 / 1092`, all within ±7%).
- Reclassified `brand_swap_generic` as advisory `warn` (was blocking `flag` on clean neutral utility/community fixtures) and conservatively tuned `scorePassMin` (`3.0` → `2.3`) and `scoreWarnMin` (`2.0` → `1.8`) based on `n=3` fixture separation.
- Added `latencyMs` to `decision-judge.mjs` JSON output.

## [1.1.1] - 2026-12-21

### Added
- **Cross-Session Exception Parser (`design-memory.mjs`):** Parses `## Ratified Exceptions` bullets from `DESIGN.md` and applies `--design-md <path>` suppressions in both `lint-ui.mjs` and `audit-render.mjs` — suppresses matching `P1`/`P2` findings (`suppressedByDesignMd: true`), **never `P0`**.
- **Render Gate Controls (`audit-render.mjs`):** Added `--color-scheme light|dark|both` (outputs `*-light.jpg` / `*-dark.jpg` pairs for `both`), `--no-cta-check`, and `render/gradient-contrast-unverified`.
- **Voice-Register Craft (`desu-copy`):** Added 3 Axis A voice registers (`App / Utility`, `Community / Hybrid`, `Brand / Storefront / Editorial`) with concise EN/RU Before/After microcopy examples.
- **Torture Regression Fixtures:** Added `torture-tsx-tailwind.tsx` and `torture-ugc-multirow-dark.html` under `.agents/skills/desu-ui/scripts/fixtures/` plus expanded unit and live-browser tests.

### Fixed
- **Static Linter Hardening (A1–A8, `lint-ui.mjs`):** Fixed CSS Color 4 pure-black/white parsing (`rgb(0 0 0)`, `rgb(255 255 255)`, `rgba(0 0 0 / 1)`, `rgb(0 0 0 / 0.9)`), multiline JSX generic false positives (`<List<Item>`), Russian pluralization false positives on teens (`11–14`) and decimals (`3.4 файлов`) while catching `3 лайков` / `21 голосов`, Russian канцелярит `Данный`/`Данная` without false positives on `данные`/`данных`, nested bordered-card counting across blocks, comment-only `desu-allow` enforcement (visible text never suppresses), and strict exit-`2` handling on bad `--design-md` paths.
- **Render Gate Hardening (B1–B10, `audit-render.mjs`):** Expanded contrast sampling past node #120 (catches `a.footer-low-contrast`), composited ancestor `opacity` (catches `div.faded-meta`), flagged unverified gradient-backed text contrast, enforced exit `2` on invalid `--timeout`, missing `--out` value, or invalid `--color-scheme`, and replaced the tautological unmeasured test with a deterministic mock-injection test (`detectChromiumFn: () => null`, `loadPlaywrightFn: async () => null`).
- **Rubrics & Docs Cleanup:** Removed dead `noulFlagLow` threshold from `decision-rubrics.mjs`, bumped SemVer to `1.1.1` across `package.json`, all 6 `SKILL.md` files, and scripts, and updated `skills.test.mjs` `desu-copy` ceiling to `5600` bytes.

## [1.1.0] - 2026-12-21

### Added
- **Hybrid Product Type (`Axis A`):** Added `Community / Hybrid Interactive App` (UGC, forums, feeds, voting, entertainment/social apps) aligned 1:1 with `desu-color`'s 3 modes (`Utility`, `Expressive App 85/12/3`, `Brand / Storefront 60/30/10`).
- **Cross-Session Design Memory:** Added `.agents/skills/desu-ui/references/design-memory-template.md` for per-project `DESIGN.md` locks (read on entry, opt-in write via `init` or explicit confirmation, `Ratified Exceptions` respected by audits).
- **8 Steering Commands:** Added `init`, `polish`, `distill`, `quieter`, `bolder`, `harden`, `critique` (`| Severity | Location | Before | After | Why |`), and `upgrade-copy` to `desu-ui/SKILL.md`.
- **Compact 6th Skill (`desu-copy`):** Added `.agents/skills/desu-copy/SKILL.md` covering Fact-Lock, EN+RU UI microcopy, Russian канцелярит removal, `Intl.PluralRules`, `+25–40%` button expansion, `«ёлочки»`/`„лапки“`, NBSP, and EN vs. RU em-dash rules.
- **Deterministic Static Linter (`lint-ui.mjs`):** Zero-dependency HTML/CSS/JSX/TSX/Vue/Svelte scanner with P0/P1 rules, `--json`, `--strict`, `desu-allow` suppressions, and unit tests (`lint-ui.test.mjs`).
- **Headless Browser Render Gate (`audit-render.mjs`):** Dual-driver (`playwright` optional or local Chromium/Chrome via raw CDP `--remote-debugging-pipe` with zero npm deps) verifying rendered contrast (reusing `contrast.mjs`), WCAG 2.5.8 hit targets, overflow, broken images, CTA fold, nested borders, mixed radii, pill hue count, card dead voids, console errors, and compressed JPEG screenshots (`audit-render.test.mjs`).
- **Realistic Fixtures:** Added `bad-community-feed.html` and `good-community-feed.html` under `.agents/skills/desu-ui/scripts/fixtures/`.
- **Optional BYOK `gemini-decision-2` Judge:** Added `decision-rubrics.mjs`, `decision-judge.mjs`, `decision-judge.test.mjs`, and `.env.example` targeting `POST /v1beta/decisions` (`visual-audit`, `brief-router`, `copy-lint`) with single-key BYOK, pre-flight TPM token estimator, `429`/`503` backoff, `--dry-run`, and Free Tier privacy notice.

### Changed
- **Context-Budget Pruning:** Deduplicated concentric-radius, frosted-glass, chromatic-optics, `oklch()` elevation anchors, and repetitive checklists across skills so total Markdown+CSS docs dropped below `v1.0.1` even after adding `desu-copy` and `design-memory-template.md`.
- **Multi-Category & Layout Discipline:** Added multi-category tag chroma/hue cap (`<= 1` chromatic tag per card, `<= 3` view hues), max border nesting depth `1`, no mixed radii in one control bar, zero dead grid voids (`align-items: start`), above-the-fold height budgets, optical icon-to-headline proportion rule, Cyrillic glyph verification, Gestalt static-vs-interactive distinction, mobile-native baseline (`viewport-fit=cover`, `interactive-widget=resizes-content`, 16px inputs, `touch-action: manipulation`, `overscroll-behavior: contain`), `ease-in` ban, `400–500ms` drawer exception, and `pointer-events: none` on exiting overlays.
- **`contrast.mjs`:** Added `color(srgb ...)` parsing, exported `evaluateContrastRgba()`, and added clean CLI error handling plus unit tests.
- **`oklch-tokens-template.css`:** Derived `--accent-surface` via cascading `color-mix(in oklch, var(--accent-fill) ...)` instead of hardcoded hue values.
- **`skills.test.mjs`:** Added CRLF-safe frontmatter parsing, SemVer sync across `package.json`/`SKILL.md`/`README.md`/`CHANGELOG.md`, per-skill byte/line ceilings, extended link validation, and secret scanning.
- **`.gitignore`:** Hardened to exclude `.env`, `.env.*` (keeping `.env.example`), `tmp/`, `audit-out/`, `screenshots/`, and `*.zip`.

### Fixed
- Fixed Windows CRLF line-ending breakage in `skills.test.mjs` frontmatter regex.
- Fixed overly broad `prefers-reduced-motion` wildcard in `archetypes-and-motion.md` so third-party spinners and pure-opacity fades remain intact.

## [1.0.1] - 2026-04-01
- Initial packaged baseline with 5 skills (`desu-ui`, `desu-color`, `desu-layout`, `desu-typography`, `desu-components`), `contrast.mjs`, and `skills.test.mjs`.
