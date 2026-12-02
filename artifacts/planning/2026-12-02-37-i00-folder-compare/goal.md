# Goal

The goal the user confirmed on 2026-12-02 for the folder-compare initiative, as clauses each of which someone could observe. The initiative's acceptance criteria answer to these clauses.

## Clauses

1. **Two folders compared in one view.**
   Both folders open in one compare view inside MarkSpec, in place of a line diff of raw Markdown run outside the app.
2. **Each change located by folder, file and heading section.**
   Every change is listed under its folder, file and heading as modified, added or removed, and counts roll up to the file and the folder.
3. **Selection sets the scope.**
   Selecting a folder, file or section narrows the view to the changes inside it.
4. **Unchanged content can be masked.**
   One switch hides unchanged folders, files and sections, and each hidden run leaves a count that expands on request.
5. **Differences shown as rendered Markdown.**
   Changed sections appear rendered, old beside new, with the changed words marked. Sources that render alike, such as a re-wrapped paragraph, show no difference.
6. **The user guide describes folder compare.**
   The end-user documentation explains how to start a comparison and read it. Added from the goal review on 2026-12-02.

## Design Detail Under a Clause

- Move and rename detection belongs to clause 2: equal content at a different heading path or file path is reported as moved.
- Masking runs of unchanged blocks inside a changed section belongs to clause 4. No criterion requires it; the mock-up shows it.

## Excluded

- Comparing a folder with a git revision. The user dropped this clause on 2026-12-02.
- Applying, merging or reverting a change from the compare view.
- A time bound on comparing large folders. Stated as a non-goal from the goal review on 2026-12-02.

## Lanes

A lane index on board 20 marks the model class a task's delivery session needs.

| Lane | Model class | Rows |
| --- | --- | --- |
| 1 | Most capable: algorithm design and rendered-DOM work | E00 W01, E00 W02, E00 W03, E02 W03, E02 W05 |
| 2 | Mid: follows patterns already in the app | E01 W01, E01 W02, E02 W01, E02 W02, E02 W04, E02 W06 |

## Decisions

| Date | Decision | Answer |
| --- | --- | --- |
| 2026-12-02 | Scale of the work | Feature-scale: planned from a confirmed goal, with no proposal issue. |
| 2026-12-02 | Goal clauses | Clauses 1 to 5 accepted; the git-revision clause dropped. |
| 2026-12-02 | Home of planning records | A new `engineering` branch on m2ux/markspec, checked out at `.engineering` and pushed to the `fork` remote. |
| 2026-12-02 | Theme and board | Theme Markdown Management, label `theme:markdown-management`, [board 20](https://github.com/users/m2ux/projects/20). |
| 2026-12-02 | Lanes | Two lanes as mapped above. |
| 2026-12-02 | Review finding 1, user guide | Accepted: clause 6, one initiative criterion, and one task with one criterion in the compare-view epic. |
| 2026-12-02 | Review finding 2, time bound | Accepted: stated as a non-goal; no threshold criterion. |
| 2026-12-02 | Epic priority | E00 2, E01 2, E02 1, as the dependency check proposed. |
| 2026-12-02 | Initiative priority | 1, the only ranked initiative on board 20, so it is In Progress with E00 and E01 Ready. |
