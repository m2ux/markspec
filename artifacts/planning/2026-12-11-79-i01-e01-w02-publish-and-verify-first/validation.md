# W02 Validation

The checks of the release version change on `i01/e01/w02-publish-and-verify-first`, and the pre-tag readback of its PR Build artifacts. The readback of the published release is in the [release verification record](../2026-12-07-77-i01-prosiform-studio-rebrand/release-verification.md#ac3-verification).

## Lockfile

Revision `e273fd5d`. `pnpm install --lockfile-only --ignore-scripts` leaves `pnpm-lock.yaml` unchanged: the lockfile records no application version.

## Local website checks

Revision `e273fd5d`, in `packages/website`.

| Check | Result |
| --- | --- |
| `pnpm run docs:index` | 36 pages written to `public/docs-index.json`, the 0.9.0 section among them |
| `test:markdown` | 4 of 4 pass |
| `test:downloads` | 9 of 9 pass |
| `test:project-info` | 4 of 4 pass |
| `lint` | No findings |
| `type-check` | No errors |
| Prettier on the changed Markdown and JSON | Unchanged |

## Release pipeline

Revision `e273fd5d`. `scripts/test-release-pipeline.py`: 15 of 15 pass.

The desktop unit suite does not run locally in this worktree: its `node_modules` links resolve into the main checkout, outside Vite's allowed file roots, so suites importing CSS fail to load. The pull request's Test job runs it.

## Pull request checks

Head `6cf7c853` of [#104](https://github.com/m2ux/prosiform-studio/pull/104): all 13 check runs succeed.

| Workflow | Checks | Run |
| --- | --- | --- |
| Lint | lint | [48757649426](https://github.com/m2ux/prosiform-studio/actions/runs/48757649426) |
| Test | test on ubuntu-latest and windows-latest, the desktop unit suite among them | [48757649325](https://github.com/m2ux/prosiform-studio/actions/runs/48757649325) |
| E2E | e2e | [48757649312](https://github.com/m2ux/prosiform-studio/actions/runs/48757649312) |
| PR Build | Linux x64 and arm64, Windows x64 and arm64, macOS x64 at `0.9.0`; Validate candidate updater metadata; artifact links comment | [48757649333](https://github.com/m2ux/prosiform-studio/actions/runs/48757649333) |
| Validate website | validate | [48757649206](https://github.com/m2ux/prosiform-studio/actions/runs/48757649206) |
| Validate Licenses | validate-licenses | [48757649293](https://github.com/m2ux/prosiform-studio/actions/runs/48757649293) |

## Pre-tag readback

The PR Build artifacts of `6cf7c853` read back against the release plan. Results are in the [release verification record](../2026-12-07-77-i01-prosiform-studio-rebrand/release-verification.md#pre-tag-verification).
