# Frequently Asked Questions (FAQ)

### What are the supported platforms?

Prosiform Studio is a desktop application and available for:

- Linux x64 and arm64
- macOS 13 (Ventura) or later. Check the release for a native Apple Silicon build.
- Windows x64 and arm64

The current Electron 45-based application requires macOS 13 or later. See the [Electron breaking changes removing macOS 12 support](https://www.electronjs.org/docs/latest/breaking-changes#removed-macos-12-support).

### Is Prosiform Studio open-source and free?

Yes, Prosiform Studio is licensed under the [MIT](https://github.com/m2ux/prosiform-studio/blob/develop/LICENSE) license and completely free for everyone. The source-code is available on [GitHub](https://github.com/m2ux/prosiform-studio).

### Can I use Prosiform Studio as note management/taking app?

Prosiform Studio is a pure markdown editor without features such as knowledge management and tags but yes, you can do this via the integrated filesystem explorer and task lists.

### Where can I find documentation?

Read the Prosiform Studio documentation on GitHub:

- [End-user documentation](../README.md)

- [Developer documentation](../dev/README.md)

### Can I run a portable version of Prosiform Studio?

Yes, please see [here](PORTABLE.md) for further information.

### How can I report bugs and problems?

You can report bugs and problems via our [GitHub issue tracker](https://github.com/m2ux/prosiform-studio/issues). Please provide a detailed description of the problem to better solve the issue.

### I cannot launch Prosiform Studio on Linux (SUID sandbox)

If Chromium reports that its sandbox helper is not configured correctly, see the [Linux notes](LINUX.md). The cause and available remedies depend on the distribution, package format and system sandbox configuration.
