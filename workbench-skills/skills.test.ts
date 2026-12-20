import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'

test('installable skills have matching names and descriptions', () => {
  const root = join(import.meta.dirname, 'skills')
  const skills = readdirSync(root, { withFileTypes: true }).filter((entry) => entry.isDirectory())
  assert.ok(skills.length)
  for (const skill of skills) {
    const file = join(root, skill.name, 'SKILL.md')
    const text = readFileSync(file, 'utf8').replaceAll('\r\n', '\n')
    const metadata = text.match(/^---\n([\s\S]+?)\n---\n/)?.[1]
    assert.ok(metadata, file)
    assert.equal(metadata.match(/^name: (.+)$/m)?.[1], skill.name, file)
    assert.match(metadata, /^description: \S/m, file)
  }
})
