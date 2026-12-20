import type { Match, Repo } from '../contracts.ts'
const ignored = new Set(
  'and for from into the this that with add fix update change create build new support work item repository repo app project use using implement remove'.split(
    ' ',
  ),
)

function tokens(value: string) {
  return new Set(
    value
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .toLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .filter((word) => word.length > 1 && !ignored.has(word)),
  )
}

export function matchRepositories(description: string, repos: Omit<Repo, 'path'>[]): Match[] {
  const words = tokens(description)
  return repos
    .map(({ id, name, hints }) => {
      const names = tokens(name)
      const metadata = tokens(hints)
      const terms = [...words].filter((word) => names.has(word) || metadata.has(word))
      const score = terms.reduce((n, term) => n + (names.has(term) ? 3 : 1), 0)
      return { id, terms: terms.slice(0, 6), score }
    })
    .filter((match) => match.score > 0)
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
}
