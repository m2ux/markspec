# Verification

Source revision `d71063576620ba3a2643e0cd00001f1feb0c4854`.

## Electron hover checks

All seven focused tests passed on private Xvfb. A Markdown folder link showed the immediate children with folders first. Hovering a subfolder and then a text file opened consecutive panes. An empty folder showed its empty state, and an unquoted YAML folder path opened the same folder listing. The config path, pane sizing, Markdown, web link, and tooltip regression cases passed.

## Desktop unit tests

The desktop suite passed with 1,821 tests and two skips. The resolver tests covered both literal and percent-encoded hash characters, empty folders, immediate entries, folder-first ordering, and a bounded 200-entry preview.

## Build and static checks

The unpacked production build, typecheck, lint, and whitespace checks passed. The build validated all 14 locales.

## Release verification

The v0.7.0 build at `3ce061481311c910f39933b862bc40575262a3be` passed the Electron folder-hover test with [PR #51](https://github.com/m2ux/markspec/pull/51) included. The angle-bracketed link to the relative `shared files` directory listed `Notes.md`. The same run verified folder ordering, the empty-folder message, and nested previews. Issue #49 closed with PRs #50 and #51 recorded in Development.
