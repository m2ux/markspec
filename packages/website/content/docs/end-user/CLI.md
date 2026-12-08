# Command Line Interface

```
Usage: markspec [commands] [path ...]

  Available commands:

        --debug                   Enable debug mode
        --safe                    Ignore custom key bindings
    -n, --new-window              Open a new window on second-instance
        --read-only               Open the specified files in read-only mode
        --user-data-dir           Change the user data directory
        --disable-gpu             Disable GPU hardware acceleration
        --disable-spellcheck      Disable the spell checker for this session
    -v, --verbose                 Be verbose
        --version                 Print version information
    -h, --help                    Print this help message
```

`--safe` currently skips `keybindings.json`; it does not reset preferences or
disable a plugin system. The built-in `--help` text still describes it more broadly.

## Opening files in read-only mode

Pass `--read-only` before or after the files to open every file from that command in the
editor's Reading Mode:

```sh
markspec --read-only README.md notes.md
```

The option applies only to the files supplied to that invocation. It does not change the
default open mode for later files, and you can switch a document back to Edit Mode from the
View menu when needed. A missing file is reported as an error instead of being created as an
empty read-only buffer.

## Making `markspec` available in your shell

`markspec` has to point at your installation of Prosiform Studio. Where that is — and what you have
to do about it — varies from platform to platform.

### Linux

The `.deb` and `.rpm` packages install `/usr/bin/markspec`. For an AppImage or
tarball, use the full path to the extracted executable. This x64 AppImage
example uses `VERSION` as the downloaded release version:

```sh
alias markspec="$HOME/Applications/prosiform-studio-linux-x86_64-VERSION.AppImage"
```

### macOS

```sh
alias markspec="/Applications/MarkSpec.app/Contents/MacOS/MarkSpec"
```

### Windows

Add the installation directory to your `PATH`, or save a wrapper named `markspec.cmd` in a directory on it. Use the actual path of your installed `markspec.exe`:

```bat
@echo off
"%LOCALAPPDATA%\Programs\Prosiform Studio\markspec.exe" %*
```

Do **not** put a symlink, a hard link or a lone copy of `markspec.exe` on your `PATH`.
Chromium looks for `icudtl.dat` and the other bundled resources in the directory of the
executable path it was launched from, and Windows reports the link's own path rather than the
target's. Prosiform Studio then aborts before it starts, printing only:

```
[ERROR:base\i18n\icu_util.cc:232] Invalid file descriptor to ICU data received.
```

Linking is safe on Linux — `/usr/bin/markspec` from the `.deb` and `.rpm` packages is itself a
symlink into `/opt/Prosiform Studio` — because the kernel resolves the link before the process starts.
