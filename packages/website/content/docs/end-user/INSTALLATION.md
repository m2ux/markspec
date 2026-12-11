# Installation

Prosiform Studio is a free, open-source Markdown editor for **Linux**, **macOS** and **Windows**. Download the installer for your platform from [GitHub Releases](https://github.com/m2ux/markspec/releases/latest). The filenames below describe branded releases.

## Windows

| Artifact                                       | When to choose                                                                                                                              |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `prosiform-studio-win-x64-<version>-setup.exe` | Recommended. NSIS installer; per-user install, lets you pick the install directory, creates Start Menu and Desktop shortcuts.               |
| `prosiform-studio-win-x64-<version>.zip`       | Portable zip. Extract anywhere and run `markspec.exe`. See [Portable mode](PORTABLE.md) for details on keeping your data alongside the app. |

For Windows on ARM, choose the corresponding `prosiform-studio-win-arm64-<version>-setup.exe` or `.zip` artifact.

After installing, Prosiform Studio registers itself as a handler for `.md`, `.markdown`, `.mmd`, `.mdown`, `.mdtxt` and `.mdtext` files.

## macOS

The current application requires macOS 13 (Ventura) or later; see [supported platforms](FAQ.md#what-are-the-supported-platforms).

| Artifact                                    | When to choose                                    |
| ------------------------------------------- | ------------------------------------------------- |
| `prosiform-studio-mac-arm64-<version>.dmg`  | Apple Silicon, when a native build is available.  |
| `prosiform-studio-mac-x64-<version>.dmg`    | Intel Macs and Apple Silicon Macs with Rosetta 2. |
| `prosiform-studio-mac-<arch>-<version>.zip` | Plain zip alternative to the DMG.                 |

Open the DMG and drag Prosiform Studio into **Applications**. The bundle is named `MarkSpec.app` so it replaces an installed copy. The packaging configuration sets `mac.notarize: false`, so macOS may block the first launch. If macOS blocks the app, review the system's security prompt before proceeding.

## Linux

Linux builds support x64 and arm64. Snap is available for x64.
For each command, use the filename of the installer you downloaded. The examples
below use `VERSION` as the release version.

| Artifact                                                                                                | When to choose                                                                                                |
| ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `prosiform-studio-linux-x86_64-<version>.AppImage` or `prosiform-studio-linux-arm64-<version>.AppImage` | Standalone executable. Requires compatible system libraries. `chmod +x` and double-click (or run directly).   |
| `markspec_<version>_amd64.deb` or `markspec_<version>_arm64.deb`                                        | Debian, Ubuntu, Linux Mint, Pop!_OS, … (`sudo apt install ./markspec_VERSION_amd64.deb`).                     |
| `prosiform-studio-linux-x86_64-<version>.rpm` or `prosiform-studio-linux-aarch64-<version>.rpm`         | Fedora, RHEL, openSUSE, … (`sudo rpm -i prosiform-studio-linux-x86_64-VERSION.rpm`).                          |
| `prosiform-studio-linux-amd64-<version>.snap`                                                           | Ubuntu / any snap-enabled distro (`sudo snap install prosiform-studio-linux-amd64-VERSION.snap --dangerous`). |
| `prosiform-studio-linux-<arch>-<version>.tar.gz`                                                        | Portable tarball. Extract and run the included `markspec` binary.                                             |

> [!NOTE]
> See [Linux notes](LINUX.md) for distro-specific tips (sandbox flags, font configuration, file-association quirks).

## Verify the download

All artifacts are listed with their SHA-256 in `SHA256SUMS.txt`. Verify with:

```sh
# Linux with GNU coreutils
sha256sum -c SHA256SUMS.txt --ignore-missing
```

On macOS, use `shasum -a 256 <downloaded-file>` and compare its output with the matching entry in `SHA256SUMS.txt`.

## Build from source

If you'd rather build from source — for example to track `develop`, to run on an architecture we don't publish a binary for, or to contribute — see the [Build instructions](../dev/BUILD.md) in the developer docs. A minimal recap:

```sh
git clone https://github.com/m2ux/prosiform-studio.git
cd prosiform-studio
pnpm install
pnpm run build:linux:x64
```

This example packages Linux x64. On another host or architecture, choose the matching `build:win:x64`, `build:win:arm64`, `build:mac:x64`, `build:mac:arm64` or `build:linux:arm64` script. Installers land in the repository's `dist/` folder; `pnpm run build` alone only compiles the application.

## Updating

The Windows setup installation and Linux AppImage offer **Check for Updates**. Save your work before accepting an update, because the application quits to install it.

For any package format, you can download a newer build from the releases page and install or extract it using the instructions above.

## Uninstall

| Platform                  | How                                                                                                  |
| ------------------------- | ---------------------------------------------------------------------------------------------------- |
| Windows                   | **Settings → Apps**, or run the bundled `Uninstall markspec.exe`.                                    |
| macOS                     | Drag **MarkSpec.app** to the Trash. Optionally also remove `~/Library/Application Support/MarkSpec`. |
| Linux (.deb)              | `sudo apt remove markspec`                                                                           |
| Linux (.rpm)              | `sudo rpm -e markspec`                                                                               |
| Linux (snap)              | Find the installed name with `snap list`, then run `sudo snap remove NAME`.                          |
| Linux (AppImage / tar.gz) | Delete the file you extracted.                                                                       |

To wipe the app's user data as well, remove its [application data directory](APPLICATION_DATA_DIRECTORY.md).
