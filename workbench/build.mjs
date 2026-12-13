import { build } from 'esbuild'
import { copyFile } from 'node:fs/promises'

await build({
  entryPoints: ['src/index.tsx'], bundle: true, outdir: 'dist',
  jsx: 'automatic', target: 'chrome140', loader: { '.woff2': 'file' },
  define: { 'process.env.NODE_ENV': '"production"' }, minify: true
})
await copyFile('src/index.html', 'dist/index.html')
