# Content Strategy

| Section               | Source of truth                                                                                  |
| --------------------- | ------------------------------------------------------------------------------------------------ |
| `/` and `/community/` | Website-owned copy and curated links.                                                            |
| `/docs/`              | Website-owned entry point; technical documentation is maintained in `coyote-ci/coyote-ci`.       |
| `/blog/`              | Original website Markdown/MDX under `src/content/blog/`.                                         |
| `/releases/`          | Published GitHub Releases in `coyote-ci/coyote-ci`; link to them until ingestion is implemented. |

The blog schema requires title, description, publication date (`publishedAt`), author and a URL-safe slug, with tags and draft status. The foundation ships no posts and no article routes. When articles are rendered, filter drafts from production pages, listings, feeds, and search. Drafts committed to a public repository are not confidential even when the build excludes them.

## Future Documentation Import

Resolve an explicitly approved upstream revision or release tag to a commit SHA. Stage only the approved files and assets, map them to stable public routes, and record the source path, revision and applicable notices. Do not depend on a sibling checkout, follow moving branches, or recursively publish upstream docs. Review Markdown and assets before import; don't execute unreviewed upstream MDX. Fail validation for missing allowlisted inputs, invalid frontmatter, route collisions, broken links or image references, and unsupported diagrams. Keep `docs/ai-context/`, internal designs, and operational smoke notes out of the allowlist. The website's own internal `docs/` is not a content collection either.
