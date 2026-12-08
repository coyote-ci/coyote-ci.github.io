# Coyote CI Website

The official website for Coyote CI, an independent, self-hosted, open-source CI and artifact platform. This checkout contains the static website, not the application, and does not need the application checkout or credentials to build.

## Development

Use Node 24 LTS (`nvm install` and `nvm use`, or another version manager) and npm 11. The version in `.nvmrc` is the one tested for this foundation.

```sh
npm ci
npm run dev
```

Open the local URL printed by Astro, usually `http://localhost:4321`. To serve the production output instead, run `npm run build` followed by `npm run preview`.

## Validation

```sh
npm run format:check
npm run lint
npm run check
npm test
npm run test:coverage
npm run build
```

Run `npm run format` to apply formatting. Name JavaScript and TypeScript tests `*.test.*` or `*.spec.*` under `src/` for automatic discovery. The coverage command enforces at least 80% measured line coverage for source modules exercised by tests, excluding test files, declaration files, and generated output. Add focused tests for new testable logic. For changes to navigation or theme, also preview the production build and check desktop, mobile, keyboard navigation, and theme continuity between custom pages and docs.

See [architecture](docs/architecture.md), [content ownership](docs/content-strategy.md), and [licensing](LICENSING.md).
