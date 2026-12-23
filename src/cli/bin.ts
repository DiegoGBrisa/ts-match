#!/usr/bin/env node
import { runCli } from './index.js'

const CLI_ARGUMENT_OFFSET = 2

const result = runCli(process.argv.slice(CLI_ARGUMENT_OFFSET))
process.exitCode = result.exitCode
