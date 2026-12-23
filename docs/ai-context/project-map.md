# Website Project Map

- `astro.config.mjs`: static output, canonical origin, Starlight routing and overrides, and Tailwind's Vite integration.
- `src/pages/`, `src/layouts/SiteLayout.astro`, and `src/components/`: custom routes and shared site navigation, footer and theme controls.
- `src/content.config.ts` and `src/content/`: collection definitions and publishable entries; `src/components/docs/` adapts the Starlight footer.
- `src/pages/blog/` owns the static index, article routes, and RSS. The index and articles use `StarlightPage` with the configured docs sidebar and search; only published articles are indexed. `src/lib/blog.ts` owns schema, publication selection, and feed metadata; `src/lib/blog-markdown.ts` wraps tables only in blog Markdown. Use the [blog publication policy](../content-strategy.md#engineering-blog) for editorial changes.
- `src/pages/releases/index.astro` renders the static release index from generated `src/data/releases.json`. `scripts/sync-releases.ts` exposes the refresh and offline check; `src/lib/releases.ts` owns retrieval and validation with colocated tests. See the [refresh procedure](../../README.md#refreshing-software-releases).
- `scripts/sync-docs.ts`, `src/lib/docs-sync.ts`, and its colocated tests: pinned documentation importer and offline integrity check. Use the [maintainer update procedure](../../README.md#updating-technical-documentation) and [publication policy](../content-strategy.md#technical-documentation-publication); never hand-edit the generated snapshot.
- `src/content/docs/docs/install/docker-compose.md` owns the static installation entry point and reviewed deployment-examples pin. Do not re-import the historical product Compose guide; retained product imports that link to its first-installation section use the website route.
- `src/styles/`, `src/assets/brand/`, and `public/brand/`: semantic tokens, theme mappings and owned copies of the branding assets.
- `src/lib/theme.ts` and its colocated test: storage, parsing and resolved theme; test real page integration in the browser.
- `.github/workflows/ci.yml` and `.github/workflows/deploy.yml`: PR gates and static Pages publishing, described in the [maintainer guide](../../README.md#ci-and-production-deployment).
- `docs/`: maintainer-only material; never put it into a published collection or `public/`.
