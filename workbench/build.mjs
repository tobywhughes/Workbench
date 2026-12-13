import { build } from 'esbuild'
import { copyFile } from 'node:fs/promises'
import palette from './eventide-flat.json' with { type: 'json' }

const colors = Object.entries(palette).map(([key, value]) => `--${key}:${value}`).join(';')

await build({
  entryPoints: ['src/index.tsx'], bundle: true, outdir: 'dist',
  banner: { css: `:root{${colors}}` },
  jsx: 'automatic', target: 'chrome140', loader: { '.woff2': 'file' },
  define: { 'process.env.NODE_ENV': '"production"' }, minify: true
})
await copyFile('src/index.html', 'dist/index.html')
