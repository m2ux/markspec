# Verification

F05 head `0cc166ecf7d442d131c100a0bcfb87dc5c9639e4` targets `develop` at `9a771a772b9fb77d2c56183aac493cdb0e490892`. The head's tree matches the combined preview and pane rotation build at `662f01c03280bf9774467ae19c3c66145d9302ba`.

## T1 Pane rotation

All 22 Electron scenarios passed on the matching combined build. The rotation test swapped both halves and ran a full four-click quarter cycle. It verified the resulting order, tab groups, and focus. The same build passed the Markdown and GitHub preview, sign-in, folder styling, and whitelist settings checks.

The rotation scenario also passed against a fresh app build from the F05 worktree.

## T2 Desktop checks

The desktop unit suite passed 1,830 tests. The pane unit test verified that empty positions, tab groups, and focus follow the active folder's pane rotation and that other folders retain their assignments. The isolated Electron build, validation of all 14 locales, lint, typecheck and whitespace checks passed.
