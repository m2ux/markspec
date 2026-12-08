# Desktop and Packaging Validation

The [current candidate](https://github.com/m2ux/markspec/commit/ef4af05f7e351e8052aa19a054791e75f873e3bf) integrates the desktop rebrand with the v0.9.0 development base. [Pull request #84](https://github.com/m2ux/markspec/pull/84)

## v0.9.0 Development Integration

The epic base is at `e7ec541a`. Both package manifests use version `0.9.0-dev` and the desktop displays Prosiform Studio. The pinned Prosiform SVG retains blob `b14945342b62165bfa601c4c93fa242002e8d887`.

The desktop typecheck and build passed, along with all three startup checks. The reading-mode Cancel-and-Save test passed ten repetitions with the synchronization fix from the epic base. [PR Build](https://github.com/m2ux/markspec/actions/runs/48037170429) · [Desktop E2E](https://github.com/m2ux/markspec/actions/runs/48037170334)

The checksum-verified v0.8.0 Debian package and rebuilt candidate opened the same seeded `MarkSpec` profile. The candidate reported Prosiform Studio in its launcher, title, About dialog and CLI, retained the preferences and stored Crashpad inside that profile. The launcher PNG, window PNG, SVG and license match their respective source files. The candidate Debian SHA-256 is `2a7d048a2886dd441276863dd9036c27dd3f98b537f444759df19cf7223bebf1`.

Hosted unit, lint and license checks passed. Both Windows executables and NSIS installers contain all seven source ICO frames. The macOS bundle and disk-image volume use the source ICNS, and Foundation reported the display name Prosiform Studio. [Unit](https://github.com/m2ux/markspec/actions/runs/48037170367) · [Lint](https://github.com/m2ux/markspec/actions/runs/48037170474) · [Licenses](https://github.com/m2ux/markspec/actions/runs/48037170445) · [Windows x64](https://github.com/m2ux/markspec/actions/runs/48037170429/artifacts/16157621014) · [Windows arm64](https://github.com/m2ux/markspec/actions/runs/48037170429/artifacts/16157980952) · [macOS](https://github.com/m2ux/markspec/actions/runs/48037170429/artifacts/16157413801) · [Display name](https://github.com/m2ux/markspec/actions/runs/48037170429/job/147376798070)

All five package jobs passed. The manifest contained four updater YAML files and 23 checksums. Every downloaded Windows and macOS installer, archive and blockmap matched it. [Manifest check](https://github.com/m2ux/markspec/actions/runs/48037170429/job/147381661340) · [Candidate manifest](https://github.com/m2ux/markspec/actions/runs/48037170429/artifacts/16157467539)

The full hosted desktop end-to-end suite finished with 781 passed and six skipped. [Hosted end-to-end result](https://github.com/m2ux/markspec/actions/runs/48037170334/job/147376797063)

## Epic Base Integration

This section records candidate `de2490ee`.

The epic base is at `98b8a728b` and includes the website publishing pause and the bundle-preview integration. The editor window uses both the upstream bundle-origin type and the Prosiform Studio product name. The pinned SVG retains blob `b14945342b62165bfa601c4c93fa242002e8d887`.

The desktop typecheck and build passed. All 22 focused startup and bundle-preview tests passed with Prosiform CLI 0.40.2. Hosted unit, lint and license checks passed. [Unit](https://github.com/m2ux/markspec/actions/runs/47864203079) · [Lint](https://github.com/m2ux/markspec/actions/runs/47864203267) · [Licenses](https://github.com/m2ux/markspec/actions/runs/47864203208)

The rebuilt Debian launcher and packaged About dialog display the Prosiform mark. The installed artwork and license match their source files. Launching the extracted candidate after the checksum-verified v0.7.6 package retained the seeded `MarkSpec` profile and preferences. The candidate Debian SHA-256 is `de69d1290b59b5a0899dee2214f827e13046ad904d6f9ffe5ca11861c5ce19a3`.

Both Windows applications and NSIS installers contain all seven source ICO frames byte for byte. The macOS bundle and disk-image volume ICNS match the source. Foundation reported the display name Prosiform Studio. [Windows x64](https://github.com/m2ux/markspec/actions/runs/47864203020/artifacts/16080461179) · [Windows arm64](https://github.com/m2ux/markspec/actions/runs/47864203020/artifacts/16079838695) · [macOS](https://github.com/m2ux/markspec/actions/runs/47864203020/artifacts/16079073419) · [Display-name check](https://github.com/m2ux/markspec/actions/runs/47864203020/job/146786007682)

All five platform jobs passed. The updater manifest contains four YAML files and 23 checksums. The downloaded Windows and macOS installers, archives and blockmaps match the manifest. [Manifest check](https://github.com/m2ux/markspec/actions/runs/47864203020/job/146792346334) · [Candidate manifest](https://github.com/m2ux/markspec/actions/runs/47864203020/artifacts/16079278906)

The second hosted attempt on `de2490ee` passed the full desktop end-to-end suite. The first attempt finished with 778 passed, six skipped and one timeout in the reading-mode Cancel-and-Save test. The test race and its reproduction on the epic base are documented below. [Passing attempt](https://github.com/m2ux/markspec/actions/runs/47864203069/job/146805297720) · [First attempt](https://github.com/m2ux/markspec/actions/runs/47864203069/attempts/1)

The sections below record package, startup and end-to-end evidence from earlier candidate revisions. The integrated candidate has its own hosted checks. [PR Build](https://github.com/m2ux/markspec/actions/runs/47864203020) · [Desktop E2E](https://github.com/m2ux/markspec/actions/runs/47864203069)

## Prosiform Mark

- The desktop SVG matches the Prosiform README artwork byte for byte. Its Git blob is `b14945342b62165bfa601c4c93fa242002e8d887`. About uses the theme-aware SVG. The static platform icons use the SVG's default blue, and the installed resources include the source license. [Pinned Prosiform SVG](https://github.com/m2ux/prosiform/blob/a66a6b55bf5236687b6fdde65ed783be0ea5a2a4/docs/images/prosiform-mark.svg)
- The rebuilt Debian package contains the matching launcher PNG, window PNG, SVG and license. The packaged About image decoded at its natural width of 200 pixels and retained both theme colors. The launcher, window title and CLI showed Prosiform Studio. The app retained the seeded v0.7.6 profile and preferences and created `Crashpad` inside that profile. The Debian SHA-256 is `25d943d632193271f4d89a5fef040d6692ac6cdb56001747dcd519fcff921753`.
- The desktop renderer build, typecheck and three startup tests passed. The startup tests exercised the window title, the active crash profile and the About image. Hosted unit, lint and license checks passed. [Unit](https://github.com/m2ux/markspec/actions/runs/47845045679) · [Lint](https://github.com/m2ux/markspec/actions/runs/47845045783) · [Licenses](https://github.com/m2ux/markspec/actions/runs/47845045957)
- The Windows x64 and arm64 builds both contain the source ICO. On each architecture, all seven icon sizes in the application executable and NSIS installer match its frames byte for byte. [Windows x64 artifact](https://github.com/m2ux/markspec/actions/runs/47845045719/artifacts/16070858148) · [Windows arm64 artifact](https://github.com/m2ux/markspec/actions/runs/47845045719/artifacts/16071639175)
- The macOS x64 app bundle and disk-image volume both use the source ICNS, SHA-256 `ad077401c7a38287520ff45a7ca49436dae319f47d965a3f28a7868285b72d8d`. Foundation reported the display name Prosiform Studio for the packaged app. [macOS artifact](https://github.com/m2ux/markspec/actions/runs/47845045719/artifacts/16073000277) · [macOS display-name check](https://github.com/m2ux/markspec/actions/runs/47845045719/job/146718755334)
- All five required package jobs passed. The manifest includes four updater YAML files and 23 SHA-256 entries. The downloaded Windows and macOS installers, archives and blockmaps match the manifest. [Manifest check](https://github.com/m2ux/markspec/actions/runs/47845045719/job/146725439042) · [Candidate manifest](https://github.com/m2ux/markspec/actions/runs/47845045719/artifacts/16071304754)

### Full Desktop End-to-End Suite

The second hosted attempt on `e414a23bb` passed the full suite, with 759 passed and six skipped. [Passing run](https://github.com/m2ux/markspec/actions/runs/47845045619/job/146740052525)

The first hosted attempt on `e414a23bb` finished with 758 passed, six skipped and one timeout. The timed-out reading-mode test checks cancelling a dirty tab close, then unlocking and saving the edit. [First attempt](https://github.com/m2ux/markspec/actions/runs/47845045619/attempts/1)

The first five isolated local runs on the candidate produced four passes and one timeout. Ten further repetitions passed on the candidate, and ten passed on the rebuilt epic base `24cedf7c2`.

A further repetition batch on the same epic base stopped at its first failure, after 20 passes. The Playwright trace shows the second click on the dirty tab's close button waiting until the test timeout. This reproduces the timeout on the base revision.

A diagnostic run on the epic base recorded a single Save response, an empty tab strip and a saved edit when the second click timed out. The test can switch the mock response before the first close reaches the native prompt. A scratch copy that waited for the first Cancel response passed all 35 repetitions.

## Review Fixes

- The macOS bundle retains `MarkSpec.app` and supplies Prosiform Studio through its localized bundle metadata. Foundation reported `Prosiform Studio` for the packaged app on the macOS runner. [macOS display-name check](https://github.com/m2ux/markspec/actions/runs/47813233316/job/146608745713)
- The shared release merger accepted the five downloaded platform builds and rejected the same inputs when the Windows x64 ZIP was omitted. The failure named the missing file and exited with status 1. The fixed head passed all five hosted builds and published a manifest with 23 checksum entries, including that ZIP. [Manifest check](https://github.com/m2ux/markspec/actions/runs/47813233316/job/146613737415) · [Candidate manifest](https://github.com/m2ux/markspec/actions/runs/47813233316/artifacts/16057730687)
- The rebuilt Debian candidate opened the seeded v0.7.6 profile and created `Crashpad` inside `MarkSpec`. The disposable configuration root contained a single app profile. Its launcher, title, About dialog, and CLI displayed Prosiform Studio. The candidate Debian SHA-256 is `4c97afd650fd6dc9e91a81cc0998d844fe6af65a319ce553e72c0656ca12d87b`.
- The desktop build and typecheck passed. The unit suite reported 1,848 passed and two skipped. Lint reported zero errors and 153 warnings. Both local launch end-to-end tests passed, including the active-profile check for crash reports. [Hosted end-to-end run](https://github.com/m2ux/markspec/actions/runs/47813233206)

## Desktop Checks

- `pnpm run lint` reported zero errors and 153 warnings. The final Windows association spec also passed focused lint.
- `pnpm run typecheck` and `pnpm run build:unpack` passed.
- `pnpm run test` passed 1,845 tests with five skipped across 163 passing and two skipped files.

## Desktop End-to-End Checks

The local end-to-end run on `eb1de7a38` passed 15 of 16 tests across startup, sidebar drag and workspace files. The workspace recovery case read one of two expected asynchronous recovery records at `workspace-files.spec.ts:213`. It passed once in three isolated repetitions. Repeating the case on clean `24cedf7c2` reproduced the same result in three of five runs at the same assertion. Recovery coverage is tracked by AC6 in [Workspace Files #63](https://github.com/m2ux/markspec/issues/63).

## Linux Upgrade Smoke

The checksum-verified v0.7.6 Debian package and the candidate Debian package were extracted into separate temporary directories. Both declare package `markspec` and architecture `amd64`. The candidate file is `markspec_0.8.0-dev_amd64.deb` with SHA-256 `1af22f7c4691c4b45befa48f273ef904adf9b51b06f379c74732f15c566ba263`.

The v0.7.6 package opened on a virtual display with a disposable XDG configuration root and reported its profile under `MarkSpec`. The candidate launched against that same root. Its renderer reported the same profile path and returned the seeded dark theme and font size 19 through the preferences IPC. The preferences file retained both values. The packaged renderer title, About dialog, CLI version output, and desktop entry each displayed Prosiform Studio. The desktop entry invoked the packaged `markspec` executable through a quoted path and retained `Icon=markspec` and `StartupWMClass=markspec`.

This check exercises packaged startup and profile reuse from the extracted installers. Applying distribution package-manager hooks and native Windows and macOS upgrades requires the corresponding installer environments.

## Hosted Candidate Manifest

Local Linux output contains the branded AppImage, RPM, and tar archive, the stable Debian filename, and `latest-linux.yml`. The packaged `app-update.yml` names `m2ux/prosiform-studio` and the existing updater cache.

GitHub completed all five required platform builds, verified updater metadata, and published the candidate manifest for `396123d4197ece4fefafeb1ad6bb648adf4b0201`. The downloaded manifest contained four updater YAML files and 23 checksum entries. [Passing PR Build](https://github.com/m2ux/markspec/actions/runs/47793952051), [Candidate manifest](https://github.com/m2ux/markspec/actions/runs/47793952051/artifacts/16047374913)

The release merger accepted the five required platform artifacts from the [initial PR Build](https://github.com/m2ux/markspec/actions/runs/47789678814). It checked both Windows architectures, macOS x64, and both Linux architectures, including updater paths, sizes and SHA-512 digests. Both Debian packages reported `markspec` and the expected architecture.

All five required jobs passed for `eb1de7a38`. The optional macOS arm64 job was cancelled without runner steps, and the dependent manifest job was skipped. The PR matrix now matches the five required release targets. The tag release workflow retains macOS arm64 as optional. [Build with the cancelled optional job](https://github.com/m2ux/markspec/actions/runs/47791125499)

| Target | Public installer filename |
| --- | --- |
| Windows x64 and arm64 | `prosiform-studio-win-<arch>-<version>-setup.exe` |
| macOS x64 and arm64 | `prosiform-studio-mac-<arch>-<version>.dmg` |
| Linux AppImage | `prosiform-studio-linux-<x86_64\|arm64>-<version>.AppImage` |
| Linux Debian | `markspec_<version>_<amd64\|arm64>.deb` |
| Linux RPM | `prosiform-studio-linux-<x86_64\|aarch64>-<version>.rpm` |
| Linux Snap x64 | `prosiform-studio-linux-amd64-<version>.snap` |
| Linux tar archive | `prosiform-studio-linux-<x64\|arm64>-<version>.tar.gz` |

## Packaged Icons

The [original SVG](https://github.com/m2ux/markspec/blob/26a2c502e2a532b6eda4e9fb470b807b08c60f4c/packages/desktop/static/icon.svg) supplies the icon family. The Linux package installed the same 512-pixel PNG used by the app. Both copies matched the source PNG byte for byte.

The hosted Windows x64 app and NSIS installer each contained all seven source ICO sizes byte for byte in their executable resources. The macOS x64 archive retained `MarkSpec.app` and `com.github.m2ux.markspec`. Its `Info.plist` displayed `Prosiform Studio`. The archive's app ICNS and the DMG's volume ICNS both matched the source ICNS byte for byte. These artifacts came from [`26a2c50`](https://github.com/m2ux/markspec/commit/26a2c502e2a532b6eda4e9fb470b807b08c60f4c). [Windows artifact](https://github.com/m2ux/markspec/actions/runs/47789678814/artifacts/16045817805), [macOS artifact](https://github.com/m2ux/markspec/actions/runs/47789678814/artifacts/16045843057)

The corrected macOS x64 disk image volume reads `Prosiform Studio 0.8.0-dev` and contains `MarkSpec.app`. The volume icon and bundle icon both matched SHA-256 `b3ff3c20c800c2c0f532bec1b505111601f2caab1e7227997304bfac0babbb99`. The correction changes one macOS disk-image setting and leaves the checked icon bytes identical. [Corrected macOS artifact](https://github.com/m2ux/markspec/actions/runs/47791125499/artifacts/16047856310)
