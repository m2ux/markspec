# F08 Verification

Tested [`79fc22cb`](https://github.com/m2ux/markspec/commit/79fc22cbd0087e287053eec631c3b250c9ebaac6) against `develop` at `e1b01154`. The Electron run used Linux and a private Xvfb display.

## Workspace Files and Menu

The workspace and menu specs cover the standalone menu, its three command labels, and the first-save filename `markspec.workspace`. The file scenarios cover Save As, reopening two layouts from a fresh profile, and reopening a project after moving its workspace files and folders together.

The scenarios also exercise pane placement and focus, folder selection, Split View, tab-bar visibility, built-in preferences, unavailable paths, and recovery of the source window's dirty and untitled tabs. They verify saving back to the same file after restart and rejecting an unsupported workspace version while preserving open windows and preferences.

## Panes and Session Recovery

The Electron run combines `workspace-files.spec.ts`, `menu-sanity.spec.ts`, `document-panes.spec.ts`, `split-preview.spec.ts`, `session-recovery-single.spec.ts`, and `session-recovery-multi.spec.ts`. The shared layout round-trip check compares the preferred outline width, sidebar and tab-bar state, and native geometry before and after reopening.

Result **44 passed**.

## Desktop Unit Tests

`pnpm test:unit` exercised the desktop suite, including workspace format validation. The workspace tests exercised malformed documents, unsupported versions, and the filtering of app-level preferences and session paths from workspace files.

Result **1,833 passed, 2 skipped**.

## Build and Static Checks

- `pnpm build:unpack` built the desktop application and validated 14 locale files.
- `pnpm lint` completed with 0 errors and 155 warnings.
- `pnpm typecheck` completed successfully.
- `git diff --check origin/develop...HEAD` completed successfully.
