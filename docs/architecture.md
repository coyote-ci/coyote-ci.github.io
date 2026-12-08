# Website Architecture

Astro generates static HTML into `dist/`. Custom routes and the shared site shell live in `src/`; Starlight owns `/docs/`, the docs sidebar, accessibility features, and local Pagefind search. Put docs entries under `src/content/docs/docs/` to mount them at `/docs/` without changing Astro's root base. The canonical site origin is `https://coyote-ci.com`.

Tailwind v4 runs through its Vite plugin. Shared styles use Starlight's compatibility layer and explicit layer order without a second global reset. Strict TypeScript and `astro check` cover Astro components and content configuration. npm locks the full dependency graph; use the supported TypeScript version from `package.json` rather than bypassing the checker peer range.

The website has no SSR adapter, CMS, sibling checkout dependency, application configuration, or browser calls to application APIs. Build and preview from a standalone website checkout. The production instance `https://ci.coyote-ci.com` and public demonstration instance `https://demo.coyote-ci.com` are separate destinations, not website data sources.

The documentation importer fetches a verified Git commit into temporary storage and reads approved blobs without checking them out. It preserves Markdown body syntax while supplying Starlight frontmatter, mapping reviewed links to local routes or pinned GitHub URLs, and appending source attribution. The standard static build uses only committed inputs after dependencies are installed; it never calls the importer.

The importer owns `src/content/docs/upstream/` and `public/licenses/coyote-ci-upstream.txt` exclusively. The [snapshot lock](upstream-docs.lock.json) records the repository and commit, manifest digest, generated paths and per-file hashes. Sync validates the plan before writing and prunes only clean, previously tracked outputs. The `/docs/` landing page and all other entries are website-owned. See [publication policy](content-strategy.md#technical-documentation-publication) for admission and review.

GitHub Pages will serve the static artifact. GitHub Actions will initially publish it; Coyote CI may own that build and deployment later without changing the site output contract. `coyoteci.com` should redirect to the canonical domain at an HTTPS-capable endpoint. The foundation does not configure deployment or domains.
