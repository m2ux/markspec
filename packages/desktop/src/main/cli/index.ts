import path from 'path'
import { app } from 'electron'
import os from 'os'
import { isDirectory } from 'common/filesystem'
import parseArgs, { userArguments, type ParsedArgs } from './parser'
import { getPath } from '../utils'
import { importLegacyUserData } from '../app/legacyUserData'
import { APP_NAME } from '@shared/product'

const write = (s: string): boolean => process.stdout.write(s)
const writeLine = (s: string): boolean => write(s + '\n')

const cli = (): ParsedArgs => {
  let argv = userArguments(process.argv, !!process.defaultApp, app.getAppPath())
  if (import.meta.env.DEV) {
    // Keep Electron development arguments and the installed profile out of dev runs.
    const userDataDir = path.join(getPath('appData'), 'markspec-dev')
    importLegacyUserData(userDataDir, path.join(getPath('appData'), 'marktext-dev'))
    argv = ['--user-data-dir', userDataDir]
  }

  const args = parseArgs(argv, true)
  if (args['--help']) {
    write(`${APP_NAME}

Usage: markspec [commands] [path ...]

  Available commands:

        --debug                   Enable debug mode
        --safe                    Disable plugins and other user configuration
    -n, --new-window              Open a new window on second-instance
        --read-only               Open the specified files in read-only mode
        --user-data-dir           Change the user data directory
        --disable-gpu             Disable GPU hardware acceleration
        --disable-spellcheck      Disable built-in spellchecker
    -v, --verbose                 Be verbose
        --version                 Print version information
    -h, --help                    Print this help message
`)
    process.exit(0)
  }

  if (args['--version']) {
    writeLine(`${APP_NAME}: ${MARKTEXT_VERSION_STRING}`)
    writeLine(`Node.js: ${process.versions.node}`)
    writeLine(`Electron: ${process.versions.electron}`)
    writeLine(`Chromium: ${process.versions.chrome}`)
    writeLine(`OS: ${os.type()} ${os.arch()} ${os.release()}`)
    process.exit(0)
  }

  // Check for portable mode and ensure the user data path is absolute. We assume
  // that the path is writable if not this lead to an application crash.
  if (!args['--user-data-dir']) {
    const portablePath = path.join(app.getAppPath(), '..', '..', 'marktext-user-data')
    if (isDirectory(portablePath)) {
      args['--user-data-dir'] = portablePath
    }
  } else {
    args['--user-data-dir'] = path.resolve(args['--user-data-dir'])
  }

  return args
}

export default cli
