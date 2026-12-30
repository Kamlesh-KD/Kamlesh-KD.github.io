// The look of everything: one set of small textures drawn here at the start, one way of packing shapes,
// and one light model. Nothing is downloaded, and every object shares the same pictures.
import * as THREE from 'three'

// ---------- the pictures ----------
const S = 256
export const T = Object.fromEntries(['plain', 'grass', 'sand', 'rock', 'snow', 'litter', 'asphalt', 'paving', 'brickwall', 'render', 'tiles', 'slate', 'wood', 'metal', 'thatch', 'cement', 'floor', 'fabric', 'bark', 'birch', 'palmbark', 'leaves', 'needles', 'frond', 'blades', 'maple', 'fern', // surfaces and leaves
  'glass', 'stone', 'brick', 'balcony', 'sash', 'shutter', 'panel', 'strip', 'concrete', 'arch', 'carved', 'indoors', 'shopfront', // walls with windows, one bay each
  'fur', 'zebra', 'spots', 'tiger', 'hide', 'patches', 'scales', 'skin'].map((k, i) => [k, i]))
const LAYERS = Object.keys(T).length

const rand = (() => { let s = 9; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296) })()
const lattice = Float32Array.from({ length: 65536 }, rand)
function soft(x, y, n, seed) { // smooth noise that repeats after n cells, so that tiles have no seams
  const X = Math.floor(x), Y = Math.floor(y); let u = x - X, v = y - Y
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v)
  const at = (i, j) => lattice[((((i % n) + n) % n) * 251 + (((j % n) + n) % n) * 57 + seed * 1031) & 65535]
  return (at(X, Y) * (1 - u) + at(X + 1, Y) * u) * (1 - v) + (at(X, Y + 1) * (1 - u) + at(X + 1, Y + 1) * u) * v
}
const cloudy = (x, y, n, seed, oct = 4) => { let a = 0.5, s = 0, t = 0; for (let o = 0; o < oct; o++) { s += a * soft((x / S) * n, (y / S) * n, n, seed + o); t += a; a *= 0.5; n *= 2 } return s / t }
function cells(x, y, n, seed) { // how far to the closest and second closest of scattered points: pebbles, scales, cracks
  const fx = (x / S) * n, fy = (y / S) * n, X = Math.floor(fx), Y = Math.floor(fy); let a = 9, b = 9, id = 0
  for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const q = ((((X + i) % n) + n) % n) * 131 + (((Y + j) % n + n) % n) * 71 + seed * 977, m = Math.hypot(X + i + lattice[q & 65535] - fx, Y + j + lattice[(q + 7) & 65535] - fy); if (m < a) { b = a; a = m; id = lattice[(q + 13) & 65535] } else if (m < b) b = m }
  return [a, b, id]
}
const clamp = (v) => (v < 0 ? 0 : v > 255 ? 255 : v)

// Colours hover around the middle grey, because each object brings its own tint. The fourth number is
// height for surfaces, cover for leaves, and for walls: 255 painted wall, 128 trim, 0 glass.
const surfaces = {
  plain: (x, y) => { const n = cloudy(x, y, 4, 1, 6); return [128, 128, 128, n * 255] },
  grass: (x, y) => { const b = soft((x / S) * 64, (y / S) * 26, 128, 3) * 0.55 + soft((x / S) * 26, (y / S) * 64, 128, 4) * 0.45, n = cloudy(x, y, 5, 5), k = 0.45 + b * 0.75 + (n - 0.5) * 0.7; return [124 * k + n * 14, 130 * k, 96 * k, b * 230] },
  sand: (x, y) => { const w = Math.sin((y / S) * 6.283 * 9 + cloudy(x, y, 3, 7) * 11) * 0.5 + 0.5, g = rand(), k = 0.86 + w * 0.14 + g * 0.1; return [131 * k, 128 * k, 121 * k, w * 170 + g * 60] },
  rock: (x, y) => { const [a, b, id] = cells(x, y, 6, 9), n = cloudy(x, y, 6, 11, 5), c = Math.min(1, (b - a) * 5), k = (0.55 + n * 0.75) * (0.55 + 0.45 * c) * (0.88 + id * 0.24); return [130 * k, 127 * k, 123 * k, (n * 0.6 + c * 0.4) * 255] },
  snow: (x, y) => { const n = cloudy(x, y, 5, 13), g = rand(); return [122 + n * 10, 125 + n * 9, 131 + n * 6 + (g > 0.985 ? 60 : 0), n * 200] },
  litter: (x, y) => { const [a, b, id] = cells(x, y, 26, 15), n = cloudy(x, y, 6, 17), k = 0.5 + n * 0.55 + (id - 0.5) * 0.55 + Math.min(0.25, (b - a) * 0.6); return [140 * k, 120 * k, 92 * k, (id * 0.6 + (b - a)) * 200] },
  asphalt: (x, y) => { const [a, , id] = cells(x, y, 60, 19), n = cloudy(x, y, 4, 21), [c, d] = cells(x, y, 2, 23), crack = d - c < 0.012 && n > 0.5 ? 0.8 : 1, k = (0.82 + n * 0.28 + (id - 0.5) * 0.24 * (1 - a) + (rand() - 0.5) * 0.12) * crack; return [127 * k, 127 * k, 130 * k, id * 160 * crack] },
  paving: (x, y) => { const u = x % 64, row = Math.floor(y / 32), v = y % 32, w = (x + (row % 2) * 32) % 64, edge = Math.min(w, 64 - w, v, 32 - v), id = lattice[Math.floor((x + (row % 2) * 32) / 64) * 91 + row * 17], n = cloudy(x, y, 8, 25), k = (0.82 + id * 0.2 + (n - 0.5) * 0.3) * (edge < 1.4 ? 0.66 : 1); return [130 * k, 127 * k, 122 * k, edge < 1.4 ? 40 : 190 + u * 0] },
  brickwall: (x, y) => { const row = Math.floor(y / 16), u = (x + (row % 2) * 16) % 32, v = y % 16, m = u < 2 || v < 2, id = lattice[(Math.floor((x + (row % 2) * 16) / 32) % 8) * 37 + row * 13 + 5], n = cloudy(x, y, 16, 27), k = 0.72 + id * 0.42 + (n - 0.5) * 0.4; return m ? [150, 146, 138, 60] : [140 * k, 124 * k, 118 * k, 200] },
  render: (x, y) => { const n = cloudy(x, y, 5, 29, 5), g = rand(), k = 0.86 + n * 0.24 + g * 0.05; return [129 * k, 128 * k, 126 * k, n * 120 + g * 60] },
  tiles: (x, y) => { const row = Math.floor(y / 32), u = ((x + (row % 2) * 16) % 32) / 32, v = (y % 32) / 32, r = Math.sin(u * 3.14159), id = lattice[(Math.floor((x + (row % 2) * 16) / 32) % 8) * 57 + row * 23 + 3], k = (0.5 + r * 0.45) * (0.66 + v * 0.45) * (0.8 + id * 0.4); return [142 * k, 126 * k, 118 * k, r * 200 * v] },
  slate: (x, y) => { const row = Math.floor(y / 21.34), u = (x + (row % 2) * 16) % 32, v = (y % 21.34) / 21.34, id = lattice[(Math.floor((x + (row % 2) * 16) / 32) % 8) * 77 + row * 29 + 9], k = (u < 1.5 ? 0.6 : 1) * (0.62 + v * 0.5) * (0.78 + id * 0.4); return [124 * k, 128 * k, 134 * k, v * 180] },
  wood: (x, y) => { const b = Math.floor(x / 32), id = lattice[b * 41 + 11], g = soft((x / S) * 60, (y / S) * 5 + id * 9, 120, 31), k = ((x % 32) < 1.5 ? 0.5 : 1) * (0.68 + g * 0.45 + id * 0.2); return [140 * k, 126 * k, 108 * k, g * 200] },
  metal: (x, y) => { const r = Math.sin((x / S) * 6.283 * 16) * 0.5 + 0.5, n = cloudy(x, y, 6, 33), k = 0.72 + r * 0.32 + (n - 0.5) * 0.25; return [127 * k, 128 * k, 130 * k, r * 255] },
  thatch: (x, y) => { const g = soft((x / S) * 100, (y / S) * 7, 200, 35), v = (y % 64) / 64, k = (0.5 + g * 0.65) * (0.72 + v * 0.35); return [142 * k, 128 * k, 98 * k, g * 220] },
  cement: (x, y) => { const n = cloudy(x, y, 4, 37, 5), j = x % 128 < 1.5 || y % 128 < 1.5 ? 0.75 : 1, k = (0.8 + n * 0.36) * j; return [128 * k, 128 * k, 126 * k, n * 130 * j] },
  floor: (x, y) => { const u = x % 32, v = y % 128, off = (Math.floor(x / 32) % 2) * 64, w = (y + off) % 128, id = lattice[Math.floor(x / 32) * 19 + Math.floor((y + off) / 128) * 7 + 21], g = soft((x / S) * 70, (y / S) * 6 + id * 5, 140, 39), k = (u < 1 || w < 1 ? 0.55 : 1) * (0.72 + g * 0.3 + id * 0.25 + v * 0); return [138 * k, 127 * k, 112 * k, 150] },
  fabric: (x, y) => { const a = Math.sin((x / S) * 6.283 * 64), b = Math.sin((y / S) * 6.283 * 64), n = cloudy(x, y, 4, 41, 4), k = 0.84 + (a * b > 0 ? 0.035 : -0.025) + (n - 0.5) * 0.42; return [128 * k, 128 * k, 128 * k, 110 + a * b * 26 + n * 60] },
  bark: (x, y) => { const g = soft((x / S) * 20 + cloudy(x, y, 4, 43) * 3, (y / S) * 5, 40, 45), h = soft((x / S) * 44, (y / S) * 12, 88, 47), k = 0.42 + g * 0.65 + h * 0.3; return [134 * k, 126 * k, 114 * k, g * 255] },
  birch: (x, y) => { const g = soft((x / S) * 5, (y / S) * 40, 80, 49), dark = g > 0.76 ? 0.28 : 1, n = cloudy(x, y, 6, 51), k = (0.92 + n * 0.2) * dark; return [130 * k, 129 * k, 124 * k, dark * 160] },
  palmbark: (x, y) => { const v = (y % 32) / 32, n = cloudy(x, y, 8, 53), k = (0.55 + v * 0.5) * (0.8 + n * 0.35); return [134 * k, 126 * k, 112 * k, v * 220] },
  fur: (x, y) => { const g = soft((x / S) * 90 + cloudy(x, y, 4, 55) * 6, (y / S) * 16, 180, 57), n = cloudy(x, y, 4, 59), k = 0.66 + g * 0.42 + (n - 0.5) * 0.4; return [131 * k, 128 * k, 123 * k, g * 220] },
  zebra: (x, y) => { const w = Math.sin((y / S) * 6.283 * 6 + (cloudy(x, y, 3, 61) - 0.5) * 7), s = w > 0 ? 1.55 : 0.2, g = soft((x / S) * 90, (y / S) * 20, 180, 63); return [126 * s * (0.85 + g * 0.2), 124 * s * (0.85 + g * 0.2), 120 * s * (0.85 + g * 0.2), 130] },
  spots: (x, y) => { const [a, , id] = cells(x, y, 9, 65), ring = a > 0.2 && a < 0.36 ? 0.25 : a <= 0.2 ? 0.82 : 1, g = soft((x / S) * 90, (y / S) * 20, 180, 67); const k = ring * (0.85 + g * 0.3) * (0.95 + id * 0.1); return [130 * k, 127 * k, 122 * k, 130] },
  tiger: (x, y) => { const w = Math.sin((y / S) * 6.283 * 7 + (cloudy(x, y, 4, 69) - 0.5) * 9) + soft((x / S) * 6, (y / S) * 6, 12, 71) - 0.4, k = (w > 0.72 ? 0.2 : 1) * (0.85 + rand() * 0.2); return [130 * k, 127 * k, 122 * k, 130] },
  hide: (x, y) => { const [a, b] = cells(x, y, 22, 73), n = cloudy(x, y, 5, 75), c = Math.min(1, (b - a) * 4), k = (0.62 + 0.38 * c) * (0.82 + n * 0.35); return [128 * k, 127 * k, 126 * k, c * 220] },
  patches: (x, y) => { const n = cloudy(x, y, 3, 77, 3), s = n > 0.52 ? 1.75 : 0.85, g = soft((x / S) * 90, (y / S) * 20, 180, 79); const k = s * (0.86 + g * 0.24); return [n > 0.52 ? 128 * k : 130 * k, 126 * k, n > 0.52 ? 122 * k : 118 * k, 130] },
  scales: (x, y) => { const row = Math.floor(y / 16), u = ((x + (row % 2) * 8) % 16) / 16 - 0.5, v = (y % 16) / 16, r = Math.hypot(u, v - 0.2), k = 0.66 + (1 - Math.min(1, r * 1.3)) * 0.65; return [126 * k, 129 * k, 133 * k, (1 - r) * 200] },
  skin: (x, y) => { const n = cloudy(x, y, 6, 81), g = rand(), k = 0.93 + n * 0.1 + g * 0.03; return [130 * k, 128 * k, 126 * k, 120 + g * 30] },
}
// Leaves: many small shapes on a clear ground.
function sprig(g, kind) {
  g.clearRect(0, 0, S, S)
  const leaf = (x, y, l, w, a, c) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = c; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l * 0.5, -w, l, 0); g.quadraticCurveTo(l * 0.5, w, 0, 0); g.fill(); g.strokeStyle = '#0003'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, 0); g.lineTo(l, 0); g.stroke(); g.restore() }
  const shade = (r, gg, b, v) => `rgb(${Math.round(r * v)},${Math.round(gg * v)},${Math.round(b * v)})`
  if (kind === 'leaves' || kind === 'maple') for (let i = 0; i < 420; i++) { const a = rand() * 6.283, m = Math.sqrt(rand()) * 116, v = 0.55 + rand() * 0.75; leaf(128 + Math.cos(a) * m * 0.92, 128 + Math.sin(a) * m * 0.92, kind === 'maple' ? 19 : 24, kind === 'maple' ? 11 : 8, rand() * 6.283, shade(126, 130, 100, v)) }
  if (kind === 'needles') for (let k = 0; k < 9; k++) { const y0 = 14 + k * 28; for (let i = 0; i < 90; i++) { const t = i / 90, x = 6 + t * 244, y = y0 + Math.abs(x - 128) * 0.16; for (const s of [-1, 1]) leaf(x, y, 17 + rand() * 8, 1.9, s * (0.75 + rand() * 0.5) + (x < 128 ? 3.1 : 0), shade(112, 130, 116, 0.5 + rand() * 0.7)) } }
  if (kind === 'frond') { g.strokeStyle = '#7a8a50'; g.lineWidth = 4; g.beginPath(); g.moveTo(0, 128); g.lineTo(250, 128); g.stroke(); for (let i = 0; i < 62; i++) { const x = 8 + i * 3.9, l = 104 * Math.sin(0.35 + (i / 62) * 2.6); for (const s of [-1, 1]) leaf(x, 128, l, 5, s * (1.05 - (i / 62) * 0.5), shade(118, 130, 90, 0.6 + rand() * 0.6)) } }
  if (kind === 'blades') for (let i = 0; i < 85; i++) { const x = 14 + rand() * 228, h = 90 + rand() * 150, w = 3 + rand() * 4, b = (rand() - 0.5) * 80; g.fillStyle = shade(124, 130, 88, 0.5 + rand() * 0.8); g.beginPath(); g.moveTo(x - w, S); g.quadraticCurveTo(x + b * 0.3, S - h * 0.6, x + b, S - h); g.quadraticCurveTo(x + b * 0.3 + w, S - h * 0.55, x + w, S); g.fill() }
  if (kind === 'fern') for (let k = 0; k < 9; k++) { const a = -2.75 + k * 0.29; for (let i = 0; i < 26; i++) { const t = i / 26, x = 128 + Math.cos(a) * t * 122, y = 246 + Math.sin(a) * t * 220 + t * t * 60, l = 26 * (1 - t) + 4; for (const s of [-1, 1]) leaf(x, y, l, 4.5, a + s * 1.1, shade(112, 132, 84, 0.55 + rand() * 0.7)) } }
}
// Walls: one storey high and one window wide (3.2 m), drawn in the greys that a tint will colour.
function wall(g, kind) {
  const wallTone = (v = 128) => `rgba(${v},${v},${v},1)`, R = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h) }, TRIM = (v, a = 0.5) => `rgba(${v},${v},${v},${a})`, GLASS = '#3b4a57'
  g.globalCompositeOperation = 'copy'; g.fillStyle = wallTone(); g.fillRect(0, 0, S, S); g.globalCompositeOperation = 'source-over'
  const marks = [] // painted afterwards, in order, straight into the pixels
  const pane = (x, y, w, h) => marks.push([x, y, w, h]), bar = (x, y, w, h, c = [226, 222, 212]) => marks.push([x, y, w, h, c])
  const window_ = (x, y, w, h, frame = [232, 229, 220], cols = 2, rows = 2) => { bar(x - 5, y - 5, w + 10, h + 10, frame); pane(x, y, w, h); for (let i = 1; i < cols; i++) bar(x + (w * i) / cols - 2, y, 4, h, frame); for (let i = 1; i < rows; i++) bar(x, y + (h * i) / rows - 2, w, 4, frame) }
  if (kind === 'glass') { pane(0, 0, S, S); for (const x of [0, 126]) bar(x, 0, 5, S, [118, 126, 134]); bar(0, 0, S, 7, [96, 104, 112]); bar(0, 200, S, 5, [118, 126, 134]) }
  if (kind === 'stone') { for (let i = 0; i < 4; i++) R(0, i * 64, S, 2, wallTone(98)); R(0, 0, 18, S, wallTone(146)); R(238, 0, 18, S, wallTone(146)); window_(78, 48, 100, 158, [120, 112, 96], 2, 3); R(70, 212, 116, 12, wallTone(160)); R(70, 32, 116, 10, wallTone(156)) }
  if (kind === 'brick') { window_(76, 58, 104, 146, [236, 232, 222], 2, 2); R(66, 38, 124, 15, wallTone(176)); R(66, 210, 124, 11, wallTone(180)) }
  if (kind === 'balcony') { R(0, 0, S, 10, wallTone(158)); window_(84, 44, 88, 196, [240, 238, 230], 2, 3); R(70, 24, 116, 13, wallTone(160)); for (let x = 52; x < 206; x += 9) bar(x, 176, 3, 64, [38, 38, 44]); bar(48, 172, 162, 6, [34, 34, 40]); bar(48, 236, 162, 8, [150, 144, 130]) }
  if (kind === 'sash') { window_(70, 52, 116, 150, [244, 242, 236], 2, 2); R(60, 34, 136, 12, wallTone(172)); R(58, 208, 140, 10, wallTone(176)); R(0, 246, S, 10, wallTone(108)) }
  if (kind === 'shutter') { window_(88, 50, 80, 150, [238, 232, 218], 2, 3); for (const x of [40, 172]) { bar(x, 46, 44, 158, [70, 104, 96]); for (let y = 52; y < 200; y += 9) bar(x + 4, y, 36, 3, [48, 78, 72]) } R(82, 206, 92, 9, wallTone(164)) }
  if (kind === 'panel') { R(0, 0, 4, S, wallTone(84)); R(0, 0, S, 4, wallTone(84)); window_(54, 62, 148, 118, [214, 214, 210], 3, 1); R(54, 186, 148, 40, wallTone(108)) }
  if (kind === 'strip') { pane(0, 60, S, 130); for (const x of [0, 85, 170]) bar(x, 60, 5, 130, [74, 78, 84]); R(0, 192, S, 6, wallTone(92)); R(0, 52, S, 6, wallTone(100)) }
  if (kind === 'concrete') { window_(56, 60, 144, 126, [92, 84, 78], 3, 1); R(40, 40, 176, 13, wallTone(158)); bar(196, 196, 40, 26, [206, 206, 202]); bar(200, 200, 32, 18, [120, 122, 124]); R(0, 250, S, 6, wallTone(100)) }
  if (kind === 'arch') { bar(88, 78, 80, 128, [104, 74, 46]); pane(94, 84, 68, 118); for (let x = 94; x < 162; x += 11) bar(x, 84, 3, 118, [104, 74, 46]); for (let y = 84; y < 200; y += 13) bar(94, y, 68, 3, [104, 74, 46]); for (let a = 0; a < 40; a++) { const t = (a / 39) * 3.1416, x = 128 + Math.cos(t) * 48, y = 80 - Math.sin(t) * 44; R(x - 5, y - 5, 10, 10, wallTone(160)) } R(80, 210, 96, 9, wallTone(158)) }
  if (kind === 'carved') { bar(74, 54, 108, 146, [74, 44, 26]); pane(86, 66, 84, 122); for (let k = -10; k < 12; k++) for (let i = 0; i < 122; i += 3) { for (const s of [1, -1]) { const x = 86 + ((k * 14 + i * s + 840) % 84); bar(x, 66 + i, 3, 3, [92, 56, 32]) } } bar(60, 40, 136, 12, [84, 50, 30]); bar(60, 202, 136, 12, [84, 50, 30]) }
  if (kind === 'indoors') { R(0, 218, S, 38, wallTone(150)); window_(72, 54, 112, 116, [242, 240, 234], 2, 2); R(62, 176, 132, 8, wallTone(170)) }
  if (kind === 'shopfront') { pane(16, 46, 224, 150); for (const x of [12, 126, 238]) bar(x, 40, 6, 162, [60, 54, 50]); bar(12, 40, 232, 6, [60, 54, 50]); bar(12, 196, 232, 6, [60, 54, 50]); R(0, 214, S, 42, wallTone(100)) }
  void GLASS; return marks
}
export const atlas = { value: null }
export function drawPictures() {
  if (atlas.value) return
  const data = new Uint8Array(S * S * 4 * LAYERS), c = document.createElement('canvas'); c.width = c.height = S
  const g = c.getContext('2d', { willReadFrequently: true })
  for (const [name, n] of Object.entries(T)) {
    const at = n * S * S * 4, f = surfaces[name]
    if (f) { for (let y = 0, i = at; y < S; y++) for (let x = 0; x < S; x++, i += 4) { const p = f(x, y); data[i] = clamp(p[0]); data[i + 1] = clamp(p[1]); data[i + 2] = clamp(p[2]); data[i + 3] = clamp(p[3]) } continue }
    if (n < T.glass) { // leaves: fill the gaps between with leaf colour, so that no dark rims appear from afar
      sprig(g, name); const raw = g.getImageData(0, 0, S, S).data, p = new Uint8Array(raw.length); for (let y = 0; y < S; y++) p.set(raw.subarray(y * S * 4, (y + 1) * S * 4), (S - 1 - y) * S * 4); let r = 0, gg = 0, b = 0, k = 0
      for (let i = 0; i < p.length; i += 4) if (p[i + 3] > 128) { r += p[i]; gg += p[i + 1]; b += p[i + 2]; k++ }
      for (let i = 0; i < p.length; i += 4) { const on = p[i + 3] > 128; data[at + i] = on ? p[i] : r / k; data[at + i + 1] = on ? p[i + 1] : gg / k; data[at + i + 2] = on ? p[i + 2] : b / k; data[at + i + 3] = p[i + 3] }
      continue
    }
    const marks = wall(g, name), p = g.getImageData(0, 0, S, S).data, under = surfaces[{ brick: 'brickwall', carved: 'brickwall', panel: 'cement', concrete: 'cement' }[name] ?? 'render']
    const put = (x, y, r, gg, b, a) => { if (x < 0 || y < 0 || x >= S || y >= S) return; const i = at + ((S - 1 - y) * S + x) * 4; data[i] = r; data[i + 1] = gg; data[i + 2] = b; data[i + 3] = a }
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = (y * S + x) * 4, u = under(x, y), k = p[i] / 128; put(x, y, clamp(u[0] * k), clamp(u[1] * k), clamp(u[2] * k), 255) }
    const fill = ([x, y, w, h], f) => { for (let j = Math.round(y); j < y + h; j++) for (let i = Math.round(x); i < x + w; i++) f(i, j) }
    for (const q of marks) if (!q[4]) fill(q, (x, y) => { const v = 0.75 + ((y - q[1]) / q[3]) * 0.4; put(x, y, 58 * v, 72 * v, 84 * v, 0) })
    else fill(q, (x, y) => { const v = 0.9 + rand() * 0.14; put(x, y, clamp((q[4][0] / 2) * v), clamp((q[4][1] / 2) * v), clamp((q[4][2] / 2) * v), 128) })
  }
  const t = new THREE.DataArrayTexture(data, S, S, LAYERS)
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true
  t.onUpdate = () => { t.image.data = null; t.onUpdate = null } // the graphics card has it now
  atlas.value = t
}

// ---------- shapes ----------
// Collects quads and round things into one mesh. A corner takes 28 bytes: place, normal, tint, picture and texture place.
const C = new THREE.Color(), tones = new Map()
const tone = (c) => { if (Array.isArray(c)) return c; let t = tones.get(c); if (!t) { C.set(c).convertLinearToSRGB(); t = [C.r * 255, C.g * 255, C.b * 255]; tones.set(c, t) } return t }
export const shadeOf = (c, k) => tone(c).map((v) => Math.min(255, v * k))
export class Geo {
  constructor(place, flip = false) { this.place = place; this.flip = flip; this.p = []; this.n = []; this.t = []; this.l = []; this.u = []; this.i = [] }
  get size() { return this.p.length / 3 }
  point(p, n, c, layer = 0, mode = 0, u = 0, v = 0, seed = 0, gloss = 0) {
    const q = this.place ? this.place(p[0], p[1], p[2], n) : p, m = q.n ?? n, k = tone(c)
    this.p.push(q[0], q[1], q[2]); this.n.push(m[0] * 127, m[1] * 127, m[2] * 127, 0); this.t.push(k[0], k[1], k[2], 255); this.l.push(layer, mode, seed, gloss); this.u.push(u, v)
    return this.size - 1
  }
  // Four corners, anticlockwise from outside.
  quad(a, b, c, d, col, o = {}) {
    const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [d[0] - a[0], d[1] - a[1], d[2] - a[2]]
    let n = o.normal ?? [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]
    const l = Math.hypot(...n) || 1; n = n.map((x) => x / l)
    const [u0, v0, u1, v1] = o.uv ?? [0, 0, Math.hypot(...e) / (o.scale ?? 2), Math.hypot(...f) / (o.scale ?? 2)], w = [o.layer ?? 0, o.mode ?? 0], s = o.seed ?? 0, g = o.gloss ?? 0
    const k = this.point(a, n, col, ...w, u0, v0, s, g); this.point(b, n, col, ...w, u1, v0, s, g); this.point(c, n, o.top ?? col, ...w, u1, v1, s, g); this.point(d, n, o.top ?? col, ...w, u0, v1, s, g)
    this.i.push(k, k + 1, k + 2, k, k + 2, k + 3)
    if (o.both) { const q = n.map((x) => -x), j = this.point(a, q, col, ...w, u0, v0, s, g); this.point(b, q, col, ...w, u1, v0, s, g); this.point(c, q, o.top ?? col, ...w, u1, v1, s, g); this.point(d, q, o.top ?? col, ...w, u0, v1, s, g); this.i.push(j + 2, j + 1, j, j + 3, j + 2, j) }
  }
  box(x, y, z, w, h, d, col, o = {}) { // standing on y
    const a = x - w / 2, b = x + w / 2, c = z - d / 2, e = z + d / 2, t = y + h
    this.quad([b, y, c], [a, y, c], [a, t, c], [b, t, c], col, o); this.quad([a, y, e], [b, y, e], [b, t, e], [a, t, e], col, o)
    this.quad([a, y, c], [a, y, e], [a, t, e], [a, t, c], col, o); this.quad([b, y, e], [b, y, c], [b, t, c], [b, t, e], col, o)
    if (!o.open) this.quad([a, t, e], [b, t, e], [b, t, c], [a, t, c], o.lid ?? col, o); if (o.under) this.quad([a, y, c], [b, y, c], [b, y, e], [a, y, e], col, o)
  }
  // Any three.js shape, moved, turned and stretched.
  add(shape, col, [x = 0, y = 0, z = 0] = [], [sx = 1, sy = sx, sz = sx] = [], [rx = 0, ry = 0, rz = 0] = [], o = {}) {
    M.compose(V.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), W.set(sx, sy, sz)); N.getNormalMatrix(M)
    const p = shape.attributes.position, n = shape.attributes.normal, u = shape.attributes.uv, k = this.size, r = o.repeat ?? [1, 1]
    for (let i = 0; i < p.count; i++) { V.fromBufferAttribute(p, i).applyMatrix4(M); W.fromBufferAttribute(n, i).applyMatrix3(N).normalize(); this.point([V.x, V.y, V.z], [W.x, W.y, W.z], o.paint ? o.paint(V, W) : col, o.layer ?? 0, o.mode ?? 0, o.cast ? (Math.abs(W.y) > 0.75 ? V.x : V.x + V.z) * o.cast : u ? u.getX(i) * r[0] : 0, o.cast ? (Math.abs(W.y) > 0.75 ? V.z : V.y) * o.cast : u ? u.getY(i) * r[1] : 0, o.seed ?? 0, o.gloss ?? 0) }
    if (shape.index) for (const i of shape.index.array) this.i.push(k + i); else for (let i = 0; i < p.count; i++) this.i.push(k + i)
    return this
  }
  // A round limb from a to b.
  limb(a, b, r0, r1, col, o = {}, n = 7) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1, y = d.map((x) => x / l), s = Math.abs(y[1]) < 0.95 ? [0, 1, 0] : [1, 0, 0]
    let x = [y[1] * s[2] - y[2] * s[1], y[2] * s[0] - y[0] * s[2], y[0] * s[1] - y[1] * s[0]]; const m = Math.hypot(...x); x = x.map((v) => v / m)
    const z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]], k = this.size
    for (let i = 0; i <= n; i++) { const t = (i / n) * 6.2832, c = Math.cos(t), q = Math.sin(t), v = [0, 1, 2].map((j) => x[j] * c + z[j] * q); for (const [e, r, h] of [[a, r0, 0], [b, r1, 1]]) this.point([0, 1, 2].map((j) => e[j] + v[j] * r), v, col, o.layer ?? 0, o.mode ?? 0, (i / n) * (o.round ?? 1), (h * l) / (o.scale ?? 2), o.seed ?? 0, o.gloss ?? 0) }
    for (let i = 0; i < n; i++) { const q = k + i * 2; this.i.push(q, q + 1, q + 2, q + 2, q + 1, q + 3) }
    return this
  }
  build() {
    const g = new THREE.BufferGeometry(), n = this.size
    if (this.flip) for (let k = 0; k < this.i.length; k += 3) { const a = this.i[k]; this.i[k] = this.i[k + 1]; this.i[k + 1] = a }
    const put = (name, Type, list, size, norm) => { const a = new THREE.BufferAttribute(new Type(list), size, norm); a.onUpload(function () { if (!this.keep) this.array = EMPTY }); g.setAttribute(name, a); return a }
    put('position', Float32Array, this.p, 3).keep = true
    put('normal', Int8Array, this.n, 4, true); put('tint', Uint8Array, this.t, 4, true); put('look', Uint8Array, this.l, 4, false)
    let lo = 0; for (const v of this.u) lo = Math.min(lo, v); lo = Math.floor(lo) // texture places are stored in 1/1024ths, from 0 to 64
    put('uv', Uint16Array, this.u.map((v) => Math.min(65535, (v - lo) * 1024)), 2, true)
    g.setIndex(new THREE.BufferAttribute(n > 65535 ? new Uint32Array(this.i) : new Uint16Array(this.i), 1)); g.computeBoundingSphere()
    return g
  }
  mesh(material, shadow = true) { const m = new THREE.Mesh(this.build(), material); m.castShadow = m.receiveShadow = shadow; return m }
}
const EMPTY = new Uint8Array(0)
const M = new THREE.Matrix4(), V = new THREE.Vector3(), W = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(), N = new THREE.Matrix3()

// ---------- light and materials ----------
// Shared by every material: the sky as it is now, so that glass, paint, wet roads and water can reflect it.
export const air = { atlas, skyUp: { value: new THREE.Vector3(0, 1, 0) }, skyLow: { value: new THREE.Color() }, skyHigh: { value: new THREE.Color() }, sunAt: { value: new THREE.Vector3(1, 0, 0) }, sunGlow: { value: new THREE.Color() }, night: { value: 0 }, wet: { value: 0 }, clock: { value: 0 }, town: { value: 0 }, shine: { value: 1 }, gust: { value: 0.3 }, offset: { value: new THREE.Vector3() } }
export const SKY = `
  uniform sampler2DArray atlas; uniform vec3 skyUp, skyLow, skyHigh, sunAt, sunGlow; uniform float night, wet, clock, town, shine;
  vec3 mirrorSky(vec3 r, float rough) { // what a surface sees when it looks that way: sky, horizon, ground, and in town a row of roofs
    float h = dot(r, skyUp); vec3 c = mix(skyLow, skyHigh, pow(clamp(h, 0., 1.), .6));
    vec3 side = normalize(cross(skyUp, vec3(.31, .93, .17))), ahead = cross(side, skyUp); float a = atan(dot(r, side), dot(r, ahead));
    float line = town * (.1 + .16 * step(.4, fract(a * 3.8)) + .1 * step(.55, fract(a * 9.7 + .3))) + .02 * sin(a * 23.);
    vec3 ground = skyLow * vec3(.26, .25, .23); c = mix(ground, c, smoothstep(line - .015 - rough * .25, line + .015 + rough * .25, h));
    return c + sunGlow * (pow(max(0., dot(r, sunAt)), mix(900., 30., rough)) * mix(5., .5, rough));
  }`
const uniformsOf = (s) => { for (const k in air) s.uniforms[k] = air[k] }
// Dresses a three.js material in the shared pictures. `sway` moves leaves in the wind, `peep` opens what hides the player.
export function clad(m, { sway = false, peep = null, bump = 1 } = {}) {
  m.onBeforeCompile = (s) => {
    uniformsOf(s); if (peep) s.uniforms.peep = peep
    s.vertexShader = 'attribute vec4 tint; attribute vec4 look; varying vec3 vTint; varying vec2 vTex; flat varying vec4 vLook; uniform float clock, gust;\n' + s.vertexShader
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vTint = tint.rgb * tint.rgb; vTex = uv * 63.9990234; vLook = look;
        ${sway ? `#ifdef USE_INSTANCING
          vec3 root = instanceMatrix[3].xyz; float bend = position.y * position.y * .0016 * gust + (look.y > 1.5 ? .03 * gust : 0.); float beat = clock * 1.7 + root.x * .13 + root.z * .17;
          transformed.x += (sin(beat) + .5 * sin(beat * 2.7 + position.y)) * bend; transformed.z += cos(beat * .8) * bend;
        #endif` : ''}`)
    s.fragmentShader = `varying vec3 vTint; varying vec2 vTex; flat varying vec4 vLook; ${peep ? 'uniform float peep;' : ''}\n${SKY}\n` + s.fragmentShader
      .replace('#include <clipping_planes_fragment>', peep ? 'if (vViewPosition.z < peep && length(vViewPosition.xy) < .5 + vViewPosition.z * .12) discard;' : '')
      .replace('#include <color_fragment>', `
        if (vLook.y > 2.5 && length(vViewPosition) < 13.5) discard; // a dark doorway, seen only from afar
        vec4 pic = texture(atlas, vec3(vTex, vLook.x)); float pane = 0., lamp = 0., gloss = vLook.w / 255.;
        if (vLook.y > 1.5 && vLook.y < 2.5) { if (pic.a < .42) discard; diffuseColor.rgb *= vTint * pic.rgb * 2.; }
        else if (vLook.y > .5 && vLook.y < 1.5) { // a wall with windows
          float paint = smoothstep(.6, .92, pic.a); pane = 1. - smoothstep(.08, .42, pic.a);
          diffuseColor.rgb = mix(mix(pic.rgb * pic.rgb * 4., pic.rgb * pic.rgb * .9, pane), vTint * pic.rgb * 2., paint);
          vec2 cell = floor(vTex); float dice = fract(sin(dot(cell, vec2(12.9898, 78.233)) + vLook.z * 3.17) * 43758.5453);
          lamp = pane * step(dice, .42) * night; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * (.6 + dice * .8), pane);
        } else diffuseColor.rgb *= vTint * pic.rgb * 2.;
        diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(.3, .59, .11))), diffuseColor.rgb, .84);
        diffuseColor.rgb *= 1. - .35 * wet * step(vLook.y, .5) * (1. - gloss);`)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nif (vLook.y > 1.5) normal = normalize(vNormal);')
      .replace('#include <specularmap_fragment>', 'float specularStrength = max(gloss, pane) * .8;')
      .replace('#include <normal_fragment_maps>', `
        if (vLook.y < 1.5) { float near = ${bump.toFixed(2)} * .02 * exp(-vViewPosition.z * .045); if (near > .0008) {
          vec3 px = dFdx(vViewPosition), py = dFdy(vViewPosition), r1 = cross(py, normal), r2 = cross(normal, px); float det = dot(px, r1);
          vec3 slant = sign(det) * (dFdx(pic.a) * r1 + dFdy(pic.a) * r2) * near * (1. - pane); normal = normalize(abs(det) * normal + slant); } }`)
      .replace('#include <opaque_fragment>', `
        { vec3 eye = normalize(vViewPosition), away = inverseTransformDirection(reflect(-eye, normal), viewMatrix); float f = pow(1. - max(0., dot(eye, normal)), 4.);
          float puddle = wet * step(vLook.x, 7.5) * step(5.5, vLook.x) * step(vLook.y, .5) * smoothstep(.35, .6, texture(atlas, vec3(vTex * .11, 0.)).a);
          float back = max(pane * (.2 + .7 * f), max(gloss * (.1 + .7 * f), puddle * (.12 + .75 * f)));
          outgoingLight = mix(outgoingLight, mirrorSky(away, pane > .5 ? .05 : gloss > .3 ? .12 : .3), back * mix(1., shine, .6)); outgoingLight += vec3(1., .74, .4) * lamp * 1.1; }
        #include <opaque_fragment>`)
  }
  m.customProgramCacheKey = () => `clad${sway}${!!peep}${bump}`
  return m
}
export const solid = clad(new THREE.MeshPhongMaterial({ specular: '#777c85', shininess: 60 }))
export const twoSided = clad(new THREE.MeshPhongMaterial({ specular: '#777c85', shininess: 60, side: THREE.DoubleSide }))
export function lacquer(color) { // car paint and other coats that are chosen later; the shape's own tint stays white
  return clad(new THREE.MeshPhongMaterial({ color, specular: '#c9ced6', shininess: 130 }), { bump: 0 })
}
export const shared = { solid, twoSided }
