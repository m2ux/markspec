# Portable Mode

Prosiform Studio stores all user configuration inside the [application data directory](APPLICATION_DATA_DIRECTORY.md) that can be changed with `--user-data-dir` command-line flag.

## Linux and Windows

On Linux and Windows you can also create a directory called `marktext-user-data` to save all user data inside the directory. Like:

```
prosiform-studio-portable/
 ├── markspec (Linux) or markspec.exe (Windows)
 ├── marktext-user-data/
 ├── resources/
 ├── THIRD-PARTY-LICENSES.txt
 └── ...
```
