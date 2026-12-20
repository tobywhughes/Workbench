import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { basename, join, relative } from 'node:path'
import { test } from 'node:test'

test('Obsidian wiki links resolve to notes or assets in the vault', () => {
  const files = readdirSync(import.meta.dirname, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) =>
      relative(import.meta.dirname, join(entry.parentPath, entry.name)).replaceAll('\\', '/'),
    )
    .filter(
      (path) => !path.split('/').some((part) => part.startsWith('.') || part === 'node_modules'),
    )
  const targets = new Set(
    files.flatMap((file) => [
      file,
      basename(file),
      file.replace(/\.md$/, ''),
      basename(file, '.md'),
    ]),
  )
  for (const note of files.filter((file) => file.endsWith('.md'))) {
    const text = readFileSync(join(import.meta.dirname, note), 'utf8')
    for (const [, link] of text.matchAll(/\[\[([^\]]+)\]\]/g)) {
      const target = link.split(/\\?\||#/)[0]
      if (target) assert.ok(targets.has(target), note + ' links to missing ' + target)
    }
  }
})
