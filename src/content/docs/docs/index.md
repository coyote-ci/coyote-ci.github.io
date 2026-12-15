---
title: Documentation
description: Technical documentation for Coyote CI.
---

## Start here

- [Docker Compose installation](/docs/install/docker-compose/) for a dedicated host, or the upstream [single-host evaluation quickstart](https://github.com/coyote-ci/coyote-ci/blob/556f5fccba252c1c69fbc1cb7158426dec040986/README.md#quickstart-docker-compose-on-one-host).
- [Helm installation](https://github.com/coyote-ci/coyote-ci/blob/556f5fccba252c1c69fbc1cb7158426dec040986/deploy/helm/README.md#install-a-published-release) in the upstream Kubernetes guide.
- [Your First Build](/docs/getting-started/): create a saved job, run it, and verify the step log and downloaded artifact.

## Guides and reference

### Migrate from GitHub Actions and connect GitHub

- [Migrate from GitHub Actions](/docs/guides/migrate-from-github-actions/): translate a workflow, run it manually, and compare the downloaded package before changing required checks.
- [GitHub App Integration and CI Cutover](/docs/guides/github-app-integration/): pilot automatic builds and commit statuses, then verify coverage before retiring redundant checks.

### Author pipelines

- [Jobs and Pipelines](/docs/guides/jobs-and-pipelines/): put your pipeline under review and configure its execution environment.
- [Pipeline Language](/docs/reference/pipeline/): look up YAML fields, execution behavior, caching, and artifact and image examples.

### Inspect builds and publish releases

- [Artifacts and Releases](/docs/guides/artifacts-and-releases/): trace build outputs, publish package and image versions, and coordinate application releases.
- [Builds and Notifications](/docs/guides/builds-and-notifications/): investigate failed builds and choose who receives notifications.
- [Execution Lifecycle Logs](/docs/reference/execution-lifecycle/): correlate a build with worker or controller events.

## About this documentation

The [application documentation source revision](https://github.com/coyote-ci/coyote-ci/commit/556f5fccba252c1c69fbc1cb7158426dec040986) identifies the imported text, not a supported application or Helm release. Check the [notes for your selected release](/releases/) and verify feature and execution-backend support on your instance.

See [llms.txt](/llms.txt) for a plain-text index of these public technical docs.
