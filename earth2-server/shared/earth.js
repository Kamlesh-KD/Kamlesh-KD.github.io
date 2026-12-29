// Earth at 1:100. Real coastlines, elevation and climate come from earth.bin.gz; everything smaller
// (hills, cities, roads, trees, rocks) is worked out from it. The server and every browser run this
// same code and get the same world, so only what changes ever travels over the network.

import { RIVERS } from './rivers.js'
export const RADIUS = 63_710 // metres: 6,371 km / 100
export const SKINS = ['#f3d3b8', '#d9a47c', '#a86f47', '#6b4226']
export const SHIRTS = ['#5329c5', '#e4572e', '#17805f', '#f2b134', '#2f7fd1', '#d64a8a']
export const PHYSICS = {
  gravity: { min: 0.1, max: 3, step: 0.05, start: 1 },
  sun: { min: 0.4, max: 1.8, step: 0.05, start: 1 },
  sea: { min: -10, max: 40, step: 0.5, start: 0 },
  day: { min: 60, max: 3600, step: 60, start: 1200 },
}
export const startingPhysics = () => Object.fromEntries(Object.entries(PHYSICS).map(([k, v]) => [k, v.start]))
export const [OCEAN, ICE, TUNDRA, TAIGA, FOREST, GRASS, DESERT, JUNGLE, SAVANNA] = [0, 1, 2, 3, 4, 5, 6, 7, 8]
export const BIOMES = ['Coast', 'Ice sheet', 'Tundra', 'Taiga', 'Forest', 'Plains', 'Desert', 'Jungle', 'Savanna']

// ---------- small maths ----------
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
// Metres along the ground. Built on the chord, which stays exact for things a step apart.
export const metres = (a, b) => 2 * RADIUS * Math.asin(Math.min(1, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / 2))
export const fromLatLon = (lat, lon) => { const p = (lat * Math.PI) / 180, l = (lon * Math.PI) / 180; return [Math.cos(p) * Math.cos(l), Math.sin(p), -Math.cos(p) * Math.sin(l)] }
export const toLatLon = (d) => [(Math.asin(clamp(d[1], -1, 1)) * 180) / Math.PI, (Math.atan2(-d[2], d[0]) * 180) / Math.PI]
export const eastOf = (d) => (Math.abs(d[1]) > 0.999999 ? [0, 0, -1] : unit([d[2], 0, -d[0]]))
export const northOf = (d) => cross(d, eastOf(d))
export const heading = (d, b) => { const e = eastOf(d), n = cross(d, e), s = Math.sin(b), c = Math.cos(b); return [e[0] * s + n[0] * c, e[1] * s + n[1] * c, e[2] * s + n[2] * c] }
export const bearing = (d, f) => Math.atan2(dot(f, eastOf(d)), dot(f, northOf(d)))
export const bearingTo = (a, b) => bearing(a, [b[0] - a[0], b[1] - a[1], b[2] - a[2]])
export const walk = (d, b, m) => { const f = heading(d, b), k = m / RADIUS; return unit([d[0] + f[0] * k, d[1] + f[1] * k, d[2] + f[2] * k]) }

export function hash(x, y, z, seed) {
  let h = seed | 0
  h = Math.imul(h ^ x, 0x27d4eb2d); h ^= h >>> 15
  h = Math.imul(h ^ y, 0x165667b1); h ^= h >>> 13
  h = Math.imul(h ^ z, 0x2545f491); h ^= h >>> 16
  return (h >>> 0) / 4294967296
}
export function noise(x, y, z, seed) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z)
  let u = x - X, v = y - Y, w = z - Z
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w)
  const a = hash(X, Y, Z, seed), b = hash(X + 1, Y, Z, seed), c = hash(X, Y + 1, Z, seed), e = hash(X + 1, Y + 1, Z, seed)
  const f = hash(X, Y, Z + 1, seed), g = hash(X + 1, Y, Z + 1, seed), i = hash(X, Y + 1, Z + 1, seed), j = hash(X + 1, Y + 1, Z + 1, seed)
  const p = a + (b - a) * u, q = c + (e - c) * u, r = f + (g - f) * u, s = i + (j - i) * u
  const m = p + (q - p) * v, n = r + (s - r) * v
  return m + (n - m) * w
}
export const wave = (d, size, seed) => { const k = RADIUS / size; return noise(d[0] * k, d[1] * k, d[2] * k, seed) * 2 - 1 }
export const random = (seed) => { let i = 0; return () => hash(i++, seed, 77, 9176) }

// ---------- the real map ----------
const W = 4096, H = 2048, BW = 2048, BH = 1024
let relief, climate
const metresOf = Float32Array.from({ length: 256 }, (_, v) => { const t = (v - 128) / 127; return Math.sign(t) * t * t * 90 })
export async function loadEarth(response) {
  let raw = new Uint8Array(await response.arrayBuffer())
  if (raw[0] === 0x1f && raw[1] === 0x8b) raw = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()) // unless the network already unpacked it
  if (raw.length !== W * H + BW * BH) throw new Error('The map file is damaged')
  relief = raw.subarray(0, W * H); climate = raw.subarray(W * H)
  for (const c of CITIES) c.base = Math.max(1.6, mapHeight(c.d))
  makeRivers(); makeRoads(); makeStations()
}
export const loaded = () => !!relief

function mapHeight(d) { // smooth between the map's pixels, which are about 100 m apart
  const x = (Math.atan2(-d[2], d[0]) / (2 * Math.PI) + 0.5) * W - 0.5, y = clamp((0.5 - Math.asin(clamp(d[1], -1, 1)) / Math.PI) * H - 0.5, 1, H - 2)
  const X = Math.round(x), Y = Math.round(y), u = x - X, v = y - Y
  const a = [0.5 * (0.5 - u) ** 2, 0.75 - u * u, 0.5 * (0.5 + u) ** 2], b = [0.5 * (0.5 - v) ** 2, 0.75 - v * v, 0.5 * (0.5 + v) ** 2]
  let s = 0
  for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) s += a[i] * b[j] * metresOf[relief[clamp(Y + j - 1, 0, H - 1) * W + ((X + i - 1 + W) % W)]]
  return s
}
export function climateAt(d) { // borders wander a little, so that map pixels never show
  const j = 0.0016, e = [d[0] + wave(d, 160, 5) * j, d[1] + wave(d, 160, 6) * j, d[2] + wave(d, 160, 7) * j]
  const [lat, lon] = toLatLon(unit(e))
  return climate[clamp(Math.floor(((90 - lat) / 180) * BH), 0, BH - 1) * BW + (Math.floor(((lon + 180) / 360) * BW) % BW)]
}
export function mapPixel(px, py) { const y = Math.floor(py * H), x = Math.floor(px * W); return metresOf[relief[y * W + x]] < 0 ? OCEAN : climate[Math.floor(py * BH) * BW + Math.floor(px * BW)] || GRASS }

function wildHeight(d) {
  const h = mapHeight(d), a = Math.abs(h)
  if (h < -3) return h
  // Lowlands stay flat, as real plains do. Highlands get hills, crags and valleys.
  const high = smooth(6, 34, h), calm = smooth(0.2, 1.6, a)
  let n = wave(d, 420, 11) * (0.5 + high * 9) + wave(d, 150, 12) * (0.35 + high * 5) + wave(d, 46, 13) * (0.16 + high * 1.6) + wave(d, 13, 14) * (0.05 + high * 0.35)
  if (high > 0) n += (1 - Math.abs(wave(d, 260, 15))) ** 4 * 16 * high
  return h + n * calm
}

// ---------- cities ----------
const U = 'city', T = 'village'
export const CITIES = [
  ['New York', 40.75, -73.95, U, 300], ['Los Angeles', 34.1, -118.1, U, 250], ['Chicago', 41.85, -87.8, U, 250], ['Mexico City', 19.4, -99.1, U, 250], ['Toronto', 43.8, -79.5, U, 200],
  ['San Francisco', 37.6, -122.2, U, 200], ['Houston', 29.8, -95.5, U, 200], ['Denver', 39.7, -105, U, 150], ['Vancouver', 49.2, -122.8, U, 150], ['Miami', 26.1, -80.4, U, 150], ['Montreal', 45.6, -73.7, U, 150], ['Seattle', 47.5, -122, U, 150],
  ['Rio de Janeiro', -22.75, -43.3, U, 200], ['São Paulo', -23.5, -46.7, U, 250], ['Buenos Aires', -34.7, -58.7, U, 200], ['Lima', -12, -76.8, U, 200], ['Bogotá', 4.7, -74.1, U, 200], ['Santiago', -33.5, -70.6, U, 150],
  ['London', 51.5, -0.2, U, 300], ['Paris', 48.85, 2.35, U, 250], ['Berlin', 52.5, 13.4, U, 200], ['Madrid', 40.4, -3.7, U, 200], ['Rome', 42, 12.7, U, 200], ['Istanbul', 41.2, 28.7, U, 250], ['Moscow', 55.75, 37.6, U, 250], ['Vienna', 48.2, 16.4, U, 150], ['Stockholm', 59.4, 17.7, U, 150], ['Kyiv', 50.4, 30.5, U, 150], ['Warsaw', 52.2, 21, U, 150], ['Lisbon', 38.9, -9, U, 150],
  ['Cairo', 30, 31.3, U, 250], ['Lagos', 6.8, 3.5, U, 250], ['Nairobi', -1.3, 36.8, U, 200], ['Johannesburg', -26.2, 28, U, 200], ['Casablanca', 33.4, -7.4, U, 150], ['Addis Ababa', 9, 38.7, U, 150], ['Cape Town', -33.8, 18.8, U, 150], ['Kinshasa', -4.5, 15.5, U, 200],
  ['Tokyo', 35.8, 139.5, U, 300], ['Shanghai', 31.2, 121.2, U, 300], ['Beijing', 39.9, 116.4, U, 250], ['Delhi', 28.6, 77.2, U, 300], ['Mumbai', 19.2, 73.2, U, 250], ['Kathmandu', 27.7, 85.3, U, 150], ['Pokhara', 28.2, 83.98, U, 150], ['Dhaka', 23.8, 90.4, U, 200], ['Bangkok', 14, 100.6, U, 200], ['Singapore', 1.6, 103.7, U, 150], ['Jakarta', -6.4, 106.9, U, 250], ['Manila', 14.7, 121.1, U, 200], ['Seoul', 37.5, 127.1, U, 250], ['Hong Kong', 22.7, 114.1, U, 200], ['Dubai', 25, 55.4, U, 200], ['Tehran', 35.6, 51.4, U, 200], ['Karachi', 25.1, 67.3, U, 200], ['Almaty', 43.2, 76.9, U, 150], ['Novosibirsk', 55, 82.9, U, 150], ['Riyadh', 24.7, 46.7, U, 150],
  ['Sydney', -33.8, 150.8, U, 250], ['Melbourne', -37.6, 145, U, 200], ['Perth', -32, 116.1, U, 150], ['Auckland', -37.1, 174.9, U, 150],
  ['Yanomami', 2.2, -64, T, 90], ['Xingu', -11.5, -53.3, T, 90], ['Cusco', -13.5, -72, T, 100], ['Navajo', 36.4, -110, T, 80], ['Inuvik', 67.5, -133.5, T, 80], ['Timbuktu', 16.7, -3, T, 100], ['Maasai Mara', -1.6, 35.2, T, 90], ['Himba', -18, 13.8, T, 80], ['Dogon', 14.4, -3.4, T, 80], ['Ghandruk', 28.6, 83.6, T, 90], ['Namche', 27.75, 86.75, T, 80], ['Ulgii', 48.9, 90, T, 90], ['Yakutia', 62, 129.7, T, 80], ['Borneo', 1, 114, T, 90], ['Papua', -5.7, 144.3, T, 90], ['Uluru', -25.2, 131, T, 80], ['Sápmi', 68.5, 23.5, T, 80], ['Siwa', 29.2, 25.6, T, 80],
].map(([name, lat, lon, kind, r], id) => { const d = fromLatLon(lat, lon); return { id, name, lat, lon, kind, r, d, e: eastOf(d), n: northOf(d) } })
const EDGE = 110 // how far a city's level ground takes to meet the wild
// Inside a city we use plain metres: x to the east, z to the north.
export const toLocal = (c, d) => { const k = RADIUS / dot(d, c.d); return [dot(d, c.e) * k, dot(d, c.n) * k] }
export const fromLocal = (c, x, z) => unit([c.d[0] * RADIUS + c.e[0] * x + c.n[0] * z, c.d[1] * RADIUS + c.e[1] * x + c.n[1] * z, c.d[2] * RADIUS + c.e[2] * x + c.n[2] * z])
export const STREET = 48, ROAD = 4.5

export const ladderSide = (i) => [[1, 0], [-1, 0], [0, 1], [0, -1]][i]
export const FREEZE = -12 // the sea turns to ice below this

// How a city builds. Each region has its own mix of houses, and each house its own walls, paints and roof.
export const HOUSES = { // wall: which picture of a wall; roof: flat, gable, hip, mansard, dome or crown; high: storeys
  glass: { wall: 'glass', paint: ['#9fb6c6', '#8aa7b5', '#b8c4c9', '#7f97a8'], roof: ['flat'], high: [8, 32], tiers: 0.45 },
  deco: { wall: 'stone', paint: ['#d8cbb2', '#c9b99c', '#bfae95', '#d6d0c4'], roof: ['crown', 'flat'], high: [7, 26], tiers: 1 },
  brick: { wall: 'brick', paint: ['#a4523c', '#8c4433', '#b8674a', '#7a4a3a', '#c08a66'], roof: ['flat'], high: [3, 7] },
  haussmann: { wall: 'balcony', paint: ['#e6dcc4', '#ddd0b4', '#efe7d6'], roof: ['mansard'], high: [4, 6] },
  terrace: { wall: 'sash', paint: ['#e9e2d2', '#c76f55', '#d9c48f', '#8fa7a0', '#b9c4cf', '#e3b9a0'], roof: ['gable'], high: [2, 4] },
  plaster: { wall: 'shutter', paint: ['#e8c79a', '#e2b184', '#f0e0c0', '#d99a77', '#efe6d4'], roof: ['hip', 'flat'], high: [2, 5] },
  panel: { wall: 'panel', paint: ['#c9c6bd', '#b7bcc0', '#d3cbb8', '#a9b4b0'], roof: ['flat'], high: [5, 10] },
  modern: { wall: 'strip', paint: ['#e4e4e0', '#c8ccd0', '#8c9299', '#d9d2c4', '#5e666e'], roof: ['flat'], high: [4, 15], tiers: 0.3 },
  painted: { wall: 'concrete', paint: ['#e7a26a', '#7fb0a8', '#e6d27e', '#d98a8a', '#9db7d6', '#efe9dc', '#b6cf95'], roof: ['flat'], high: [2, 6] },
  sand: { wall: 'arch', paint: ['#d9bd8c', '#cfae7a', '#e6d2a8', '#c89f6c'], roof: ['flat', 'dome'], high: [2, 5] },
  newari: { wall: 'carved', paint: ['#a8553c', '#94482f', '#b5664a'], roof: ['pagoda', 'flat'], high: [3, 5] },
}
const REGIONS = [
  [['New York', 'Chicago', 'Toronto', 'Montreal'], ['glass', 'deco', 'brick', 'brick', 'modern', 'terrace']], [['Los Angeles', 'San Francisco', 'Houston', 'Denver', 'Vancouver', 'Miami', 'Seattle', 'Sydney', 'Melbourne', 'Perth', 'Auckland', 'Johannesburg', 'Cape Town'], ['modern', 'glass', 'plaster', 'terrace', 'terrace', 'brick']],
  [['London', 'Berlin', 'Stockholm', 'Warsaw'], ['terrace', 'terrace', 'brick', 'haussmann', 'modern', 'glass']], [['Paris', 'Vienna', 'Madrid'], ['haussmann', 'haussmann', 'haussmann', 'terrace', 'modern']], [['Rome', 'Lisbon', 'Istanbul', 'Casablanca'], ['plaster', 'plaster', 'haussmann', 'terrace', 'modern']],
  [['Moscow', 'Kyiv', 'Almaty', 'Novosibirsk'], ['panel', 'panel', 'haussmann', 'modern', 'brick']], [['Cairo', 'Tehran', 'Riyadh', 'Karachi'], ['sand', 'sand', 'painted', 'modern', 'panel']], [['Dubai'], ['glass', 'glass', 'modern', 'sand']],
  [['Tokyo', 'Shanghai', 'Beijing', 'Seoul', 'Hong Kong', 'Singapore', 'Bangkok', 'Jakarta', 'Manila'], ['modern', 'glass', 'panel', 'painted', 'modern', 'terrace']], [['Kathmandu', 'Pokhara'], ['newari', 'painted', 'painted', 'newari', 'brick']],
]
const stylesOf = (name) => REGIONS.find(([l]) => l.includes(name))?.[1] ?? ['painted', 'plaster', 'painted', 'modern', 'panel']
export const STOREY = 3.2, RUN = 2.25, LANE = 1.3 // stairs climb a storey over 2 x RUN metres, in two lanes side by side

const LOTS = [ // how a block between four streets is divided: x, z, width, depth
  [[0, 0, 27, 27]], [[-9, -9, 14, 14], [9, -9, 14, 14], [-9, 9, 14, 14], [9, 9, 14, 14]], [[0, -9.5, 31, 12], [0, 9.5, 31, 12]], [[-8, 0, 15, 31], [9, -9, 13, 13], [9, 9, 13, 13]],
  [-12.6, -6.3, 0, 6.3, 12.6].flatMap((x) => [[x, -10, 6.3, 11.5, 1], [x, 10, 6.3, 11.5, 1]]), [[-10, -8, 11, 15], [3, -9.5, 13, 12], [12.5, 5, 7, 21, 1], [-6, 10, 19, 11.5]], [[0, -7, 31, 17], [-8, 10.5, 15, 10.5], [8, 10.5, 14, 10.5]],
]
const plans = new Map()
export function plan(c) {
  if (plans.has(c)) return plans.get(c)
  const r = random(c.id * 7919 + 13), p = { boxes: [], huts: [], parks: [], lamps: [], parking: [], station: null }
  if (c.kind === U) {
    const n = Math.ceil(c.r / STREET), styles = stylesOf(c.name)
    for (let i = -n; i < n; i++) for (let j = -n; j < n; j++) {
      const x = (i + 0.5) * STREET, z = (j + 0.5) * STREET, far = Math.hypot(x, z)
      if (far > c.r - 30) continue
      p.lamps.push({ x: i * STREET + 6, z: j * STREET + 6 })
      if (!p.station && far > 50 && (r() < 0.2 || far > c.r - 62)) { p.station = { x, z }; continue }
      if (far > 40 && r() < 0.13) { p.parks.push({ x, z }); continue }
      const centre = 1 - far / c.r, own = Math.floor(r() * LOTS.length), lots = centre > 0.55 && r() < 0.5 ? LOTS[0] : LOTS[own], row = styles[Math.floor(r() * styles.length)]
      for (const [ox, oz, w0, d0, tight] of lots) {
        if (r() < 0.05) continue
        let style = tight && r() < 0.7 ? row : styles[Math.floor(r() * styles.length)]
        if (tight && HOUSES[style].high[1] > 9) style = styles.find((s) => HOUSES[s].high[1] < 9) ?? 'brick'
        const S = HOUSES[style], w = tight ? w0 : w0 - r() * 2.5, d = tight ? d0 - r() * 1.5 : d0 - r() * 2.5, small = Math.min(w, d)
        let high = Math.round(S.high[0] + (S.high[1] - S.high[0]) * (S.high[1] > 9 ? centre ** 1.4 * (0.5 + r() * 0.8) * (0.6 + c.r / 750) : r()))
        high = clamp(high, 2, small < 8 ? 6 : 34)
        const h = Math.round(high * STOREY * 100) / 100, roof = high > 8 && S.roof[0] !== 'crown' ? 'flat' : S.roof[Math.floor(r() * S.roof.length)], tiers = [{ w, d, h }]
        if (high > 7 && small > 13 && r() < (S.tiers ?? 0)) { // tall buildings step back as they rise
          const a = Math.max(3, Math.round(high * (0.4 + r() * 0.25))); tiers[0].h = a * STOREY; const k = Math.max(0.68, 10 / small); let top = { w: w * k, d: d * k, h }
          if (high > 13 && small * k * 0.8 > 10) { const b2 = Math.round((a + high) / 2) + 1; tiers.push({ ...top, h: b2 * STOREY }); top = { w: top.w * 0.8, d: top.d * 0.8, h } }
          tiers.push(top)
        }
        const b = { x: x + ox, z: z + oz, w, d, h, high, tiers, style, roof, color: S.paint[Math.floor(r() * S.paint.length)], ladder: -1, seed: Math.floor(r() * 250) }
        // The door is on the side closest to a street.
        const gap = [0, 1, 2, 3].map((s) => { const [nx, nz] = ladderSide(s); return 17 - (ox * nx + oz * nz + (nx ? w : d) / 2) + (tight && Math.abs(nx) === (w0 > d0 ? 0 : 1) ? 9 : 0) })
        b.door = gap.indexOf(Math.min(...gap))
        if (!tight && tiers.length === 1 && roof === 'flat' && r() < 0.14) { const s = [0, 1, 2, 3].filter((q) => q !== b.door && gap[q] < 5); if (s.length) b.ladder = s[0] }
        p.boxes.push(b)
      }
      if (r() < 0.55) p.parking.push({ x: x - 16 + r() * 32, z: z - STREET / 2 + 3, b: Math.PI / 2 })
    }
    if (!p.station) { const q = p.parks.pop() ?? { x: STREET / 2, z: STREET / 2 }; p.station = q; p.boxes = p.boxes.filter((b) => Math.abs(b.x - q.x) > 20 || Math.abs(b.z - q.z) > 20) }
  } else {
    const count = 12 + Math.floor(r() * 6)
    for (let i = 0; i < count; i++) {
      const a = (i / count) * 6.283 + r() * 0.3, far = 24 + r() * (c.r - 38)
      if (Math.min(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))) * far < 6.5) continue
      p.huts.push({ x: Math.cos(a) * far, z: Math.sin(a) * far, r: 2.6 + r() * 1.3, turn: a })
    }
    p.parking.push({ x: 5, z: 30, b: 0 }, { x: -5, z: -30, b: 3.1 })
  }
  p.boxes.forEach((b, i) => {
    const h = hash(c.id, i, 5, 99), [nx, nz] = ladderSide(b.door), top = b.tiers.at(-1), wide = nx ? top.d : top.w
    b.kind = h < 0.16 ? 'shop' : h < 0.27 ? 'cafe' : h < 0.35 ? 'clinic' : h < 0.45 ? 'wear' : 'home'
    b.stair = { ux: -nx, uz: -nz, vx: nz, vz: -nx, at: wide / 2 - LANE - 0.4 } // u runs away from the door, v to the side
    b.open = ['flat', 'crown'].includes(b.roof); b.flights = b.open ? b.high : b.high - 1; b.rise = { gable: 2.6, hip: 2.3, mansard: 2.4, pagoda: 2, dome: 2.6 }[b.roof] ?? 0
  })
  if (p.boxes.length && !p.boxes.some((b) => b.kind === 'wear')) p.boxes[0].kind = 'wear' // every city sells clothes
  p.huts.forEach((h, i) => { h.kind = i === 0 ? 'shop' : i === 1 ? 'clinic' : 'home'; h.dir = Math.atan2(-h.z, -h.x) })
  p.balls = c.kind === U ? p.parks.slice(0, 3) : [{ x: 9, z: 9 }]
  plans.set(c, p)
  return p
}
export const nearestCity = (d, kind) => CITIES.reduce((a, c) => ((kind && c.kind !== kind) || (a && dot(a.d, d) >= dot(c.d, d)) ? a : c), null)
export const cityAt = (d, extra = 0) => { const c = nearestCity(d); return metres(c.d, d) < c.r + extra ? c : null }
export const streetSpot = (c, r = Math.random) => {
  if (c.kind === T) { const m = 8 + r() * (c.r - 24), o = (r() - 0.5) * 7, s = r() < 0.5 ? 1 : -1; return r() < 0.5 ? fromLocal(c, o, m * s) : fromLocal(c, m * s, o) }
  const n = Math.max(1, Math.floor(c.r / STREET / 2)), k = () => Math.round((r() - 0.5) * 2 * n) * STREET
  return r() < 0.5 ? fromLocal(c, k() + 6, k() + (r() - 0.5) * 30) : fromLocal(c, k() + (r() - 0.5) * 30, k() + 6)
}
// Keeps something round out of buildings. Returns where it ends up, and the wall it touched.
export const ROOM = 2.9 // height of a room; the floor above is 0.3 thick
const WALL = 0.25, GAP = 0.85
const tierAt = (b, rel) => b.tiers.find((t) => t.h > rel + 0.35) // the part of the building at this height
const stairAt = (b, x, z) => { const s = b.stair, dx = x - b.x, dz = z - b.z; return [dx * s.ux + dz * s.uz, dx * s.vx + dz * s.vz - s.at] }
const onFlight = (u, v) => Math.abs(u) < RUN && Math.abs(v) < LANE
const flightHeight = (k, u) => (k + ((k % 2 ? RUN - u : u + RUN) / (2 * RUN))) * STOREY
export function keepOut(d, y, radius, solid = false) {
  const c = nearestCity(d)
  if (metres(c.d, d) > c.r + 10) return { d, hit: null }
  let [x, z] = toLocal(c, d), hit = null
  const rel = y - c.base
  for (const b of plan(c).boxes) {
    if (Math.abs(x - b.x) > b.w / 2 + radius || Math.abs(z - b.z) > b.d / 2 + radius) continue
    const t = tierAt(b, rel)
    if (!t) continue
    const dx = x - b.x, dz = z - b.z, px = t.w / 2 + radius - Math.abs(dx), pz = t.d / 2 + radius - Math.abs(dz)
    if (px <= 0 || pz <= 0) continue
    if (!solid) { // walls all the way up, and a doorway at the bottom
      for (const [cx, cz, hw, hd] of wallsOf(b, t, rel < 2.2)) {
        const ax = x - b.x - cx, az = z - b.z - cz, qx = hw + radius - Math.abs(ax), qz = hd + radius - Math.abs(az)
        if (qx <= 0 || qz <= 0) continue
        if (qx < qz) { x += Math.sign(ax) * qx; hit = { c, b, nx: Math.sign(ax), nz: 0 } } else { z += Math.sign(az) * qz; hit = { c, b, nx: 0, nz: Math.sign(az) } }
      }
      const [u, v] = stairAt(b, x, z), lane = v < 0 ? 0 : 1 // no walking into the underside of the stairs
      if (onFlight(u, v)) for (let k = lane; k < b.flights; k += 2) { const s = flightHeight(k, u) - rel; if (s > 0.55 && s < 1.6) { const m = (lane ? 1 : -1) * (LANE + radius * 0.5) - v; x += b.stair.vx * m; z += b.stair.vz * m; hit = { c, b, nx: 0, nz: 0 }; break } }
      continue
    }
    if (px < pz) { x += Math.sign(dx) * px; hit = { c, b, nx: Math.sign(dx), nz: 0 } } else { z += Math.sign(dz) * pz; hit = { c, b, nx: 0, nz: Math.sign(dz) } }
  }
  for (const b of plan(c).huts) {
    const dx = x - b.x, dz = z - b.z, l = Math.hypot(dx, dz) || 1
    if (!solid && rel < 2) {
      const f = dx * Math.cos(b.dir) + dz * Math.sin(b.dir), side = Math.abs(dx * Math.sin(b.dir) - dz * Math.cos(b.dir))
      if (f > 0 && side < 0.8 - radius * 0.5) continue // the doorway
      const inner = b.r - WALL - radius
      if (l < b.r - WALL / 2) { if (l > inner) { x = b.x + (dx / l) * inner; z = b.z + (dz / l) * inner; hit = { c, b, nx: -dx / l, nz: -dz / l } } continue }
    }
    if (l < b.r + radius && rel < 3.6) { x = b.x + (dx / l) * (b.r + radius); z = b.z + (dz / l) * (b.r + radius); hit = { c, b, nx: dx / l, nz: dz / l } }
  }
  return hit ? { d: fromLocal(c, x, z), hit } : { d, hit: null }
}
function wallsOf(b, t, ground) {
  return ((t.walls ??= {})[ground] ??= [0, 1, 2, 3].flatMap((s) => {
    const [nx, nz] = ladderSide(s), long = nx ? t.d / 2 : t.w / 2, at = (nx ? t.w : t.d) / 2 - WALL / 2
    const piece = (from, to) => { const m = (from + to) / 2, h = (to - from) / 2; return nx ? [nx * at, m, WALL / 2, h] : [m, nz * at, h, WALL / 2] }
    return ground && s === b.door ? [piece(-long, -GAP), piece(GAP, long)] : [piece(-long, long)]
  }))
}
function boxAt(d) {
  const c = nearestCity(d)
  if (metres(c.d, d) > c.r + 10) return null
  const [x, z] = toLocal(c, d), b = plan(c).boxes.find((q) => Math.abs(x - q.x) < q.w / 2 && Math.abs(z - q.z) < q.d / 2)
  return { c, b, x, z }
}
// The building someone is inside of, if any, and on which floor. Upstairs is always somebody's home.
export function inside(d, y = null) {
  const at = boxAt(d)
  if (!at) return null
  const { c, x, z } = at, rel = y === null ? 0 : y - c.base
  let b = at.b
  if (b) { const t = tierAt(b, rel); if (!t || Math.abs(x - b.x) > t.w / 2 || Math.abs(z - b.z) > t.d / 2) return null; const storey = Math.max(0, Math.floor((rel + 0.5) / STOREY)); return { c, b, storey, kind: storey ? 'flat' : b.kind } }
  if (rel > ROOM) return null
  b = plan(c).huts.find((q) => Math.hypot(x - q.x, z - q.z) < q.r)
  return b ? { c, b, storey: 0, kind: b.kind } : null
}
export function ceiling(d, y) { // how high you can jump here
  const at = boxAt(d), b = at?.b
  if (!b) return Infinity
  const rel = y - at.c.base, [u, v] = stairAt(b, at.x, at.z)
  return rel > b.h - 0.5 || onFlight(u, v) ? Infinity : at.c.base + Math.floor((rel + 0.5) / STOREY) * STOREY + ROOM
}
export const onRoof = (d, y) => { const at = boxAt(d); return !!at?.b && y > at.c.base + at.b.tiers[0].h - 0.3 && !inside(d, y) }
export function doorOf(c, b, out = 1.5) {
  if (b.r) return fromLocal(c, b.x + Math.cos(b.dir) * (b.r + out), b.z + Math.sin(b.dir) * (b.r + out))
  const [nx, nz] = ladderSide(b.door)
  return fromLocal(c, b.x + nx * (b.w / 2 + out), b.z + nz * (b.d / 2 + out))
}
// Warm places where you can cook: the hearth of every village.
export const hearth = (d) => { const c = nearestCity(d, 'village'); return metres(c.d, d) < 5 }

// The floor, stair or roof under your feet, if you are in or on a building.
export function roofUnder(d, y) {
  const at = boxAt(d), b = at?.b
  if (!b) return -Infinity
  const { c, x, z } = at, rel = y - c.base, reach = rel + 0.55, top = b.tiers.filter((t) => Math.abs(x - b.x) < t.w / 2 && Math.abs(z - b.z) < t.d / 2).at(-1)
  if (!top) return -Infinity
  const [u, v] = stairAt(b, x, z)
  if (onFlight(u, v) && (b.open || rel < b.h - 0.5)) {
    let best = 0
    for (let k = v < 0 ? 0 : 1; k < b.flights; k += 2) { const s = flightHeight(k, u); if (s <= reach) best = s }
    return c.base + best
  }
  if (b.rise && reach > top.h) { // a sloping roof
    const ax = Math.abs(x - b.x) / (b.w / 2), az = Math.abs(z - b.z) / (b.d / 2), up = b.roof === 'gable' ? 1 - (b.w > b.d ? az : ax) : Math.min(1, (1 - Math.max(ax, az)) * (b.roof === 'mansard' ? 4 : 1.2))
    return c.base + top.h + b.rise * up
  }
  const level = Math.floor(reach / STOREY + 1e-6) * STOREY
  return level > 0 ? c.base + Math.min(level, top.h) : -Infinity
}

// ---------- rivers ----------
export const rivers = [] // { name, points: [{ d, h, w }] }, h is the water's surface, w is half its width
const riverCells = new Map()
function makeRivers() {
  if (rivers.length) return
  for (const [n, [name, wide, line]] of RIVERS.entries()) {
    const stops = line.map(([la, lo]) => fromLatLon(la, lo)), pts = []
    const total = stops.slice(1).reduce((s, q, i) => s + metres(stops[i], q), 0)
    let gone = 0
    for (let i = 0; i < stops.length - 1; i++) {
      const a = stops[i], b = stops[i + 1], long = metres(a, b), steps = Math.max(1, Math.round(long / 50)), side = unit(cross(a, b))
      for (let k = i ? 1 : 0; k <= steps; k++) {
        const t = k / steps, s = (gone + t * long) / total, calm = Math.sin(t * Math.PI)
        const m = calm * ((noise(s * total / 900, n, 3, 41) - 0.5) * 420 + (noise(s * total / 260, n, 7, 42) - 0.5) * 150) / RADIUS
        let d = unit([0, 1, 2].map((q) => a[q] * (1 - t) + b[q] * t + side[q] * m))
        for (const c of CITIES) { const far = metres(c.d, d), keep = c.r + EDGE + 50; if (far < keep) d = walk(c.d, far > 1 ? bearingTo(c.d, d) : 1, keep) } // cities stand on the banks
        pts.push({ d, h: mapHeight(d), w: (wide / 2) * (0.45 + 0.55 * smooth(0, 0.35, s)) })
      }
      gone += long
    }
    for (let k = 0; k < 10; k++) for (let i = 1; i < pts.length - 1; i++) pts[i].d = unit([0, 1, 2].map((q) => pts[i - 1].d[q] + pts[i].d[q] * 2 + pts[i + 1].d[q])) // round off the bends
    let low = 1e9
    for (const p of pts) { p.h = mapHeight(p.d); low = Math.min(low, Math.max(0, p.h - 0.8)); p.h = low } // water only ever runs downhill
    for (let k = 0; k < 8; k++) for (let i = 1; i < pts.length - 1; i++) pts[i].h = Math.min(pts[i - 1].h, (pts[i - 1].h + pts[i].h * 2 + pts[i + 1].h) / 4)
    const end = pts.findIndex((p, i) => i > pts.length * 0.5 && mapHeight(p.d) < -1.5 && p.h < 0.05), river = { name, points: end > 0 ? pts.slice(0, end + 1) : pts }
    rivers.push(river)
    for (let i = 0; i < river.points.length - 1; i++) { const seg = { river, i, p: river.points[i], q: river.points[i + 1] }; for (const key of new Set([cellKey(seg.p.d), cellKey(seg.q.d)])) { if (!riverCells.has(key)) riverCells.set(key, []); riverCells.get(key).push(seg) } }
  }
}
export const riverPoints = (d, reach, every) => { const out = []; for (const r of rivers) for (let i = 0; i < r.points.length; i += every) if (metres(r.points[i].d, d) < reach) out.push(r.points[i]); return out }
function inRiver(near, d) { // the closest river: distance from its middle, its surface and half width
  let best = null
  for (const s of near.rivs) { const [far, h, t] = besideRoad(s, d), w = s.p.w + (s.q.w - s.p.w) * t; if (!best || far - w < best.far - best.w) best = { far, h, w, s } }
  return best
}
export function waterIn(d, near, sea) { const r = near.rivs.length ? inRiver(near, d) : null; return r && r.far < r.w + 3 ? Math.max(sea, r.h) : sea }
export const water = (d, world) => waterIn(d, nearby(d, world), world.physics.sea) // the surface of the sea or river here
export function current(d, world) { // where the river takes you, in m/s
  const r = inRiver(nearby(d, world), d)
  if (!r || r.far > r.w || r.h < world.physics.sea + 0.02) return null
  const k = 1.1 * (1 - (r.far / r.w) ** 2) + 0.15, v = r.s.v, l = Math.hypot(...v) || 1
  return v.map((x) => (x / l) * k)
}
// A road crosses a river on a bridge. This is its deck, if you are on one.
export function deckIn(d, near) {
  const r = near.segs.length && near.rivs.length ? inRiver(near, d) : null
  if (!r || r.far > r.w + 12) return -Infinity
  let deck = -Infinity
  for (const s of near.segs) { const [far, h] = besideRoad(s, d); if (far < 4.7) deck = Math.max(deck, h + 0.1) }
  return deck
}
export const deck = (d, world) => deckIn(d, nearby(d, world))
const tarmac = (d, near) => (near.segs.some((s) => besideRoad(s, d)[0] < 4.35) ? 0.1 : 0) // roads lie a little above the ground
export const surface = (d, world) => { const n = nearby(d, world); return Math.max(heightIn(d, n) + tarmac(d, n), deckIn(d, n)) } // ground, road or bridge
export const paved = (d, world) => heightIn(d, nearby(d, world)) + tarmac(d, nearby(d, world))

// ---------- fuel stations ----------
export const stations = [] // { d, h, b, c }: where, how high, which way it faces, and its city if it has one
function makeStations() {
  if (stations.length) return
  for (const c of CITIES) { const s = plan(c).station; if (s) stations.push({ d: fromLocal(c, s.x, s.z), h: c.base, b: 0, c }) }
  for (const r of roads) {
    const n = Math.max(0, Math.round((r.points.length * 60) / 3600))
    for (let k = 1; k <= n; k++) {
      const i = Math.round((r.points.length * k) / (n + 1)), p = r.points[i], q = r.points[i + 1]
      if (!q || near3(riverCells, p.d, 60).some((s) => metres(s.p.d, p.d) < 110) || p.h < 1.5) continue
      const b = bearingTo(p.d, q.d); stations.push({ d: walk(p.d, b + Math.PI / 2, 19), h: p.h, b, c: null })
    }
  }
}
export const stationNear = (d, m = 16) => stations.find((s) => metres(s.d, d) < m) ?? null
export const nextStation = (d) => stations.reduce((a, s) => (a && dot(a.d, d) >= dot(s.d, d) ? a : s), null)

// ---------- roads between cities ----------
export const roads = []   // { a, b, points: [{ d, h }] }, a point every 60 m
const roadCells = new Map() // coarse box -> pieces of road
const cellKey = (d) => `${Math.floor(d[0] * 160)},${Math.floor(d[1] * 160)},${Math.floor(d[2] * 160)}`
function makeRoads() {
  if (roads.length) return
  const done = new Set()
  for (const a of CITIES) {
    const near = CITIES.filter((b) => b !== a && metres(a.d, b.d) < 22_000).sort((p, q) => metres(a.d, p.d) - metres(a.d, q.d)).slice(0, 3)
    for (const b of near) {
      const key = Math.min(a.id, b.id) + '-' + Math.max(a.id, b.id)
      if (done.has(key)) continue
      done.add(key)
      const long = metres(a.d, b.d), n = Math.round(long / 60), pts = []
      const side = unit(cross(a.d, b.d))
      let wet = 0
      for (let i = 0; i <= n; i++) {
        const t = i / n, m = t * long
        if (m < a.r || long - m < b.r) continue
        const bend = Math.sin(t * Math.PI) * (wave([t * 0.05, a.id * 0.01, b.id * 0.01], 700, 21) * 380)
        const base = unit([a.d[0] + (b.d[0] - a.d[0]) * t, a.d[1] + (b.d[1] - a.d[1]) * t, a.d[2] + (b.d[2] - a.d[2]) * t]), k = bend / RADIUS
        const d = unit([base[0] + side[0] * k, base[1] + side[1] * k, base[2] + side[2] * k]), h = mapHeight(d)
        if (h < -0.5) wet++
        pts.push({ d, h: Math.max(1.4, h) })
      }
      if (pts.length < 3 || wet > pts.length * 0.06) continue // no roads across the sea
      pts[0].h = a.base; pts.at(-1).h = b.base
      for (let k = 0; k < 6; k++) for (let i = 1; i < pts.length - 1; i++) pts[i].h = (pts[i - 1].h + pts[i].h * 2 + pts[i + 1].h) / 4
      for (const p of pts) for (const s of near3(riverCells, p.d, 60)) if (metres(s.p.d, p.d) < s.p.w + 55) p.h = Math.max(p.h, s.p.h + 2.8) // high enough to cross the water
      for (const [from, by] of [[1, -1], [pts.length - 2, 1]]) for (let i = from; pts[i + by] && pts[i]; i -= by) pts[i].h = Math.max(pts[i].h, pts[i + by].h - 4) // and no steep ramps
      for (const [i0, by] of [[0, 1], [pts.length - 1, -1]]) for (let k = 1, i = i0 + by; k < 40 && pts[i]; k++, i += by) pts[i].h = Math.min(pts[i].h, pts[i - by].h + 8)
      const road = { a, b, points: pts }
      roads.push(road)
      for (let i = 0; i < pts.length - 1; i++) {
        const seg = { road, i, p: pts[i], q: pts[i + 1] }
        for (const key of new Set([cellKey(pts[i].d), cellKey(pts[i + 1].d)])) { if (!roadCells.has(key)) roadCells.set(key, []); roadCells.get(key).push(seg) }
      }
    }
  }
}
function near3(cells, d, reach) {
  const out = new Set(), k = reach / RADIUS
  for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) for (const s of cells.get(cellKey([d[0] + x * k, d[1] + y * k, d[2] + z * k])) ?? []) out.add(s)
  return [...out].filter((s) => metres(s.p.d, d) < reach + 70)
}
const roadsNear = (d, reach) => near3(roadCells, d, reach)
// The way by road from one town to another, as a list of roads and directions.
export function route(from, to) {
  const seen = new Map([[from, null]]), queue = [from]
  while (queue.length) {
    const c = queue.shift()
    if (c === to) { const out = []; for (let k = to; seen.get(k); k = seen.get(k).c) out.unshift(seen.get(k)); return out }
    for (const r of roads) { const n = r.a === c ? r.b : r.b === c ? r.a : null; if (n && !seen.has(n)) { seen.set(n, { c, road: r, back: r.b === c }); queue.push(n) } }
  }
  return null
}
export const neighbours = (c) => roads.filter((r) => r.a === c || r.b === c).map((r) => (r.a === c ? r.b : r.a))

// How far a point is from a piece of road, and the road's height there.
function besideRoad(s, d) {
  const ax = (d[0] - s.p.d[0]) * RADIUS, ay = (d[1] - s.p.d[1]) * RADIUS, az = (d[2] - s.p.d[2]) * RADIUS
  s.v ??= [(s.q.d[0] - s.p.d[0]) * RADIUS, (s.q.d[1] - s.p.d[1]) * RADIUS, (s.q.d[2] - s.p.d[2]) * RADIUS]
  const [bx, by, bz] = s.v, t = clamp((ax * bx + ay * by + az * bz) / (bx * bx + by * by + bz * bz), 0, 1)
  return [Math.hypot(ax - bx * t, ay - by * t, az - bz * t), s.p.h + (s.q.h - s.p.h) * t, t]
}

// ---------- the ground ----------
// Collects what can shape the ground within `reach` metres, so that many heights nearby are quick to find.
export function around(d, reach, world) {
  return {
    cities: CITIES.filter((c) => metres(c.d, d) < c.r + EDGE + reach),
    segs: roadsNear(d, reach + 30),
    rivs: near3(riverCells, d, reach + 90),
    fuel: stations.filter((s) => !s.c && metres(s.d, d) < reach + 45),
    edits: world.edits.filter((e) => metres(e.d, d) < e.r + reach),
  }
}
export function heightIn(d, near) {
  let h = wildHeight(d)
  let bridge = 1
  if (near.rivs.length) { // a river cuts its bed, and its banks rise gently to the land around
    const r = inRiver(near, d), bank = 14 + Math.min(60, Math.abs(h - r.h) * 2.4)
    if (r.far < r.w) h = r.h + 0.3 - (0.3 + Math.min(4.5, 0.8 + r.w * 0.17)) * (1 - (r.far / r.w) ** 2) ** 0.7
    else if (r.far < r.w + bank) h = r.h + 0.3 + (Math.max(h, r.h + 0.5) - r.h - 0.3) * smooth(0, 1, (r.far - r.w) / bank)
    bridge = smooth(r.w + 4, r.w + 12, r.far)
  }
  for (const s of near.segs) { const [far, rh] = besideRoad(s, d); if (far < 26) h += (rh - h) * (1 - smooth(5.5, 26, far)) * bridge }
  for (const s of near.fuel) { const far = metres(s.d, d); if (far < 44) h += (s.h - h) * (1 - smooth(17, 44, far)) }
  for (const c of near.cities) { const far = metres(c.d, d); if (far < c.r + EDGE) h += (c.base - h) * (1 - smooth(c.r + 4, c.r + EDGE, far)) }
  for (const e of near.edits) { const far = metres(e.d, d); if (far < e.r) { const t = 1 - far / e.r; h += e.a * t * t * (3 - 2 * t) } }
  return h
}
export const nearOf = (d, world) => nearby(d, world)
const memo = { d: [0, 0, 0], world: null, near: null, n: -1 }
function nearby(d, world) {
  if (memo.world !== world || memo.n !== world.edits.length || metres(memo.d, d) > 60) Object.assign(memo, { d, world, n: world.edits.length, near: around(d, 70, world) })
  return memo.near
}
export const height = (d, world) => heightIn(d, nearby(d, world))
export const onRoad = (d, near) => near.segs.some((s) => besideRoad(s, d)[0] < 4.6)
export const temperature = (d, h, p) => 31 - 52 * Math.abs(d[1]) ** 2.1 + (p.sun - 1) * 45 - Math.max(0, h) * 0.36

// ---------- wild things you can gather ----------
// The planet is a cube blown up into a ball. Each face is a grid of 24 m cells with up to 4 things in each.
export const CELLS = 4096
export function cubeDir(f, s, t) {
  const u = Math.tan((s * Math.PI) / 4), v = Math.tan((t * Math.PI) / 4)
  return unit([[1, v, -u], [-1, v, u], [u, 1, -v], [u, -1, v], [u, v, 1], [-u, v, -1]][f])
}
export function cubeCell(d, n = CELLS) {
  const a = d.map(Math.abs), ax = a[0] >= a[1] && a[0] >= a[2] ? 0 : a[1] >= a[2] ? 1 : 2, m = a[ax], f = ax * 2 + (d[ax] < 0 ? 1 : 0)
  const [u, v] = [[-d[2], d[1]], [d[2], d[1]], [d[0], -d[2]], [d[0], d[2]], [d[0], d[1]], [-d[0], d[1]]][f]
  const g = (x) => clamp(Math.floor(((Math.atan(x / m) * 4) / Math.PI + 1) * 0.5 * n), 0, n - 1)
  return [f, g(u), g(v)]
}
export const NODES = {
  tree: { gives: 'wood', n: 3, hits: 3, verb: 'chop the tree', r: 0.35 }, rock: { gives: 'stone', n: 3, hits: 3, verb: 'break the rock', r: 0.8 },
  iron: { gives: 'iron', n: 2, hits: 4, verb: 'mine the iron', r: 0.8 }, gold: { gives: 'gold', n: 1, hits: 6, verb: 'dig out the gold', r: 0.8 }, bush: { gives: 'berries', n: 3, hits: 1, verb: 'pick the berries', r: 0 },
}
const DENSITY = { [JUNGLE]: 0.42, [FOREST]: 0.3, [TAIGA]: 0.3, [SAVANNA]: 0.035, [GRASS]: 0.03, [DESERT]: 0.018, [TUNDRA]: 0.02 }
export function nodeAt(f, i, j, k, world, near) {
  const s = f * 31 + k * 7 + 400, a = hash(i, j, 1, s), b = hash(i, j, 2, s), roll = hash(i, j, 3, s)
  const d = cubeDir(f, ((i + ((k & 1) + 0.1 + a * 0.8) / 2) / CELLS) * 2 - 1, ((j + ((k >> 1) + 0.1 + b * 0.8) / 2) / CELLS) * 2 - 1)
  const bio = climateAt(d)
  if (bio === ICE) return null
  if (roll > 0.52 && (DENSITY[bio] ?? 0) < 0.2) return null
  const wood = (DENSITY[bio] ?? 0.02) * (bio === GRASS || bio === SAVANNA ? 1 : 0.55 + 0.9 * smooth(-0.4, 0.4, wave(d, 210, 31))) + ((DENSITY[bio] ?? 0) > 0.2 ? 0.45 * smooth(0, 0.45, wave(d, 640, 32)) : 0) // old forest stands thicker
  const kind = roll < wood ? 'tree' : roll < wood + 0.012 ? 'rock' : roll < wood + 0.018 ? (b < 0.2 ? 'gold' : 'iron') : roll < wood + 0.03 && bio !== DESERT && bio !== TUNDRA ? 'bush' : null
  if (!kind) return null
  near ??= around(d, 5, world)
  if (near.cities.some((c) => metres(c.d, d) < c.r + 14) || near.segs.some((q) => besideRoad(q, d)[0] < 9) || near.fuel.some((s) => metres(s.d, d) < 26)) return null
  const h = heightIn(d, near)
  if (h < Math.max(0.5, waterIn(d, near, world.physics.sea) + 0.4)) return null
  return { id: `${f}.${i}.${j}.${k}`, kind, d, h, bio, size: 0.8 + a * 0.6, turn: b * 6.28 }
}
export function findNode(id, world) {
  const m = /^([0-5])\.(\d{1,4})\.(\d{1,4})\.([0-3])$/.exec(id)
  return m && +m[2] < CELLS && +m[3] < CELLS ? nodeAt(+m[1], +m[2], +m[3], +m[4], world) : null
}
export const BLOCK = 8 // cells along the side of a block, about 190 m
export function nodesInBlock(f, bi, bj, world) {
  const mid = cubeDir(f, ((bi + 0.5) * BLOCK / CELLS) * 2 - 1, ((bj + 0.5) * BLOCK / CELLS) * 2 - 1), near = around(mid, 150, world), out = []
  for (let i = bi * BLOCK; i < (bi + 1) * BLOCK; i++) for (let j = bj * BLOCK; j < (bj + 1) * BLOCK; j++) for (let k = 0; k < 4; k++) { const n = nodeAt(f, i, j, k, world, near); if (n) out.push(n) }
  return out
}
export function blocksNear(d, reach) {
  const out = new Map(), step = 90
  for (let x = -reach; x <= reach; x += step) for (let z = -reach; z <= reach; z += step) {
    if (Math.hypot(x, z) > reach) continue
    const [f, i, j] = cubeCell(walk(d, Math.atan2(x, z), Math.hypot(x, z)), CELLS / BLOCK)
    out.set(`${f}.${i}.${j}`, [f, i, j])
  }
  return out
}
