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

Pending.

## Pre-tag readback

Pending.
