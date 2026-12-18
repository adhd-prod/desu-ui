# Material Directions, Motion Craft & Tailwind Mapping Reference

Do **not** copy-paste fixed hex/`oklch` hues across projects. Derive `--hue-brand` and surface lightness fresh for each brand, then verify every foreground/background pair with `desu-color/scripts/contrast.mjs`.

## Parametric Material Recipes (Axis B)
1. **Brand Color Blocking (`60 / 30 / 10` — Storefronts & Consumer Brands)**
   - Alternate airy light mineral bands (`L 0.96–0.985`, subtle brand tint `C <= 0.012`) with bold deep brand-hue sections (`L 0.24–0.36`, `C 0.12–0.18`) carrying crisp light ink (`L 0.97–0.99`, verified `>= 4.5:1` and `|Lc| >= 75`).
   - Reserve bright high-chroma accents or glossy pills (`10%`) for primary CTAs, active cart badges, and focal tags.
   - Let photography breathe: full-bleed or oversized asymmetric frames (`50–65%` viewport width) with natural lighting and zero clutter overlaid on faces or food focal points.

2. **Liquid / Organic & Spatial Glass (Tactile Fluidity Without Neon Slop)**
   - **Sculptural Form:** Use organic arch or capsule photo masks, asymmetric contrasting color-blocked sections, and fluid multi-stop tonal meshes inside dedicated hero/banner backdrops (keeping text inside high-contrast zones or `>= 78%` opaque frosted glass).
   - **Frosted Glass Formula (Light or Dark):**
     - Light glass: `L 0.985–0.992`, `alpha >= 0.78`, `backdrop-filter: blur(20px) saturate(140%)`, `1px` outer border at `10–14%` ink alpha, top specular bevel `inset 0 1px 0` at `90%+` light tint, shadow strictly from low-alpha ink (`<= 0.10`), concentric inner radii (`If R_outer === 0 -> R_inner = 0; else max(4px, R_outer - padding)`).
     - Dark glass: `L 0.20–0.24`, `alpha >= 0.80`, hue-matched top specular lip (`L 0.88`, `alpha 0.16`).
   - *Mandatory:* verify glass body copy with 3-arg `desu-color/scripts/contrast.mjs "<fg>" "<glass-bg>" "<canvas>"` (`>= 4.5:1` WCAG AA, `|Lc| >= 60` APCA).

3. **Mineral & Crisp Utility (`App / Utility`)**
   - Light base (`L 0.960–0.968`) -> raised cards (`L 0.984–0.990`) -> overlays (`L 0.996`) -> sunken wells (`L 0.935–0.942`), hairline `--stroke-weak`, 1 deep accessible `--accent-fill` strictly on interactive controls.

4. **Obsidian / Dark Precision (`App / Utility`)**
   - Deep slate/obsidian canvas (`L 0.12–0.17`), `Sunken < Base < Raised < Overlay` lightness steps, `1px` hairlines (`0.10–0.12` alpha), `tabular-nums` telemetry, split `--accent-fill` / `--accent-text` verified across all dark surfaces.

## Starter Motion Tokens (CSS — Safe Reduced Motion)
```css
:root {
  --ease-out: cubic-bezier(0.23, 1, 0.32, 1);
  --ease-in-out: cubic-bezier(0.77, 0, 0.175, 1);
  --dur-micro: 140ms;
  --dur-panel: 220ms;
}

.pressable {
  transition: transform var(--dur-micro) var(--ease-out);
}
.pressable:active {
  transform: scale(0.97);
}

@media (hover: hover) and (pointer: fine) {
  .hover-lift {
    transition: transform var(--dur-micro) var(--ease-out), opacity var(--dur-micro) var(--ease-out);
  }
}

/* Strip spatial movement & smooth scroll without breaking hover color transitions or spinners */
@media (prefers-reduced-motion: reduce) {
  html {
    scroll-behavior: auto;
  }
  .pressable,
  .hover-lift,
  [data-motion="spatial"] {
    transition: none;
    transform: none;
  }
  .pressable:active {
    transform: none;
  }
  *:not([data-motion="spinner"]) {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
  }
}
```

## Tailwind v4 `@theme` Mapping (Optional Bridge)
When working inside a Tailwind v4 repo, bind `desu-color` semantic variables directly into `@theme inline` so utility classes (`bg-raised`, `text-weak`, `bg-accent-fill`) resolve dynamically across Light/Dark themes:
```css
@theme inline {
  --color-sunken: var(--bg-sunken);
  --color-base: var(--bg-base);
  --color-raised: var(--bg-raised);
  --color-overlay: var(--bg-overlay);
  --color-ink-strong: var(--text-strong);
  --color-ink-weak: var(--text-weak);
  --color-stroke-strong: var(--stroke-strong);
  --color-stroke-weak: var(--stroke-weak);
  --color-fill-subtle: var(--fill-subtle);
  --color-state-hover: var(--state-hover);
  --color-state-press: var(--state-press);
  --color-accent-fill: var(--accent-fill);
  --color-on-accent: var(--on-accent);
  --color-accent-text: var(--accent-text);
  --color-accent-surface: var(--accent-surface);
  --color-status-error-text: var(--status-error-text);
  --color-status-error-fill: var(--status-error-fill);
  --color-status-warning-text: var(--status-warning-text);
  --color-status-warning-fill: var(--status-warning-fill);
  --color-status-success-text: var(--status-success-text);
  --color-status-success-fill: var(--status-success-fill);
}
```
