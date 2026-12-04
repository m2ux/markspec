# Verification

Revision [0d130c1c](https://github.com/m2ux/markspec/commit/0d130c1c0802b55853a414c3976be919d744b0d4) targets `develop` at `f13e6d5d`.

## T1 Linux Inotify Counts

Launch the unpacked Electron builds with fresh profiles and native watches. Add a second root to the same window. The fixture has 30 branches and 450 Markdown files per root. Count inotify watch descriptors in the Electron main process through Linux `/proc/<pid>/fdinfo`.

| Workspace view | Develop | On-demand |
| --- | ---: | ---: |
| Two roots with branches collapsed | 968 | 7 |
| One branch expanded | 968 | 23 |
| Branch collapsed again | 968 | 7 |
| Other root selected | 968 | 7 |

## T2 Desktop Regressions

The desktop unit suite passed 1,823 tests, with two skips. It covers shallow directory scans, closing retired watches, rejecting old events, and retaining the file-watch observer.

The Electron run passed 39 of 40 tests. The Save As test read a recovery file before it was available in that run. It passed all three isolated reruns on the same revision.

Passing Electron checks include refreshing external changes in collapsed and inactive directories, restoring expanded branches, Quick Open and full-text search across roots, revealing a nested file, moving through a symlink workspace, and observing edits and deletions for open files.

## T3 Build and Static Checks

The unpacked build, typecheck, lint, and whitespace checks passed. Lint reported 155 warnings and zero errors. The development app launched with the configured Electron sandbox helper in a private X11 display.
