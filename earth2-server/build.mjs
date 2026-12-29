// Bundles the 3D client into dist/, which Cloudflare serves as static files.
import { build } from 'esbuild'
import { cp, rm, mkdir } from 'node:fs/promises'

await mkdir('dist', { recursive: true })
await build({
  entryPoints: ['client/main.js'],
  bundle: true,
  minify: true,
  format: 'esm',
  target: 'es2022',
  outfile: 'dist/main.js',
  logLevel: 'warning',
})
for (const f of ['index.html', 'style.css', '_headers', 'earth.bin.gz']) await cp(`client/${f}`, `dist/${f}`)
