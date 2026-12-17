import { build } from 'esbuild'
import { copyFile, mkdir } from 'node:fs/promises'
await mkdir('dist', { recursive: true })
await copyFile('src/index.html', 'dist/index.html')
await build({
  entryPoints: ['src/main.js'],
  bundle: true,
  minify: true,
  format: 'esm',
  outdir: 'dist',
  target: 'es2022',
  loader: { '.woff2': 'file' },
  external: ['/soukai.js'],
  logLevel: 'info',
})
