# Verification

Source revision `e60faea690fe941d2d9bdf7bc4c1852107bca69b`.

## T1. Electron hover checks

The baseline run on private Xvfb measured both the short Markdown and wide TOML previews at 750 px in a 988 px document area. The wide preview’s scrollbar and corner had a different computed background from the pane. The scrollable text extended past the background of the text block.

On the fix, all four hover-preview tests passed on private Xvfb. With a docked file pane on the left and outline on the right, the short Markdown preview used less than the page width. The wide TOML preview used the document area minus two 16 px margins and resized with the window. At the end of the horizontal scroll range, the text surface, scrollbar, and corner had the same computed background as the pane. The nested Markdown, syntax highlighting, and web-card cases also passed.

## T2. Desktop unit tests

The desktop suite passed with 1,816 tests and two skips. Vitest’s local file allowance included the worktree’s shared dependencies.

## T3. Build and static checks

The unpacked production build, typecheck, lint, and whitespace check passed. ESLint reported existing warnings and zero errors.
