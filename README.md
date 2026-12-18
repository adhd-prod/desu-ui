# desu-ui

[![Version](https://img.shields.io/badge/version-1.0.0-111827.svg)](.agents/skills/desu-ui/SKILL.md)
[![skills.sh](https://img.shields.io/badge/skills.sh-desu--ui-111827.svg)](https://www.skills.sh/p/jeybFoKVeyJWGp1O)
[![License: MIT](https://img.shields.io/badge/license-MIT-111827.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/node-%3E%3D18-111827.svg)](#contrast-cli--automated-verification)

Agent skills for designing, building, and auditing **web UI (HTML/CSS/JS)** across the full spectrum of digital products — from **SaaS dashboards and pro utilities** to **e-commerce storefronts, entertainment sites, and editorial brands** — combining disciplined art direction, `oklch()` color optics, empirical UX engineering, and machine-verified WCAG 2.2 + APCA contrast math.

## Why

Most UI agent prompts fail in two opposite ways: either they offer vague tips that produce AI-slop neon gradients and broken contrast, or they enforce rigid SaaS-linter rules that turn every consumer storefront or editorial launch into a sterile grey-and-blue admin dashboard.

`desu-ui` solves both with **true progressive disclosure** inside `.agents/skills/`:

- **2 Orthogonal Axes (No Fixed Preset Cages):** Separates **Product Type** (`App / Utility Tool` vs `Brand / Storefront / Editorial`) from **Visual & Material Direction** (`Mineral & Crisp Utility`, `Brand Color Blocking 60/30/10`, `Liquid / Organic & Spatial Glass`, `Obsidian / Dark Precision`).
- **Anti-SaaS-Slop & Expression Cap:** Enforces a **4-point Pre-Code Design Lock**, a mandatory **Brand-Swap Test** (if renaming copy to *"CloudDB Analytics"* still looks logical on a consumer brand, rebuild), an **Expression Cap** (`1–2` signature visual moves per page so technique never upstages content), and **High-Stress Flow Clarity** (dropping visual cleverness inside checkouts, forms, errors, and destructive confirmations).
- **Verified `oklch()` Color Science & Optics:** Split accent tokens (`--accent-fill`, `--on-accent`, `--accent-text`, `--accent-surface`), intrinsic lightness and area reciprocity for `60/30/10` color blocking, tinted neutrals against muddy optical gray, e-commerce `#FFFFFF` exception for isolated white-background product photos, and WCAG 2.2 (AA text + SC 1.4.11 boundaries + SC 2.5.8 target sizing) + APCA W3 (`0.0.98G-4g`) verified via a zero-dependency Node.js CLI.
- **Empirical Layout, Typography & Component Ergonomics:** `px`/`rem` spacing scales, concentric radii (`R_inner = max(4px, R_outer - padding)`), `auto-fit` + `subgrid` + `@container`, dark-mode halation typography rules, native `sr-only` selectable cards, CLS-free 1-column validation with reserved error slots above inputs, persistent actionable toasts, and GPU-safe motion.

**When not to use it:** if your project already has a strict internal design system with its own agent rules, targets native iOS/Android or no-code builders rather than web HTML/CSS, or only needs a throwaway wireframe.

## Install

Install directly with the [Skills CLI](https://www.skills.sh/p/jeybFoKVeyJWGp1O):

```bash
npx skills add adhd-prod/desu-ui
```

Or copy `.agents/skills` into your repository (or your agent's skills directory such as `.claude/skills`):

```bash
mkdir -p /path/to/your-repo/.agents && cp -r .agents/skills /path/to/your-repo/.agents/
```

Works with any agent that reads `*/SKILL.md` (Claude Code, Cursor, Codex, Windsurf, Gemini CLI). Includes an optional Tailwind v4 `@theme inline` bridge in [`archetypes-and-motion.md`](.agents/skills/desu-ui/references/archetypes-and-motion.md).

## Skills & Progressive Disclosure Map

| Skill | What it covers | On-demand References & Scripts |
| :--- | :--- | :--- |
| [`desu-ui`](.agents/skills/desu-ui/SKILL.md) | Skill router, 2-axis architecture, 4-point Pre-Code Design Lock, Taste Firewall, Brand-Swap Test, Expression Cap, GPU motion, P0/P1/P2 audit | [`brand-and-editorial.md`](.agents/skills/desu-ui/references/brand-and-editorial.md), [`archetypes-and-motion.md`](.agents/skills/desu-ui/references/archetypes-and-motion.md), [`audit-rubric.md`](.agents/skills/desu-ui/references/audit-rubric.md) |
| [`desu-color`](.agents/skills/desu-color/SKILL.md) | `oklch()` scales, `Utility` vs `Expressive App (85/12/3)` vs `Brand 60/30/10` modes, split accent tokens, Light/Dark elevation, `#FFFFFF` e-commerce cutout rule, contrast gates | [`oklch-tokens-template.css`](.agents/skills/desu-color/references/oklch-tokens-template.css), [`contrast.mjs`](.agents/skills/desu-color/scripts/contrast.mjs), [`contrast.test.mjs`](.agents/skills/desu-color/scripts/contrast.test.mjs) |
| [`desu-layout`](.agents/skills/desu-layout/SKILL.md) | `px`/`rem` spacing scale, concentric radii, Gestalt grouping, `auto-fit` + `subgrid` + `@container`, image fallbacks, hit targets (`44px` touch / `24px` compact desktop) | — |
| [`desu-typography`](.agents/skills/desu-typography/SKILL.md) | App vs Brand display pairing (`>= 3×` hero scale), dark-mode halation rules, unitless `line-height`, `52ch–62ch` measure, `tabular-nums`, expressive headlines, micro-typography | — |
| [`desu-components`](.agents/skills/desu-components/SKILL.md) | Split-accent button hierarchy, High-Stress Flow Clarity, responsive nav, native `sr-only` selectable cards, CLS-free 1-column forms, sticky tables, `<dialog>`/`popover`, persistent actionable toasts, WAI-ARIA | [`aria-and-forms-matrix.md`](.agents/skills/desu-components/references/aria-and-forms-matrix.md) |

## Contrast CLI & Automated Verification

`desu-color` bundles a zero-dependency Node.js script that evaluates **WCAG 2.2** and **APCA W3 (`0.0.98G-4g`)** for `#hex`, `rgb()`, `hsl()`, `oklab()`, `oklch()` (including `none`), CSS named colors, and single- or multi-line `color-mix()` (both with `transparent` and between two colors). Pass an optional 3rd `<canvas>` argument when checking translucent badges or frosted glass:

```bash
node .agents/skills/desu-color/scripts/contrast.mjs \
  "oklch(0.20 0.038 300)" \
  "oklch(0.988 0.004 298 / 0.82)" \
  "oklch(0.88 0.055 298)"
```

Run the full regression suite (color math, multiline `color-mix()`, named colors, negative parser checks, WCAG 2.2 AA & 1.4.11 button boundaries, APCA, sRGB gamut, 2-axis material palettes, and skill + reference link integrity):

```bash
node --test .agents/skills/desu-color/scripts/contrast.test.mjs .agents/skills/skills.test.mjs
```

## Influences & Bibliography

The rules inside `desu-ui` are distilled into concrete, verifiable web constraints inspired by these foundational works (kept out of agent prompts to avoid token bloat):

- **Art Direction, Grids & Composition:** Andy Clarke (*Art Direction for the Web*), Josef Müller-Brockmann (*Grid Systems in Graphic Design*), Timothy Samara (*Making and Breaking the Grid*), Kimberly Elam (*Typographic Systems*), Ellen Lupton & Jennifer Cole Phillips (*Graphic Design Thinking*, *Graphic Design: The New Basics*, *Design Is Storytelling*), Molly Bang (*Picture This*), Rudolf Arnheim (*Art and Visual Perception*), Donis A. Dondis (*A Primer of Visual Literacy*), Wucius Wong (*Principles of Form and Design*).
- **Color Science & Optics:** Johannes Itten (*The Elements of Color*), Josef Albers (*Interaction of Color*).
- **Typography & Information Design:** Ellen Lupton (*Thinking with Type*), Massimo Vignelli (*The Vignelli Canon*), Robert Bringhurst (*The Elements of Typographic Style*), Sarah Hyndman (*Why Fonts Matter*), Edward Tufte (*The Visual Display of Quantitative Information*).
- **UX, Cognitive Psychology & Craft:** Don Norman (*Emotional Design*), Steve Krug (*Don't Make Me Think, Revisited*), Ken Kocienda (*Creative Selection*), Adam Wathan & Steve Schoger (*Refactoring UI*), Adham Dannaway (*Practical UI*).

## License

MIT License — Copyright (c) 2026 ADHD Production. See [LICENSE](LICENSE) for details.
