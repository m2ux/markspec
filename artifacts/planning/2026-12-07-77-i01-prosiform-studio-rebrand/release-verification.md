# First Release Verification

W02 publishes the first Prosiform Studio release from `m2ux/prosiform-studio`, built from the E01 base `i01/e01/develop`, and reads it back for AC3. This record holds the release state the plan rests on, the release plan, the AC3 verification steps and the withhold and rollback route. The tag waits on the user's approval of the version, the tag and the commit.

## Release state

Read on 2026-12-11.

| Check | Result |
| --- | --- |
| Published releases | 17, `v0.1.0` to `v0.8.2`, all stable: none is a draft or a prerelease, and no release candidate has ever shipped |
| Latest release | [v0.8.2](https://github.com/m2ux/prosiform-studio/releases/tag/v0.8.2), published 2026-12-08, 25 assets named `markspec-*` and `markspec_*`, `builder-debug.yml` among them |
| Tags | `v0.8.0`, `v0.8.1` and `v0.8.2` sit on `release/v0.8.0`; `v0.8.2` is its head, `eb5a3a85`. No `v0.9.0*` tag exists |
| Ancestry | `v0.8.2` is an ancestor of `develop` and of `i01/e01/develop`, so `v0.8.2...<candidate>` holds exactly the changes since the last release |
| Application version | `0.9.0-dev` in `package.json` and `packages/desktop/package.json` at `i01/e01/develop` |
| Candidate commit | `i01/e01/develop` at [`8f609079`](https://github.com/m2ux/prosiform-studio/commit/8f60907925f6e85e7cac3054edf0b1f55884d802): all 18 check runs succeed, the five installer builds and Validate candidate updater metadata among them |
| Candidate assets | The candidate manifest of [run 48749292713](https://github.com/m2ux/prosiform-studio/actions/runs/48749292713) lists the 23 installer and manifest files of the asset table below with version `0.9.0-dev` |
| Branch rules | Ruleset `default` (28582154) covers the default branch, `engineering` and `workspace`. No rule covers tags, `i01/develop` or `i01/e01/develop` |
| Immutable releases | Disabled, so a published release can return to draft or be deleted |
| Updater path | `https://github.com/m2ux/markspec/releases/latest` with `Accept: application/json` and `https://github.com/m2ux/markspec/releases.atom` each answer 301 to the new slug; the first returns `tag_name` `v0.8.2` |

## Release workflow

`.github/workflows/release.yml`, `Release Prosiform Studio`.

- **Trigger.**
  A pushed `v*` tag, and nothing else: the workflow has no manual dispatch. Its validate job checks only that the tag is SemVer with a leading `v`.
- **Branch.**
  No guard. The workflow checks out the tag and builds whatever commit it points at, so a tag on `i01/e01/develop` builds that commit.
- **Version.**
  Each build takes its version from `packages/desktop/package.json`. `scripts/merge-release-artifacts.py` refuses any update manifest whose version differs from the tag without its `v`, and any missing, unexpected, truncated or mis-hashed asset, before a release exists. A tag that disagrees with the package version therefore fails at Assemble release assets and publishes nothing.
- **Prerelease.**
  A `-` in the tag marks the release as a prerelease and adds the pre-release banner. A plain `vX.Y.Z` publishes as stable.
- **Release-note base.**
  `scripts/select-release-base.py` picks the highest published stable `vX.Y.Z` below the tag. Run against the current release list it returns `v0.8.2` for both `v0.9.0` and `v0.9.0-rc.1`, so GitHub's generated notes cover `v0.8.2...v0.9.0`.
- **Publication.**
  The release job creates a draft carrying every asset, then promotes it to published in the next step. There is no manual gate: a release is withheld only by a failing job, and once all five builds and the assembly pass it is public.

## Version

**`v0.9.0`, stable.**

- The release guide gives release candidates and stable releases the same steps and makes neither a prerequisite of the other. Every one of the 17 published releases is stable, `v0.8.0` included.
- AC3 requires the old name's updater path to reach the new release. electron-updater 6.8.12 on a stable install reads `releases/latest`, which never returns a prerelease, so `v0.8.2` installs see only a stable `v0.9.0`.
- Updates are opt-in: `autoDownload` is off and the only update check is Help, Check for Updates. A published release reaches an existing install only when its user asks, and returning the release to draft withdraws it from that check.
- `0.9.0` is the version `develop` already declares as `0.9.0-dev`, and the rebrand, the five-build release set and the workspace fixes since `v0.8.2` are minor-version changes.

## Release change

The tag needs a version change, since a `0.9.0-dev` build fails the assembly check against tag `v0.9.0`.

- **Branch.**
  Task branch `i01/e01/w02-publish-and-verify-first`, cut from `i01/e01/develop` at `8f609079`, with a task pull request into `i01/e01/develop`.
- **Files.**
  - `package.json` and `packages/desktop/package.json`: `version` `0.9.0`. Muya and the website keep their own versions.
  - `packages/website/content/docs/CHANGELOG.md`: a `## Prosiform Studio 0.9.0` section above `## MarkSpec 0.8.2`, covering the new name and repository with what stays (the `MarkSpec` profile folder, the `markspec` package and command, `MarkSpec.app`), the five-build release set with Apple silicon on the Intel build ([#96](https://github.com/m2ux/prosiform-studio/pull/96)) and the restored workspace layout fixes ([#97](https://github.com/m2ux/prosiform-studio/pull/97)), each linked under `m2ux/prosiform-studio`.
  - `packages/website/public/docs-index.json`: regenerated with `pnpm --filter marktext-website docs:index`, so site search holds the new section.
- **No release-notes file.**
  The workflow composes the release body itself, and GitHub's generated notes add the pull request list from the selected base.
- **Lockfile.**
  `pnpm-lock.yaml` records no application version; `pnpm install --lockfile-only --ignore-scripts` confirms it unchanged, as the guide prescribes.
- **Checks.**
  Local lint, type-check and unit tests. The pull request runs Lint, Test, E2E, PR Build with its five installer builds and candidate updater metadata validation, now at version `0.9.0`, Validate website for the changelog and index, and Validate Licenses for the `package.json` change.
- **Merge.**
  A merge commit, as #99 merged. The merge moves the head of #102, whose checks then run on that commit.

The guide's `release/vX.Y.0` branch and its tracking pull request into `develop` have the epic base as their counterpart here: #102 carries the release commit to `i01/develop` and #98 carries it to `develop`. The tag never sits on `develop`, which is protected and receives the rebrand last.

## Release plan

| Item | Value |
| --- | --- |
| Version | `0.9.0` |
| Tag | `v0.9.0`, annotated, message `v0.9.0` |
| Commit | [`bb32d449df041d24a50823787fc90dd52669274a`](https://github.com/m2ux/prosiform-studio/commit/bb32d449df041d24a50823787fc90dd52669274a), the head of `i01/e01/develop` after #104 merges, tagged once every #102 check succeeds on it |
| Trigger | `git tag -a v0.9.0 -m v0.9.0 <commit>`, then `git push origin v0.9.0` |
| Workflow | Release Prosiform Studio: validate, five builds, assembly and publication, about 15 to 30 minutes |
| Release | `https://github.com/m2ux/prosiform-studio/releases/tag/v0.9.0`, stable, notes from `v0.8.2` |

### Expected assets

24 assets, as the release guide's checklist counts them. The builds upload only installers, blockmaps and `latest*.yml`, so `builder-debug.yml` is not an asset.

| Build | Assets |
| --- | --- |
| Linux x64 (5) | `prosiform-studio-linux-x86_64-0.9.0.AppImage`, `markspec_0.9.0_amd64.deb`, `prosiform-studio-linux-x86_64-0.9.0.rpm`, `prosiform-studio-linux-amd64-0.9.0.snap`, `prosiform-studio-linux-x64-0.9.0.tar.gz` |
| Linux arm64 (4) | `prosiform-studio-linux-arm64-0.9.0.AppImage`, `markspec_0.9.0_arm64.deb`, `prosiform-studio-linux-aarch64-0.9.0.rpm`, `prosiform-studio-linux-arm64-0.9.0.tar.gz` |
| macOS x64 (4) | `prosiform-studio-mac-x64-0.9.0.dmg`, `prosiform-studio-mac-x64-0.9.0.dmg.blockmap`, `prosiform-studio-mac-x64-0.9.0.zip`, `prosiform-studio-mac-x64-0.9.0.zip.blockmap` |
| Windows x64 (3) | `prosiform-studio-win-x64-0.9.0-setup.exe`, `prosiform-studio-win-x64-0.9.0-setup.exe.blockmap`, `prosiform-studio-win-x64-0.9.0.zip` |
| Windows arm64 (3) | `prosiform-studio-win-arm64-0.9.0-setup.exe`, `prosiform-studio-win-arm64-0.9.0-setup.exe.blockmap`, `prosiform-studio-win-arm64-0.9.0.zip` |
| Updater metadata (4) | `latest.yml`, `latest-mac.yml`, `latest-linux.yml`, `latest-linux-arm64.yml` |
| Checksums (1) | `SHA256SUMS.txt` |

## AC3 verification

Every download goes to a new, empty directory, and scripts that read the assets live outside it.

### 1. Workflow and release

- The release run's URL, with validate, all five builds and the release job succeeding. Its Assemble release assets log prints `SHA256SUMS.txt`.
- `gh api repos/m2ux/prosiform-studio/releases/tags/v0.9.0`: not a draft, not a prerelease, named `v0.9.0`, with exactly the 24 assets above.
- `git ls-remote origin 'refs/tags/v0.9.0^{}'` returns the planned commit.
- `releases/latest` returns `v0.9.0`, and the notes' Full Changelog link compares `v0.8.2...v0.9.0`.

### 2. Integrity

- `gh release download v0.9.0 -D <empty-dir>`, then `sha256sum -c SHA256SUMS.txt` in that directory: 23 lines, each `OK`, naming every asset except `SHA256SUMS.txt`.
- Each asset's `digest` in the release API equals its `SHA256SUMS.txt` line.

### 3. Update manifests

For each `latest*.yml`:

- `version` is `0.9.0`.
- Each `files` entry names a release asset, its `size` equals that file's byte count and its `sha512` equals the base64 SHA-512 of that file.
- `path` and the top-level `sha512` match the updater payload.

| Manifest | Updater payload (`path`) | Files |
| --- | --- | --- |
| `latest.yml` | the Windows x64 `setup.exe` | both Windows `setup.exe` files |
| `latest-linux.yml` | the x86_64 AppImage | the x86_64 AppImage, the amd64 deb and the x86_64 rpm |
| `latest-linux-arm64.yml` | the arm64 AppImage | the arm64 AppImage, the arm64 deb and the aarch64 rpm |
| `latest-mac.yml` | the macOS zip | the macOS dmg and zip |

### 4. Packaged updater configuration

`resources/app-update.yml` in each package reads `provider: github`, `owner: m2ux`, `repo: prosiform-studio`.

- **Linux deb.** `dpkg-deb -x markspec_0.9.0_amd64.deb <dir>`, then read the file under `opt/Prosiform Studio/resources/`; `dpkg-deb -c` locates it.
- **Linux AppImage.** `--appimage-extract resources/app-update.yml`, run inside the disposable container.
- **Windows x64 installer.** `7z x` the `setup.exe`, then `7z x` the NSIS plugin folder's `app-64.7z` and read `resources/app-update.yml`. The arm64 installer carries `app-arm64.7z`.
- **macOS zip.** `unzip -p` reads `MarkSpec.app/Contents/Resources/app-update.yml`.

### 5. Installer icons

The reference is the Prosiform mark from I01:E00 W01, `packages/desktop/static/icon.svg` at the tagged commit, and its rasters `icon.png`, `icon.ico` and `icon.icns`.

- Linux: the deb's `usr/share/icons/hicolor/*/apps/` icons and the AppImage's `.DirIcon`.
- Windows: the icon resource of `setup.exe` and of the installed `markspec.exe`.
- macOS: the dmg's volume icon and `MarkSpec.app/Contents/Resources/icon.icns`.
- Each is compared side by side with the reference. A file shipped unchanged from the repository, such as `icon.icns`, must also hash equal.

### 6. Packaged install smoke

Disposable environments only, never the user's own profile or display. Linux runs in a `--rm` `ubuntu:22.04` container with no host home mounted and its own virtual display inside the container.

| Case | Steps | Pass |
| --- | --- | --- |
| Linux fresh install | `apt install ./markspec_0.9.0_amd64.deb`; `markspec --version`; launch, open a Markdown file, quit | Version `0.9.0`; window titled Prosiform Studio; profile created at `~/.config/MarkSpec` |
| Linux upgrade | In a new container, install `markspec_0.8.2_amd64.deb`; launch, change a preference, open a folder and save a workspace, quit; `apt install ./markspec_0.9.0_amd64.deb`; launch | `dpkg -l markspec` shows one package at `0.9.0`; `/usr/bin/markspec` resolves into `/opt/Prosiform Studio`; `/opt/MarkSpec` is gone; the preference, recent folder and workspace persist |
| Linux AppImage | Run the x86_64 AppImage with the `0.8.2` profile from the upgrade case | Starts at `0.9.0` and reads the same profile |
| Windows fresh install | Clean Windows 11 x64 snapshot; run `prosiform-studio-win-x64-0.9.0-setup.exe` | One Prosiform Studio entry in Installed apps, Start menu and desktop shortcuts named Prosiform Studio, profile at `%APPDATA%\MarkSpec` |
| Windows upgrade | Clean snapshot; install MarkSpec `0.8.2`, seed the profile as on Linux, then Help, Check for Updates | The update offers `0.9.0`, downloads it through the old name and installs over the same location; one installed-apps entry; no stale MarkSpec shortcut; the seeded profile persists |
| macOS | No disposable macOS environment | Static readback of steps 3 to 5 only; recorded as not smoke-tested |

### 7. Old-name updater path

The requests electron-updater 6.8.12 makes from a `v0.8.2` install, whose `app-update.yml` names `m2ux/markspec`:

- `https://github.com/m2ux/markspec/releases.atom` redirects to the new slug and its first entry is `v0.9.0`.
- `https://github.com/m2ux/markspec/releases/latest` with `Accept: application/json` redirects and returns `tag_name` `v0.9.0`.
- `https://github.com/m2ux/markspec/releases/download/v0.9.0/<manifest>` resolves for all four manifests, byte-identical to the release assets.
- The same path for each updater payload resolves to a file of the manifest's size.

The Windows upgrade case is the end-to-end form of this check.

### Rehearsal before the tag

The PR Build artifacts of the release change ([#104](https://github.com/m2ux/prosiform-studio/pull/104)) are built at version `0.9.0` from the same sources the tag builds. Steps 3 to 6 run on them before the tag, so a defect surfaces before anything is public. The checks on the published release still run in full. The results are in [Pre-tag verification](#pre-tag-verification).

## Pre-tag verification

Run on 2026-12-11 against the PR Build artifacts of #104 head `6cf7c853` ([run 48757649333](https://github.com/m2ux/prosiform-studio/actions/runs/48757649333)), downloaded with `gh run download` into an empty directory and assembled with `scripts/merge-release-artifacts.py <artifacts> <out> 0.9.0`, the release job's own step. Every check passes.

| Commit to tag | Value |
| --- | --- |
| Merged head of `i01/e01/develop` | [`bb32d449df041d24a50823787fc90dd52669274a`](https://github.com/m2ux/prosiform-studio/commit/bb32d449df041d24a50823787fc90dd52669274a), the merge of #104. Its tree equals that of the verified head `6cf7c853`, so this readback covers the commit the tag builds |
| Checks on that commit | All 19 check runs of #102 at `bb32d449` succeed, the five installer builds, Test, E2E and Validate website among them |

| Check | Result |
| --- | --- |
| Assembly | `merge-release-artifacts.py` at `0.9.0` exits 0: every build's manifest version is `0.9.0`, every listed asset is present, full-size and sha512-correct |
| Asset names | Exactly the 24 names of [Expected assets](#expected-assets), with no extra and none missing |
| `SHA256SUMS.txt` | 23 lines, each verified against its file; byte-identical to the candidate manifest CI assembled in the same run |
| `latest.yml` | `version` `0.9.0`; `path` the Windows x64 `setup.exe`; files the x64 and arm64 `setup.exe`, each `size` and `sha512` equal to the file; top-level `sha512` equals the payload's |
| `latest-linux.yml` | `version` `0.9.0`; `path` the x86_64 AppImage; files the AppImage, amd64 deb and x86_64 rpm, each `size` and `sha512` equal to the file |
| `latest-linux-arm64.yml` | `version` `0.9.0`; `path` the arm64 AppImage; files the AppImage, arm64 deb and aarch64 rpm, each `size` and `sha512` equal to the file |
| `latest-mac.yml` | `version` `0.9.0`; `path` the macOS zip; files the zip and dmg, each `size` and `sha512` equal to the file |
| Per-build manifests | Each of the five builds' own `latest*.yml` matches its files by `size` and `sha512` before the merge |
| `app-update.yml`, deb | `opt/Prosiform Studio/resources/app-update.yml`: `owner: m2ux`, `repo: prosiform-studio`, `provider: github` |
| `app-update.yml`, AppImage | Same three values, read with `--appimage-extract` inside the disposable container |
| `app-update.yml`, Windows | Same three values in `resources/app-update.yml` of the x64 installer's `app-64.7z` and the arm64 installer's `app-arm64.7z` |
| `app-update.yml`, macOS zip | Same three values in `MarkSpec.app/Contents/Resources/app-update.yml` |
| Icons, Linux | The deb's `usr/share/icons/hicolor/512x512/apps/markspec.png` and the AppImage's `.DirIcon` are byte-identical to `static/icon.png` |
| Icons, Windows | The x64 `setup.exe` icon resource and the installed `markspec.exe` icon resource each hold 7 frames (16 to 256 px), every frame byte-identical to a frame of `static/icon.ico` |
| Icons, macOS | The dmg's `.VolumeIcon.icns` and `MarkSpec.app/Contents/Resources/icon.icns` in the dmg and the zip are byte-identical to `static/icon.icns` |
| Linux fresh install | Disposable `ubuntu:22.04` container (`docker run --rm`, no host home or display mounted), Xvfb inside the container. `apt install ./markspec_0.9.0_amd64.deb`: `dpkg` reports `markspec 0.9.0`; the app is under `/opt/Prosiform Studio`, `/usr/bin/markspec` resolves into it and no `/opt/MarkSpec` exists; the desktop entry is named Prosiform Studio; `markspec --version` prints `Prosiform Studio: v0.9.0`; a launch runs until stopped and creates the profile at `~/.config/MarkSpec`, Crashpad included. 9 of 9 checks pass |
| Linux upgrade | A second disposable container. `markspec_0.8.2_amd64.deb` installs to `/opt/MarkSpec`; a 0.8.2 launch creates `~/.config/MarkSpec`, whose `preferences.json` is then seeded with `fontSize` 17, beside a saved workspace file. `apt install ./markspec_0.9.0_amd64.deb`: one package, `markspec 0.9.0`; `/opt/MarkSpec` is removed; `/usr/bin/markspec` resolves into `/opt/Prosiform Studio`; `preferences.json` and `dataCenter.json` are byte-unchanged and the workspace file is kept; `--version` prints `v0.9.0`; after a 0.9.0 launch `fontSize` is still 17 and `~/.config` holds only `MarkSpec`. 11 of 11 checks pass |
| Not run | Windows and macOS install smoke: no disposable Windows or macOS environment. The published-release steps 1, 2 and 7 follow the tag |

## Published release verification

Run on 2026-12-11 against the published [`v0.9.0`](https://github.com/m2ux/prosiform-studio/releases/tag/v0.9.0), downloaded with `gh release download` into an empty directory on the main disk. Steps 1, 2, 3, 4 (deb) and 7 pass.

| Check | Result |
| --- | --- |
| Tag | Annotated tag `a14c4da5`, message `Prosiform Studio v0.9.0`, pushed 11:44:56 UTC after the E2E run on `bb32d449` succeeded; `refs/tags/v0.9.0^{}` is `bb32d449df041d24a50823787fc90dd52669274a` |
| Workflow | [Release Prosiform Studio, run 48775956252](https://github.com/m2ux/prosiform-studio/actions/runs/48775956252): Validate tag, the five builds and Publish GitHub Release all succeed, finished 11:56:43 UTC |
| Release | Published 11:56:40 UTC; not a draft, not a prerelease, named `v0.9.0`; exactly the 24 expected assets |
| Latest | `releases/latest` is `v0.9.0`; the notes' Full Changelog compares `v0.8.2...v0.9.0` |
| `SHA256SUMS.txt` | 23 lines, each `OK` |
| API digests | Each asset's `digest` equals its `SHA256SUMS.txt` line |
| Update manifests | All four `latest*.yml` at `0.9.0`; every listed file's `size` and `sha512` equal the published file |
| `app-update.yml`, deb | `owner: m2ux`, `repo: prosiform-studio`, `provider: github` |
| Old-name feed | `m2ux/markspec/releases.atom` redirects and its first entry is `v0.9.0` |
| Old-name latest | `m2ux/markspec/releases/latest` with `Accept: application/json` returns `tag_name` `v0.9.0` |
| Old-name manifests | `m2ux/markspec/releases/download/v0.9.0/<manifest>` resolves for all four, byte-identical to the release assets |
| Old-name payloads | The same path serves the Windows x64 `setup.exe`, the macOS zip and both AppImages at their manifests' sizes |
| Linux fresh install | The published deb differs in bytes from the pre-tag candidate, so the smoke runs again on it. Disposable `ubuntu:22.04` container (`docker run --rm`, only the debs and the check script mounted, read-only), Xvfb inside the container: `markspec 0.9.0` under `/opt/Prosiform Studio`, no `/opt/MarkSpec`, `/usr/bin/markspec` resolves into it, desktop entry named Prosiform Studio, `--version` prints `Prosiform Studio: v0.9.0`, a launch runs until stopped, and the only profile is `~/.config/MarkSpec`. 9 of 9 checks pass |
| Linux upgrade | A second disposable container: `markspec_0.8.2_amd64.deb` installs to `/opt/MarkSpec` and its launch creates the profile, seeded with `fontSize` 17; the published 0.9.0 deb upgrades it to one package `markspec 0.9.0`, removes `/opt/MarkSpec`, leaves `preferences.json` byte-unchanged, and after a 0.9.0 launch `fontSize` is still 17 with `MarkSpec` the only profile folder. 10 of 10 checks pass |
| Not run | Windows and macOS install smoke: no disposable Windows or macOS environment |

AC3 is met on these results. The user accepted the Windows and macOS gap on 2026-12-11: on those platforms the manifests and old-name update path are verified on the published release and the packaged updater configuration on the pre-tag build, and no installer has been run.

## Withhold and rollback

- **Before publication.**
  A failed build, a missing or unexpected asset, a manifest version that disagrees with the tag, or a size or checksum mismatch fails the workflow before any release exists. The fix lands through a pull request into `i01/e01/develop`; the unpublished tag is deleted with `git push origin :refs/tags/v0.9.0` and pushed again on the fixed commit.
- **Between draft and promotion.**
  A failure in the promote step leaves a draft, invisible to the updater and the latest-release link. It is deleted, or promoted once its assets pass steps 1 to 3.
- **After publication.**
  A failed readback returns the release to draft with `gh release edit v0.9.0 --draft=true`. `releases/latest` and the feed then fall back to `v0.8.2`, so the update check stops offering `0.9.0`. A defect in the assets is fixed in a new version, `v0.9.1`: an install that already updated holds `0.9.0`, so that version is never rebuilt with different bytes.
- **Invariants.**
  No repository takes the name `m2ux/markspec`, or the redirects the shipped updater relies on end. `v0.8.2` and every earlier release stay published.

## After the release

- #102 and then #98 carry the release commit to `develop`.
- The guide's post-stable step bumps `develop` to the next development version once #98 merges.
- W03 links the Prosiform README to the live repository after this release.
