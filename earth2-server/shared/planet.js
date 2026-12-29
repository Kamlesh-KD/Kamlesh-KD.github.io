// The shape and climate of Earth 2. The server and every browser run this same code,
// so only the seed, the physics and god's edits ever travel over the network.

export const RADIUS = 60
export const SKINS = ['#f3d3b8', '#d9a47c', '#a86f47', '#6b4226']
export const SHIRTS = ['#5329c5', '#e4572e', '#17805f', '#f2b134', '#2f7fd1', '#d64a8a']
export const TRAITS = { size: [0.5, 1.9], speed: [0.4, 2.2], fur: [0, 1] }

export const PHYSICS = {
  gravity: { min: 0.05, max: 3, step: 0.05, start: 1 },
  sun: { min: 0.4, max: 1.8, step: 0.05, start: 1 },
  sea: { min: -6, max: 7, step: 0.25, start: 0 },
  day: { min: 30, max: 1200, step: 30, start: 300 },
}
export const startingPhysics = () =>
  Object.fromEntries(Object.entries(PHYSICS).map(([k, v]) => [k, v.start]))

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
export const angle = (a, b) => Math.acos(clamp(dot(a, b), -1, 1))

function hash(x, y, z, seed) {
  let h = seed | 0
  h = Math.imul(h ^ x, 0x27d4eb2d); h ^= h >>> 15
  h = Math.imul(h ^ y, 0x165667b1); h ^= h >>> 13
  h = Math.imul(h ^ z, 0x2545f491); h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

function noise(x, y, z, seed) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z)
  let u = x - X, v = y - Y, w = z - Z
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w)
  const mix = (a, b, t) => a + (b - a) * t
  const row = (j, k) => mix(hash(X, Y + j, Z + k, seed), hash(X + 1, Y + j, Z + k, seed), u)
  return mix(mix(row(0, 0), row(1, 0), v), mix(row(0, 1), row(1, 1), v), w)
}

function layered(d, scale, octaves, seed) {
  let sum = 0, amp = 0.5, total = 0
  for (let o = 0; o < octaves; o++) {
    sum += amp * noise(d[0] * scale + 9, d[1] * scale + 9, d[2] * scale + 9, seed + o * 101)
    total += amp; amp *= 0.5; scale *= 2.03
  }
  return sum / total
}

export function baseHeight(d, seed) {
  const land = layered(d, 1.6, 4, seed)
  const ridge = 1 - Math.abs(2 * layered(d, 3.1, 3, seed + 7) - 1)
  return clamp((land - 0.485) * 25 + ridge ** 6 * 4.5 * smooth(0.52, 0.66, land), -8, 14)
}
export const moisture = (d, seed) => layered(d, 2.4, 3, seed + 31)

// An edit is { d: direction, r: radius in radians, a: height change }.
export function editEffect(e, d) {
  const c = dot(e.d, d)
  if (c < Math.cos(e.r)) return 0
  const t = 1 - Math.acos(Math.min(1, c)) / e.r
  return e.a * t * t * (3 - 2 * t)
}
export function height(d, world) {
  let h = baseHeight(d, world.seed)
  for (const e of world.edits) h += editEffect(e, d)
  return clamp(h, -12, 20)
}

export const temperature = (d, h, p) =>
  33 - 50 * Math.abs(d[1]) ** 1.7 + (p.sun - 1) * 45 - Math.max(0, h - p.sea) * 2

export function biome(h, t, m, p) {
  if (h < p.sea) return t < -7 ? 'Sea ice' : 'Ocean'
  if (t < -4) return 'Snowfield'
  if (h - p.sea > 6.2) return 'Mountain'
  if (h - p.sea < 0.45) return 'Beach'
  if (t > 46) return 'Scorched land'
  if (t < 6) return 'Tundra'
  if (m < 0.43 && t > 16) return 'Desert'
  if (m > 0.53) return t > 25 ? 'Jungle' : 'Forest'
  return 'Grassland'
}
// How much there is to eat, 0 to 1.
export const food = (h, t, m, p) =>
  h < p.sea ? 0 : clamp(1 - Math.abs(t - 20) / 26, 0, 1) * smooth(0.3, 0.56, m)
