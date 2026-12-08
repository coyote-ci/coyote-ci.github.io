# Content Strategy

| Section               | Source of truth                                                                                  |
| --------------------- | ------------------------------------------------------------------------------------------------ |
| `/` and `/community/` | Website-owned copy and curated links.                                                            |
| `/docs/`              | Website-owned entry point; technical documentation is maintained in `coyote-ci/coyote-ci`.       |
| `/blog/`              | Original website Markdown/MDX under `src/content/blog/`.                                         |
| `/releases/`          | Published GitHub Releases in `coyote-ci/coyote-ci`; link to them until ingestion is implemented. |

The blog schema requires title, description, publication date (`publishedAt`), author and a URL-safe slug, with tags and draft status. The foundation ships no posts and no article routes. When articles are rendered, filter drafts from production pages, listings, feeds, and search. Drafts committed to a public repository are not confidential even when the build excludes them.

## Technical Documentation Publication

The application repository is authoritative for technical content. The website owns presentation, stable routes, the sidebar and landing page, and [the publication allowlist](upstream-docs.json). To add a page, review its public audience, completeness, security, licensing, and outbound links; record the exact source path, stable slug, title and description; and add the approved route to navigation. Review any referenced but unpublished files separately as pinned upstream links, not as imports.

Pin a maintainer-approved commit. Resolve a release tag to a full commit SHA before using it. An application release identifies shipped software; the documentation source revision identifies the imported text; the website deployment revision identifies what Pages built. Do not label a snapshot for a release without verifying their alignment. Preserve the release coordinates in upstream installation instructions and verify their handoff independently.

Never import directories recursively, contributor notes, operational smoke reports, internal plans or designs, AI context, private material, or credentials. The initial import accepts plain Markdown only, with no images, raw HTML, or diagrams. Fix technical content upstream rather than patching generated pages.

Deferred candidates: review the agent guide's planned features and CLI download handoff; correct the expired example before publishing the API token guide; and review provider/operations details before importing Helm or Kubernetes documentation. Production architecture also requires a reviewed Mermaid rendering approach and review of release-specific recovery claims. These can be linked upstream where reviewed without publishing them here.

Follow the [maintainer update procedure](../README.md#updating-technical-documentation). Future automation could propose a snapshot PR for review; it must not publish a moving revision or bypass the allowlist.
