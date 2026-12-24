/**
 * A stand-in for `../cli.js` that records every command and answers from fixtures, so the forge
 * wrappers run without git, gh, src or the network. Use with
 * `vi.mock('../cli.js', async (original) => (await import('./cli-mock.js')).mockCli(await original()))`.
 */
export const calls: {
  readonly files: Map<string, string>
  readonly output: Map<string, string>
  readonly ran: string[][]
  succeed: boolean
} = { files: new Map(), output: new Map(), ran: [], succeed: true }

export function resetCalls() {
  calls.files.clear()
  calls.output.clear()
  calls.ran.length = 0
  calls.succeed = true
}

function record(command: string, args: readonly string[]) {
  const line = [command.replace(/.*\/src$/, 'src'), ...args]
  calls.ran.push(line)
  return line.join(' ')
}

function output(command: string, args: readonly string[]) {
  const line = record(command, args)
  const match = [...calls.output.entries()].find(([prefix]) => line.startsWith(prefix))
  if (match === undefined) throw new Error(`no fixture for ${line}`)
  return match[1]
}

export function mockCli(actual: Record<string, unknown>) {
  return {
    ...actual,
    commandOutput: output,
    currentBranch: () => 'ow/current',
    currentHeadSha: () => 'h'.repeat(40),
    optionalCommandOutput: (command: string, args: readonly string[]) => {
      try {
        return output(command, args)
      } catch {
        return undefined
      }
    },
    runInherited: (command: string, args: readonly string[]) => {
      record(command, args)
      return calls.succeed
    },
    writeScratchFile: (name: string, contents: string) => {
      calls.files.set(name, contents)
      return `.tmp/pr/${name}`
    },
  }
}
