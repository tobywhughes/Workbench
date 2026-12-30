import { createServer } from 'node:http'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import type { ModelChoice } from '../contracts.ts'

export function previews(refine = false) {
  const palettes = [
    ['Cobalt', '#ecf0ff', '#1a285b', '#445ee8'],
    ['Juniper', '#123a38', '#ebf8eb', '#bbee87'],
    ['Clay', '#fff4ec', '#482e32', '#c84b30'],
    ['Iris', '#281f47', '#fff6ff', '#d8aaff'],
  ]
  const values = [32, 54, 45, 70, 58, 76, 90]
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul']
  return {
    refine,
    options: palettes.map(([palette, background, ink, line], i) => {
      const layout = refine ? 0 : i
      const title = ['Markers', 'End label', 'Point labels', 'Trend line'][layout]
      const text = (x: number, y: number, size: number, label: string, anchor = 'middle') => [
        'text',
        x,
        y,
        size,
        500,
        ink,
        anchor,
        label,
      ]
      const points = values.map((v, j) => [132 + j * 155, 585 - v * 4.2])
      return {
        title: refine ? palette : title,
        detail: refine ? title : palette,
        background,
        draw: [
          text(72, 92, 50, 'Monthly trends', 'start'),
          text(1128, 92, 32, 'Sample data', 'end'),
          ...[0, 50, 100].flatMap((v) => [
            text(98, 596 - v * 4.2, 34, String(v), 'end'),
            ['path', 'M132 ' + (585 - v * 4.2) + ' h930', 'none', ink, 1],
          ]),
          ['path', 'M' + points.map((p) => p.join(' ')).join(' L'), 'none', line, 12],
          ...points.flatMap(([x, y], j) => {
            const items: unknown[] = [text(x, 655, 34, months[j])]
            if (layout === 0)
              items.push(['circle', x, y, 17, line], ['circle', x, y, 7, background])
            if (layout === 2 || (layout === 1 && j === 6))
              items.push(text(x, y - 28, 34, String(values[j])))
            return items
          }),
          ...(layout === 3 ? [['path', 'M132 430 L1062 220', 'none', ink, 4]] : []),
        ],
      }
    }),
  }
}

export async function renderProvider(dir: string, onRequest?: (count: number) => void) {
  const calls: string[] = []
  const server = createServer(async (req, res) => {
    let body = ''
    for await (const piece of req) body += piece
    calls.push(body)
    onRequest?.(calls.length)
    const payload = JSON.parse(JSON.parse(body).messages.at(-1).content)
    const reply =
      payload.type === 'prepare'
        ? {
            kind: 'chart',
            question: payload.request.includes('monthly') ? '' : 'Which time interval?',
          }
        : previews(Boolean(payload.selected && payload.feedback !== 'Start over'))
    const chunk = {
      id: 'test',
      model: 'vector',
      object: 'chat.completion.chunk',
      choices: [
        {
          index: 0,
          delta: { role: 'assistant', content: JSON.stringify(reply) },
          finish_reason: 'stop',
        },
      ],
    }
    res.writeHead(200, { 'Content-Type': 'text/event-stream' })
    res.end('data: ' + JSON.stringify(chunk) + '\n\ndata: [DONE]\n\n')
  })
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  const address = server.address()
  assert.ok(address && typeof address !== 'string')
  const model: ModelChoice = { provider: 'render-test', modelId: 'vector' }
  await writeFile(
    join(dir, 'models.json'),
    JSON.stringify({
      providers: {
        [model.provider]: {
          baseUrl: 'http://127.0.0.1:' + address.port + '/v1',
          api: 'openai-completions',
          apiKey: 'fixture-key',
          models: [{ id: model.modelId }, { id: 'discovery' }],
        },
      },
    }),
  )
  return { model, calls, close: () => server.close() }
}
