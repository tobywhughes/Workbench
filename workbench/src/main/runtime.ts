import { app } from 'electron'
import { join } from 'node:path'
import { executable } from '../../../workbench-cli/herdr.ts'

export const root = app.getAppPath()
export const node = process.env.npm_node_execpath || 'node'
export const cli = join(root, '..', 'workbench-cli', 'bin.ts')
export const herdrPath = executable(root)
export const workers = join(root, 'src', 'workers')
