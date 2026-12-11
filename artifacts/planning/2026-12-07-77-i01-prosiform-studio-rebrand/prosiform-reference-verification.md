# Prosiform Reference Verification

W03 updates the Prosiform README's recommendation of the editor to its current name and repository, for AC4.

## Change

| Item | Value |
| --- | --- |
| Pull request | [m2ux/prosiform#999](https://github.com/m2ux/prosiform/pull/999), `w03-prosiform-studio-link` into `main` |
| Merge commit | [`f7bdf86c`](https://github.com/m2ux/prosiform/commit/f7bdf86c4d0ef175ee30e926adf59c2576b786e0) |
| Diff | `README.md` line 43, one line: `[MarkSpec](https://github.com/m2ux/markspec)` becomes `[Prosiform Studio](https://github.com/m2ux/prosiform-studio)`; the rest of the sentence stands |

## Review

One pass, clean. The recommendation keeps its purpose, managing Prosiform's linked Markdown, which the published `v0.9.0` does. `git grep -i markspec` finds no other mention in `m2ux/prosiform`.

## Readback

Run on 2026-12-11 after the merge.

| Check | Result |
| --- | --- |
| Default-branch README | `main` line 43 reads `Use of [Prosiform Studio](https://github.com/m2ux/prosiform-studio) for managing Prosiform’s linked Markdown files is strongly recommended.` |
| Other mentions | None of `MarkSpec` |
| Link | `https://github.com/m2ux/prosiform-studio` returns 200 with no redirect |
