# Open-Source Launch Checklist

- [ ] Validate install, quality commands and static build in a standalone checkout.
- [ ] Check all five routes, Pagefind, mobile navigation, theme continuity, and visible keyboard focus.
- [ ] Review public copy against supported product capabilities; verify contributor, GitHub, and instance links.
- [ ] Approve editorial licensing, asset provenance, and any formal branding or trademark policy.
- [ ] Review public documentation and asset allowlists before enabling upstream imports.
- [x] Implement the PR validation and GitHub Actions Pages workflows. See the [maintainer guide](../README.md#ci-and-production-deployment) for rollout and troubleshooting.
- [ ] Observe a successful hosted **Website validation** run and configure it as a required check on `main`.
- [ ] Observe a successful production deployment from `main` and smoke-test the published site.
- [ ] Verify organization domain ownership, the repository's canonical Pages domain, and GitHub Pages DNS health against authoritative and public resolver answers.
- [ ] Verify TLS on the apex and `www`, confirm **Enforce HTTPS**, and check HTTP-to-HTTPS and `www`-to-apex redirects.
- [ ] Verify the HTTPS redirect from `coyoteci.com` preserves the intended path and query string. Check production and demo hosts separately.
- [ ] Check the deployed site for accidental internal content, broken links, and external runtime requests before announcing it.
