# Verification

Source revision `9750fd49f65c1bccc359310f329b53c19aa81925` uses the merged tooltip timing from #44 and includes the layout revision from #46.

## Electron hover checks

All six focused tests passed on private Xvfb. Starting from a Markdown link, the tests followed a JSON array value, an unquoted YAML value, and a TOML string into a Markdown file. The target used a space, `#`, and literal `%20` in its filename. The original config text and syntax tokens remained visible. Keys, comments, and a missing filename opened no pane.

The same run covered pane sizing between docked side panes, horizontal scrolling, reading and editing previews, web and Mermaid links, and tooltip fallback.

## Desktop unit tests

The full desktop suite passed with 1,819 tests and two skips. The resolver covered absolute and relative paths, missing files, directories, URL strings, and literal filename characters.

## Build and static checks

The production build, typecheck, lint, and whitespace checks passed. Dependency licence validation passed for the workspace’s YAML parser and the TOML parser.
