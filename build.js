import { build } from 'esbuild'
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'

// GitHub Pages serves the root of main. Keep the local server build separate.
const pages = process.argv.includes('--pages')
const outdir = pages ? 'assets' : 'dist/assets'
await mkdir(outdir, { recursive: true })
if (!pages) await copyFile('index.html', 'dist/index.html')
await build({
  entryPoints: ['src/main.js'],
  bundle: true,
  minify: true,
  format: 'esm',
  outdir,
  target: 'es2022',
  loader: { '.woff2': 'file' },
  define: { SOUKAI_ORIGIN: pages ? JSON.stringify('https://soukai.ru') : 'location.origin' },
  logLevel: 'info',
})

const licenses = await Promise.all(
  ['three', '@fontsource/russo-one', '@fontsource-variable/inter'].map(async (name) => {
    const text = await readFile(`node_modules/${name}/LICENSE`, 'utf8')
    return name + '\n\n' + text.trimEnd()
  })
)
await writeFile(`${outdir}/licenses.txt`, licenses.join('\n\n') + '\n')
