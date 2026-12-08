# Repository Cutover Preflight

E01 preparation runs on `i01/e01/cutover-preflight`, based on the reviewed E00 commit `f90ff817636eb350a12e96f7c0bc7f37a9591b80`. Draft PR #91 runs candidate checks against that base. PR #89 stays open while the release candidate is prepared. [E00 review](https://github.com/m2ux/markspec/pull/89) · [E01 candidate](https://github.com/m2ux/markspec/pull/91)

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

## Shipped Bundle Output fixes

The E01 stack includes the source merge of the v0.8.1 Bundle Output changes, `fcd6cc3ccd518d527cd9311b22d8a045f3574feb`. Both conflicts were resolved in merge `fdf62e5be483cff3a2e7ed7d280975aed7eb976c`, retaining the configurable `pfExecutablePath`, the Prosiform Studio error text, and the packaged Linux window icon. The branch retains development version `0.9.0-dev` and includes the published v0.8.1 changelog entry in head `41f5ae535b698741d755ebd35079038f25f8a049`. [Shipped hotfix](https://github.com/m2ux/markspec/pull/88) · [E01 merge](https://github.com/m2ux/markspec/commit/fdf62e5be483cff3a2e7ed7d280975aed7eb976c)

Desktop lint, type checking, 1,864 desktop unit tests, the application build, all five updater manifest tests, and the website Markdown suite passed locally. All 37 focused Electron tests passed with the checksum-verified Prosiform 0.40.2 build pinned by CI. Prosiform 0.42.0 produced the expected choice in the missing-target scenario and used a different diagnostic from the one that test asserts. All 12 hosted checks passed on the stacked draft, including 784 end-to-end tests with six skipped. [Candidate checks](https://github.com/m2ux/markspec/pull/91/checks) · [Desktop end-to-end job](https://github.com/m2ux/markspec/actions/runs/48074275100/job/147504984581)

All five hosted installer builds and the combined updater and checksum checks passed. The PR checkout tree matches the pushed E01 commit tree. The checksummed x64 Debian candidate opened the disposable v0.8.1 profile and retained the saved `pf` path, theme and font size. The launcher and CLI displayed Prosiform Studio. [Candidate installer](https://github.com/m2ux/markspec/actions/runs/48074274865/artifacts/16175111647) · [Candidate manifest](https://github.com/m2ux/markspec/actions/runs/48074274865/artifacts/16174920712)

A read-only release-note dry run selected `v0.8.1` as the comparison base for both `v0.9.0` and `v0.9.0-rc.1`. [Release-base selector](https://github.com/m2ux/markspec/blob/41f5ae535b698741d755ebd35079038f25f8a049/scripts/select-release-base.py)

## Cutover order

The existing release plan uses an integrated revision. Publishing while PR #89 is open would use a versioned release branch descended from the verified E00-based stack. The release workflow builds and publishes the commit selected by the pushed tag. Agree the launch order and tag before changing the live repository. [Release workflow](https://github.com/m2ux/markspec/blob/f90ff817636eb350a12e96f7c0bc7f37a9591b80/.github/workflows/release.yml)

During cutover, compare the repository identity, board and PR links, branch rules and checks with the baseline. Update local Git remotes and verify both the old release URL and direct new links. Keep the old repository name available for redirects and check hosted Actions references independently. [GitHub rename behavior](https://docs.github.com/en/repositories/creating-and-managing-repositories/renaming-a-repository)
