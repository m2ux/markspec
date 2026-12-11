# Prosiform Studio 0.10.0 development version

[Issue #110](https://github.com/m2ux/prosiform-studio/issues/110) sets the development version after the [0.9.0 release](https://github.com/m2ux/prosiform-studio/releases/tag/v0.9.0). The change covers the root and desktop manifests on `develop`.

## Lockfile and manifests

Verify that `package.json` and `packages/desktop/package.json` both declare `0.10.0-dev`. Run `pnpm install --lockfile-only --ignore-scripts` and `git diff --exit-code -- pnpm-lock.yaml`.

Both manifests declare `0.10.0-dev` at [a5f69d5](https://github.com/m2ux/prosiform-studio/commit/a5f69d5f60a234abde13f3b4a1c82ffbe1c008c5). The lockfile check passed with pnpm 10.33.4 and left `pnpm-lock.yaml` unchanged.

## Lint and typecheck

Run `pnpm run lint` and `pnpm run typecheck` in the delivery worktree.

Both passed on the delivery tree. Lint reported 156 warnings and zero errors. The commit changes only the two version fields.

## PR Build installers

Read the PR Build artifacts for the delivery revision. Check for `0.10.0-dev` in the Linux, Windows and macOS installer filenames. AC1 also requires both manifests to carry that version on `develop` after merge.

[PR #111](https://github.com/m2ux/prosiform-studio/pull/111) passed [PR Build](https://github.com/m2ux/prosiform-studio/actions/runs/48810981096) at `a5f69d5f60a234abde13f3b4a1c82ffbe1c008c5`. The [candidate manifest artifact](https://github.com/m2ux/prosiform-studio/actions/runs/48810981096/artifacts/16537768122) lists these installers in `SHA256SUMS.txt`:

| Target | Installer |
| --- | --- |
| Linux x64 | `prosiform-studio-linux-x86_64-0.10.0-dev.AppImage` |
| Linux arm64 | `prosiform-studio-linux-arm64-0.10.0-dev.AppImage` |
| Windows x64 | `prosiform-studio-win-x64-0.10.0-dev-setup.exe` |
| Windows arm64 | `prosiform-studio-win-arm64-0.10.0-dev-setup.exe` |
| macOS x64 | `prosiform-studio-mac-x64-0.10.0-dev.dmg` |

All four updater manifests declare `0.10.0-dev`. The candidate updater metadata check passed.
