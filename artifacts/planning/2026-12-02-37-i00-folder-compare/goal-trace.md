# Goal Trace

Each clause of the confirmed [goal](goal.md) traced to the initiative criteria that make it true, the epics that deliver them and the epic criteria behind them, followed by the review of the drafts on 2026-12-02.

## Trace Table

| Goal clause | Initiative criteria | Epics | Epic criteria | Source requirement |
| --- | --- | --- | --- | --- |
| 1. Two folders compared in one view | AC1 | E01, E02 | E01 AC1; E02 AC1, AC2, AC12 | Goal, clause 1 |
| 2. Each change located by folder, file and heading section | AC2, AC3 | E00, E01, E02 | E00 AC1, AC3, AC4, AC5, AC6; E01 AC1, AC2, AC3; E02 AC2 | Goal, clause 2 |
| 3. Selection sets the scope | AC4 | E01, E02 | E01 AC4; E02 AC3, AC5 | Goal, clause 3 |
| 4. Unchanged content can be masked | AC5, AC6, AC7 | E01, E02 | E01 AC5, AC6; E02 AC8, AC9 | Goal, clause 4 |
| 5. Differences shown as rendered Markdown | AC8, AC9, AC10 | E00, E02 | E00 AC2, AC7, AC8; E02 AC4, AC6, AC7, AC10, AC11 | Goal, clause 5 |
| 6. The user guide describes folder compare | AC11 | E02 | E02 AC13 | Goal, clause 6 |

Every clause has a criterion, every initiative criterion is cited by an epic row, every epic criterion is cited by a task row, and no criterion traces to no clause.

## Findings

Grouped by area. Each was resolved in the drafts before any issue was created.

### Scope

- **F1. No documentation row. High.**
  Feature commits in this repository update the end-user guide, as [`97d9edcb`](https://github.com/m2ux/markspec/commit/97d9edcb885404a1061355fde4716c286be9587d) did for `packages/website/content/docs/end-user/BASICS.md`, and the drafts held no row for it.
  Resolution, decided by the user: goal clause 6, initiative AC11, and one task with one criterion in the compare-view epic, which now holds 6 rows and 13 criteria.
- **F7. No time bound. Medium.**
  No criterion measured how long a comparison of large folders takes, and no baseline exists to set a threshold from.
  Resolution, decided by the user: stated as a non-goal of the initiative.

### Criteria

- **F2. A criterion the default state contradicts. High.**
  Initiative AC1 said the view "lists each Markdown file found in either folder exactly once", while `e01/w02.md` line 24 states "The mask starts on", which hides unchanged files.
  Resolution: AC1 reads "with nothing masked", and the compare-view epic gained AC12 for the mask-off state, covered by the mask-switch row.
- **F6. Counts in initiative criteria. Low.**
  The format check reported "AC1 carries a count (two)" and the same for AC2 and AC10.
  Resolution: the three criteria were reworded without the figure.

### Threats

- **F3. A failed read shown as no change. Medium.**
  The change-tree criterion listed the statuses unchanged, modified, added, removed and moved, leaving a file that cannot be read with no status of its own.
  Resolution: an unreadable status in E01 AC1 and in the scan's work item, with a unit case.

### Changed Surface

- **F4. Locale files outside the declared files. Medium.**
  Feature commits edit every locale file, as [`0c27948b`](https://github.com/m2ux/markspec/commit/0c27948beadab153b43a8f1a22fd000129594e06) did, and `packages/desktop/test/unit/specs/locale-validation.spec.ts` line 93 validates them, while the view tasks declared the English file alone.
  Resolution: the four view tasks that add strings declare all fourteen locale files.
- **F5. A continuous-integration check the test rows omitted. Low.**
  `.github/workflows/muya-circular.yml` checks the editor package for circular imports, and the section-diff work items named only the unit suite, lint and type check.
  Resolution: the three work items' test rows run the circular-dependency check.

## Watched

No change to the plan; each is named in a work item's Analysis or is outside this board.

- Open issues outside this board change components the compare view also changes, such as the document area's host component. A task rebases on whatever has landed.
- The desktop type check reads the editor package's built declarations, which continuous integration regenerates.
- End-to-end specs cannot drive native folder pickers; the command's work item starts by finding how existing specs open a folder.
