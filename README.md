# desu-ui

[![Version](https://img.shields.io/badge/version-1.2.0-111827.svg)](.agents/skills/desu-ui/SKILL.md)
[![GitHub](https://img.shields.io/badge/github-desu--ui-111827.svg)](https://github.com/adhd-prod/desu-ui)
[![License: MIT](https://img.shields.io/badge/license-MIT-111827.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/node-%3E%3D18.20-111827.svg)](#deterministic-cli-pipeline)

Agent skills and zero-dependency verification tools for designing, building, and auditing **web UI (HTML/CSS/JS)** — covering **App / Utility Tools**, **Community / Hybrid Interactive Apps**, and **Brand / Storefront / Editorial** sites — combining disciplined art direction, `oklch()` color optics, cross-session `DESIGN.md` memory, Cyrillic/EN microcopy craft, and machine-verified deterministic gates.

## Before / After Showcase

A `glance-fp` redesign compared at **390px on mobile** and **1440px on desktop**, in light and dark modes, after a full `gemini-decision-2` run.

### Mobile · 390px

![Mobile before-and-final comparison in light and dark modes](assets/showcase/mobile-before-after.png)

### Desktop · 1440px

![Desktop before-and-final comparison in light and dark modes](assets/showcase/desktop-before-after.png)

The final pass gives scan results a clearer primary surface, groups telemetry and browser comparison into distinct sections, and preserves the reading order across desktop and mobile. The full `gemini-decision-2` run completed; the sample app state in these captures still shows pending or CDN-blocked scan states.

## What's New in `v1.2.0`

- **Dynamic Direction Seeds (`direction-seed.mjs`):** Samples live Google Fonts metadata, caches it locally, and generates repelled font, layout, and hue candidates with contrast-verified OKLCH tokens. Use `--seed` and `--select` to reproduce and lock one candidate.
- **Seed Drift Gate (`check-seed.mjs`):** Checks generated UI against a direction lock for overused fonts, repeated directions, faux font weights, cliché color clusters, and accent hue drift.
- **Render Font Check (`audit-render.mjs`):** Reports web fonts that failed to load as `P2` findings.
- **Hardened Static Linter (`lint-ui.mjs`):** CSS Color 4 pure-black/white detection (`rgb(0 0 0)`, `rgb(255 255 255)`, `rgb(0 0 0 / 0.9)`), multiline JSX generic safety, tightened Russian pluralization (teens/decimals) and `Данный`/`Данная` канцелярит matching, accurate multi-depth nested-border counting, strict comment-only `desu-allow`, and `--design-md <path>`.
- **Hardened Browser Render Gate (`audit-render.mjs`):** Adds `--color-scheme light|dark|both`, `--no-cta-check`, `--design-md <path>`, gradient-contrast warnings, parent `opacity` compositing, expanded contrast sampling past node #120, and strict CLI exit-`2` validation.
- **Cross-Session Exception Parser (`design-memory.mjs`):** Parses `## Ratified Exceptions` from `DESIGN.md` for both CLI gates — suppresses matching **`P1`/`P2` only**, **never `P0`**.
- **Voice-Register Craft (`desu-copy`):** Adds 3 Axis A voice registers (`App / Utility`, `Community / Hybrid`, `Brand / Storefront / Editorial`) and EN/RU Before/After microcopy examples.
- **Torture Regression Fixtures:** Adds `torture-tsx-tailwind.tsx` and `torture-ugc-multirow-dark.html` with deterministic unit and live browser tests.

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
| [`desu-ui`](.agents/skills/desu-ui/SKILL.md) | Skill router, 3-value Axis A, `DESIGN.md` memory, 8 steering commands, Taste Firewall, Expression Cap, GPU motion, verification hierarchy | [`brand-and-editorial.md`](.agents/skills/desu-ui/references/brand-and-editorial.md), [`archetypes-and-motion.md`](.agents/skills/desu-ui/references/archetypes-and-motion.md), [`audit-rubric.md`](.agents/skills/desu-ui/references/audit-rubric.md), [`design-memory-template.md`](.agents/skills/desu-ui/references/design-memory-template.md), [`lint-ui.mjs`](.agents/skills/desu-ui/scripts/lint-ui.mjs), [`audit-render.mjs`](.agents/skills/desu-ui/scripts/audit-render.mjs), [`direction-seed.mjs`](.agents/skills/desu-ui/scripts/direction-seed.mjs), [`check-seed.mjs`](.agents/skills/desu-ui/scripts/check-seed.mjs), [`decision-judge.mjs`](.agents/skills/desu-ui/scripts/decision-judge.mjs) |
| [`desu-color`](.agents/skills/desu-color/SKILL.md) | `oklch()` scales, 3 color modes, split accent tokens, multi-category tag chroma/hue cap, Light/Dark elevation, OLED/cutout exceptions | [`oklch-tokens-template.css`](.agents/skills/desu-color/references/oklch-tokens-template.css), [`contrast.mjs`](.agents/skills/desu-color/scripts/contrast.mjs), [`contrast.test.mjs`](.agents/skills/desu-color/scripts/contrast.test.mjs) |
| [`desu-layout`](.agents/skills/desu-layout/SKILL.md) | Spacing scale, concentric radii, max border nesting depth `1`, no mixed radii, zero dead grid voids, above-the-fold budget, mobile-native baseline, hit targets | — |
| [`desu-typography`](.agents/skills/desu-typography/SKILL.md) | Display pairing, Cyrillic glyph verification, dark-mode halation, unitless `line-height`, `52ch–62ch` measure, `tabular-nums` | — |
| [`desu-components`](.agents/skills/desu-components/SKILL.md) | Primary CTA above fold, Gestalt static-vs-interactive distinction, High-Stress Flow Clarity, forms, tables, `<dialog>`/`popover`, touch & ARIA | [`aria-and-forms-matrix.md`](.agents/skills/desu-components/references/aria-and-forms-matrix.md) |
| [`desu-copy`](.agents/skills/desu-copy/SKILL.md) | Fact-Lock, 3 Axis A voice registers, EN+RU UI microcopy & Before/After examples, Russian канцелярит ban table, `Intl.PluralRules`, `+25–40%` expansion budget, `«ёлочки»`/`„лапки“`/NBSP/`—` | — |

## Design Direction Seed

Preview a repeatable batch of directions, then lock the candidate you choose:

```bash
npm run seed:ui -- --product-type community-hybrid --candidates 3 --seed community-feed-v1
npm run seed:ui -- --product-type community-hybrid --candidates 3 --seed community-feed-v1 \
  --select 2 --write-lock ./direction-lock.json
npm run check:seed -- ./src ./index.html --lock ./direction-lock.json --strict
```

Refresh the local font catalog with `npm run seed:fonts`. The seeder uses the cached catalog for repeatable candidate selection.

## Deterministic CLI Pipeline

Run deterministic math and DOM checks first — never use an LLM where exact math exists:

```bash
# 1. WCAG 2.2 + APCA contrast (supports #hex, rgb, hsl, oklab, oklch, color(srgb ...), color-mix)
node .agents/skills/desu-color/scripts/contrast.mjs \
  "oklch(0.20 0.038 300)" "oklch(0.988 0.004 298 / 0.82)" "oklch(0.88 0.055 298)"

# 2. Zero-dep static UI linter (HTML/CSS/JSX/TSX/Vue/Svelte; --design-md suppresses P1/P2 only, never P0)
npm run lint:ui -- .agents/skills/desu-ui/scripts/fixtures/good-community-feed.html --strict --design-md ./DESIGN.md

# 3. Headless browser render gate (Playwright if installed, else local Chromium via raw CDP pipe)
#    Flags: --color-scheme light|dark|both, --no-cta-check, --design-md <path>, --out <dir>
npm run audit:render -- .agents/skills/desu-ui/scripts/fixtures/good-community-feed.html \
  --strict --color-scheme both --out ./audit-out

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
  --mode visual-audit --desktop ./audit-out/desktop-1440-dark.jpg --mobile ./audit-out/mobile-390-dark.jpg
```

Copy `.env.example` to `.env` if passing `--env-file .env`. Strict single-key BYOK only (no multi-key rotation). `ultra_high` image resolution is intentionally omitted by default to protect the 50,000 TPM Free Tier budget.

> **Privacy & Limits Notice:** On Google's Gemini API Free Tier (`200 RPM`, `50,000 TPM`, `10,000 RPD`, `262,144` input tokens, max `1,000` questions/request), traffic is used to improve Google products (not Zero Data Retention) and context caching is unsupported. Do not send confidential client screens, PII, or secrets on a Free Tier key. Probability thresholds in `decision-rubrics.mjs` are heuristic defaults requiring calibration on labeled screens.

## Influences & Credits

Distilled into concrete, verifiable web constraints inspired by foundational design literature (Josef Müller-Brockmann, Johannes Itten, Josef Albers, Ellen Lupton, Robert Bringhurst, Edward Tufte, Don Norman, Steve Krug, Adam Wathan & Steve Schoger) and open-source MIT/Apache-2.0 agent-engineering patterns studied in `v1.1.0`:
- Steering command discipline (`pbakaus/impeccable`, Apache-2.0) and web-correctness checks (`vercel-labs/agent-skills`, MIT).
- Raw CDP headless capture mechanics (`Leonxlnx/taste-skill`, MIT) and mobile-native / motion edge cases (`emilkowalski/skills`, MIT).
- Cross-session design memory (`Dammyjay93/interface-design`, MIT), modular copy/viewport patterns (`jakubkrehel/skills`, MIT), and browser-executed objective gates (`plugin87/ux-ui-agent-skills`, MIT).
- Compact anti-slop & Fact-Lock copy principles (`hardikpandya/stop-slop`, `codemistake/human-writing`, `comol/Humanizer_RU`).

## License

MIT License — Copyright (c) 2026 ADHD Production. See [LICENSE](LICENSE) for details.
