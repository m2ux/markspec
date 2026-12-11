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

Each hard-coded `m2ux/markspec` and how it behaves once the repository is renamed. GitHub redirects web, API and git traffic for the old name to the renamed repository for as long as no repository takes the old name.

| Where | Reference | After the rename |
| --- | --- | --- |
| Shipped installs, v0.8.2 and earlier | `app-update.yml` publishes `provider: github, owner: m2ux, repo: markspec`. electron-updater 6.8.12 reads `https://github.com/m2ux/markspec/releases.atom`, then `releases/download/<tag>/latest*.yml` and the installer beside it. | Redirects. Existing installs find releases published under the new name only while the redirect holds. The readback confirms the feed and channel file redirect. |
| `i01/develop` `packages/website/src/lib/downloads.ts` | `availableReleases: 'https://github.com/m2ux/markspec/releases'`, used by the layout, nav, footer, hero and download components and asserted by `downloads.test.tsx` | Redirects. Becomes the same URL as `DOWNLOAD.releases`, so the key is redundant: code change. |
| `i01/develop` `README.md:62` | `https://github.com/m2ux/markspec/releases/latest` | Redirects. Code change. |
| `i01/develop` `packages/website/content/docs/end-user/INSTALLATION.md:3`, `LINUX.md:9` | `https://github.com/m2ux/markspec/releases/latest` | Redirects. Code change. |
| `i01/develop` `packages/website/content/docs/CHANGELOG.md` | 51 links to past pull requests and releases | Redirects. Historical entries stay as written. |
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

## Cutover runbook

### Steps

1. Confirm the user's approval and window.
2. Recheck the baseline: `GET repos/m2ux/prosiform-studio` returns 404; `GET repos/m2ux/markspec` returns id `1478859729` and node id `R_kgDOWCWb0Q`; no release or tag workflow is running.
3. Rename: `gh api --method PATCH repos/m2ux/markspec -f name=prosiform-studio`.
4. Set the description to the Prosiform Studio wording, in the same or a following `PATCH`.
5. Set `origin` to `git@github.com:m2ux/prosiform-studio.git` in `/home/mike1/projects/dev/markspec` and `.project/develop`, then `git fetch origin` in each.
6. Run the AC1 readback.
7. Make the code changes above on `i01/e01/develop` through a task pull request; its run is the first set of checks under the new slug.
8. Push the E01 base into `i01/develop` once E01's units are delivered; #98's checks then run under the new slug, website validation included. Run the AC2 readback.

### AC1 readback

- `GET repos/m2ux/prosiform-studio`: same id `1478859729` and node id `R_kgDOWCWb0Q`, default branch `develop` at the baseline head.
- `GET repos/m2ux/markspec` resolves to `m2ux/prosiform-studio`.
- `https://github.com/m2ux/markspec/issues/79` and `https://github.com/m2ux/markspec/releases/tag/v0.8.2` redirect to the same paths under the new name.
- `GET repos/m2ux/prosiform-studio/releases/latest` returns `v0.8.2` with 25 assets; tags unchanged.
- Board 20 lists `m2ux/prosiform-studio` with node id `R_kgDOWCWb0Q` and still holds its 26 items.
- Ruleset `28582154` is unchanged.
- `https://github.com/m2ux/markspec/releases.atom` and `https://github.com/m2ux/markspec/releases/download/v0.8.2/latest-linux.yml` redirect and return the feed and channel file, so shipped installs keep updating.
- `git ls-remote git@github.com:m2ux/markspec.git HEAD` and the same against the new URL return the same head.

### AC2 readback

- `GET repos/m2ux/prosiform-studio/actions/runs` lists runs for the post-rename head, with Lint, Test, PR Build, Release Check, Validate Licenses, E2E and Validate website succeeding.
- Their run URLs are under `github.com/m2ux/prosiform-studio/actions`.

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
| Issue pages | the old single-issue pages (`/issues/85`, `/issues/63`) answer 404 to an anonymous request while the API redirects them; open, to recheck |
| Board 20 | all 26 items report `repos/m2ux/prosiform-studio` |
| Branch rules | ruleset `default` (28582154) active, unchanged |
