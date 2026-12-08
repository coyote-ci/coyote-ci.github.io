# Coyote CI Website

- Work in `coyote-ci.github.io`. The separate `coyote-ci` application checkout is reference-only; do not change its files, Git state, dependencies, or settings. The website must build without it.
- Start at [website AI context](docs/ai-context/README.md). For nontrivial work, identify the smallest change, read the owning files, and name the check that will verify it before editing. Use `feature/` branches for feature work.
- Keep custom Astro pages and Starlight docs static. Share semantic tokens and the theme preference. Keep internal documentation outside published collections; never import upstream docs by directory.
- Use Node 24 and npm. Update `package-lock.json` with dependency changes and verify with `npm ci`; do not bypass peer checks.
- Run the narrow checks first, then the relevant gates in the [development guide](README.md#validation). Aim for at least 80% line coverage on new testable logic and check user-facing changes in the browser.
