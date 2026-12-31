// Rasterises Natural Earth's countries to a half-degree grid and squeezes the
// result with a small context-modelling arithmetic coder. The matching decoder
// lives in index.html; the two must make identical predictions.
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { feature } from 'topojson-client'

export const W = 720, H = 336 // stops at 78°S: everything below is Antarctica
const require = createRequire(import.meta.url)

// world-atlas ids are ISO numeric; hellos.txt uses alpha-2.
const NUM = {}
for (const p of `004AF008AL010AQ012DZ024AO031AZ032AR036AU040AT044BS048BH050BD051AM056BE064BT068BO070BA072BW076BR084BZ090SB096BN100BG104MM108BI112BY116KH120CM124CA132CV140CF144LK148TD152CL156CN158TW170CO174KM178CG180CD188CR191HR192CU196CY203CZ204BJ208DK214DO218EC222SV226GQ231ET232ER233EE234FO238FK239GS242FJ246FI250FR260TF262DJ266GA268GE270GM275PS276DE288GH300GR304GL320GT324GN328GY332HT340HN344HK348HU352IS356IN360ID364IR368IQ372IE376IL380IT384CI388JM392JP398KZ400JO404KE408KP410KR414KW417KG418LA422LB426LS428LV430LR434LY440LT442LU450MG454MW458MY466ML470MT478MR484MX496MN498MD499ME504MA508MZ512OM516NA524NP528NL540NC548VU554NZ558NI562NE566NG578NO586PK591PA598PG600PY604PE608PH616PL620PT624GW626TL630PR634QA642RO643RU646RW678ST682SA686SN688RS694SL703SK704VN705SI706SO710ZA716ZW724ES728SS729SD732EH740SR748SZ752SE756CH760SY762TJ764TH768TG780TT784AE788TN792TR795TM800UG804UA807MK818EG826GB834TZ840US854BF858UY860UZ862VE882WS887YE894ZM136KY850VI670VC480MU296KI258PF248AX`.match(/.{5}/g)) NUM[p.slice(0, 3)] = p.slice(3)
const BY_NAME = { Kosovo: 'XK', Somaliland: 'SO', 'N. Cyprus': 'CY' }

export function raster(codes) {
  const topo = JSON.parse(readFileSync(require.resolve('world-atlas/countries-50m.json')))
  const grid = new Uint8Array(W * H), skipped = {}
  for (const f of feature(topo, topo.objects.countries).features) {
    const code = NUM[f.id] ?? BY_NAME[f.properties.name]
    const id = codes.indexOf(code) + 1
    const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates
    let hits = 0
    // Rings run straight across the antimeridian, so unwrap their longitudes.
    // One that circles the globe (Antarctica) gets closed off at the pole.
    const unwrap = ring => {
      let turn = 0
      const out = ring.map(([x, y], i) => {
        const d = i ? x - ring[i - 1][0] : 0
        turn -= Math.round(d / 360) * 360
        return [x + turn, y]
      })
      if (turn) out.push([out.at(-1)[0], -91], [out[0][0], -91], out[0])
      return out
    }
    // Even-odd scanline fill, sampling at cell centres.
    for (const rings of polys.map(p => p.map(unwrap))) for (let y = 0; y < H; y++) {
      const lat = 90 - (y + .5) / 2, xs = []
      for (const ring of rings) for (let i = 1; i < ring.length; i++) {
        const [ax, ay] = ring[i - 1], [bx, by] = ring[i]
        if (ay > lat !== by > lat) xs.push(ax + (lat - ay) / (by - ay) * (bx - ax))
      }
      xs.sort((a, b) => a - b)
      for (let k = 0; k < xs.length; k += 2)
        for (let x = Math.ceil((xs[k] + 180) * 2 - .5); (x + .5) / 2 - 180 < xs[k + 1]; x++) {
          hits++
          if (id) grid[y * W + (x % W + W) % W] = id
        }
    }
    if (!id && hits) skipped[f.properties.name] = hits
  }
  // Natural Earth draws de facto borders. Follow the UN on Crimea.
  const ru = codes.indexOf('RU') + 1, ua = codes.indexOf('UA') + 1
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const lon = (x + .5) / 2 - 180, lat = 90 - (y + .5) / 2
    if (lon > 32 && lon < 36.6 && lat > 44 && lat < 46.2 && grid[y * W + x] === ru) grid[y * W + x] = ua
  }
  const seen = new Set(grid)
  return { grid, skipped, missing: codes.filter((_, i) => !seen.has(i + 1)) }
}

export function encode(grid) {
  let lo = 0, hi = 0xffffffff, out = [], model = {}
  const bit = (ctx, b) => {
    const m = model[ctx] ??= [.4, .4]
    const mid = lo + Math.floor((hi - lo) * m[1] / (m[0] + m[1]))
    b ? hi = mid : lo = mid + 1
    m[+b]++
    while (!((lo ^ hi) >>> 24)) { out.push(hi >>> 24); lo = lo << 8 >>> 0; hi = (hi << 8 | 255) >>> 0 }
  }
  const at = i => grid[i] || 0
  for (let i = 0; i < W * H; i++) {
    const v = grid[i], w = at(i - 1), n = at(i - W), e = at(i - W + 1), q = at(i - W - 1)
    const same = (a, b) => +(a === b)
    const c = '' + same(w, n) + same(n, e) + same(n, q) + same(w, at(i - 2)) + same(n, at(i - W * 2)) + same(e, at(i - W + 2)) + +!w + +!n
    // Guess west, north, north-east, further east, then sea. If all miss, spell
    // the id out, given the neighbour.
    let tried = [], hit = 0
    for (const g of [w, n, e, at(i - W + 3), 0]) if (!tried.includes(g)) {
      hit = v === g
      bit(tried.length + c, hit)
      if (hit) break
      tried.push(g)
    }
    if (!hit) for (let k = 1, j = 8; j--;) { const b = v >> j & 1; bit('x' + (w || n) + '_' + k, b); k = k * 2 + b }
  }
  out.push(hi >>> 24, hi >>> 16 & 255, hi >>> 8 & 255, hi & 255)
  while (out.length % 3) out.push(0)
  return Buffer.from(out).toString('base64')
}
