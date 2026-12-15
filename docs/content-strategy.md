# Content Strategy

| Section               | Source of truth                                                                                |
| --------------------- | ---------------------------------------------------------------------------------------------- |
| `/` and `/community/` | Website-owned copy and curated links.                                                          |
| `/docs/`              | Website-owned entry point; technical documentation is maintained in `coyote-ci/coyote-ci`.     |
| `/blog/`              | Original website Markdown under `src/content/blog/`.                                           |
| `/releases/`          | Published GitHub Releases in `coyote-ci/coyote-ci`, indexed from a generated website snapshot. |

## Software Releases

[GitHub Releases](https://github.com/coyote-ci/coyote-ci/releases) owns release status, notes, assets, and checksums. The website owns presentation and commits only the [generated metadata snapshot](../src/data/releases.json), not notes or downloads. Feature GitHub's designated latest stable release, when present; list the remaining published releases by publication time and label prereleases. Do not infer releases from source tags or substitute a prerelease or a different stable release for a missing latest designation.

Use the [maintainer refresh procedure](../README.md#refreshing-software-releases) after a release is published, edited, or withdrawn. The website snapshot can lag GitHub between refreshes and deployments. The approved documentation source revision is independent of the application release and does not establish release compatibility. Use the selected release's notes for its installation instructions and assets.

## Engineering blog

Create a `.md` file under `src/content/blog/`. Use this frontmatter template, replacing the example values:

```yaml
---
title: 'Article title'
description: 'A short, plain-text summary.'
author: 'Display byline'
publishedAt: 'YYYY-MM-DD'
slug: article-slug
tags: []
draft: true
---
```

Start body headings at H2; the layout supplies the H1. Give local images meaningful alt text unless they are decorative. Use a concise byline, not contact information. `title`, `description`, `author`, `publishedAt`, and `slug` are required. Tags are optional; leaving out `draft` keeps the article unpublished.

To publish, explicitly set `draft: false` and use a real, quoted calendar date on or before the build's UTC date. Future-dated articles need another build on or after that date; publication is not scheduled. Development uses the same rules with the date captured when the dev server starts. Use a unique lowercase, hyphenated ASCII slug across all entries, including drafts, and keep it unchanged after publication: it owns the `/blog/<slug>/` URL regardless of the filename.

Only published articles receive routes and appear in the index, RSS, or public metadata. The index and feed order articles newest first, breaking same-day ties by ascending slug. `/blog/rss.xml` publishes descriptions and canonical links, not full article bodies. Draft visibility is not a confidentiality control: anyone can read committed drafts in this public repository.

Follow [the licensing policy](../LICENSING.md). CC BY 4.0 applies only to original works explicitly designated as such. Get approval for that designation before adding a license notice and creator attribution, and retain applicable notices for third-party material.

## Technical Documentation Publication

The application repository is authoritative for technical content. The website owns presentation, stable routes, the sidebar and landing page, and [the publication allowlist](upstream-docs.json). To add a page, review its public audience, completeness, security, licensing, and outbound links; record the exact source path, stable slug, title and description; and add the approved route to navigation. Review any referenced but unpublished files separately as pinned upstream links, not as imports.

The static `/llms.txt` index uses the publication allowlist and published Starlight page metadata, plus the docs landing page. Do not list upstream-only links or separately maintain a list of indexed pages.

Pin a maintainer-approved commit. Resolve a release tag to a full commit SHA before using it. An application release identifies shipped software; the documentation source revision identifies the imported text; the website deployment revision identifies what Pages built. Do not label a snapshot for a release without verifying their alignment. Preserve the release coordinates in upstream installation instructions and verify their handoff independently.

Never import directories recursively, contributor notes, operational smoke reports, internal plans or designs, AI context, private material, or credentials. The initial import accepts plain Markdown only, with no images, raw HTML, or diagrams. Fix technical content upstream rather than patching generated pages.

Deferred candidates: review the agent guide's planned features and CLI download handoff; correct the expired example before publishing the API token guide; and review provider/operations details before importing Helm or Kubernetes documentation. Production architecture also requires a reviewed Mermaid rendering approach and review of release-specific recovery claims. These can be linked upstream where reviewed without publishing them here.

Follow the [maintainer update procedure](../README.md#updating-technical-documentation). Future automation could propose a snapshot PR for review; it must not publish a moving revision or bypass the allowlist.
