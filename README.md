# desu-ui

[![Version](https://img.shields.io/badge/version-1.1.0-111827.svg)](.agents/skills/desu-ui/SKILL.md)
[![GitHub](https://img.shields.io/badge/github-desu--ui-111827.svg)](https://github.com/adhd-prod/desu-ui)
[![License: MIT](https://img.shields.io/badge/license-MIT-111827.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/node-%3E%3D18.20-111827.svg)](#deterministic-cli-pipeline)

Agent skills and zero-dependency verification tools for designing, building, and auditing **web UI (HTML/CSS/JS)** — covering **App / Utility Tools**, **Community / Hybrid Interactive Apps**, and **Brand / Storefront / Editorial** sites — combining disciplined art direction, `oklch()` color optics, cross-session `DESIGN.md` memory, Cyrillic/EN microcopy craft, and machine-verified deterministic gates.

## What's New in `v1.1.0`

- **3-Value Axis A (Hybrid Product Support):** Adds `Community / Hybrid Interactive App` alongside `App / Utility Tool` and `Brand / Storefront / Editorial`, aligned 1:1 with `desu-color`'s 3 modes (`Utility`, `Expressive App 85/12/3`, `Brand 60/30/10`).
- **Cross-Session Design Memory (`DESIGN.md`):** Optional project-level lock ([`design-memory-template.md`](.agents/skills/desu-ui/references/design-memory-template.md)) read on entry, updated only on `init` or user confirmation, with `Ratified Exceptions` respected by audits.
- **8 Steering Commands:** `init`, `polish`, `distill`, `quieter`, `bolder`, `harden`, `critique`, and `upgrade-copy` governed by *"Brief wins"* and *"Refinement preserves; redesign replaces"*.
- **Lean 6th Skill (`desu-copy`):** Compact EN+RU UI microcopy, Russian канцелярит removal, `Intl.PluralRules`, `«ёлочки»`/`„лапки“`, NBSP, and EN vs. RU em-dash rules — while trimming duplicate prose so total skill docs stay leaner than `v1.0.1`.
- **Deterministic CLI Gates:** Zero-dependency static scanner (`lint-ui.mjs`), optional headless Chromium/Playwright render gate (`audit-render.mjs`), upgraded `contrast.mjs` (`color(srgb ...)`), and realistic `bad` vs. `good` community feed fixtures.
- **Optional BYOK `gemini-decision-2` Judge:** Zero-dependency perceptual/taste/routing/copy judge (`decision-judge.mjs`) with `--dry-run`, Free Tier TPM budget estimator, and single-key BYOK (no key rotation).

## Install

```bash
npx skills add adhd-prod/desu-ui
```

Or copy `.agents/skills` into your repository (or `.claude/skills`):

```bash
mkdir -p /path/to/your-repo/.agents && cp -r .agents/skills /path/to/your-repo/.agents/
```

Works with any agent reading `*/SKILL.md` (Claude Code, Cursor, Codex, Windsurf, Gemini CLI). Includes a Tailwind v4 `@theme inline` bridge in [`archetypes-and-motion.md`](.agents/skills/desu-ui/references/archetypes-and-motion.md).

## Skills & Progressive Disclosure Map

| Skill | What it covers | On-demand References & Scripts |
| :--- | :--- | :--- |
| [`desu-ui`](.agents/skills/desu-ui/SKILL.md) | Skill router, 3-value Axis A, `DESIGN.md` memory, 8 steering commands, Taste Firewall, Expression Cap, GPU motion, verification hierarchy | [`brand-and-editorial.md`](.agents/skills/desu-ui/references/brand-and-editorial.md), [`archetypes-and-motion.md`](.agents/skills/desu-ui/references/archetypes-and-motion.md), [`audit-rubric.md`](.agents/skills/desu-ui/references/audit-rubric.md), [`design-memory-template.md`](.agents/skills/desu-ui/references/design-memory-template.md), [`lint-ui.mjs`](.agents/skills/desu-ui/scripts/lint-ui.mjs), [`audit-render.mjs`](.agents/skills/desu-ui/scripts/audit-render.mjs), [`decision-judge.mjs`](.agents/skills/desu-ui/scripts/decision-judge.mjs) |
| [`desu-color`](.agents/skills/desu-color/SKILL.md) | `oklch()` scales, 3 color modes, split accent tokens, multi-category tag chroma/hue cap, Light/Dark elevation, OLED/cutout exceptions | [`oklch-tokens-template.css`](.agents/skills/desu-color/references/oklch-tokens-template.css), [`contrast.mjs`](.agents/skills/desu-color/scripts/contrast.mjs), [`contrast.test.mjs`](.agents/skills/desu-color/scripts/contrast.test.mjs) |
| [`desu-layout`](.agents/skills/desu-layout/SKILL.md) | Spacing scale, concentric radii, max border nesting depth `1`, no mixed radii, zero dead grid voids, above-the-fold budget, mobile-native baseline, hit targets | — |
| [`desu-typography`](.agents/skills/desu-typography/SKILL.md) | Display pairing, Cyrillic glyph verification, dark-mode halation, unitless `line-height`, `52ch–62ch` measure, `tabular-nums` | — |
| [`desu-components`](.agents/skills/desu-components/SKILL.md) | Primary CTA above fold, Gestalt static-vs-interactive distinction, High-Stress Flow Clarity, forms, tables, `<dialog>`/`popover`, touch & ARIA | [`aria-and-forms-matrix.md`](.agents/skills/desu-components/references/aria-and-forms-matrix.md) |
| [`desu-copy`](.agents/skills/desu-copy/SKILL.md) | Fact-Lock, EN+RU UI microcopy, Russian канцелярит ban table, `Intl.PluralRules`, `+25–40%` expansion budget, `«ёлочки»`/`„лапки“`/NBSP/`—` | — |

## Deterministic CLI Pipeline

Run deterministic math and DOM checks first — never use an LLM where exact math exists:

```bash
# 1. WCAG 2.2 + APCA contrast (supports #hex, rgb, hsl, oklab, oklch, color(srgb ...), color-mix)
node .agents/skills/desu-color/scripts/contrast.mjs \
  "oklch(0.20 0.038 300)" "oklch(0.988 0.004 298 / 0.82)" "oklch(0.88 0.055 298)"

# 2. Zero-dep static UI linter (HTML/CSS/JSX/TSX/Vue/Svelte)
npm run lint:ui -- .agents/skills/desu-ui/scripts/fixtures/good-community-feed.html --strict

# 3. Headless browser render gate (uses Playwright if installed, else local Chromium via raw CDP pipe)
npm run audit:render -- .agents/skills/desu-ui/scripts/fixtures/good-community-feed.html --strict --out ./audit-out

# 4. Full offline zero-dep regression suite
npm test
```

## Optional BYOK Judge (`gemini-decision-2`)

For perceptual art-direction, brief routing, and read-only UX copy flags, `decision-judge.mjs` calls Google's `POST https://generativelanguage.googleapis.com/v1beta/decisions` (`model: "gemini-decision-2"`) using native Node `fetch` with zero npm dependencies:

```bash
# Preview payload, question keys, and TPM token estimate (no API key, zero network calls)
npm run judge -- --mode brief-router --text "Build a dark UGC voting feed" --dry-run

# Live perceptual audit on screenshots captured by audit-render.mjs (single-key BYOK)
GEMINI_API_KEY=your_key npm run judge -- \
  --mode visual-audit --desktop ./audit-out/desktop-1440.jpg --mobile ./audit-out/mobile-390.jpg
```

Copy `.env.example` to `.env` if passing `--env-file .env`. Strict single-key BYOK only (no multi-key rotation).

> **Privacy & Limits Notice:** On Google's Gemini API Free Tier (`200 RPM`, `50,000 TPM`, `10,000 RPD`, `262,144` input tokens, max `1,000` questions/request), traffic is used to improve Google products (not Zero Data Retention) and context caching is unsupported. Do not send confidential client screens, PII, or secrets on a Free Tier key. Probability thresholds in `decision-rubrics.mjs` are heuristic defaults requiring calibration on labeled screens.

## Influences & Credits

Distilled into concrete, verifiable web constraints inspired by foundational design literature (Josef Müller-Brockmann, Johannes Itten, Josef Albers, Ellen Lupton, Robert Bringhurst, Edward Tufte, Don Norman, Steve Krug, Adam Wathan & Steve Schoger) and open-source MIT/Apache-2.0 agent-engineering patterns studied in `v1.1.0`:
- Steering command discipline (`pbakaus/impeccable`, Apache-2.0) and web-correctness checks (`vercel-labs/agent-skills`, MIT).
- Raw CDP headless capture mechanics (`Leonxlnx/taste-skill`, MIT) and mobile-native / motion edge cases (`emilkowalski/skills`, MIT).
- Cross-session design memory (`Dammyjay93/interface-design`, MIT), modular copy/viewport patterns (`jakubkrehel/skills`, MIT), and browser-executed objective gates (`plugin87/ux-ui-agent-skills`, MIT).
- Compact anti-slop & Fact-Lock copy principles (`hardikpandya/stop-slop`, `codemistake/human-writing`, `comol/Humanizer_RU`).

## License

MIT License — Copyright (c) 2026 ADHD Production. See [LICENSE](LICENSE) for details.
