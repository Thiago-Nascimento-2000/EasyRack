import { build } from 'esbuild'
await build({
  entryPoints: ['src/main.tsx'],
  bundle: true,
  loader: { '.svg': 'dataurl', '.png': 'dataurl' },
  format: 'esm',
  external: ['/inter.woff2'],
  target: 'es2022',
  minify: true,
  outfile: 'public/app.js',
  define: { 'process.env.NODE_ENV': '"production"' },
})
