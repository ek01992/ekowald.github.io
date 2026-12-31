// Packs src/index.html, the map, the greetings and the font into ../index.html,
// and refuses to write a page that breaks the 14 kB rule.
import { readFileSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { transformSync } from 'esbuild'
import { raster, encode, H } from './map.mjs'

const BUDGET = 14000 // ten 1460-byte packets, less room for response headers
const read = f => readFileSync(new URL(f, import.meta.url), 'utf8')

const hellos = read('hellos.txt').trim().split('\n')
  .map(l => l.replace(/( [A-Z]{2})+$/, m => ' ' + m.replaceAll(' ', '')))
const codes = hellos.flatMap(l => l.split(' ').at(-1).match(/../g))
const { grid, skipped, missing } = raster(codes)
if (missing.length) throw Error('Too small for the map: ' + missing)
console.log('Unlabelled:', Object.keys(skipped).join(', '))

const parts = {
  FONT: readFileSync(new URL('kanit.woff2', import.meta.url)).toString('base64').replace(/=+$/, ''),
  HELLOS: hellos.join('|'),
  MAP: encode(grid),
  ROWS: H,
}
const fill = s => s.replace(/%([A-Z]+)%/g, (m, k) => parts[k] ?? m)

const page = read('index.html')
  .replace(/<style>([^]*?)<\/style>/, (_, css) => `<style>${transformSync(css, { loader: 'css', minify: true }).code.trim()}</style>`)
  .replace(/<script type="module">([^]*?)<\/script>/, (_, js) => {
    // GLSL lives in template strings, which esbuild leaves alone
    js = js.replace(/(#version 300 es)([^`]*)/g, (_, v, s) => v + '\n' + s.replace(/\s+/g, ' ').replace(/ ?([{}();,=<>?:*/+&|-]) ?/g, '$1').trim())
    js = js.replace(/%ROWS%/, H)
    return `<script type="module">${transformSync(js, { minify: true, target: 'es2022', charset: 'utf8', format: 'esm' }).code.trim()}</script>`
  })
  .replace(/>\s+</g, '><')

const html = fill(page)
const size = s => gzipSync(s, { level: 6 }).length
for (const k of ['FONT', 'HELLOS', 'MAP']) console.log(k.padEnd(7), size(html) - size(html.replace(parts[k], '')))
console.log('total  ', size(html), 'gzipped of', BUDGET)
if (size(html) > BUDGET) throw Error('Over budget')
writeFileSync(new URL('../index.html', import.meta.url), html)
