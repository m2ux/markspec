# Goal Trace and Delivery Review

| User Goal | Initiative | Epic Criteria | Evidence |
| --- | --- | --- | --- |
| Generate a bundle from a right-clicked link | AC1 | E00 AC1, AC2, AC5 | Link-surface Electron fixtures and real `pf` generation |
| Set a plain or templated output root | AC2 | E00 AC3, AC4 | Settings restart, path validation, and concurrent generation |
| Add the bundle folder to the rail | AC3 | E00 AC6 | Actual published run folder shown as a normal folder |
| Use installed `pf` and handle its results | AC1, AC6 | E00 AC5, AC7 | Packaged app discovery, successful dispatch fixture, and error paths |
| Answer multiple picks for one command | AC4 | E01 AC1–AC5 | Real diagnostic fixture, selection UI, ledger, and cancel/retry coverage |
| Preview every generated bundle in the current view | AC5 | E00 AC8, AC9 | Same-view tabs for entry and dispatches, single-to-dual and dual-to-quad expansion, and quad wrap |

## Delivery Order

- Bundle Generation delivers the complete path for a link with all required selections already supplied. Bundle Choices extends that path with the chooser.
- Each task consumes the preceding task's link context, destination, or run result.
- The user approved Backlog publication, sequential delivery with no lanes, and priorities 2 for Bundle Generation and 1 for Bundle Choices.
- The dependency check found no unresolved task links or within-epic joins. The choices epic extends the generation service and pane handoff after the generation epic lands.

## Implementation Verification

Initial implementation head [`2f5199745`](https://github.com/m2ux/markspec/commit/2f5199745a4722e0805892c0c745a418da71653b). Electron verification used Linux and installed `pf` 0.40.2.

| Check | Result |
| --- | --- |
| Desktop unit suite | 1,847 passed, 5 skipped. The focused bundle tests passed again after the final CLI path changes. |
| Muya editor and link unit tests | 296 passed. |
| Installed CLI and pane preview | Cancelled a two-group prompt, completed the same link with two picks, verified the ledger and rail entry, opened every generated bundle as a tab, and expanded from single to dual and dual to quad. |
| Pane, folder rail, and Settings regressions | 34 Electron scenarios passed, including bundle generation. A final focused run passed bundle generation and saving and reopening a validated output template. |
| Static checks | Desktop build and typecheck passed. Locale validation covered 14 locales. Desktop lint had zero errors and 153 warnings. Changed Muya files passed lint. |

## Review Fix Verification

Review fixes are at [`728c0d29d`](https://github.com/m2ux/markspec/commit/728c0d29d18952fe7ff9d977107c18e5b0294152).

| Check | Result |
| --- | --- |
| Source Link and Pane Behavior | Source Mode resolves references outside code fences and recognizes multiline links. Opening in a background view restores held tabs to their pane. |
| Real Prosiform and Output Paths | The required-`pf` Electron test resolves two picks for a filename with `#`, verifies the ledger and opened bundle tabs, and confirms cancellation leaves the configured output directory absent. |
| CI Runtime | The pinned wheel checksum matches the published asset. The bundle integration test passed with the wheel installed in an isolated Python 3.13 environment and the CI flag requiring the CLI. |
| Local Tests | 1,851 desktop unit tests, 299 Muya tests, and 35 Electron scenarios passed. The desktop build and typecheck passed. |
