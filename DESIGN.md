# DESIGN.md: Anatomy Plate

The design direction for the default look of the AI Medicine Collective site (chosen by the owner on 2026-12-20 from three proposals). It replaces the clinical sci-fi look's mint, teal and cyan on near-black. The terminal theme (`html.terminal`, `style.css`) is not part of this direction and does not change.

**The idea:** an anatomical atlas page made into a modern interface. Pages open like numbered plates, charts are numbered figures with captions, and things are named with numbered labels on thin pointer lines. The colours are the body's own code: arterial red and venous blue on a warm dark ground. The 3D heart stays and becomes the centre of the design.

**References:** printed anatomy atlases (Netter, Gray's Anatomy: numbered callouts, leader lines, plate numbers, restrained captions) and the figure pages of Nature and NEJM (figure numbers, caption style, ruled tables).

Every value below is a token. Components use the token, never the value. The tokens live in one theme file (see "Where the tokens live").

---

## Colour

### The five core colours

| Token | Hex | Name | Job |
|---|---|---|---|
| `--ap-ink` | `#0F0D0C` | Ink | The page ground. A warm near-black, never pure black |
| `--ap-plate` | `#1B1816` | Plate | Panels, figures, inputs: anything that sits on the page |
| `--ap-parchment` | `#EDE6D6` | Parchment | Headings and reading text |
| `--ap-arterial` | `#E0413A` | Arterial red | The heart, primary actions (one per screen), the active state, leader-line dots. Fills and lines only: as small text it is below 4.5:1 on Plate |
| `--ap-venous` | `#4A78D0` | Venous blue | Lines and fills for links and secondary actions, figure rules, the second data series |

### Derived colours

Each is mixed from the five above, for one job.

| Token | Hex | Job | Contrast on Ink / Plate |
|---|---|---|---|
| `--ap-arterial-text` | `#EE5A4F` | Red as text (labels, numbers, "needs you") | 5.7 / 5.2 |
| `--ap-venous-text` | `#7A9DE6` | Links as text | 7.2 / 6.6 |
| `--ap-muted` | `#A39C8F` | Secondary text: captions, dates, sources | 7.1 / 6.5 |
| `--ap-faint` | `#8F887B` | Small print and figure numbers | 5.5 / 5.0 |
| `--ap-plate-2` | `#252120` | A raised surface: an input on a panel, a hovered row | |
| `--ap-rule` | `rgb(237 230 214 / 0.12)` | Hairlines: rules, borders, table lines | |
| `--ap-rule-strong` | `rgb(237 230 214 / 0.24)` | Focused or hovered borders, leader lines | |
| `--ap-success` | `#6FBF8E` | Done, approved, published | 8.1 on Ink |
| `--ap-warning` | `#E3A94B` | Pending, waiting | 8.6 on Ink |
| `--ap-error` | `#EE5A4F` | Errors (the same as `--ap-arterial-text`) | 5.7 on Ink |

Text on an Arterial fill is Ink (4.6:1), never Parchment (3.4:1).

### Rules for red and blue

- **Red means the heart, or the one thing to do.** At most one red filled button per screen. Red text is for numbers and labels that need attention, never for paragraphs.
- **Blue means "goes somewhere".** Links, secondary buttons (outlined), figure rules. Blue never means danger, and red never means a link.
- **Verdict colours on the AI vs Physician figures:** in AI's favour = venous, against AI = arterial, no difference = parchment, mixed = a ring in muted. This replaces green, cyan and yellow.
- No other hues. No gradients except one: the ground's faint radial vignette behind the hero heart. No coloured glows; focus rings stay.

---

## Type

### Faces

All three are under the SIL Open Font License, self-hosted in `fonts/` (never loaded from an outside service).

| Token | Face | Use |
|---|---|---|
| `--ap-font-display` | Newsreader (variable, opsz 6–72, weights 400–600, with italic) | Page titles, section headings, the hero, pull quotes. Set in sentence case, never capitals |
| `--ap-font-text` | Instrument Sans (variable, 400–600) | Reading text, buttons, forms, navigation |
| `--ap-font-mono` | Spline Sans Mono (400, 500) | Plate and figure numbers, callout numbers, data readouts, dates in lists. Capitals with tracking `0.08em`, only at label size |

Fallbacks: `Georgia, serif` / `system-ui, sans-serif` / `ui-monospace, monospace`.

### Scale

Eight sizes. Nothing a person reads is below 12px.

| Token | Size | Line height | Use |
|---|---|---|---|
| `--ap-text-2xs` | `0.75rem` (12px) | 1.4 | Mono labels, plate numbers, tags |
| `--ap-text-xs` | `0.875rem` (14px) | 1.5 | Captions, dates, sources, buttons |
| `--ap-text-sm` | `1rem` (16px) | 1.6 | Reading text (the minimum for paragraphs) |
| `--ap-text-md` | `1.125rem` (18px) | 1.55 | Lead paragraphs, card titles |
| `--ap-text-lg` | `1.375rem` (22px) | 1.35 | Sub-headings (h3) |
| `--ap-text-xl` | `1.875rem` (30px) | 1.2 | Section headings (h2) |
| `--ap-text-2xl` | `clamp(2.25rem, 4vw, 3rem)` | 1.1 | Page titles (h1) |
| `--ap-text-hero` | `clamp(2.75rem, 7vw, 5rem)` | 1.0 | The home hero only |

Weights: 400 for reading, 500 for display headings and buttons, 600 at most. Display headings use letter-spacing `-0.01em`; reading text `0`; mono labels `0.08em`. Long prose is capped at `68ch`.

---

## Space

One scale, base 4px. Every padding, margin and gap uses one of these.

| Token | Value |
|---|---|
| `--ap-space-1` | `4px` |
| `--ap-space-2` | `8px` |
| `--ap-space-3` | `12px` |
| `--ap-space-4` | `16px` |
| `--ap-space-5` | `24px` |
| `--ap-space-6` | `32px` |
| `--ap-space-7` | `48px` |
| `--ap-space-8` | `64px` |
| `--ap-space-9` | `96px` |

Rhythm: 12px from a heading to its content, 24px between items in a group, 64px between sections on desktop (48px on phones). Page side margins 24px on phones, 48px on desktop.

---

## Shape

### Corners

Plates are cut paper, so corners are nearly square.

| Token | Value | Use |
|---|---|---|
| `--ap-radius-0` | `0` | Rules, figures, tables, full-width bands |
| `--ap-radius-1` | `2px` | Panels, cards, inputs, buttons |
| `--ap-radius-2` | `4px` | Images and screenshots |
| `--ap-radius-pill` | `999px` | Tags only (no pill buttons) |
| `--ap-radius-round` | `50%` | Avatars and callout number dots |

### Borders

| Token | Value |
|---|---|
| `--ap-border` | `1px solid var(--ap-rule)` |
| `--ap-border-strong` | `1px solid var(--ap-rule-strong)` |
| `--ap-border-figure` | `1px solid var(--ap-venous)` (the top rule of a figure) |
| `--ap-leader` | `1px` line in `--ap-rule-strong`, ending in a 5px `--ap-arterial` dot |

### Shadows

Three, and most things use none: depth comes from Plate on Ink and hairlines.

| Token | Value | Use |
|---|---|---|
| `--ap-shadow-0` | `none` | The default |
| `--ap-shadow-1` | `0 1px 0 rgb(237 230 214 / 0.04) inset` | Panels: a faint top edge, like the lip of a page |
| `--ap-shadow-2` | `0 24px 48px rgb(0 0 0 / 0.5)` | Dialogs and drop-down menus only |

Focus: `outline: 2px solid var(--ap-venous-text); outline-offset: 2px`.

---

## Motion

| Token | Value | Use |
|---|---|---|
| `--ap-ease` | `cubic-bezier(0.2, 0, 0, 1)` | Everything |
| `--ap-dur-1` | `120ms` | Hover and press |
| `--ap-dur-2` | `240ms` | Opening folds, menus |
| `--ap-dur-3` | `480ms` | Leader lines drawing in |

Only the heart moves on its own (its beat, its turn, its change into the [+]). Leader lines draw in once when their figure comes into view. No fade-ins on page load, no count-ups, no hover glows, no lifting cards. Everything is still for reduced motion.

---

## Signature elements

1. **Numbered callouts on the heart.** In the hero, numbered labels with thin leader lines name the parts as the heart turns: 1 Aorta, 2 Pulmonary trunk, 3 Superior vena cava, 4 Right atrium, 5 Left ventricle, 6 Right ventricle. A label shows only while its part faces the viewer. Numbers in Spline Sans Mono inside a 20px circle with an Arterial outline; names in Instrument Sans at `--ap-text-xs`.
2. **Plate headers.** Each page opens with a mono line, "Plate 04 · Evidence", then the title in Newsreader and a one-line caption in muted text. Plate numbers come from the page's position in the menu, so they never repeat.
3. **Figures.** Charts, screenshots and data readouts sit in a figure: a Venous top rule, the content, then "Fig. 2" in mono and a caption in muted text. Numbers inside figures come from real data.

## Layout rules

- **Cards are for creations only.** Lists (FAQ, members, blog archive, meetings) are ruled rows: a hairline between items, no boxes.
- **No eyebrow labels above headings.** The plate header replaces them.
- **No three identical cards in a row.** Featured creations are specimens of different sizes (one large, two small), each with its number.
- **Sections alternate structure:** a plate, a figure, a ruled list, a full-width band. Two sections in a row never share a structure.

---

## Where the tokens live

`theme.css`, loaded first on every page (before `style.css`). It holds every `--ap-*` token above, the fonts, the terminal theme's tokens, the `--c-*` palette that replaced every literal colour the stylesheets used to write out, and the default look's token blocks (`--page`, `--card`, `--brand`, `--body`, `--muted`, `--line`, `--radius`, `--shadow`, `--font-display`, and so on). Components name tokens, never a hex value, a font or an off-scale pixel size. The restyle passes point those existing token names at the `--ap-*` tokens inside `.modern`, so the terminal theme is unchanged.
