# Design System

Use the application's cream and warm charcoal as the light and dark foundations, with steel blue for brand and links. `src/styles/tokens.css` owns semantic colors, focus, typography and 4 px control / 6 px panel radii. `src/styles/starlight.css` maps site values into Starlight's variables. Use restrained borders and little or no shadow. Prefer readable type, editorial layouts, actual screenshots and explanatory diagrams to decorative feature grids. Use visible focus and check text and control contrast in both themes.

Space Grotesk gives headings a distinct shape, Inter keeps dense documentation legible, and IBM Plex Mono is reserved for code. The site serves local upright weight-variable heading and body fonts and one mono weight; no external font requests. Keep the stacks replaceable through the tokens, and reassess type and payload with real articles and docs.

Both page types render the same pre-paint initializer and native Light/Dark/System selector, using Starlight's supported `ThemeProvider` and `ThemeSelect` overrides. Store `light` or `dark` under `starlight-theme` and an empty value for System. The resolved `<html data-theme>` drives CSS, Starlight code blocks, and brand presentation. Listen for OS changes in System mode; if storage is blocked, a selection still works for the current page but reloads return to System. Check cross-route behavior again after Starlight upgrades because the storage format is version-specific.

The emblem and monogram remain unchanged. The custom shell masks the original wordmark with the site's accent so an explicit override looks correct even when the OS prefers the opposite theme. See [brand provenance](../LICENSING.md#brand-provenance) before replacing assets.
