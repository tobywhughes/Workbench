import { build } from 'vite'

// Electron's sandboxed preload must be a standalone CommonJS entry.
// The renderer and Electron own separate output directories during development.
export async function buildElectron() {
  await build({
    configFile: false,
    logLevel: 'warn',
    publicDir: false,
    build: {
      outDir: 'dist/electron',
      target: 'node24',
      minify: false,
      lib: {
        entry: { main: 'src/main/index.ts', preload: 'src/preload/index.ts' },
        formats: ['cjs'],
        fileName: (_, name) => name + '.cjs',
      },
      rolldownOptions: { external: [/^node:/, 'electron'] },
    },
  })
}

if (import.meta.main) await buildElectron()
