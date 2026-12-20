import type { CliResults } from '../contracts.ts'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

export function fixture() {
  const dir = mkdtempSync(join(tmpdir(), 'workbench-'))
  const env: Record<string, string> = {
    ...process.env,
    WORKBENCH_HOME: join(dir, 'data'),
    NODE_NO_WARNINGS: '1',
    PI_CODING_AGENT_DIR: join(dir, 'pi'),
  }
  mkdirSync(env.PI_CODING_AGENT_DIR)
  const git = (cwd: string, ...args: string[]) =>
    execFileSync('git', args, { cwd, env, encoding: 'utf8', windowsHide: true }).trim()
  function repo(name: string, description: string) {
    const path = join(dir, name)
    mkdirSync(path)
    git(path, 'init', '-q', '-b', 'main')
    writeFileSync(join(path, 'package.json'), JSON.stringify({ name, description }))
    git(path, 'add', 'package.json')
    git(
      path,
      '-c',
      'user.name=Workbench Test',
      '-c',
      'user.email=test@example.invalid',
      '-c',
      'commit.gpgsign=false',
      'commit',
      '-qm',
      'Initial',
    )
    return path
  }
  const wb = <K extends keyof CliResults>(command: K, ...args: string[]): CliResults[K] =>
    JSON.parse(
      execFileSync(process.execPath, [resolve('workbench-cli/bin.ts'), command, ...args], {
        encoding: 'utf8',
        env,
        windowsHide: true,
        stdio: 'pipe',
      }),
    )
  return { dir, env, git, repo, wb }
}
