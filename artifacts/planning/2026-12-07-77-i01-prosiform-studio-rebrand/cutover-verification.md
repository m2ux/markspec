# Repository Cutover Preflight

E01 preparation runs on the local `i01/e01/cutover-preflight` branch, based on the reviewed E00 commit `f90ff817636eb350a12e96f7c0bc7f37a9591b80`. PR #89 stays open while the release candidate is prepared. The preflight branch is local. [E00 review](https://github.com/m2ux/markspec/pull/89)

## Live baseline

| Check | Result |
| --- | --- |
| Repository | `m2ux/markspec`, database ID `1478859729`, node ID `R_kgDOWCWb0Q` |
| Proposed slug | Authenticated lookup of `m2ux/prosiform-studio` returned 404. Recheck immediately before rename. |
| Default branch | Protected `develop` at `e7ec541ad45b3dd104d4baebd25f2b5f776cc2e9`, with one required approving review |
| GitHub Actions and Pages | Actions enabled. GitHub Pages disabled. The candidate website workflow validates locally. |
| Latest stable release | [v0.8.1](https://github.com/m2ux/markspec/releases/tag/v0.8.1). No `v0.9.0` release or `v0.9.0*` remote tag was present during preflight. |
| Candidate build | Five platform builds, combined updater validation, website validation and desktop tests passed on E00. The five manifest regression tests also passed in the E01 preflight worktree. |
| Companion reference | The current Prosiform README recommends MarkSpec. The edit can say “Use of [Prosiform Studio](https://github.com/m2ux/prosiform-studio) for managing Prosiform’s linked Markdown files is strongly recommended.” [Current recommendation](https://github.com/m2ux/prosiform/blob/main/README.md#L43) |

## Release prerequisite

The current stable release includes the Bundle Output changes merged in PR #88. E00 lacks the configurable `pfExecutablePath` preference and associated fixes. The merge preview from `fcd6cc3cc` into the E00 candidate conflicts in `packages/desktop/src/main/bundles/generate.ts` and `packages/desktop/src/main/windows/editor.ts`. Carry the shipped changes into the stacked candidate, preserve the new branding, and validate the combined revision before public cutover. [Shipped hotfix](https://github.com/m2ux/markspec/pull/88) · [Executable preference change](https://github.com/m2ux/markspec/commit/f229d103181176cfc436f0ab23ff8ba1d7733087)

## Cutover order

The existing release plan uses an integrated revision. Publishing while PR #89 is open would use a versioned release branch descended from the verified E00-based stack. The release workflow builds and publishes the commit selected by the pushed tag. Agree the launch order and tag before changing the live repository. [Release workflow](https://github.com/m2ux/markspec/blob/f90ff817636eb350a12e96f7c0bc7f37a9591b80/.github/workflows/release.yml)

During cutover, compare the repository identity, board and PR links, branch rules and checks with the baseline. Update local Git remotes and verify both the old release URL and direct new links. Keep the old repository name available for redirects and check hosted Actions references independently. [GitHub rename behavior](https://docs.github.com/en/repositories/creating-and-managing-repositories/renaming-a-repository)
