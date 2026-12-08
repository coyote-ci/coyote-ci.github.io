# Design System

Use the application's cream and warm charcoal as the light and dark foundations, with steel blue for links and interaction. Favor editorial hierarchy, real technical material, restrained borders, and little or no shadow. The [product positioning](product-positioning.md) governs capability claims.

## Color and interaction

[Semantic tokens](../src/styles/tokens.css) own both palettes. Put primary or muted text on the canvas or surface. Use accent for links and interactive emphasis; reserve brand and warm neutral for identity, not body text or required control edges. Use `--site-border` for decorative rules and `--site-border-strong` when a boundary identifies a control. Use `--site-interactive-surface` for hover and pressed/open surfaces, not as the only state indicator. Keep the 4px control and 6px panel radii. Retain native disabled semantics where needed; do not add shared status colors until a component needs them.

Contrast ratios below are light / dark, calculated from the token values. WCAG 2.2 AA requires at least 4.5:1 for normal text, 3:1 for large text, and 3:1 for required control boundaries and indicators against adjacent colors.

| Pairing       | Canvas        | Surface       | Interactive surface |
| ------------- | ------------- | ------------- | ------------------- |
| Primary text  | 10.94 / 13.56 | 11.63 / 11.90 | 10.53 / 9.64        |
| Muted text    | 5.07 / 8.44   | 5.39 / 7.41   | Not used            |
| Accent        | 6.23 / 9.63   | 6.62 / 8.45   | 6.00 / 6.85         |
| Strong border | 3.59 / 4.45   | 3.81 / 3.90   | 3.45 / 3.16         |
| Focus ring    | 5.33 / 9.87   | 5.66 / 8.66   | 5.13 / 7.02         |

Preserve the 2px `:focus-visible` outline with a 2px offset and the system highlight in forced colors. Check that focus is unobscured and distinguishable at actual control edges, not just against a sample swatch. Keep links visibly underlined in prose and mark the current navigation page with both an underline and `aria-current="page"`.

## Type and layout

Use Space Grotesk for headings, Inter at `1rem/1.65` for custom prose, and IBM Plex Mono for technical text. Keep the existing local upright variable weights for heading and body and the single mono weight. Custom headings use H1 `2rem` and H2 `1.5rem`, stepping up at `48rem` to `2.5rem` and `1.75rem`; H3 is `1.25rem`, and H4 to H6 are `1rem`. Use heading levels for structure, not visual size.

Use a 4px-based layout scale (`.25`, `.5`, `.75`, `1`, `1.5`, `2`, `4rem`). The [shared CSS](../src/styles/global.css) provides `.site-container` (72rem maximum; 16px gutters, 24px from `48rem`), `.site-reading` (68ch), and `.site-section` (32px block padding, 64px from `48rem`). Direct prose paragraphs and lists get the reading measure; do not put wide tables, diagrams, screenshots, or entire landing sections in `.site-reading`.

## Site shell and theme

At `52rem` and up, the custom header uses a single row. Below that, the theme selector remains visible beside a native `details`/`summary` menu. The open panel expands in flow; only the visible primary navigation is exposed. Resizing to desktop hides the disclosure without resetting its native open state. Keep the menu and its links at least 44px tall, use the same routes on both layouts, and keep the labeled GitHub link distinct. Retain the shared footer and skip links. Do not add animation or a focus trap to the disclosure.

The emblem and monogram remain unchanged. The custom shell masks the original wordmark with the accent, independent of OS theme. Plain “Coyote CI” text replaces the mask in forced colors and browsers without mask support. See [brand provenance](../LICENSING.md#brand-provenance) before changing assets.

Both page types render the same pre-paint initializer and native Light/Dark/System selector, using Starlight's supported `ThemeProvider` and `ThemeSelect` overrides. Store `light` or `dark` under `starlight-theme` and an empty value for System. The resolved `<html data-theme>` drives CSS, Starlight code blocks, and brand presentation. Listen for OS changes in System mode; if storage is blocked, a selection still works for the current page but reloads return to System. Check cross-route behavior again after Starlight upgrades because the storage format is version-specific.

## Technical prose and docs

Use `.site-prose` for custom prose outside the default page content. Keep paragraphs and lists short and links underlined. Use inline code for commands, flags, and identifiers, and `pre`/`code` for multiline examples. Omit shell prompts from copyable commands; separate output from input. Wrap wide tables in `.site-table-scroll`, with a caption and scoped headers; give keyboard-scrollable regions a focus target and an accessible name where needed. Scroll the region, not the page.

Starlight owns the docs header, sidebar, mobile popover, Pagefind, skip link, theme integration, Markdown, syntax highlighting, copy buttons, and callouts. The existing footer adapter adds the shared site footer. [Starlight styles](../src/styles/starlight.css) map tokens, supply heading and title typography, and target the native `#starlight__sidebar` popover and `[data-open-modal]` Search trigger; verify these hooks and Starlight's `50rem` Search breakpoint on upgrades. Do not duplicate docs rendering in the custom shell.

For shell changes, check both themes, a 320px viewport, the navigation breakpoint, 200% zoom, keyboard order, visible focus, and forced colors. For docs, also check the sidebar and search against the production preview. See the [validation guide](../README.md#validation).
