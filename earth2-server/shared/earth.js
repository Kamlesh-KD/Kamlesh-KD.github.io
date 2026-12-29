// Earth at 1:100. Real coastlines, elevation and climate come from earth.bin.gz; everything smaller
// (hills, cities, roads, trees, rocks) is worked out from it. The server and every browser run this
// same code and get the same world, so only what changes ever travels over the network.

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
  makeRoads()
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

const PAINT = ['#c9bfb0', '#b7c3cc', '#d8cdb8', '#a9a4a0', '#c98f6b', '#8fa3b0', '#dcd6cc', '#b5654a', '#9fb0a4', '#e0d2b0']
const plans = new Map()
export function plan(c) {
  if (plans.has(c)) return plans.get(c)
  const r = random(c.id * 7919 + 13), p = { boxes: [], huts: [], parks: [], lamps: [], parking: [] }
  if (c.kind === U) {
    const n = Math.ceil(c.r / STREET)
    for (let i = -n; i < n; i++) for (let j = -n; j < n; j++) {
      const x = (i + 0.5) * STREET, z = (j + 0.5) * STREET, far = Math.hypot(x, z)
      if (far > c.r - 30) continue
      if (far > 40 && r() < 0.13) { p.parks.push({ x, z }); continue }
      const centre = 1 - far / c.r
      const lots = centre > 0.5 && r() < 0.45 ? [[0, 0, 26, 26]] : [[-9, -9, 14, 14], [9, -9, 14, 14], [-9, 9, 14, 14], [9, 9, 14, 14]]
      for (const [ox, oz, w, d] of lots) {
        if (r() < 0.06) continue
        const tall = 5 + r() * 7 + centre ** 2 * (c.r / 300) * (18 + r() * 62)
        const side = Math.floor(r() * 4)
        p.boxes.push({ x: x + ox, z: z + oz, w: w - r() * 3, d: d - r() * 3, h: Math.max(4, Math.round(tall / 3.2) * 3.2), color: PAINT[Math.floor(r() * PAINT.length)], ladder: r() < 0.4 ? side : -1, ox, oz })
      }
      if (r() < 0.5) p.parking.push({ x: x - 16 + r() * 32, z: z - STREET / 2 + 3, b: Math.PI / 2 })
      p.lamps.push({ x: i * STREET + 6, z: j * STREET + 6 })
    }
  } else {
    const count = 12 + Math.floor(r() * 6)
    for (let i = 0; i < count; i++) {
      const a = (i / count) * 6.283 + r() * 0.3, far = 24 + r() * (c.r - 38)
      if (Math.min(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))) * far < 6.5) continue
      p.huts.push({ x: Math.cos(a) * far, z: Math.sin(a) * far, r: 2.6 + r() * 1.3, turn: a })
    }
    p.parking.push({ x: 5, z: 30, b: 0 }, { x: -5, z: -30, b: 3.1 })
  }
  // Every ground floor can be entered. The door faces the street, away from any ladder.
  p.boxes.forEach((b, i) => {
    const a = b.ox < 0 ? 1 : b.ox > 0 ? 0 : 3, z = b.oz < 0 ? 3 : 2, h = hash(c.id, i, 5, 99)
    b.door = a === b.ladder ? (b.ox ? z : 2) : a
    b.kind = h < 0.16 ? 'shop' : h < 0.27 ? 'cafe' : h < 0.35 ? 'clinic' : h < 0.45 ? 'wear' : 'home'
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
export const ROOM = 2.9 // height of a ground floor
const WALL = 0.25, GAP = 0.85
export function keepOut(d, y, radius, solid = false) {
  const c = nearestCity(d)
  if (metres(c.d, d) > c.r + 10) return { d, hit: null }
  let [x, z] = toLocal(c, d), hit = null
  const floor = c.base
  for (const b of plan(c).boxes) {
    const dx = x - b.x, dz = z - b.z, px = b.w / 2 + radius - Math.abs(dx), pz = b.d / 2 + radius - Math.abs(dz)
    if (px <= 0 || pz <= 0 || y > floor + b.h - 0.35) continue
    if (!solid && y < floor + ROOM) { // four walls with a doorway
      for (const [cx, cz, hw, hd] of wallsOf(b)) {
        const ax = x - b.x - cx, az = z - b.z - cz, qx = hw + radius - Math.abs(ax), qz = hd + radius - Math.abs(az)
        if (qx <= 0 || qz <= 0) continue
        if (qx < qz) { x += Math.sign(ax) * qx; hit = { c, b, nx: Math.sign(ax), nz: 0 } } else { z += Math.sign(az) * qz; hit = { c, b, nx: 0, nz: Math.sign(az) } }
      }
      continue
    }
    if (px < pz) { x += Math.sign(dx) * px; hit = { c, b, nx: Math.sign(dx), nz: 0 } } else { z += Math.sign(dz) * pz; hit = { c, b, nx: 0, nz: Math.sign(dz) } }
  }
  for (const b of plan(c).huts) {
    const dx = x - b.x, dz = z - b.z, l = Math.hypot(dx, dz) || 1
    if (!solid && y < floor + 2) {
      const f = dx * Math.cos(b.dir) + dz * Math.sin(b.dir), side = Math.abs(dx * Math.sin(b.dir) - dz * Math.cos(b.dir))
      if (f > 0 && side < 0.8 - radius * 0.5) continue // the doorway
      const inner = b.r - WALL - radius
      if (l < b.r - WALL / 2) { if (l > inner) { x = b.x + (dx / l) * inner; z = b.z + (dz / l) * inner; hit = { c, b, nx: -dx / l, nz: -dz / l } } continue }
    }
    if (l < b.r + radius && y < floor + 3.6) { x = b.x + (dx / l) * (b.r + radius); z = b.z + (dz / l) * (b.r + radius); hit = { c, b, nx: dx / l, nz: dz / l } }
  }
  return hit ? { d: fromLocal(c, x, z), hit } : { d, hit: null }
}
function wallsOf(b) {
  return (b.walls ??= [0, 1, 2, 3].flatMap((s) => {
    const [nx, nz] = ladderSide(s), long = nx ? b.d / 2 : b.w / 2, at = (nx ? b.w : b.d) / 2 - WALL / 2
    const piece = (from, to) => { const m = (from + to) / 2, h = (to - from) / 2; return nx ? [nx * at, m, WALL / 2, h] : [m, nz * at, h, WALL / 2] }
    return s === b.door ? [piece(-long, -GAP), piece(GAP, long)] : [piece(-long, long)]
  }))
}
// The building someone is inside of, if any.
export function inside(d, y = null) {
  const c = nearestCity(d)
  if (metres(c.d, d) > c.r + 10 || (y !== null && y > c.base + ROOM)) return null
  const [x, z] = toLocal(c, d), p = plan(c)
  const b = p.boxes.find((q) => Math.abs(x - q.x) < q.w / 2 && Math.abs(z - q.z) < q.d / 2) ?? p.huts.find((q) => Math.hypot(x - q.x, z - q.z) < q.r)
  return b ? { c, b, kind: b.kind } : null
}
export function doorOf(c, b, out = 1.5) {
  if (b.r) return fromLocal(c, b.x + Math.cos(b.dir) * (b.r + out), b.z + Math.sin(b.dir) * (b.r + out))
  const [nx, nz] = ladderSide(b.door)
  return fromLocal(c, b.x + nx * (b.w / 2 + out), b.z + nz * (b.d / 2 + out))
}
// Warm places where you can cook: the hearth of every village.
export const hearth = (d) => { const c = nearestCity(d, 'village'); return metres(c.d, d) < 5 }

// The roof under your feet, if you are on one.
export function roofUnder(d, y) {
  const c = nearestCity(d)
  if (metres(c.d, d) > c.r + 10) return -Infinity
  const [x, z] = toLocal(c, d)
  for (const b of plan(c).boxes) if (Math.abs(x - b.x) < b.w / 2 && Math.abs(z - b.z) < b.d / 2 && y > c.base + b.h - 0.6) return c.base + b.h
  return -Infinity
}

// ---------- roads between cities ----------
export const roads = []   // { a, b, points: [{ d, h }] }, a point every 60 m
const roadCells = new Map() // coarse box -> pieces of road
const cellKey = (d) => `${Math.floor(d[0] * 160)},${Math.floor(d[1] * 160)},${Math.floor(d[2] * 160)}`
function makeRoads() {
  for (const c of CITIES) c.base = Math.max(1.6, mapHeight(c.d))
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
      const road = { a, b, points: pts }
      roads.push(road)
      for (let i = 0; i < pts.length - 1; i++) {
        const seg = { road, i, p: pts[i], q: pts[i + 1] }
        for (const key of new Set([cellKey(pts[i].d), cellKey(pts[i + 1].d)])) { if (!roadCells.has(key)) roadCells.set(key, []); roadCells.get(key).push(seg) }
      }
    }
  }
}
function roadsNear(d, reach) {
  const out = new Set(), k = reach / RADIUS
  for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) for (const s of roadCells.get(cellKey([d[0] + x * k, d[1] + y * k, d[2] + z * k])) ?? []) out.add(s)
  return [...out].filter((s) => metres(s.p.d, d) < reach + 70)
}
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
  return [Math.hypot(ax - bx * t, ay - by * t, az - bz * t), s.p.h + (s.q.h - s.p.h) * t]
}

// ---------- the ground ----------
// Collects what can shape the ground within `reach` metres, so that many heights nearby are quick to find.
export function around(d, reach, world) {
  return {
    cities: CITIES.filter((c) => metres(c.d, d) < c.r + EDGE + reach),
    segs: roadsNear(d, reach + 30),
    edits: world.edits.filter((e) => metres(e.d, d) < e.r + reach),
  }
}
export function heightIn(d, near) {
  let h = wildHeight(d)
  for (const s of near.segs) { const [far, rh] = besideRoad(s, d); if (far < 26) h += (rh - h) * (1 - smooth(5.5, 26, far)) }
  for (const c of near.cities) { const far = metres(c.d, d); if (far < c.r + EDGE) h += (c.base - h) * (1 - smooth(c.r + 4, c.r + EDGE, far)) }
  for (const e of near.edits) { const far = metres(e.d, d); if (far < e.r) { const t = 1 - far / e.r; h += e.a * t * t * (3 - 2 * t) } }
  return h
}
const memo = { d: [0, 0, 0], world: null, near: null, n: -1 }
export function height(d, world) {
  if (memo.world !== world || memo.n !== world.edits.length || metres(memo.d, d) > 60) Object.assign(memo, { d, world, n: world.edits.length, near: around(d, 70, world) })
  return heightIn(d, memo.near)
}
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
  iron: { gives: 'iron', n: 2, hits: 4, verb: 'mine the iron', r: 0.8 }, bush: { gives: 'berries', n: 3, hits: 1, verb: 'pick the berries', r: 0 },
}
const DENSITY = { [JUNGLE]: 0.42, [FOREST]: 0.3, [TAIGA]: 0.3, [SAVANNA]: 0.035, [GRASS]: 0.03, [DESERT]: 0.018, [TUNDRA]: 0.02 }
export function nodeAt(f, i, j, k, world, near) {
  const s = f * 31 + k * 7 + 400, a = hash(i, j, 1, s), b = hash(i, j, 2, s), roll = hash(i, j, 3, s)
  if (roll > 0.5) return null
  const d = cubeDir(f, ((i + ((k & 1) + 0.1 + a * 0.8) / 2) / CELLS) * 2 - 1, ((j + ((k >> 1) + 0.1 + b * 0.8) / 2) / CELLS) * 2 - 1)
  const bio = climateAt(d)
  if (bio === ICE) return null
  const wood = (DENSITY[bio] ?? 0.02) * (bio === GRASS || bio === SAVANNA ? 1 : 0.55 + 0.9 * smooth(-0.4, 0.4, wave(d, 210, 31)))
  const kind = roll < wood ? 'tree' : roll < wood + 0.012 ? 'rock' : roll < wood + 0.018 ? 'iron' : roll < wood + 0.03 && bio !== DESERT && bio !== TUNDRA ? 'bush' : null
  if (!kind) return null
  near ??= around(d, 5, world)
  if (near.cities.some((c) => metres(c.d, d) < c.r + 14) || near.segs.some((q) => besideRoad(q, d)[0] < 9)) return null
  const h = heightIn(d, near)
  if (h < Math.max(0.5, world.physics.sea + 0.4)) return null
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
