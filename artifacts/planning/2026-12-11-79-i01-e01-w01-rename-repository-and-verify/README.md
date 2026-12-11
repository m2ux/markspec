# Repository rename and live CI verification — December 2026

> Task plan · Created 2026-12-11

## Executive Summary

Rename the original GitHub repository from `m2ux/markspec` to `m2ux/prosiform-studio` in place, so its identity, issues, releases, board and branch rules carry over, and verify that required checks run under the new slug. The rename is gated on a fresh check that the slug is free and on the user's approval of the cutover window.

The repository slug is a public dependency for support links, automation and clones. Renaming in place keeps redirects for issue and release links, while hosted Actions references and project URLs need checking directly. The rebrand reaches `develop` through the I01 initiative branch, so the rename is sequenced with that merge.

## Artifacts

| Artifact | What it holds |
| --- | --- |
| [W01](w01.md) | The rename's analysis, plan, implementation, review and test parts |
| [Planned work item](../2026-12-07-77-i01-prosiform-studio-rebrand/e01/w01.md) | The work item as the initiative plan scoped it |
| [Cutover verification](../2026-12-07-77-i01-prosiform-studio-rebrand/cutover-verification.md) | The live baseline, slug references and their post-rename behaviour, the code changes the rename needs, the cutover runbook, and the rename and AC2 readbacks |
| [Validation](validation.md) | The release-link change's local website checks and where its hosted checks are recorded |
| [Agent review](agent-review.json) | The agent review record of pull request #99 |
| [Plan changes](changes.md) | Each plan change the delivery session applied or held |

## Links

| Resource | Link |
| --- | --- |
| Epic | [I01:E01 Repository Cutover #79](https://github.com/m2ux/prosiform-studio/issues/79) |
| Initiative | [I01 Prosiform Studio Rebrand #77](https://github.com/m2ux/prosiform-studio/issues/77) |
| Initiative review | [Prosiform Studio #98](https://github.com/m2ux/prosiform-studio/pull/98) |
| Task pull request | [Prosiform Studio #99](https://github.com/m2ux/prosiform-studio/pull/99) |
| Epic review | [Prosiform Studio #102](https://github.com/m2ux/prosiform-studio/pull/102) |
| Arising issue | [Prosiform Studio #100](https://github.com/m2ux/prosiform-studio/issues/100) |
| Project board | [Markdown Management](https://github.com/users/m2ux/projects/20) |
