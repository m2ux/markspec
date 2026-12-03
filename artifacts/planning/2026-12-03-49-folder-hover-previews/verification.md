# Verification

Source revision `d71063576620ba3a2643e0cd00001f1feb0c4854`.

## Electron hover checks

All seven focused tests passed on private Xvfb. A Markdown folder link showed the immediate children with folders first. Hovering a subfolder and then a text file opened consecutive panes. An empty folder showed its empty state, and an unquoted YAML folder path opened the same folder listing. The config path, pane sizing, Markdown, web link, and tooltip regression cases passed.

## Desktop unit tests

The desktop suite passed with 1,821 tests and two skips. The resolver tests covered both literal and percent-encoded hash characters, empty folders, immediate entries, folder-first ordering, and a bounded 200-entry preview.

## Build and static checks

The unpacked production build, typecheck, lint, and whitespace checks passed. The build validated all 14 locales.
