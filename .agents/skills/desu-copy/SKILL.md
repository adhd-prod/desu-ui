---
name: desu-copy
description: "EN/RU UI microcopy, fact-locking, Russian канцелярит bans, Intl.PluralRules pluralization, expansion budgets, and EN/Cyrillic punctuation. Use for labels, buttons, errors, empty states, or UX copy reviews."
metadata:
  suite: desu-ui
  version: "1.1.0"
---

# UI Microcopy, Localization & Punctuation Ruleset

Apply these defaults unless an explicit brand voice guide or root `DESIGN.md` overrides them. **Input Gate:** If artifacts are missing or the prompt is buzzword-only/hostile, load `desu-ui/SKILL.md` first.

## 1. Fact-Lock (Non-Negotiable)
When rewriting, tightening, or translating UI copy, **preserve verbatim**:
- Numbers, quantities, currencies, percentages, dates, and times
- Proper names, product titles, IDs, SKUs, and URLs/links
- Legal/logical negations (`not`, `only`, `except`, `не`, `только`, `кроме`)

Never invent deadlines, guarantees, discounts, SLA claims, or conversion promises.

## 2. EN & RU UI Microcopy Discipline
- **Sentence case** by default for headings, buttons, tabs, and menu items (Title Case only when brand/platform mandates).
- **Active voice, front-loaded:** Put the outcome or key noun first; keep single UI strings `< 20` words.
- **Buttons:** `Verb + Noun` (`Save draft`, `Delete invoice`, `Сохранить черновик`, `Удалить счёт`). Never `OK`, `Yes`, `Click here`, or `Learn more` out of context.
- **No trailing periods** on single-clause buttons, tabs, nav links, badges, or standalone short headings.
- **Error formula:** `What failed + why + recovery CTA` (`Card declined — insufficient funds. Try another card.`). Ban `Oops`, `Sorry!`, `Please`, `Упс`, and user blame.
- **Terminology lock:** Pick one noun per concept across the whole flow (don't mix `workspace` / `organization` / `team`).

## 3. Russian Канцелярит Ban Table
Remove bureaucratic filler. Keep natural Russian tech anglicisms (`деплой`, `токены`, `фильтр`, `чекпоинт`, `URL`) when forced translations hurt clarity.

| Канцелярит (Avoid) | Clean UI Copy (Use) |
| :--- | :--- |
| `Осуществить сохранение изменений` | `Сохранить изменения` |
| `Данный функционал предназначен для` | `Позволяет` / `Здесь можно` |
| `Производится загрузка данных...` | `Загружаем данные…` |
| `В целях обеспечения безопасности` | `Для безопасности` |
| `Пожалуйста, обратите внимание на то, что` | `Важно:` (or cut prefix) |
| `К сожалению, возникла непредвиденная ошибка` | `Не удалось загрузить — проверьте сеть. Повторить` |

## 4. Pluralization & Width Expansion
- **Dynamic counts:** Always use `Intl.PluralRules(locale)` — never naive `n === 1 ? '' : 's'` or `(s)` hacks:
  - RU: `1 голос` / `2 голоса` / `5 голосов` (`one` / `few` / `many` / `other`).
  - EN: `1 vote` / `2 votes` (`one` / `other`).
- **Expansion budget:** Reserve **`+25–40%` horizontal width** on buttons, tabs, badges, and column headers for RU, DE, and FR translations (never truncate single-word primary actions).

## 5. Cyrillic & English Punctuation
- **Quotes:**
  - RU: `«ёлочки»` outer, `„лапки“` inner (`«Режим „Тише“»`).
  - EN: curly `“ ”` outer, `‘ ’` inner, real apostrophes (`’70s`, `don’t`).
  - Straight quotes (`"` `'`) **only** inside code/CLI/JSON.
- **Non-breaking space (`&nbsp;`):** Bind 1–2 char RU prepositions/conjunctions (`в`, `и`, `к`, `с`, `у`, `о`, `на`, `по`, `за`, `из`, `от`, `до`, `не`, `ни`), units/currency (`15&nbsp;мин`, `1&nbsp;200&nbsp;₽`), and the space before an em-dash.
- **Dashes & Symbols:**
  - **EN vs RU em-dash (`—`):** Avoid gratuitous `—` in short EN UI strings (prefer period, colon, or two short clauses). In RU, `—` is standard punctuation (never ASCII `-` or `--`), capped at `<= 1` per paragraph, and never used as a list bullet marker.
  - **En-dash (`–`):** numeric ranges (`1880–1912`, `10–20%`) with no spaces around tight numbers.
  - **Ellipsis (`…`):** single glyph (never `...`).
  - **Multiplication (`×`):** real glyph (`1920 × 1080`, `2×`).
  - **Inline ordinals:** `1st`, `2nd` (not `<sup>`).
