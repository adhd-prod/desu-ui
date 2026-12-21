---
name: desu-copy
description: "EN/RU UI microcopy, fact-locking, Russian канцелярит bans, Intl.PluralRules pluralization, expansion budgets, and EN/Cyrillic punctuation. Use for labels, buttons, errors, empty states, or UX copy reviews."
metadata:
  suite: desu-ui
  version: "1.1.1"
---

# UI Microcopy, Localization & Punctuation Ruleset

Apply these defaults unless an explicit brand voice guide or root `DESIGN.md` overrides them. **Input Gate:** If artifacts are missing or the prompt is buzzword-only/hostile, load `desu-ui/SKILL.md` first.

## 1. Fact-Lock (Non-Negotiable)
When rewriting, tightening, or translating UI copy, **preserve verbatim**:
- Numbers, quantities, currencies, percentages, dates, and times
- Proper names, product titles, IDs, SKUs, and URLs/links
- Legal/logical negations (`not`, `only`, `except`, `не`, `только`, `кроме`)

Never invent deadlines, guarantees, discounts, SLA claims, or conversion promises.

## 2. Voice Registers (Axis A)
Match the product's register instead of flattening into sterile minimalism:
- **`App / Utility`:** Crisp, calm, zero hype. Concrete verbs, scannable labels, direct error recovery.
- **`Community / Hybrid`:** Alive, human, conversational. Keep authentic tone/slang — never sand into dead corporate prose, cringe, or hostility.
- **`Brand / Storefront / Editorial`:** Persuasive, sensory, grounded marketing **is welcome**. Anchor in specifics (materials, origin, craft, numbers, trade-offs); ban hollow hype (`elevate`, `seamless`, `unlock`, `уникальный`, `инновационный`, `лучший на рынке`).

## 3. Copywriting Mechanics
- **Concrete > Abstract:** Numbers, durations, ingredients, or outcomes beat empty adjectives.
- **Benefit ≠ Hype:** Say what changes for the user; keep Fact-Lock verbatim.
- **Front-load verb/noun:** Inverted pyramid; keep single UI strings `< 20` words.
- **Buttons & errors:** Sentence case, `Verb + Noun` (never `OK`/`Yes`/`Click here`), no trailing periods on buttons/tabs/badges/short headings. Errors: `What failed + why + recovery CTA` (ban `Oops`, `Sorry!`, `Упс`, blame).
- **Terminology lock:** One noun per concept across the flow.

## 4. Natural Russian & Канцелярит Bans
Kill EN→RU calques, bureaucratic filler, and case/plural bugs. Keep `данные` and clear tech terms (`деплой`, `токены`, `фильтр`, `URL`); ban bureaucratic `данный функционал` and forced purism.

| Avoid | Use |
| :--- | :--- |
| `Осуществить сохранение изменений` | `Сохранить изменения` |
| `Данный функционал предназначен для` | `Позволяет` / `Здесь можно` |
| `Производится загрузка данных…` | `Загружаем данные…` |
| `В целях обеспечения безопасности` | `Для безопасности` |
| `Пожалуйста, обратите внимание, что` | `Важно:` (or cut) |
| `К сожалению, возникла непредвиденная ошибка` | `Не удалось загрузить — проверьте сеть. Повторить` |

## 5. Before / After (EN + RU)
| Context | Before | After |
| :--- | :--- | :--- |
| **Utility error** | `Oops! Something went wrong.` / `Упс! К сожалению, возникла ошибка.` | `Save failed — offline. Retry when reconnected.` / `Не удалось сохранить — нет сети. Повторить` |
| **Community CTA** | `Execute submission` / `Осуществить публикацию записи` | `Post your pick` · `12 votes` / `Выложить находку` · `12 голосов` |
| **Brand storefront** | `Elevate your morning coffee.` / `Уникальный инновационный кофе.` | `Washed Ethiopia, 12 kg batches. Bright citrus.` / `Мытая Эфиопия, партии по 12&nbsp;кг. Цитрус без горечи.` |

## 6. Pluralization & Expansion
- **`Intl.PluralRules(locale)`** only (never `n === 1 ? '' : 's'`): RU `1 голос` / `2 голоса` / `5 голосов`; EN `1 vote` / `2 votes`.
- **Width budget:** Reserve **`+25–40%`** width on buttons, tabs, badges, and headers for RU/DE/FR.

## 7. Punctuation (EN / RU)
- **Quotes:** RU `«ёлочки»` / `„лапки“`; EN `“ ”` / `‘ ’` & `’70s`; straight `"`/`'` only in code/CLI/JSON.
- **`&nbsp;`:** Bind 1–2 char RU prepositions/conjunctions (`в`, `и`, `к`, `с`, `у`, `о`, `на`, `по`, `за`, `из`, `от`, `до`, `не`, `ни`), units (`15&nbsp;мин`, `1&nbsp;200&nbsp;₽`), and before `—`.
- **Glyphs:** Avoid gratuitous `—` in short EN UI; in RU `—` is standard (`<= 1`/paragraph, never a bullet). En-dash `–` for ranges (`10–20%`), single `…`, `×` (`2×`), inline `1st`/`2nd`.
