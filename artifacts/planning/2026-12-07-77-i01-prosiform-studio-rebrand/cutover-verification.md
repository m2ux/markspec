# Repository Cutover Verification

E01 delivers through the initiative branch `i01/develop`, which holds the merged E00 rebrand at `7cb276e95ddec3ce1adc452d54b85a06e2de58b8`. E01's code changes go on the epic base `i01/e01/develop`, cut from that commit. The initiative review [#98](https://github.com/m2ux/markspec/pull/98) (`i01/develop` into `develop`) is a draft and merges once all of E01 is delivered. The earlier preflight branch `i01/e01/cutover-preflight` and its draft [#91](https://github.com/m2ux/markspec/pull/91) are superseded.

## Live baseline

Read on 2026-12-11, before the rename.

| Check | Result |
| --- | --- |
| Repository | `m2ux/markspec`, database id `1478859729`, node id `R_kgDOWCWb0Q`, public, fork of `marktext/marktext`, 3 stars, 0 forks |
| Description and homepage | "MarkSpec: a Markdown editor for writing the specs, skills and instructions that AI agents work from. Independent fork of MarkText." No homepage. |
| Proposed slug | Authenticated `GET repos/m2ux/prosiform-studio` returned `404 Not Found`. No `m2ux` repository carries that name. Recheck immediately before the rename. |
| Default branch | `develop` at `81679b5f1f4380a287ff3691a9198d5f9ae9d46b` (merge of #96) |
| Branch rules | Ruleset `default` (id `28582154`), active, on the default branch, `engineering` and `workspace`: no deletion, no force push, pull request with one approving review. One user bypass actor. No required status checks. No classic branch protection. |
| Actions | Enabled, all actions allowed, default workflow token read-only, cannot approve pull requests. No repository secrets, environments, webhooks or deploy keys. |
| Pages | Disabled (`GET repos/m2ux/markspec/pages` returns 404), so the rename breaks no project-site URL. |
| Immutable releases | Disabled |
| Latest release | [v0.8.2](https://github.com/m2ux/markspec/releases/tag/v0.8.2), 25 assets, published 2026-12-08. Tags `v0.8.0`, `v0.8.1`, `v0.8.2`; no `v0.9.0*` tag. |
| Project board | [Board 20](https://github.com/users/m2ux/projects/20) links one repository, `m2ux/markspec` by node id `R_kgDOWCWb0Q`; its 26 items all live in that repository. |
| Initiative review checks | #98 at `7cb276e9`: Lint, Test (Ubuntu, Windows), Release Check, Validate Licenses, Validate website and four PR Build platforms succeeded; E2E and the macOS x64 build reported no conclusion. |
| Companion reference | [Prosiform README line 43](https://github.com/m2ux/prosiform/blob/main/README.md#L43) links `MarkSpec` to `https://github.com/m2ux/markspec`. W03 updates it. |

## Slug references

Each hard-coded `m2ux/markspec` and how it behaves once the repository is renamed. GitHub redirects API and git traffic and most web pages for the old name to the renamed repository for as long as no repository takes the old name. Old single-issue web pages resolve intermittently, as the readback records.

| Where | Reference | After the rename |
| --- | --- | --- |
| Shipped installs, v0.8.2 and earlier | `app-update.yml` publishes `provider: github, owner: m2ux, repo: markspec`. electron-updater 6.8.12 reads `https://github.com/m2ux/markspec/releases.atom`, then `releases/download/<tag>/latest*.yml` and the installer beside it. | Redirects. Existing installs find releases published under the new name only while the redirect holds. The readback confirms the feed and channel file redirect. |
| `i01/develop` `packages/website/src/lib/downloads.ts` | `availableReleases: 'https://github.com/m2ux/markspec/releases'`, used by the layout, nav, footer, hero and download components and asserted by `downloads.test.tsx` | Redirects. Becomes the same URL as `DOWNLOAD.releases`, so the key is redundant: code change. |
| `i01/develop` `README.md:62` | `https://github.com/m2ux/markspec/releases/latest` | Redirects. Code change. |
| `i01/develop` `packages/website/content/docs/end-user/INSTALLATION.md:3`, `LINUX.md:9` | `https://github.com/m2ux/markspec/releases/latest` | Redirects. Code change. |
| `i01/develop` `packages/website/content/docs/CHANGELOG.md` | 69 links on 51 lines to past issues and pull requests, published as the website's Changelog page | Old issue pages do not resolve reliably after the rename, so every link names `m2ux/prosiform-studio` on `i01/e01/develop` (`e55756ee`). |
| `i01/develop` new-slug references | `electron-builder.yml` publish `repo: prosiform-studio`; `package.json` and `packages/desktop/package.json` homepage and repository; website `REPOSITORY`; issue templates, contributing guide and pull request template | Return 404 until the rename, then resolve directly. No build from `i01/develop` publishes or ships before the rename. |
| Workflows | `GITHUB_REPOSITORY`, `github.repository` and `context.repo` only; no `uses:` reference to this repository | Follow the new name. |
| Website build | `fetch-project-info.ts` reads `api.github.com/repos/m2ux/prosiform-studio` | Falls back to the stored snapshot with a warning until the rename, then reads the live repository. |
| `m2ux/prosiform` | `README.md:43` | Redirects. W03 updates it. |
| `m2ux/prosiform-skills` | None | Unaffected. |
| `engineering` branch | Links in 86 planning-record files | Redirect. Records stay as written. |
| Local remotes | `origin` is `git@github.com:m2ux/markspec.git` in `/home/mike1/projects/dev/markspec` (with its worktrees, `workspace` and `engineering` among them) and in `.project/develop` (with `.engineering` and its worktrees). Linked worktrees share their repository's remote. | Redirects for fetch and push. Set to the new URL as part of the cutover. |

## Code changes on `i01/e01/develop`

Made after the rename, so no link points at a missing repository:

- Remove `DOWNLOAD.availableReleases` and point its callers and `downloads.test.tsx` at `DOWNLOAD.releases`.
- Point the release links in `README.md`, `INSTALLATION.md` and `LINUX.md` at `https://github.com/m2ux/prosiform-studio/releases/latest`.
- Point every issue and pull request link in `CHANGELOG.md` at `m2ux/prosiform-studio`.

## Cutover runbook

### Steps

1. Confirm the user's approval and window.
2. Recheck the baseline: `GET repos/m2ux/prosiform-studio` returns 404; `GET repos/m2ux/markspec` returns id `1478859729` and node id `R_kgDOWCWb0Q`; no release or tag workflow is running.
3. Rename: `gh api --method PATCH repos/m2ux/markspec -f name=prosiform-studio`.
4. Set the description to the Prosiform Studio wording, in the same or a following `PATCH`.
5. Set `origin` to `git@github.com:m2ux/prosiform-studio.git` in `/home/mike1/projects/dev/markspec` and `.project/develop`, then `git fetch origin` in each.
6. Run the AC1 readback.
7. Make the code changes above on `i01/e01/develop` through a task pull request; its run is the first set of checks under the new slug.
8. Run the AC2 readback on the task pull request's checks.

### AC1 readback

- `GET repos/m2ux/prosiform-studio`: same id `1478859729` and node id `R_kgDOWCWb0Q`, default branch `develop` at the baseline head.
- `GET repos/m2ux/markspec` resolves to `m2ux/prosiform-studio`.
- `GET repos/m2ux/markspec/issues/79` resolves to the same issue under the new name, and `https://github.com/m2ux/markspec/releases/tag/v0.8.2` redirects to the same path under the new name. Old single-issue web pages are not part of the check: they resolve intermittently, so published links name the new slug.
- `GET repos/m2ux/prosiform-studio/releases/latest` returns `v0.8.2` with 25 assets; tags unchanged.
- Board 20 lists `m2ux/prosiform-studio` with node id `R_kgDOWCWb0Q` and still holds its 26 items.
- Ruleset `28582154` is unchanged.
- `https://github.com/m2ux/markspec/releases.atom` and `https://github.com/m2ux/markspec/releases/download/v0.8.2/latest-linux.yml` redirect and return the feed and channel file, so shipped installs keep updating.
- `git ls-remote git@github.com:m2ux/markspec.git HEAD` and the same against the new URL return the same head.

### AC2 readback

- The first pull request after the rename runs Lint, Test, PR Build, E2E and Validate website under the new slug, and each succeeds.
- Their run URLs are under `github.com/m2ux/prosiform-studio/actions`.
- Release Check and Validate Licenses run only when a pull request changes their watched paths, and read the repository through `GITHUB_REPOSITORY` alone. They are recorded when they next run.

### Recovery

Rename back with `gh api --method PATCH repos/m2ux/prosiform-studio -f name=markspec` and restore `origin` in both checkouts. The id, issues, releases, board link and ruleset follow the repository either way.

### Invariants

- No repository is created as `m2ux/markspec` and no fork takes that name, or every redirect to the renamed repository ends, the shipped updater feed among them.
- Pages stays disabled under the old name.
- No workflow refers to this repository by literal name.

### Ordering

The rename precedes the merge of #98. Merging #98 publishes the new-slug homepage, publish config, issue templates and website repository to `develop`, and each returns 404 until the rename. The rename also precedes W02, since a build from `i01/develop` points its updater at `prosiform-studio`.

## Rename readback

The repository was renamed to `m2ux/prosiform-studio` on 2026-12-11 at about 06:55 UTC, after a fresh 404 on the new slug and with no release workflow running. The description names Prosiform Studio. Both local checkouts' `origin` point at `git@github.com:m2ux/prosiform-studio.git`.

| Check | Result |
| --- | --- |
| Identity | id `1478859729`, node id `R_kgDOWCWb0Q`, unchanged; `repos/m2ux/markspec` resolves to `m2ux/prosiform-studio` |
| Git | `develop` reads `81679b5f` from both the old and the new SSH URL |
| Latest release | `v0.8.2` with 25 assets |
| Updater feed | the old `releases.atom` answers 301 to the new slug; the old `releases/download/v0.8.2/latest-linux.yml` resolves to the asset |
| Web redirects | the old repository, release tag, pull request and issue list URLs answer 301 to the new slug |
| Issue pages | the API redirects every old issue path to the repository id. Old web issue pages resolve intermittently to an anonymous request: the same URL answers 301 on one request and 404 on the next, and one sweep of the 48 issue URLs the changelog linked gave 8 redirects and 40 404s. Old pull request, release, issue list and new-issue pages answer 301. The same issues answer 200 under the new slug. Old issue links do not resolve reliably, so links the project publishes name the new slug |
| Board 20 | all 26 items report `repos/m2ux/prosiform-studio` |
| Branch rules | ruleset `default` (28582154) active, unchanged |

## AC2 readback result

Pull request [#99](https://github.com/m2ux/prosiform-studio/pull/99), the W01 release-link change into `i01/e01/develop`, ran the first CI under the new slug at head [`ca270b70`](https://github.com/m2ux/prosiform-studio/commit/ca270b70c10490f39204f29bcc994df9ac8e6e9a), read on 2026-12-11. Every run and job URL sits under `github.com/m2ux/prosiform-studio/actions`.

| Check | Workflow | Conclusion | Run |
| --- | --- | --- | --- |
| lint | Lint | success | [48734245548](https://github.com/m2ux/prosiform-studio/actions/runs/48734245548/job/149810657615) |
| test (ubuntu-latest) | Test | success | [48734245479](https://github.com/m2ux/prosiform-studio/actions/runs/48734245479/job/149810657784) |
| test (windows-latest) | Test | success | [48734245479](https://github.com/m2ux/prosiform-studio/actions/runs/48734245479/job/149810657266) |
| e2e | E2E Test | success | [48734245517](https://github.com/m2ux/prosiform-studio/actions/runs/48734245517/job/149810657225) |
| validate | Validate website | success | [48734245518](https://github.com/m2ux/prosiform-studio/actions/runs/48734245518/job/149810657753) |
| run-on-pr-head (linux-x64) | PR Build | success | [48734245516](https://github.com/m2ux/prosiform-studio/actions/runs/48734245516/job/149810657516) |
| run-on-pr-head (linux-arm64) | PR Build | success | [48734245516](https://github.com/m2ux/prosiform-studio/actions/runs/48734245516/job/149810657869) |
| run-on-pr-head (windows-x64) | PR Build | success | [48734245516](https://github.com/m2ux/prosiform-studio/actions/runs/48734245516/job/149810657986) |
| run-on-pr-head (windows-arm64) | PR Build | success | [48734245516](https://github.com/m2ux/prosiform-studio/actions/runs/48734245516/job/149810658071) |
| run-on-pr-head (macos-x64) | PR Build | success | [48734245516](https://github.com/m2ux/prosiform-studio/actions/runs/48734245516/job/149810658024) |
| Validate candidate updater metadata | PR Build | success | [48734245516](https://github.com/m2ux/prosiform-studio/actions/runs/48734245516/job/149815130728) |
| Comment artifact links on PR | PR Build | success | [48734245516](https://github.com/m2ux/prosiform-studio/actions/runs/48734245516/job/149815423811) |

Release Check runs only when `build.yml`, `release.yml`, its own workflow or the release scripts change, and Validate Licenses only when `package.json` or `pnpm-lock.yaml` change, so this pull request does not trigger them. Validate website ran its full job: lint, type-check, the three website test suites, the Next.js and OpenNext builds and the Worker smoke. The repository has no required status checks, as the baseline's branch rules state.
