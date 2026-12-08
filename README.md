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
npm ci
npm run format:check
npm run lint
npm run check
npm run test:coverage
npm run build
```

Run `npm run format` to apply formatting. Name JavaScript and TypeScript tests `*.test.*` or `*.spec.*` under `src/` for automatic discovery. The coverage command runs the same tests as `npm test` and enforces at least 80% measured line coverage for source modules exercised by tests, excluding test files, declaration files, and generated output. Use `npm test` for a quick test-only run. Add focused tests for new testable logic. For changes to navigation or theme, also preview the production build and check desktop, mobile, keyboard navigation, and theme continuity between custom pages and docs.

See [architecture](docs/architecture.md), [content ownership](docs/content-strategy.md), and [licensing](LICENSING.md).

## CI and production deployment

[Website CI](.github/workflows/ci.yml) runs the validation suite on pull requests targeting `main`, including forks, and cancels older runs for the same pull request. The required GitHub Actions check is **Website validation**.

[Deploy website to GitHub Pages](.github/workflows/deploy.yml) runs on pushes to `main` and can be dispatched manually from `main` in the Actions tab. It runs the same suite on the production commit, uploads only `dist/`, then publishes that run's artifact in a separate job. Follow the `github-pages` environment link for the deployment URL. Production runs are serialized: an active run finishes, and a new pending run replaces any older pending run. No generated branch or production Node runtime is used.

### First-time GitHub configuration

1. Before merging the workflows, confirm **Settings > Pages** uses **GitHub Actions** as the source and `coyote-ci.com` as the custom domain. In **Settings > Environments > github-pages**, allow deployments from the exact `main` branch only (no tags). No environment approval or secrets are needed.
2. In repository merge settings, enable squash merging only. Disable merge commits and rebase merging.
3. Run the workflow PR and let **Website validation** report successfully. Then activate a ruleset for `main` requiring pull requests, the **Website validation** check from GitHub Actions, an up-to-date branch, and linear history. Block force pushes and branch deletion. Require zero independent approvals while there is one primary maintainer. Do not require the deployment job as a PR check.
4. Squash-merge the workflow PR to trigger the first production build. Manual dispatch becomes available once the workflow is on the default branch.

### Verify and troubleshoot

- Check the Actions run first. A failed validation or build prevents publication. For Pages failures, check the artifact upload, then check the publish job, Pages source, and `github-pages` deployment branch policy. To retry production, start a fresh manual dispatch from `main` rather than rerunning an outdated deployment.
- Confirm GitHub organization domain verification and the Pages custom-domain and DNS health checks. Check apex A/AAAA answers and the `www` CNAME against the authoritative nameservers and public resolvers. The custom domain lives in Pages settings; no `CNAME` file is required for Actions publishing.
- Verify valid HTTPS on both hosts and check that `www` redirects to the apex and HTTP redirects to HTTPS. Confirm **Enforce HTTPS** in Pages settings; certificate approval alone does not verify enforcement. If GitHub's DNS check still disagrees with authoritative and public answers, record the results and escalate rather than assuming propagation or changing settings to retry.
- Smoke-test `/`, `/docs/`, `/blog/`, `/releases/`, and `/community/` at the deployed URL. Check assets and Pagefind in a browser, and confirm that internal maintainer docs are not published.

The future plan is for Coyote CI to build versioned website artifacts. Keep a supported GitHub Pages publishing step for an approved artifact; the current workflows build and publish entirely in GitHub Actions.
