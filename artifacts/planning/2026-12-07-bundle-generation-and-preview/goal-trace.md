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
