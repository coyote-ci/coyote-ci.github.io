# Website Prompt Recipes

**Discovery:** "Start from `AGENTS.md`, then read the smallest relevant part of the project map. This is discovery only. Identify the owning files, the smallest reviewable change, one check that could falsify the approach, and any out-of-scope work. Report exact website-relative paths. Treat the application checkout as read-only."

**Implementation:** "Implement the approved slice in `coyote-ci.github.io` only. Verify the Git root, branch and worktree. Preserve static builds without the application checkout. Run the focused check after the first change, then the relevant gates. Report what was run and what remains unverified."

**Review:** "Review only the proposed diff and its nearest tests. Lead with findings about route, accessibility, theme, build, or publication regressions. Check new public claims against versioned application evidence and ensure content remains in its owning repository."
