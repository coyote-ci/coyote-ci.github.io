# Coyote CI Website

The official website for Coyote CI, an independent, self-hosted, open-source CI and artifact platform. This checkout contains the static website, not the application, and does not need the application checkout or credentials to build.

## Development

Use Node 24 LTS (`nvm install` and `nvm use`, or another version manager) and npm 11. The version in `.nvmrc` is the one tested for this foundation.

```sh
npm ci
npm run dev
```

Open the local URL printed by Astro, usually `http://localhost:4321`. To serve the production output instead, run `npm run build` followed by `npm run preview`.

Enable the versioned pre-commit hook once per clone after installing dependencies:

```sh
git config --local core.hooksPath .githooks
```

The hook runs the same Prettier check as CI against the staged snapshot without changing your files. If it fails, format the reported files and stage the fixes before retrying.

## Validation

```sh
npm ci
npm run format:check
npm run lint
npm run check
npm run test:coverage
npm run build
```

Run the Coyote Pages adapter tests offline with `python3 -B -m unittest discover -s scripts -p 'test_prepare_coyote_pages.py'`. They use synthetic metadata and archives, not Coyote or GitHub credentials.

Run `npm run format` to apply formatting. Name JavaScript and TypeScript tests `*.test.*` or `*.spec.*` under `src/` for automatic discovery. The coverage command runs the same tests as `npm test` and enforces at least 80% measured line coverage for source modules exercised by tests, excluding test files, declaration files, and generated output. Use `npm test` for a quick test-only run. Add focused tests for new testable logic. For changes to navigation or theme, also preview the production build and check desktop, mobile, keyboard navigation, and theme continuity between custom pages and docs.

See [architecture](docs/architecture.md), [content ownership](docs/content-strategy.md), and [licensing](LICENSING.md).

## Writing for the engineering blog

Use the [article template and publication policy](docs/content-strategy.md#engineering-blog).
Before review, run `npm run check`, `npm run build`, and `npm run preview` to check `/blog/`, the article, and `/blog/rss.xml` in the production preview. Use a temporary standalone copy when testing with article fixtures.

## Refreshing software releases

After an [upstream release change](https://github.com/coyote-ci/coyote-ci/releases), regenerate the [release snapshot](src/data/releases.json) and review the diff, especially any unexpected removals or change in latest designation:

```sh
npm run releases:sync
git diff -- src/data/releases.json
npm run releases:sync -- --check
npm run check
```

Refresh needs public GitHub access but no credentials. The offline snapshot check also runs in `npm run check`. Do not edit the generated file by hand. A failed refresh leaves the previous snapshot in place; resolve the reported error (or wait for a rate limit to reset) and retry. To recover from a bad snapshot, restore just that file from a known-good revision (`git restore --source="$KNOWN_GOOD_COMMIT" -- src/data/releases.json`, with `KNOWN_GOOD_COMMIT` set to that revision), then revalidate before refreshing. See [release publication policy](docs/content-strategy.md#software-releases).

## Updating technical documentation

Make technical corrections in the application repository. In this checkout, update the [publication manifest](docs/upstream-docs.json) to an approved full commit SHA and update its explicit page or link allowlist as needed. Review new entries against the [publication policy](docs/content-strategy.md). When the pin changes, update the source and upstream links on the website-owned `/docs/` landing page as part of the same review.

```sh
npm run docs:sync -- --dry-run
npm run docs:sync
npm run docs:sync -- --check
```

Dry-run fetches and validates the pin without writing to the website checkout. Sync writes the generated snapshot, license and lock; review all three in the same diff. Check verifies the committed snapshot offline and runs as part of `npm run check` before Astro type checking. Do not edit generated Markdown, the imported license, or the lock by hand.

The [Docker Compose entry point](src/content/docs/docs/install/docker-compose.md) is website-owned. Update its guide and bootstrap links together only after verifying the exact public deployment-examples commit against a published release. Do not add the historical product installer guide back to the import manifest.

If source validation fails, correct the manifest or select a corrected upstream revision; the current snapshot is left intact. If integrity checks report missing, edited, or unexpected files, inspect the diff, preserve any work, and restore the affected generated files and lock to the last known-good snapshot before retrying. Do not delete the lock to force a sync. After an interrupted write, recover the same way.

## CI and production deployment

### GitHub Actions

[Website CI](.github/workflows/ci.yml) runs the validation suite on pull requests targeting `main`, including forks, and cancels older runs for the same pull request. **Website validation** is the GitHub Actions check intended to be required on `main`.

[Deploy website to GitHub Pages](.github/workflows/deploy.yml) remains the automatic production publisher. It runs on pushes to `main` and can be dispatched manually from `main`. It validates and builds the selected commit, uploads only `dist/`, and publishes that run's artifact in a separate job. [Verify or publish Coyote website artifact](.github/workflows/deploy-coyote.yml) is a separate, manual path that publishes already-built files without rebuilding. No generated branch or production Node runtime is used.

Both publishers use the same production concurrency group. An active run is not canceled by a new arrival; a new pending run can replace a pending automatic run or a pending Coyote publish job. Use a fresh dispatch from current `main` if the intended publication was replaced. Verification-only runs do not enter this group. Immediately before publishing, both paths require the producer revision to match the live GitHub `refs/heads/main` commit. A failed check blocks publication. This check is not atomic with Pages accepting the deployment: `main` can advance between the two operations. Do not retry old runs from before the freshness guard was installed.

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

### Coyote artifact builds

The [Coyote pipeline](.coyote/pipeline.yml) runs the same validation and static build in a pinned Node image, then declares `website.tar.gz` for native artifact collection. It has no production deployment authority. The workflow below describes current Coyote capabilities; the deployed version, worker isolation, and artifact collection and storage access must be verified before the first authorized live run.

1. Select or create a scoped project (suggested: `coyote-ci-website`) and a saved job (suggested: `website`). Select **File in repository**, use `https://github.com/coyote-ci/coyote-ci.github.io.git`, and set the pipeline path to `.coyote/pipeline.yml` explicitly. Leave automatic triggers, including fork/PR and artifact-triggered builds, disabled. Do not provide production deployment credentials or configure production channels.
2. Only authorized maintainers should run a reviewed, remotely fetchable full Git SHA. That revision controls the pipeline, npm scripts and dependencies. Uncommitted or unpushed changes are not remote build inputs; container execution alone is not a trust boundary for arbitrary contributor code.
3. In an authenticated CLI context, set `project`, `job`, and `sha` to the selected project, saved job, and full SHA. Read the build ID from the launch output and set `build_id`; then select the exact artifact ID from the listing and set `artifact_id` before downloading.

   ```sh
   coyote job run "$job" --project "$project" --ref "$sha"
   coyote build status "$build_id" --json
   coyote build watch "$build_id"
   coyote build logs "$build_id" --failed
   coyote build artifacts "$build_id" --json
   coyote build artifacts download "$build_id" --artifact "$artifact_id" --output website.tar.gz
   shasum -a 256 website.tar.gz
   ```

   Use `--failed` when exactly one step failed, or `--step` with its index. Before extracting, compare the download hash with the stored SHA-256. For any future deployment, require a successful producer, the expected saved job and source SHA, the `website.tar.gz` artifact identity, the exact instance, and a matching stored and downloaded SHA-256. Artifact existence alone is not sufficient.

4. During separately authorized verification, use **Assign version** in the [artifact repository UI](https://github.com/coyote-ci/coyote-ci/blob/main/docs/guides/artifacts-and-releases.md#keep-a-version-move-a-channel) to label a verified instance `git-<full-source-sha>`. Resolve that label in the UI to check the producer and exact instance; the CLI downloads by build and artifact ID, not by version label. Repeated builds retain distinct instances. Do not overwrite or rebind the label; compare checksums or extracted files as needed, since the same commit does not guarantee identical output.

### Enable the manual Coyote adapter

Complete these steps only during an authorized rollout. GitHub never builds or runs code from the archive. The retrieval job uses the Coyote token only for REST `GET` requests; the separate Pages job has no Coyote credentials. Keep automatic GitHub publication enabled during verification.

1. In isolated staging, verify the corrected Coyote image allows a project viewer to read job version bindings, producer metadata, and exact artifact bytes, and denies writes and access to a private project outside that identity's membership. Verify that every production API replica runs the corrected image before configuring the workflow. Confirm the deployed REST contract includes the immutable binding, full source SHA, completed successful producer, artifact size and SHA-256, and the download by build and artifact IDs.
2. Verify the trusted Coyote API origin, TLS certificate, and reachability from GitHub-hosted runners. Create the `coyote-artifact-read` environment, allowing the exact `main` branch only and no tags. Set environment variables `COYOTE_ORIGIN` (for example `https://coyote.example.com`, with no port, path, trailing slash, or userinfo), `COYOTE_PROJECT_ID` (the website project UUID), and `COYOTE_JOB_ID` (the website saved job UUID). Confirm the job points to this repository and `.coyote/pipeline.yml`. Use reviewed values from the deployed instance, not dispatch inputs or a guessed hostname. Do not set these variables at repository or organization scope.
3. Give a dedicated non-admin identity only viewer membership on the website project. Create a short-lived personal access token with only `build:read` and `artifact:read`. The token is not itself project-bound; the identity's membership provides that boundary. Put it in environment secret `COYOTE_READ_TOKEN`, never at repository or organization scope or in `github-pages`. To rotate, replace the secret with a new scoped token, verify it in a fresh verification-only run, then revoke the old token.

### Verify or publish an immutable version

1. In **Actions > Verify or publish Coyote website artifact > Run workflow**, select `main`, enter the exact `artifact_version`, and leave `publish` unchecked. No Pages artifact is uploaded or deployed. Compare the reported build ID, artifact ID, full producer revision, size, and SHA-256 with Coyote. Use historical `git-7caadd1` only for this check; independently confirm the stored digest and producer SHA rather than inferring them from the label.
2. For production, build the then-current full `main` SHA in Coyote and assign a new immutable version to the successful `website.tar.gz` instance. Verify it first. After reviewing the result, dispatch again from `main` with that exact version and `publish` checked. The producer SHA must match the dispatch commit before upload, and must still match live `main` at publication. Moving channels, abbreviated SHAs, missing provenance, or multiple website bindings are not eligible. There is no freshness override.
3. Confirm the Pages deployment and smoke-test the routes, assets, and Pagefind listed above before considering a cutover. If `main` advances or a run is replaced, start a fresh run for current `main`. To roll back, revert through a reviewed change on `main` and publish that new revision through the automatic path, or build and label that revision in Coyote. Do not promote an older artifact past the guard.

The adapter follows no redirects and verifies the stored byte count and SHA-256 before extraction. It allows up to 1 MiB per metadata response, 16 immutable artifact targets per lookup, 16 MiB compressed, 16 MiB per file, 64 MiB total file data, 72 MiB decompressed tar data including padding, and 4,096 archive members. Requests have a 10-second socket timeout and hard deadlines of 20 seconds per metadata request and 60 seconds for the download. Archives must contain a regular root `index.html`; links, special or sparse entries, traversal, conflicting or duplicate paths, and `.git` or `.github` components are rejected. Verification-only and failed runs discard staged files. Publish mode retains only the verified tree for the pinned Pages uploader, which repackages the files for Pages without rebuilding them.
