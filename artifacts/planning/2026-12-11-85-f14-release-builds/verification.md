# F14 verification

Results for [MarkSpec #96](https://github.com/m2ux/markspec/pull/96) at head `da29ca71fe4519aff3735af3fc79f70fd70ade61` against `develop` at `e7ec541ad45b3dd104d4baebd25f2b5f776cc2e9`.

## T1

Workflow matrix check, `scripts/test-release-pipeline.py` class `BuildMatrices`. It reads `.github/workflows/release.yml` job `build` and `.github/workflows/build.yml` job `run-on-pr-head` and requires each matrix to list exactly `linux-x64`, `linux-arm64`, `windows-x64`, `windows-arm64` and `macos-x64`, in that order. Each entry's platform and architecture must match its name, and the macOS entry must run on an Intel runner.

- Local run: 7 tests passed.
- CI: [Release Check, Release pipeline job](https://github.com/m2ux/markspec/actions/runs/48718348090/job/149758342250) passed.

## T2

The pull request's [PR Build run](https://github.com/m2ux/markspec/actions/runs/48718347949) scheduled five installer jobs, linux-x64, linux-arm64, windows-x64, windows-arm64 and macos-x64 on `macos-15-intel`, and no Apple silicon job. All five passed, and the artifact comment job ran after them.

## T3

Release job graph check, `BuildMatrices.test_release_publishes_once_every_build_passes`. The `build` job carries no `continue-on-error`, and the `release` job needs `build` with no `if` condition, so GitHub Actions starts publishing as soon as all five builds succeed and skips it when any fails. Passed locally and in the [Release pipeline job](https://github.com/m2ux/markspec/actions/runs/48718348090/job/149758342250).

## T4

Artifact merge test, class `ReleaseAssembly`. Synthetic artifacts named as `packages/desktop/electron-builder.yml` and the build scripts name them are assembled by `scripts/merge-release-artifacts.py`.

- The release directory holds exactly 25 files: the 19 installers and blockmaps, `latest.yml`, `latest-mac.yml`, `latest-linux.yml`, `latest-linux-arm64.yml`, `builder-debug.yml` and `SHA256SUMS.txt`.
- `latest.yml` lists both Windows installers with the x64 legacy path, and `latest-mac.yml` lists the x64 zip and DMG.
- `SHA256SUMS.txt` lists every other file in byte order with its SHA-256.
- Dropping any one of the five builds, a manifest for another version, or an asset that does not match its manifest is refused.

Passed locally and in the [Release pipeline job](https://github.com/m2ux/markspec/actions/runs/48718348090/job/149758342250).

## T5

Inspection of [the release guide at the head](https://github.com/m2ux/markspec/blob/da29ca71fe4519aff3735af3fc79f70fd70ade61/packages/website/content/docs/dev/RELEASE.md#installer-builds). The Installer builds section lists the five automatic builds and states that publishing starts once all five pass. It gives `pnpm run build:mac:arm64` as the on-demand native Apple silicon packaging command, run on an Apple silicon Mac. It directs Apple silicon Macs to `markspec-mac-x64-<version>.dmg` under Rosetta 2, with `softwareupdate --install-rosetta --agree-to-license` to install Rosetta 2 beforehand. The asset checklist lists 25 assets with no macOS arm64 files.

## Other checks

Lint, unit tests on Ubuntu and Windows, E2E and the validate job passed on the same head.
