# Rebrand Review Rounds

## Round 1

Reviewed the integration diff from `e7ec541ad45b3dd104d4baebd25f2b5f776cc2e9` to `25c263203affddbb66e61a9a7020648f4144a604` against the six epic criteria. Compared package and updater outputs with their consumers, checked profile selection and visible desktop identity, and rendered the edited website documentation. [Original integration diff](https://github.com/m2ux/markspec/compare/e7ec541ad45b3dd104d4baebd25f2b5f776cc2e9...25c263203affddbb66e61a9a7020648f4144a604)

| Severity | Finding | Fix and verification |
| --- | --- | --- |
| Blocking | The release merger accepted swapped Linux channels, a macOS manifest without an update ZIP, and an Apple Silicon artifact set with no manifest. | Each channel now validates the payload and fallback against its platform build. Five passing tests cover valid merges, an absent optional build and the three rejected inputs. [Updater tests](https://github.com/m2ux/markspec/blob/f90ff817636eb350a12e96f7c0bc7f37a9591b80/scripts/test-merge-release-artifacts.py#L66) |
| Nonblocking | The Windows shell registration referenced `resources/icons/md.ico`. The installer archive places `md.ico` directly under `resources`. | Explorer now reads the installed icon path. The default icon regression test checks the quoted path for install directories containing spaces. [Windows association test](https://github.com/m2ux/markspec/blob/f90ff817636eb350a12e96f7c0bc7f37a9591b80/packages/desktop/test/unit/specs/windows-file-association.spec.ts#L53) |
| Nonblocking | The bundle generation error for missing `pf` displayed MarkSpec. | The displayed error uses the shared product name. Checked the error through the generation result and renderer transcript. [Bundle generation](https://github.com/m2ux/markspec/blob/f90ff817636eb350a12e96f7c0bc7f37a9591b80/packages/desktop/src/main/bundles/generate.ts#L321) |
| Nonblocking | The release guide counted build diagnostics and required Apple Silicon assets. The installation guide omitted the Rosetta path and described in-app updating for every format. | The guides list the actual release inventory, Rosetta option, and formats with in-app updates. The regenerated search index contains the revised pages. [Release guide](https://github.com/m2ux/markspec/blob/f90ff817636eb350a12e96f7c0bc7f37a9591b80/packages/website/content/docs/dev/RELEASE.md#L79) · [Installation guide](https://github.com/m2ux/markspec/blob/f90ff817636eb350a12e96f7c0bc7f37a9591b80/packages/website/content/docs/end-user/INSTALLATION.md#L18) |

## Round 2

Reviewed the three fix commits and checked how the bundle error reaches the renderer and how the build and release workflows use the same merger. The five manifest tests, fourteen targeted desktop tests, full local desktop unit suite, local lint and type check, and seventeen website tests passed. The rendered documentation check found zero new failures across 378 internal links and fragments. No further review findings. [Fix diff](https://github.com/m2ux/markspec/compare/25c263203affddbb66e61a9a7020648f4144a604...f90ff817636eb350a12e96f7c0bc7f37a9591b80)

The rebuilt x64 Windows installer contains `resources/md.ico` at the registered path. Its update channel points to the x64 setup executable. [Windows x64 artifact](https://github.com/m2ux/markspec/actions/runs/48054742757/artifacts/16165368444)

The hosted updater job passed all five regression tests and verified the outputs of the five required platform builds. The downloaded artifact contains four updater channels and 23 checksum entries. The x64 Windows installer, blockmap, and portable ZIP match their published checksums. [Validation job](https://github.com/m2ux/markspec/actions/runs/48054742757/job/147441704698) · [Combined manifest](https://github.com/m2ux/markspec/actions/runs/48054742757/artifacts/16163909236)

All checks passed on the fixed commit. The full desktop end-to-end suite reported 781 passed and six skipped. [Desktop end-to-end job](https://github.com/m2ux/markspec/actions/runs/48054742444/job/147437231276)
