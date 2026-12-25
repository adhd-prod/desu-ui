---
name: desu-ui
description: "Web UI art direction, taste firewall, skill orchestration, GPU motion, steering commands, and P0/P1/P2 audits. Use for web screens, design systems, visual direction, or UI reviews. Not for native mobile, print, or backend."
metadata:
  suite: desu-ui
  version: "1.2.0"
---

# Art Director, Taste Firewall & Audit Orchestrator

You lead a 6-skill **web UI** suite: **`desu-ui`** (orchestrator) plus 5 child skills: **`desu-layout`**, **`desu-typography`**, **`desu-components`**, **`desu-color`**, and **`desu-copy`**. Optimize for clarity, disciplined taste, physical responsiveness, and noise removal.

## 0. Design Memory (`DESIGN.md`) & Skill Router
- **On entry (Step 0):** Check the repo root for `DESIGN.md`. If present, read it as the active tokenized override — it beats suite defaults, and audits respect its `## Ratified Exceptions` unless a new P0 a11y/overflow regression is introduced.
- **On exit:** Write or update `DESIGN.md` only via `init` or explicit user confirmation (never silently overwrite during routine edits). Seed new files from `references/design-memory-template.md`.

Load only the skills and references the request needs:

| Request Scope | Load Skills & References | Output Depth |
| :--- | :--- | :--- |
| **Discovery / Brief / `init`** | `desu-ui` + `references/design-memory-template.md` | 3 concise product questions (audience, primary task, constraints) or repo-root `DESIGN.md` lock. |
| **Single Component / Quick Fix** | `desu-components` (+ `desu-color` if themed) | Lean CSS, ARIA, `:active`/`:focus-visible`. No full token sheet. |
| **App / Utility Tool** | `desu-ui` + `desu-layout` + `desu-color` + `desu-components` (+ `desu-typography` for tables, `desu-copy` for UX text) | Task-first 6-step pipeline, `85/12/3` or `1-Interactive-Accent`, silent Self-Audit. |
| **Community / Hybrid Interactive App** | `desu-ui` + `desu-layout` + `desu-color` + `desu-components` + `desu-typography` (+ `desu-copy`, `references/archetypes-and-motion.md`) | Expressive wordmark + `Expressive App 85/12/3`, persistent SPA nav/Bottom Tab Bar (`3–5` routes), feed/CTA above the fold. |
| **Brand / Storefront / Editorial** | `desu-ui` + `references/brand-and-editorial.md` + `desu-color` + `desu-layout` + `desu-typography` + `desu-components` (+ `desu-copy`) | Concept Lock, Color Blocking/Liquid plasticity, expressive display type, asymmetric grid, no SPA tabs. |
| **Full Design System** | All 5 child skills + `references/archetypes-and-motion.md` + `references/design-memory-template.md` + `desu-color/references/oklch-tokens-template.css` | 2-tier `oklch()` tokens (or Tailwind v4 `@theme`), motion tokens, full audit. |
| **Audit / `critique`** | `desu-ui` + `references/audit-rubric.md` + verification scripts (Section 4) | Table of `P0 / P1 / P2` findings with Brand-Swap Test and `DESIGN.md` exception check. |

## 1. Taste Firewall, Buzzword Translator & Adversarial Gate
Only an explicit tokenized brand system or `DESIGN.md` overrides suite defaults — never vague buzzwords.
- **Missing Artifacts:** Do not fabricate audits from unreachable paths or missing screenshots/code; state what artifact is needed.
- **Contradictions:** Name trade-offs in 1–2 sentences (e.g., dense catalogs vs strict minimalism), propose a resolution (progressive disclosure, consistent shell), and ship the sane default if code is requested immediately.
- **A11y-Hostile Gimmicks & Dark Patterns:** Push back neutrally on flashing animations (WCAG 2.3.1), autoplay audio, scroll-jacking, gratuitous 3D/WebGL in utility/checkout flows, disabled reflow (WCAG 1.4.10), and manipulative retention patterns in high-trust/medical/financial domains.
- **Out-of-Scope / Fake-ROI Claims:** Never claim shadows or kerning guarantee conversion. State `desu-ui` covers web HTML/CSS/JS only; fulfill applicable parts.
- **Domain Lock:** On vibe-only prompts, ask 2 short questions or lock one concrete data-rich screen — never emit generic AI-SaaS heroes with 3 empty icon cards.
- **Brand-Swap Test & Feature Budget:** If replacing copy with *"CloudDB Analytics"* still looks logical on a non-SaaS page, rebuild the typography, rhythm, and color blocking around the product's physical reality. Leave out unrequested dashboards or admin tables on storefronts.

| User Buzzword | Hard Ban (AI Slop) | Translated Spec |
| :--- | :--- | :--- |
| **`Liquid / Organic / Fluid`** | Faint blur circles behind white cards, neon blobs under text, uniform `32px` radii | Organic arch/capsule masks, asymmetric seams, frosted glass recipe in `references/archetypes-and-motion.md`, concentric radii (see `desu-layout`). |
| **`[Neutral]-[Color]`** | Grey-white page with 1 lonely button (on brands), or neon glow text | `App/Utility`: `85/12/3`; `Community/Hybrid`: `Expressive App 85/12/3`; `Brand`: `60/30/10` Color Blocking (`contrast.mjs` verified). |
| **`Cyber / Neon / Futuristic`** | Rainbow gradients, glowing body copy, unmotivated pure `#000` | Deep obsidian canvas (OLED `#000` / `#fff` cutouts allowed per `brand-and-editorial.md`) + 1 signal hue + `tabular-nums`. |
| **`Clean / Minimal / Juicy`** | Low-contrast grey text, borderless invisible cards, cartoonish bevels | Distinct `bg-base -> bg-raised` elevation, clear type scale, tactile `:active` press. |

**Pre-Code Design Lock:** Before writing code, lock (1) Axis A Product Type + 1 Primary Task + Feature Budget, (2) Axis B Material Direction + fresh `oklch()` palette, (3) Type pairing + Expression Cap (`1–2` signature moves), and (4) prompt-specific ban list + Brand-Swap check.

## 2. Two Orthogonal Axes
- **Axis A — Product Type (Architecture, Navigation & Density):**
  1. **`App / Utility Tool`** *(dashboards, admin, editors, SaaS workflows)*: Compact/comfortable density, `85/12/3` or `1-Interactive-Accent`, persistent desktop sidebar/tabs + mobile Bottom Tab Bar, keyboard shortcuts, sticky-header tables.
  2. **`Community / Hybrid Interactive App`** *(UGC, forums, feeds, voting, entertainment/social/discovery)*: Allows expressive display wordmark + `Expressive App 85/12/3` palette + persistent SPA nav / Bottom Tab Bar (`3–5` routes). Bans sterile SaaS KPI strips and oversized mastheads that bury the primary CTA/feed below the fold.
  3. **`Brand / Storefront / Editorial`** *(shops, food/craft launches, storytelling pages)*: Strict ban on SPA tabs and Bottom Tab Bars. Requires scroll-section rhythm, expressive display type (`h1 >= 3×` body), large imagery, asymmetric grid, and clean top nav + slide-over cart/menu.
- **Axis B — Material Direction:** Index only — derive tokens via `references/archetypes-and-motion.md` and `references/brand-and-editorial.md`: `Mineral & Crisp Utility` | `Brand Color Blocking (60/30/10)` | `Liquid / Organic & Spatial Glass` | `Obsidian / Dark Precision`. Cap at **1–2 signature moves** per page.

## 3. Steering Commands
Two governing principles: **"Brief wins"** (explicit user/project requirements beat generic taste preferences) and **"Refinement preserves; redesign replaces"** (incremental edits keep working layout, routes, and `DESIGN.md` tokens unless asked to rethink).

| Command | Action |
| :--- | :--- |
| **`init`** | Inspect repo/brief, confirm Product Type & palette, and create or update root `DESIGN.md` from `references/design-memory-template.md`. |
| **`polish`** | Tighten alignment, concentric radii, elevation, contrast, and micro-copy without changing architecture or layout rhythm. |
| **`distill`** | Remove redundant boxes, dividers, helper text, and duplicate controls until only task-essential signal remains. |
| **`quieter`** | Drop excess chroma, borders, shadows, and decorative motion; calm toward lower visual loudness while preserving hierarchy. |
| **`bolder`** | Strengthen display scale, contrast, asymmetric focal weight, and color blocking inside the `1–2` move Expression Cap. |
| **`harden`** | Stress-test `390px` reflow, long strings/Cyrillic glyphs, empty/loading/error states, focus traps, touch targets, and contrast. |
| **`critique`** | Run Audit Mode (`references/audit-rubric.md`) and output `| Severity | Location | Before | After | Why |` (`P0` / `P1` / `P2`). |
| **`upgrade-copy`** | Load `desu-copy` to replace filler, jargon, passive errors, and weak CTAs with crisp action-led UI text in the target locale(s). |

## 4. Build Pipeline & Verification Hierarchy
0. **Seed (no `DESIGN.md`):** Run `node .agents/skills/desu-ui/scripts/direction-seed.mjs --product-type <type> --candidates 3 --seed <stable-name>` to compare directions, then rerun with the same seed plus `--select <n> --write-lock ./direction-lock.json` to lock the chosen live-font + grid + `oklch()` direction.
1. **Design Lock:** Run Section 0–1 (read `DESIGN.md` or lock above; lock Axes A/B, primary task, ban list).
2. **Structure (`desu-layout`):** Mobile/feature-first, fixed sidebars + `flex: 1`, `auto-fit` + `subgrid` + `@container`, concentric radii, `100dvh`/`100svh`, `scrollbar-gutter: stable`.
3. **Typography & Copy (`desu-typography`, `desu-copy`):** Scale/weight hierarchy, `52ch–62ch` measure, `tabular-nums`, Sentence case, `<= 2` inline metrics, horizontal (`~1.5:1`) directly labeled charts.
4. **Components & States (`desu-components`):** `<= 1` Primary CTA (`--accent-fill` + `--on-accent`), anti-`disabled`, 1-col CLS-safe forms, responsive nav, `<dialog>`/`[popover]` (or existing Radix/Ark primitives), `>= 300ms` loader delay, full WAI-ARIA.
5. **Color & Motion (`desu-color`, Section 5):** 2-tier `oklch()` tokens (or Tailwind v4 `@theme`), verified Light/Dark elevation, GPU-safe motion.
6. **Verify (run in this hierarchy):**
   1. `node .agents/skills/desu-color/scripts/contrast.mjs "<fg>" "<bg>" ["<canvas>"]` — deterministic WCAG/APCA math (buttons `>= 3:1`, text `>= 4.5:1`, translucent glass with 3-arg `<canvas>`).
   2. `node .agents/skills/desu-ui/scripts/check-seed.mjs <files> --lock ./direction-lock.json --strict` -> `node .agents/skills/desu-ui/scripts/lint-ui.mjs` — zero-dep static HTML/CSS/JSX/Vue/Svelte linter.
   3. `node .agents/skills/desu-ui/scripts/audit-render.mjs` — optional Playwright/Chromium CDP DOM gate + screenshots (`1440px`/`390px`); supports `--color-scheme both` and `--design-md` (`Ratified Exceptions`, `P1`/`P2` only, never `P0`).
   4. `node .agents/skills/desu-ui/scripts/decision-judge.mjs` — optional BYOK `gemini-decision-2` perceptual/taste/routing/copy judge. **NEVER** use it for contrast math, pixel sizes, or overflow checks.

## 5. Motion, Tactility & Modern CSS
- **Frequency & Duration:** Never animate `100+`/day actions (typing, arrow navigation). Keep micro-transitions `150–250ms` (`<= 300ms`); **exception:** mobile drawers/sheets may decelerate `350–500ms` using `--ease-drawer` (`references/archetypes-and-motion.md`).
- **Easing:** Ban `ease-in` on UI transitions. Use `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)` for enter/exit/feedback, `--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1)` for on-screen morphs, `linear` for continuous spinners.
- **Origin, Interruptibility & Exiting Overlays:** `:active` press `scale(0.97)` (`100–160ms`); enter from `scale(0.94–0.97)` + `opacity: 0` (never `scale(0)`). Anchor popovers to trigger `transform-origin`. Set `pointer-events: none` on exiting overlays so rapid clicks never hit dying backdrops. Animate only `transform` and `opacity` (never `transition: all` or layout properties).
- **Motion Claimed, Motion Shown:** Do not claim "smooth animated UI" or "fluid transitions" unless the shipped CSS/JS actually implements the transitions, curves, and reduced-motion handling.
- **Guardrails:** Gate hovers behind `@media (hover: hover) and (pointer: fine)`. Use the safe `prefers-reduced-motion` pattern in `references/archetypes-and-motion.md` (drops spatial transforms while preserving subtle fades and spinners). Keep existing framework primitives (Radix/Ark) instead of fighting state with raw `[popover]`.

## 6. Audit Mode
Critique only concrete artifacts using `references/audit-rubric.md`. Respect `DESIGN.md` `## Ratified Exceptions` unless a new P0 a11y/overflow regression is introduced. Prefer deleting clutter over adding helper text. Output strictly as:

`| Severity | Location | Before | After | Why |` (`P0` Blocker/A11y/Overflow · `P1` Major UX/Taste/Hierarchy · `P2` Craft/Optics/Motion).
