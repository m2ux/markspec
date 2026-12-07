# Desktop and Packaging Validation

The local desktop and Linux results are from [`26a2c502e2a532b6eda4e9fb470b807b08c60f4c`](https://github.com/m2ux/markspec/commit/26a2c502e2a532b6eda4e9fb470b807b08c60f4c). The [current candidate](https://github.com/m2ux/markspec/commit/eb1de7a388444b9b90b4298ba20fd768b1b3099c) adds the macOS disk image volume title. The installed electron-builder computed `Prosiform Studio 0.8.0-dev` for that revision. [Pull request #84](https://github.com/m2ux/markspec/pull/84)

## Desktop Checks

- `pnpm run lint` reported zero errors and 153 warnings. The final Windows association spec also passed focused lint.
- `pnpm run typecheck` and `pnpm run build:unpack` passed.
- `pnpm run test` passed 1,845 tests with five skipped across 163 passing and two skipped files.

## Linux Upgrade Smoke

The checksum-verified v0.7.6 Debian package and the candidate Debian package were extracted into separate temporary directories. Both declare package `markspec` and architecture `amd64`. The candidate file is `markspec_0.8.0-dev_amd64.deb` with SHA-256 `1af22f7c4691c4b45befa48f273ef904adf9b51b06f379c74732f15c566ba263`.

The v0.7.6 package opened on a virtual display with a disposable XDG configuration root and reported its profile under `MarkSpec`. The candidate launched against that same root. Its renderer reported the same profile path and returned the seeded dark theme and font size 19 through the preferences IPC. The preferences file retained both values. The packaged renderer title, About dialog, CLI version output, and desktop entry each displayed Prosiform Studio. The desktop entry invoked the packaged `markspec` executable through a quoted path and retained `Icon=markspec` and `StartupWMClass=markspec`.

This check exercises packaged startup and profile reuse from the extracted installers. Applying distribution package-manager hooks and native Windows and macOS upgrades requires the corresponding installer environments.

## Hosted Candidate Manifest

Local Linux output contains the branded AppImage, RPM, and tar archive, the stable Debian filename, and `latest-linux.yml`. The packaged `app-update.yml` names `m2ux/prosiform-studio` and the existing updater cache. Hosted matrix evidence for the current revision is pending.

The release merger accepted the five required platform artifacts from the [initial PR Build](https://github.com/m2ux/markspec/actions/runs/47789678814). It checked both Windows architectures, macOS x64, and both Linux architectures, including updater paths, sizes and SHA-512 digests. Both Debian packages reported `markspec` and the expected architecture.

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
