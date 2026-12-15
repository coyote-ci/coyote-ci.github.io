---
title: "Your First Build"
description: "Create a project, run a saved job, and verify its log and artifact."
slug: docs/getting-started
---

Run one saved job, then check its output two ways: read a line in the step log and download the file containing that line. You don't need a compiler, CLI, private repository or Git credentials.

## Open Coyote

Use the [single-host installation guide](/docs/install/docker-compose/#first-installation) on a dedicated Docker host, or use an instance where you can create projects and run jobs. The loopback evaluation UI is at `http://127.0.0.1:3000`. Never expose its disabled-identity port to others. On a shared instance, sign in first.

## Save a job

1. In **Projects > Project directory**, expand **Create Project**. Enter `Demo` for Name and `demo` for Slug, then create the project.
2. Open **Projects > All jobs**, then **Create Job**. Select Demo, name the job `Proof`, and set Repository URL to `https://github.com/coyote-ci/coyote-ci-fixtures.git` and default ref to `main`. Leave the job enabled for manual runs.
3. Choose **Inline YAML** and paste the complete pipeline below. Save the job. Inline means the pipeline definition lives with the job; the build still checks out source from Git. Both server and worker need access to GitHub, and Docker must be able to pull the public Alpine image.

```yaml
version: 1
pipeline: {name: proof, image: "alpine:3.20"}
steps:
  - name: verify
    run: echo coyote-compose-ok | tee proof.txt
    artifacts: [{name: proof, path: proof.txt}]
```

## Inspect the result

Choose **Run Now**. In **Activity > Builds**, open the new Proof build. The `verify` step should finish successfully. Open its logs and find `coyote-compose-ok`. Under artifacts, download `proof.txt` and open it: it contains exactly `coyote-compose-ok` followed by a newline. No `git push` or registry credentials are required.

The saved job is reusable: [run it from the CLI](https://github.com/coyote-ci/coyote-ci/blob/556f5fccba252c1c69fbc1cb7158426dec040986/docs/guides/agent-workflows.md), or [put its pipeline in your repository](/docs/guides/jobs-and-pipelines/) so future changes are reviewed alongside your code.

Moving an existing workflow? Follow the [GitHub Actions migration guide](/docs/guides/migrate-from-github-actions/) to run a repository-backed pipeline and verify its package.

Mechanically adapted from the [upstream source](https://github.com/coyote-ci/coyote-ci/blob/556f5fccba252c1c69fbc1cb7158426dec040986/docs/getting-started.md).
