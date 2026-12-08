## Overview

Show when each `pf` command started in the Bundle Output pane so users can tell runs and retries apart.

Target: `release/v0.8.0`

## Problem

- Bundle Output lists commands in order but shows no wall-clock time. Identical commands in the history are hard to match to a reported run or retry.
- A bundle run can launch several commands, and some choice-discovery output is buffered before delivery. The run time and the time a row appears can both differ from the command’s launch time.

## Proposal

- **Show a local timestamp before each command.** Use the format `15:33:29.310 › pf …`, with a theme-aware teal accent on the timestamp. Show the prefix on both expanded and collapsed command rows.
- **Capture the time at invocation.** Set the timestamp in the main process immediately before launching each `pf` process. Keep it with the command event through delivery and rendering. Standard output, standard error, and their copy controls use the original response text.

## Acceptance Criteria

- [x] **AC1.** Each visible command row begins with `HH:mm:ss.SSS › ` in local 24-hour time, including zero-padded hours and milliseconds, as verified by a formatting check and an Electron test.
- [x] **AC2.** Each command, including choice-discovery commands and retries, displays its own launch time even if output is buffered. The same time remains visible when the row is collapsed or the pane is reopened, as verified by the Bundle Output integration test.
- [x] **AC3.** The timestamp is readable in light and dark themes, including dimmed command history, and each row remains keyboard-expandable. JSON formatting and copied response text preserve the original payload, as verified by the existing Electron coverage and a visual check.

## References

- **R1.** Each invocation emits a command event immediately before starting `pf`. [Command event and invocation](https://github.com/m2ux/markspec/blob/3d5502fade2ac4712e7be217b87e6ac5271fc236/packages/desktop/src/main/bundles/generate.ts#L346)
- **R2.** The v0.8.1 follow-up documents the shipped command pane behavior. [Bundle Output follow-up](https://github.com/m2ux/markspec/pull/88)
- **R3.** The planning record covers event capture, presentation, and verification. [Hotfix implementation plan](https://github.com/m2ux/markspec/blob/engineering/artifacts/planning/2026-12-08-94-f15-bundle-output-timestamps/implementation.md)
- **R4.** The fix merged into the stable branch and shipped in v0.8.2. [PR #95](https://github.com/m2ux/markspec/pull/95) · [MarkSpec v0.8.2](https://github.com/m2ux/markspec/releases/tag/v0.8.2)
