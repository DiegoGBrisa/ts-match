import { chmodSync, existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { JSON_INDENT_SPACES } from './script-utils.js'

const CJS_DIST_ROOT = 'dist-cjs'
const CLI_BIN_PATH = join('dist', 'cli', 'bin.js')
const EXECUTABLE_FILE_MODE = 0o755

mkdirSync(CJS_DIST_ROOT, { recursive: true })
writeFileSync(
  join(CJS_DIST_ROOT, 'package.json'),
  `${JSON.stringify({ type: 'commonjs' }, null, JSON_INDENT_SPACES)}\n`,
)
if (existsSync(CLI_BIN_PATH)) chmodSync(CLI_BIN_PATH, EXECUTABLE_FILE_MODE)
