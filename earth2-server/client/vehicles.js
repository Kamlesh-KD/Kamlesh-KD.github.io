// Vehicles. A body is a skin stretched over cross-sections, the way real cars are drawn: bonnet, doors, wheel arches,
// a glasshouse with pillars, and an interior behind real glass. All cars of a kind share one set of shapes.
import * as THREE from 'three'
import { VEHICLES } from '../shared/species.js'
import { Geo, T, solid, lacquer, clad, shadeOf } from './gfx.js'
import { makeAnimal } from './creatures.js'

export const PAINTS = ['#b3261e', '#1f4f8f', '#e9e7e1', '#1c1d21', '#8f9499', '#2f5d46', '#c98a1c']
const glassMat = clad(new THREE.MeshPhongMaterial({ transparent: true, opacity: 0.36, depthWrite: false, specular: '#c9ced6', shininess: 140 }), { bump: 0 })
const headMat = new THREE.MeshBasicMaterial({ color: '#fff6dd' }), tailMat = new THREE.MeshBasicMaterial({ color: '#c4201c' })
export function vehicleLights(night) { headMat.color.set('#c9c9c4').lerp(new THREE.Color('#fff4d6'), 0.3 + night * 0.7); tailMat.color.set('#6f1613').lerp(new THREE.Color('#ff2d22'), 0.25 + night * 0.75) }
const line = (pts) => (z) => { if (z <= pts[0][0]) return pts[0][1]; for (let i = 1; i < pts.length; i++) if (z <= pts[i][0]) { const [a, b] = [pts[i - 1], pts[i]]; return a[1] + ((b[1] - a[1]) * (z - a[0])) / (b[0] - a[0]) } return pts.at(-1)[1] }

// Joins rows of points into a smooth skin.
function skin(rows) {
  const n = rows[0].length, g = new THREE.BufferGeometry(), idx = []
  for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < n - 1; j++) { const a = i * n + j; idx.push(a, a + 1, a + n, a + 1, a + n + 1, a + n) }
  g.setAttribute('position', new THREE.Float32BufferAttribute(rows.flat(2), 3)); g.setIndex(idx); g.computeVertexNormals()
  return g
}
const cyl = (r, w, n = 20) => new THREE.CylinderGeometry(r, r, w, n), CYL = cyl(1, 1), BALL = new THREE.SphereGeometry(1, 12, 8), KNOB = new THREE.IcosahedronGeometry(1, 1)
const SIDE = [0, 0, Math.PI / 2]
function wheelShape(r, w, style) {
  const g = new Geo(), tyre = new THREE.LatheGeometry([[r * 0.62, -w / 2], [r * 0.93, -w / 2], [r, -w * 0.36], [r, w * 0.36], [r * 0.93, w / 2], [r * 0.62, w / 2]].map(([x, y]) => new THREE.Vector2(x, y)), 26)
  g.add(tyre, '#26262a', [0, 0, 0], [1], SIDE, { layer: T.render, repeat: [10, 1] })
  if (style === 'wire') { g.add(new THREE.TorusGeometry(r * 0.88, r * 0.045, 6, 28), '#c9ced6', [0, 0, 0], [1], [0, Math.PI / 2, 0], { gloss: 200 }); for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.283; g.limb([w * 0.12 * (i % 2 ? 1 : -1), 0, 0], [0, Math.cos(a) * r * 0.88, Math.sin(a) * r * 0.88], 0.005, 0.005, '#c9ced6', { gloss: 160 }, 3) } g.add(CYL, '#8f949c', [0, 0, 0], [r * 0.12, w * 0.9, r * 0.12], SIDE, { gloss: 180 }); return g.build() }
  for (const s of [1, -1]) { // both faces, so one shape serves either side
    const x = s * w * 0.36
    g.add(CYL, '#1b1b1e', [x * 0.4, 0, 0], [r * 0.6, 0.02, r * 0.6], SIDE); g.add(CYL, '#9a9ea6', [x * 0.62, 0, 0], [r * 0.42, 0.025, r * 0.42], SIDE, { gloss: 160 })
    g.add(new THREE.TorusGeometry(r * 0.62, r * 0.045, 6, 26), '#cfd3da', [x, 0, 0], [1], [0, Math.PI / 2, 0], { gloss: 210 })
    const n = style === 'steel' ? 8 : style === 'sport' ? 10 : 5; for (let i = 0; i < n; i++) { const a = (i / n) * 6.283; g.limb([x, Math.cos(a) * r * 0.1, Math.sin(a) * r * 0.1], [x, Math.cos(a) * r * 0.61, Math.sin(a) * r * 0.61], r * (style === 'sport' ? 0.045 : 0.085), r * (style === 'sport' ? 0.035 : 0.06), style === 'steel' ? '#8b8f96' : '#cfd3da', { gloss: 190 }, 5) }
    g.add(CYL, '#cfd3da', [x + s * 0.01, 0, 0], [r * 0.15, 0.03, r * 0.15], SIDE, { gloss: 200 })
  }
  return g.build()
}

// z runs forwards, x to the left, y up. `top` is the outline of bonnet, waist and boot; `house` of the glass above it.
const CARS = {
  hatch: { r: 0.31, w: 0.2, front: 1.2, back: -1.25, low: 0.2, top: [[-1.9, 0.55], [-1.86, 0.92], [-1.6, 1], [0.85, 0.98], [1.5, 0.86], [1.82, 0.7], [1.9, 0.5]], house: [[-1.84, 1], [-1.5, 1.43], [-0.9, 1.5], [0.05, 1.49], [0.98, 0.97]], pillars: [-0.98, -0.12], seats: 1 },
  car: { r: 0.335, w: 0.22, front: 1.42, back: -1.38, low: 0.19, top: [[-2.35, 0.55], [-2.3, 0.94], [-1.6, 1.01], [0.95, 0.97], [1.9, 0.83], [2.24, 0.68], [2.35, 0.48]], house: [[-1.78, 1], [-1.02, 1.4], [-0.5, 1.46], [0.12, 1.44], [1.08, 0.96]], pillars: [-0.95, -0.02], seats: 1 },
  suv: { r: 0.39, w: 0.25, front: 1.45, back: -1.4, low: 0.31, top: [[-2.38, 0.72], [-2.34, 1.12], [-1.9, 1.2], [1, 1.17], [1.95, 1.05], [2.28, 0.86], [2.38, 0.6]], house: [[-2.3, 1.19], [-2.02, 1.72], [-1.4, 1.79], [0.22, 1.77], [1.12, 1.16]], pillars: [-1.42, -0.45, 0.1], seats: 1, rack: true },
  sports: { r: 0.345, w: 0.27, front: 1.32, back: -1.22, low: 0.13, top: [[-2.2, 0.5], [-2.14, 0.86], [-1.5, 0.9], [-0.9, 0.86], [0.7, 0.8], [1.6, 0.68], [2.1, 0.5], [2.2, 0.34]], house: [[-1.7, 0.88], [-0.75, 1.17], [-0.3, 1.2], [0, 1.18], [0.92, 0.79]], pillars: [-0.5], seats: 0, wing: true, bulge: 0.07, style: 'sport' },
  pickup: { r: 0.42, w: 0.27, front: 1.68, back: -1.55, low: 0.36, top: [[-2.65, 0.6], [-2.62, 0.8], [-0.62, 0.8], [-0.58, 1.2], [1.3, 1.18], [2.2, 1.08], [2.55, 0.92], [2.65, 0.62]], house: [[-0.62, 1.19], [-0.52, 1.8], [-0.2, 1.87], [0.62, 1.85], [1.42, 1.17]], pillars: [-0.1], seats: 1, bed: true, style: 'steel' },
  van: { r: 0.36, w: 0.23, front: 1.75, back: -1.6, low: 0.26, top: [[-2.7, 0.5], [-2.68, 1.2], [1.2, 1.2], [1.95, 1.12], [2.5, 0.9], [2.7, 0.55]], house: [[-2.69, 1.19], [-2.62, 2.25], [-2.2, 2.34], [0.85, 2.3], [1.4, 2.05], [2.02, 1.12]], pillars: [0.72], seats: 0, cargo: 0.62, style: 'steel' },
}
CARS.taxi = { ...CARS.car, taxi: true }
function carShapes(k) {
  const V = VEHICLES[k], c = CARS[k], L = V.long / 2, W = V.wide / 2, paint = new Geo(), trim = new Geo(), glass = new Geo(), head = new Geo(), tail = new Geo(), top = line(c.top), roof = line(c.house), arch = c.r + 0.075, G = { gloss: 200 }
  const wide = (z) => W * (1 - 0.13 * Math.max(0, (Math.abs(z) / L - 0.72) / 0.28) ** 2.2) + (c.bulge ?? 0) * (Math.exp(-(((z - c.back) / 0.45) ** 2)) * 0.8 + Math.exp(-(((z - c.front) / 0.4) ** 2)) * 0.5)
  const low = (z) => { for (const a of [c.front, c.back]) { const d = Math.abs(z - a); if (d < arch) return Math.max(c.low, c.r + Math.sqrt(arch * arch - d * d) * 0.98) } return c.low + 0.1 * Math.max(0, (Math.abs(z) / L - 0.8) / 0.2) }
  const cuts = new Set([-L, L]); for (let i = 1; i < 26; i++) cuts.add(-L + (i / 26) * 2 * L); for (const a of [c.front, c.back]) for (let i = -6; i <= 6; i++) cuts.add(a + arch * Math.sin((i / 6) * 1.5708)); for (const p of c.top) cuts.add(p[0])
  const open = [c.cargo ?? c.house[0][0] + 0.3, c.house.at(-1)[0] - 0.36]; for (const z of open) { cuts.add(z - 0.006); cuts.add(z + 0.006) } // the cabin is hollow: doors, floor and all
  const zs = [...cuts].filter((z) => z >= -L && z <= L).sort((a, b) => a - b)
  const section = (z) => { const w = wide(z), t = top(z), l = Math.min(low(z), t - 0.1), h = t - l, half = [[w * 0.95, l], [w * 0.99, l + h * 0.22], [w, l + h * 0.5], [w * 0.985, l + h * 0.74], [w * 0.945, l + h * 0.93], ...(z > open[0] && z < open[1] ? [[w * 0.87, t + 0.005], [w * 0.83, c.low + 0.125], [0, c.low + 0.125]] : [[w * 0.86, t + 0.005], [w * 0.5, t + 0.03], [0, t + 0.04]])]; return [...half.map(([x, y]) => [x, y, z]), ...half.slice(0, -1).reverse().map(([x, y]) => [-x, y, z])] }
  const rows = zs.map(section), cap = (r, z) => { const y = (r[0][1] + r[7][1]) / 2; return r.map(([x, q]) => [x * 0.9, y + (q - y) * 0.72, z]) }, shut = (r, z) => { const y = (r[0][1] + r[7][1]) / 2; return r.map(([x]) => [x * 0.9, y, z]) }
  paint.add(skin([shut(rows[0], -L - 0.035), cap(rows[0], -L - 0.03), ...rows, cap(rows.at(-1), L + 0.05), shut(rows.at(-1), L + 0.055)]), '#fff', [0, 0, 0], [1], [0, 0, 0], G)
  trim.box(0, c.low + 0.02, 0, W * 1.7, 0.1, L * 1.86, '#17171a', { under: true })
  for (const a of [c.front, c.back]) for (const s of [1, -1]) trim.add(CYL, '#0f0f11', [s * (W - 0.27), c.r, a], [arch * 0.98, 0.26, arch * 0.98], SIDE) // dark wells behind the wheels
  // The glasshouse, its roof and pillars.
  const h0 = c.house[0][0], h1 = c.house.at(-1)[0], hs = [...new Set([...c.house.map((p) => p[0]), ...Array.from({ length: 13 }, (_, i) => h0 + ((h1 - h0) * i) / 12)])].sort((a, b) => a - b), peak = Math.max(...c.house.map((p) => p[1])), belt = (z) => top(z) - 0.02
  const up = (z) => { const b = belt(z), y = Math.max(roof(z), b + 0.01), t = (y - b) / (peak - Math.min(b, peak - 0.1)), wb = wide(z) * 0.9, wt = wb * (1 - 0.2 * t); return { b, y, wb, wt } }
  const shell = (z) => { const { b, y, wb, wt } = up(z), half = [[wb, b], [wb - (wb - wt) * 0.5, b + (y - b) * 0.5], [wt, y - (y - b) * 0.1], [wt * 0.9, y - 0.012], [wt * 0.5, y + 0.012], [0, y + 0.02]]; return [...half.map(([x, q]) => [x, q, z]), ...half.slice(0, -1).reverse().map(([x, q]) => [-x, q, z])] }
  const see = c.cargo === undefined ? hs : hs.filter((z) => z >= c.cargo - 0.05)
  glass.add(skin(see.map(shell)), '#5d6f7d', [0, 0, 0], [1], [0, 0, 0], { gloss: 255 })
  if (c.cargo !== undefined) { const box = hs.filter((z) => z <= c.cargo + 0.3).map((z) => shell(z).map(([x, y, q]) => [x * 1.012, y, q])); paint.add(skin([box[0].map(([x]) => [x, box[0][0][1] + 0.5, box[0][0][2] - 0.01]), ...box]), '#fff', [0, 0, 0], [1], [0, 0, 0], G) }
  const flatTop = hs.filter((z) => roof(z) > peak - 0.13); const lid = flatTop.map((z) => shell(z).slice(2, 9).map(([x, y, q]) => [x * 1.015, y + 0.012, q])); if (lid.length > 1) paint.add(skin(lid), '#fff', [0, 0, 0], [1], [0, 0, 0], G)
  const pillar = (za, zb, w) => { for (const s of [1, -1]) { const a = shell(za), b = shell(zb), i = s > 0 ? 0 : a.length - 1, j = s > 0 ? 2 : a.length - 3, p = a[i], q = b[j], o = 0.012 * s; paint.limb([p[0] + o, p[1], p[2]], [q[0] + o, q[1], q[2]], w, w * 0.85, '#fff', G, 6) } }
  const back = flatTop[0], fore = flatTop.at(-1); pillar(h1 - 0.03, fore, 0.035); if (c.cargo === undefined) pillar(h0 + 0.04, back, 0.055)
  for (const z of c.pillars) { for (const s of [1, -1]) { const a = shell(z), i = s > 0 ? 0 : a.length - 1, j = s > 0 ? 2 : a.length - 3; trim.limb([a[i][0] + 0.008 * s, a[i][1], z], [a[j][0] + 0.008 * s, a[j][1], z], 0.032, 0.03, '#1b1c20', { gloss: 60 }, 5) } }
  for (const s of [1, -1]) { const e = flatTop.map((z) => { const p = shell(z); return s > 0 ? p[2] : p.at(-3) }); for (let i = 1; i < e.length; i++) paint.limb([e[i - 1][0] + s * 0.012, e[i - 1][1], e[i - 1][2]], [e[i][0] + s * 0.012, e[i][1], e[i][2]], 0.03, 0.03, '#fff', G, 5) }
  // Doors, handles, mirrors, sills, bumpers, grille, plates and exhaust.
  const flank = (z, f) => { const w = wide(z), t = top(z), l = low(z); return [w * (f > 0.7 ? 0.985 : 1) + 0.004, l + (t - l) * f] }, seams = c.seats ? [c.front - arch - 0.12, c.pillars.at(-1), c.back + arch * 0.55] : [c.front - arch - 0.12, c.pillars.at(-1) - 0.15]
  for (const s of [1, -1]) {
    for (const z of seams) for (let i = 0; i < 4; i++) { const f0 = 0.06 + i * 0.22, a = flank(z, f0), b = flank(z, f0 + 0.22); trim.limb([a[0] * s, a[1], z], [b[0] * s, b[1], z], 0.006, 0.006, '#101013', {}, 4) }
    for (let i = 0; i < seams.length - 1; i++) { const z = seams[i + 1] + 0.17, h = flank(z, 0.74); trim.box(h[0] * s, h[1], z, 0.03, 0.028, 0.16, '#c4c8ce', { gloss: 190 }) }
    const m = h1 - 0.16, e = up(m); paint.add(BALL, '#fff', [s * (e.wb + 0.17), e.b + 0.1, m], [0.12, 0.085, 0.065], [0, 0, 0], G); trim.limb([s * (e.wb - 0.02), e.b + 0.04, m], [s * (e.wb + 0.1), e.b + 0.08, m], 0.02, 0.02, '#17171a'); trim.box(s * (e.wb + 0.17), e.b + 0.04, m - 0.066, 0.17, 0.11, 0.01, '#aebfca', { gloss: 250 })
    trim.box(s * (W * 0.965), c.low - 0.005, (c.front + c.back) / 2, 0.06, 0.09, c.front - c.back - arch * 2.1, '#17171a')
    const hw = wide(L - 0.12), hy = top(L - 0.22) - (k === 'van' ? 0.2 : 0.13); head.add(BALL, '#fff', [s * (hw - 0.27), hy, L - 0.085], [0.2, 0.065, 0.14], [0, s * 0.35, 0]); trim.add(BALL, '#2b2f35', [s * (hw - 0.26), hy, L - 0.1], [0.245, 0.092, 0.14], [0, s * 0.35, 0], { gloss: 200 })
    const ty = top(-L + 0.1) - 0.16; if (k === 'suv' || k === 'van' || k === 'hatch') tail.box(s * (wide(-L) * 0.9), ty - 0.13, -L - 0.005, 0.13, 0.34, 0.08, '#fff'); else tail.box(s * (wide(-L) * 0.72), ty - 0.04, -L - 0.02, 0.42, 0.11, 0.06, '#fff')
  }
  const fy = c.low + 0.13; trim.box(0, fy - 0.06, L + 0.015, W * 1.5, 0.13, 0.1, '#1a1b1f', { gloss: 20 }); trim.box(0, fy - 0.05, -L - 0.01, W * 1.56, 0.14, 0.1, '#1a1b1f', { gloss: 20 })
  const gy = top(L - 0.1) - 0.27; for (let i = 0; i < 4; i++) trim.box(0, gy + i * 0.042, L + 0.052, W * (k === 'sports' ? 1.2 : 0.95), 0.02, 0.03, i % 2 ? '#9ba0a8' : '#141417', { gloss: 170 })
  for (const s of [1, -1]) trim.box(0, fy + (s > 0 ? 0.11 : 0.2), s * (L + 0.066), 0.5, 0.11, 0.012, '#f1efe6'); for (const x of k === 'sports' ? [0.5, 0.38, -0.38, -0.5] : [0.52]) trim.add(CYL, '#8f949c', [x, c.low + 0.06, -L - 0.03], [0.042, 0.16, 0.042], [Math.PI / 2, 0, 0], { gloss: 200 })
  for (const s of [1, -1]) trim.limb([s * 0.12, belt(h1) + 0.03, h1 - 0.02], [s * 0.12 - 0.5, belt(h1) + 0.1, h1 - 0.12], 0.009, 0.009, '#121214', {}, 4)
  // Seats, dashboard and steering wheel.
  const sy = c.low + 0.13, sz = h1 - (k === 'van' ? 1.2 : 1.35), hide = k === 'sports' ? '#7a2a22' : '#3b3a40', seat = (x, z) => { trim.box(x, sy, z, 0.5, 0.2, 0.52, hide, { layer: T.fabric }); trim.add(BALL, hide, [x, sy + 0.5, z - 0.3], [0.25, 0.4, 0.09], [-0.2, 0, 0], { layer: T.fabric }); trim.add(BALL, hide, [x, sy + 0.93, z - 0.39], [0.13, 0.1, 0.06]) }
  seat(0.38 * V.wide / 1.84, sz); seat(-0.38 * V.wide / 1.84, sz); if (c.seats) { trim.box(0, sy, sz - 0.9, W * 1.45, 0.2, 0.5, hide, { layer: T.fabric }); trim.box(0, sy + 0.2, sz - 1.17, W * 1.45, 0.55, 0.12, hide, { layer: T.fabric }) }
  const wx = 0.38 * V.wide / 1.84, wy = sy + 0.55, wz = sz + (k === 'sports' ? 0.27 : 0.4);
  trim.box(0, belt(h1 - 0.35) - 0.2, h1 - 0.36, W * 1.62, 0.24, 0.62, '#46464c', { layer: T.fabric }); trim.box(wx, belt(h1 - 0.35) + 0.035, h1 - 0.54, 0.34, 0.05, 0.2, '#2c2c31', { layer: T.fabric }); for (const s of [0.07, -0.07]) trim.add(CYL, '#d9d6cc', [wx + s, belt(h1 - 0.35) - 0.03, h1 - 0.675], [0.045, 0.012, 0.045], [Math.PI / 2, 0, 0]); trim.box(0, belt(h1 - 0.35) - 0.08, h1 - 0.68, 0.24, 0.13, 0.012, '#3f5a66', { gloss: 230 }); trim.limb([0, sy + 0.05, sz + 0.28], [0, sy + 0.3, sz + 0.22], 0.012, 0.024, '#17171a'); trim.limb([wx, wy - 0.02, wz + 0.03], [wx, wy - 0.14, h1 - 0.36], 0.025, 0.035, '#17171a')
  if (c.rack) for (const s of [1, -1]) trim.limb([s * W * 0.66, peak + 0.06, -1.5], [s * W * 0.66, peak + 0.06, 0.1], 0.022, 0.022, '#b9bdc4', { gloss: 190 })
  if (c.wing) { paint.box(0, 1.03, -L + 0.22, W * 1.72, 0.035, 0.28, '#fff', { ...G, under: true }); for (const s of [1, -1]) trim.box(s * 0.62, 0.86, -L + 0.24, 0.04, 0.18, 0.16, '#17171a') }
  if (c.taxi) { trim.box(0, peak + 0.02, -0.25, 0.62, 0.17, 0.2, '#fff6d0', { gloss: 60 }); for (const s of [1, -1]) for (let i = 0; i < 16; i++) { const z = -1 + i * 0.125, f = flank(z, 0.6); if (i % 2) trim.box(f[0] * s, f[1], z, 0.012, 0.06, 0.125, '#141416') } }
  if (c.bed) { for (const s of [1, -1]) { paint.box(s * (W * 0.93), 0.78, -1.62, 0.1, 0.4, 2.02, '#fff', G); paint.box(s * W * 0.93, 1.17, -1.62, 0.13, 0.035, 2.06, '#fff', G) } paint.box(0, 0.78, -L + 0.06, W * 1.86, 0.42, 0.08, '#fff', G); paint.box(0, 0.78, -0.62, W * 1.8, 0.42, 0.07, '#fff', G); trim.box(0, 0.83, -1.62, W * 1.72, 0.02, 1.95, '#2a2a2e', { layer: T.metal }) }
  const S0 = (z) => sz + z, dx = 0.38 * V.wide / 1.84, sit = sy + 0.2
  return { paint, trim, glass, head, tail, wheels: [[W - c.w / 2 - 0.01, c.front, c.r, c.w], [-(W - c.w / 2 - 0.01), c.front, c.r, c.w], [W - c.w / 2 - 0.01, c.back, c.r, c.w], [-(W - c.w / 2 - 0.01), c.back, c.r, c.w]], style: c.style, wheel: { at: [wx, wy, wz], r: 0.18, tilt: 0.42 }, roof: peak, feet: [sy - 0.03, 0.66, 0.5], seats: [[dx, sit, S0(0)], [-dx, sit, S0(0)], [dx, sit, S0(-0.9)], [-dx, sit, S0(-0.9)]].slice(0, V.seats) }
}
function busShapes() {
  const L = 5.3, W = 1.25, paint = new Geo(), trim = new Geo(), glass = new Geo(), head = new Geo(), tail = new Geo(), G = { gloss: 150 }, seats = []
  const ring = (z, y0, y1, k = 1) => [[W * k, y0], [W * k, y1 - 0.14], [W * k * 0.96, y1 - 0.04], [W * k * 0.86, y1], [0, y1 + 0.02], [-W * k * 0.86, y1], [-W * k * 0.96, y1 - 0.04], [-W * k, y1 - 0.14], [-W * k, y0]].map(([x, y]) => [x, y, z])
  const wall = (y0, y1) => { for (const s of [1, -1]) paint.quad([s * W, y0, -L * s], [s * W, y0, L * s], [s * W, y1, L * s], [s * W, y1, -L * s], '#fff', { ...G, normal: [s, 0, 0] }); for (const s of [1, -1]) paint.quad([W * -s, y0, L * s], [W * s, y0, L * s], [W * s, y1, L * s], [W * -s, y1, L * s], '#fff', { ...G, normal: [0, 0, s] }) }
  wall(0.42, 1.15); paint.add(skin([-L, -L + 0.02, L - 0.02, L].map((z) => ring(z, 2.32, 2.98))), '#fff', [0, 0, 0], [1], [0, 0, 0], G); for (const s of [1, -1]) paint.quad([W * -s, 2.32, L * s], [W * s, 2.32, L * s], [W * s, 2.9, L * s], [W * -s, 2.9, L * s], '#fff', { ...G, normal: [0, 0, s] })
  for (const s of [1, -1]) { glass.quad([s * W, 1.15, -L * s], [s * W, 1.15, L * s], [s * W, 2.32, L * s], [s * W, 2.32, -L * s], '#4b5a66', { gloss: 255, normal: [s, 0, 0] }); glass.quad([W * -s, 1.15, L * s], [W * s, 1.15, L * s], [W * s, 2.32, L * s], [W * -s, 2.32, L * s], '#4b5a66', { gloss: 255, normal: [0, 0, s] }); for (let i = 0; i <= 7; i++) trim.box(s * W, 1.15, -L + 0.06 + (i / 7) * (2 * L - 0.12), 0.05, 1.18, 0.09, '#1b1c20') ; for (const z of [L, -L]) trim.box(s * (W - 0.04), 1.15, z, 0.09, 1.18, 0.07, '#1b1c20') }
  for (const z of [3.9, -0.4]) trim.box(-W - 0.012, 0.45, z, 0.02, 1.82, 1.15, '#2a2c31', { gloss: 120 }); trim.box(0, 0.32, 0, 2.3, 0.14, 10.2, '#17171a', { under: true }); trim.box(0, 0.46, 0, 2.42, 0.05, 10.3, '#4a4a50', { layer: T.metal }); trim.box(0, 2.42, L + 0.015, 1.7, 0.36, 0.03, '#17170f'); head.box(0, 2.5, L + 0.035, 1.3, 0.18, 0.01, '#ffb648')
  for (const s of [1, -1]) { head.add(BALL, '#fff', [s * 0.92, 0.72, L], [0.17, 0.12, 0.05]); tail.box(s * 1.02, 0.68, -L - 0.01, 0.22, 0.42, 0.05, '#fff'); trim.limb([s * W, 2.4, L - 0.1], [s * (W + 0.28), 2.1, L + 0.2], 0.02, 0.02, '#17171a'); trim.box(s * (W + 0.28), 1.75, L + 0.2, 0.18, 0.36, 0.08, '#17171a') }
  trim.box(0, 0.34, L + 0.03, 2.4, 0.26, 0.08, '#1a1b1f'); trim.box(0, 0.34, -L - 0.03, 2.4, 0.26, 0.08, '#1a1b1f')
  const put = (x, z) => { trim.box(x, 0.51, z, 0.46, 0.42, 0.45, '#2f5f8f', { layer: T.fabric }); trim.box(x, 0.93, z - 0.24, 0.46, 0.55, 0.09, '#2f5f8f', { layer: T.fabric }); seats.push([x, 0.93, z]) }; put(0.75, 4.35); for (let i = 0; i < 11; i++) put([0.9, -0.9, 0.42][i % 3], 2.6 - Math.floor(i / 3) * 1.3 - (i % 3 === 2 ? 0 : 0))
  trim.limb([0.75, 1.3, 4.83], [0.75, 0.7, 5], 0.03, 0.04, '#17171a'); trim.box(0, 0.51, 5.02, 2.3, 0.72, 0.3, '#26272c'); for (const z of [2.55, -2.75]) for (const s of [1, -1]) trim.add(CYL, '#0f0f11', [s * (W - 0.13), 0.5, z], [0.58, 0.3, 0.58], SIDE)
  return { paint, trim, glass, head, tail, wheels: [[1.1, 2.55, 0.5, 0.28], [-1.1, 2.55, 0.5, 0.28], [1.1, -2.75, 0.5, 0.28], [-1.1, -2.75, 0.5, 0.28]], style: 'steel', seats, wheel: { at: [0.75, 1.31, 4.72], r: 0.2, tilt: 0.85 }, roof: 2.9, feet: [0.5, 0.55, 0.42] }
}
function twoWheels(k) {
  const paint = new Geo(), trim = new Geo(), fork = new Geo(), crank = new Geo(), head = new Geo(), tail = new Geo(), G = { gloss: 210 }, M = { gloss: 200 }, dark = '#1b1b1f', steel = '#b9bdc4'
  if (k === 'bicycle') {
    const b = [0, 0.29, -0.02], s = [0, 0.78, -0.2], h = [0, 0.8, 0.36], a = [0, 0.34, -0.52], f = [0, 0.34, 0.55]; for (const [p, q] of [[b, s], [s, h], [b, [0, 0.72, 0.38]], [h, [0, 0.94, 0.33]]]) paint.limb(p, q, 0.017, 0.017, '#fff', G); for (const x of [0.05, -0.05]) { paint.limb([x, b[1], b[2]], [x, a[1], a[2]], 0.01, 0.01, '#fff', G, 5); paint.limb([x, s[1] - 0.05, s[2]], [x, a[1], a[2]], 0.009, 0.009, '#fff', G, 5); fork.limb([x, 0.74, 0.38], [x, f[1], f[2]], 0.013, 0.011, steel, M, 5) }
    trim.limb(s, [0, 0.9, -0.24], 0.013, 0.013, steel, M); trim.add(BALL, dark, [0, 0.92, -0.25], [0.08, 0.035, 0.14]); fork.limb([0, 0.94, 0.33], [0, 1.02, 0.34], 0.013, 0.013, steel, M); fork.limb([-0.27, 1.03, 0.3], [0.27, 1.03, 0.3], 0.012, 0.012, steel, M); for (const x of [0.24, -0.24]) fork.limb([x, 1.03, 0.3], [x * 1.25, 1.03, 0.24], 0.017, 0.017, dark); crank.add(CYL, steel, [0.05, 0, 0], [0.095, 0.008, 0.095], SIDE, M); for (const x of [1, -1]) { crank.limb([x * 0.07, 0, 0], [x * 0.08, x * 0.16, 0], 0.009, 0.009, steel, M); crank.add(BALL, dark, [x * 0.13, x * 0.16, 0], [0.05, 0.016, 0.03]) }
    head.add(BALL, '#fff', [0, 0.92, 0.42], [0.035]); tail.add(BALL, '#fff', [0, 0.72, -0.3], [0.022]); return { paint, trim, fork, crank, head, tail, wheels: [[0, 0.55, 0.34, 0.035], [0, -0.52, 0.34, 0.035]], style: 'wire', rake: 0.32, grips: [0.28, 1.03, 0.26], pegs: [0.13, 0.29, -0.02], pedals: 0.16, seats: [[0, 0.952, -0.24]] }
  }
  if (k === 'scooter') {
    paint.add(skin([[-0.62, 0.5, 0.1], [-0.5, 0.72, 0.16], [-0.2, 0.74, 0.17], [0.02, 0.62, 0.14]].map(([z, y, w]) => [[w, 0.36, z], [w * 1.08, (0.36 + y) / 2, z], [w * 0.9, y, z], [0, y + 0.02, z], [-w * 0.9, y, z], [-w * 1.08, (0.36 + y) / 2, z], [-w, 0.36, z]])), '#fff', [0, 0, 0], [1], [0, 0, 0], G)
    paint.box(0, 0.3, 0.2, 0.3, 0.06, 0.5, '#fff', { ...G, under: true }); paint.add(BALL, '#fff', [0, 0.62, 0.48], [0.2, 0.36, 0.06], [-0.18, 0, 0], G); fork.add(BALL, dark, [0, 0.36, 0.66], [0.09, 0.09, 0.25], [0, 0, 0], { gloss: 120 }); trim.add(BALL, '#3a2a22', [0, 0.79, -0.3], [0.15, 0.06, 0.34], [0, 0, 0], { layer: T.fabric })
    fork.limb([0, 0.3, 0.66], [0, 1, 0.46], 0.03, 0.03, steel, M); fork.limb([-0.33, 1.03, 0.36], [0.33, 1.03, 0.36], 0.018, 0.018, dark); fork.add(BALL, '#2b2b30', [0, 1.01, 0.46], [0.13, 0.09, 0.1], [0, 0, 0], { gloss: 120 }); for (const x of [0.2, -0.2]) { fork.limb([x, 1.04, 0.38], [x * 1.3, 1.24, 0.42], 0.007, 0.007, steel, M, 4); fork.add(BALL, dark, [x * 1.35, 1.27, 0.42], [0.06, 0.045, 0.012]) } trim.limb([0.14, 0.26, -0.3], [0.14, 0.3, -0.68], 0.04, 0.05, steel, M); trim.box(0, 0.22, -0.4, 0.2, 0.18, 0.34, '#35353a')
    head.add(BALL, '#fff', [0, 1.01, 0.55], [0.065]); tail.box(0, 0.56, -0.68, 0.14, 0.07, 0.04, '#fff'); return { paint, trim, fork, head, tail, wheels: [[0, 0.68, 0.23, 0.1], [0, -0.58, 0.23, 0.11]], style: 'road', rake: 0.32, grips: [0.29, 1.03, 0.36], pegs: [0.1, 0.36, 0.25], seats: [[0, 0.848, -0.14], [0, 0.848, -0.48]] }
  }
  paint.add(skin([[-0.12, 0.78, 0.1], [0, 0.93, 0.15], [0.2, 0.98, 0.17], [0.36, 0.92, 0.12]].map(([z, y, w]) => [[w * 0.7, y - 0.2, z], [w, y - 0.1, z], [w * 0.75, y - 0.01, z], [0, y + 0.015, z], [-w * 0.75, y - 0.01, z], [-w, y - 0.1, z], [-w * 0.7, y - 0.2, z]])), '#fff', [0, 0, 0], [1], [0, 0, 0], G)
  paint.add(BALL, '#fff', [0, 0.86, -0.62], [0.12, 0.07, 0.26], [0.32, 0, 0], G); trim.add(BALL, '#221f20', [0, 0.84, -0.32], [0.16, 0.055, 0.32], [0.06, 0, 0], { layer: T.fabric }); paint.add(BALL, '#fff', [0, 1.02, 0.6], [0.16, 0.13, 0.14], [0.3, 0, 0], G); fork.add(new THREE.TorusGeometry(0.37, 0.05, 5, 12, 1.7), dark, [0, 0.36, 0.75], [1, 1, 1], [0, -Math.PI / 2, 0], { gloss: 120 })
  trim.box(0, 0.36, 0.08, 0.3, 0.3, 0.42, '#3a3b40', { layer: T.metal }); for (const [z, a] of [[0.2, 0.5], [0, -0.45]]) for (let i = 0; i < 5; i++) trim.add(CYL, '#8f949c', [0, 0.6 + i * 0.035, z + a * i * 0.03], [0.1, 0.018, 0.1], [a, 0, 0], M); for (const x of [0.17]) { trim.limb([x, 0.52, 0.28], [x, 0.3, 0.18], 0.028, 0.028, steel, M); trim.limb([x, 0.3, 0.18], [x, 0.32, -0.42], 0.03, 0.035, steel, M); trim.limb([x, 0.32, -0.42], [x + 0.03, 0.44, -0.85], 0.05, 0.055, steel, M) }
  for (const x of [0.085, -0.085]) { fork.limb([x, 0.32, 0.76], [x, 0.98, 0.5], 0.028, 0.024, steel, M); trim.limb([x, 0.34, -0.7], [x, 0.44, -0.08], 0.03, 0.035, '#2b2b30') } for (const x of [0.17, -0.17]) trim.limb([x * 0.6, 0.35, -0.2], [x * 1.45, 0.34, -0.2], 0.014, 0.014, dark); fork.limb([-0.36, 1.08, 0.38], [0.36, 1.08, 0.38], 0.014, 0.014, dark); for (const x of [0.28, -0.28]) { fork.limb([x, 1.08, 0.38], [x * 1.35, 1.08, 0.34], 0.019, 0.019, dark); fork.limb([x * 0.9, 1.09, 0.4], [x * 1.1, 1.24, 0.45], 0.007, 0.007, dark, {}, 4); fork.add(BALL, dark, [x * 1.14, 1.27, 0.45], [0.07, 0.04, 0.015]) }
  head.add(BALL, '#fff', [0, 1.01, 0.715], [0.095, 0.085, 0.05]); tail.box(0, 0.88, -0.87, 0.13, 0.05, 0.04, '#fff')
  return { paint, trim, fork, head, tail, wheels: [[0, 0.76, 0.33, 0.13], [0, -0.7, 0.33, 0.17]], style: 'road', rake: 0.38, grips: [0.33, 1.08, 0.35], pegs: [0.21, 0.35, -0.2], seats: [[0, 0.89, -0.27], [0, 0.895, -0.57]] }
}

const kept = new Map()
function shapesFor(k) {
  if (kept.has(k)) return kept.get(k)
  const s = CARS[k] ? carShapes(k) : k === 'bus' ? busShapes() : twoWheels(k), out = { ...s }, wheels = new Map()
  for (const p of ['paint', 'trim', 'glass', 'head', 'tail', 'fork', 'crank', 'wheels']) delete out[p]
  const front = s.wheels[0], keep = (g) => { const b = g.build(); b.userData.shared = true; return b }, moved = (g, [x, y, z]) => { for (let i = 0; i < g.p.length; i += 3) { g.p[i] -= x; g.p[i + 1] -= y; g.p[i + 2] -= z } return g }
  if (s.fork) { out.axle = [0, front[2], front[1]]; out.fork = keep(moved(s.fork, out.axle)) } if (s.crank?.size) out.crank = keep(s.crank)
  if (s.wheel) { const g = new Geo(), r = s.wheel.r; g.add(new THREE.TorusGeometry(r, 0.016, 7, 24), '#141416', [0, 0, 0]); g.add(BALL, '#1d1d21', [0, 0, 0.01], [0.055, 0.05, 0.025]); for (const a of [0.1, Math.PI - 0.1, -Math.PI / 2]) g.limb([0, 0, 0.01], [Math.cos(a) * r, Math.sin(a) * r, 0], 0.014, 0.012, '#1d1d21', {}, 5); out.helm = keep(g) }
  for (const p of ['paint', 'trim', 'glass', 'head', 'tail']) if (s[p]?.size) { out[p] = s[p].build(); out[p].userData.shared = true }
  out.wheels = s.wheels.map(([x, z, r, w]) => { const key = r + '.' + w; if (!wheels.has(key)) { const g = wheelShape(r, w, s.style); g.userData.shared = true; wheels.set(key, g) } return { x, z, r, shape: wheels.get(key) } })
  kept.set(k, out)
  return out
}
export function makeVehicle(k, color) {
  if (k === 'horse') { const g = new THREE.Group(), h = makeAnimal('horse', ['#6a4028', '#3a2820', '#c9a878', '#8a8580', '#e8e2d6', '#4a2f22', '#9a6238'][color], true); g.add(h); g.userData = { body: h, animal: h, wheels: [], paint: { color: new THREE.Color() } }; return g }
  const s = shapesFor(k), g = new THREE.Group(), body = new THREE.Group(), paint = lacquer(k === 'taxi' ? '#e0a21a' : k === 'bus' ? ['#b3261e', '#1f4f8f', '#2f5d46', '#c98a1c'][color % 4] : k === 'van' ? ['#e9e7e1', '#d9dbdc', '#1f4f8f', '#e0a21a'][color % 4] : PAINTS[color] ?? PAINTS[0]), wheels = []
  const put = (shape, m, shadow) => { if (!shape) return; const o = new THREE.Mesh(shape, m); o.castShadow = shadow; o.receiveShadow = shadow; body.add(o) }
  put(s.paint, paint, true); put(s.trim, solid, true); put(s.glass, glassMat, false); put(s.head, headMat, false); put(s.tail, tailMat, false)
  for (const w of s.wheels) { const j = new THREE.Group(), spin = new THREE.Mesh(w.shape, solid); j.position.set(w.x, w.r, w.z); spin.castShadow = true; j.add(spin); g.add(j); wheels.push({ j, spin, r: w.r, front: w.z > 0, y: w.r }) }
  const part = (shape, at) => { const j = new THREE.Group(), o = new THREE.Mesh(shape, solid); o.castShadow = o.receiveShadow = true; j.position.set(...at); j.add(o); body.add(j); return j }
  let fork = null, crank = null, helm = null
  if (s.fork) { fork = part(s.fork, s.axle); const w = wheels.find((q) => q.front); fork.add(w.j); w.j.position.set(0, 0, 0) } if (s.crank) crank = part(s.crank, s.pegs.map((v, i) => (i ? v : 0))); if (s.helm) { helm = part(s.helm, s.wheel.at); helm.rotation.order = 'XYZ'; helm.rotation.x = s.wheel.tilt }
  g.add(body); g.userData = { body, wheels, paint, fork, crank, helm }
  return g
}
// Where a rider touches the machine right now: seat, handlebar or wheel, pegs or pedals, in the vehicle's own space.
export const turnOf = (steer) => -steer * 0.8, helmOf = (steer) => Math.max(-1.9, Math.min(1.9, steer * 3.4))
const AXIS = new THREE.Vector3(), HAND = new THREE.Vector3(), SPIN = new THREE.Quaternion(), SADDLE = 1.35
export function turnFork(fork, k, steer) { const r = shapesFor(k).rake; fork.quaternion.setFromAxisAngle(AXIS.set(0, Math.cos(r), -Math.sin(r)), turnOf(steer)) }
export function rigOf(k, n, steer = 0, crank = 0, animal = null) {
  if (k === 'horse') {
    const b = animal.userData.body, put = (x, y, z) => HAND.set(x, y, z).applyEuler(b.rotation).add(b.position).multiplyScalar(SADDLE).toArray()
    return { k, seat: put(0, 1.275, -0.03), pegs: [put(0.312, 0.755, 0.1), put(-0.312, 0.755, 0.1)], grips: [put(0.075, 1.36, 0.25), put(-0.075, 1.36, 0.25)], bob: b.position.y * SADDLE, nod: b.rotation.x }
  }
  const s = shapesFor(k), seat = s.seats[n] ?? s.seats[0], two = !!s.fork, hands = []
  if (two) for (const x of [1, -1]) {
    AXIS.set(0, Math.cos(s.rake), -Math.sin(s.rake)); SPIN.setFromAxisAngle(AXIS, turnOf(steer)); const at = HAND.set(s.grips[0] * x, s.grips[1] - s.axle[1], s.grips[2] - s.axle[2]).applyQuaternion(SPIN).toArray().map((v, i) => v + s.axle[i])
    hands.push({ at, thumb: HAND.set(-x, 0, 0.12).applyQuaternion(SPIN).toArray(), fingers: HAND.set(0, -0.35, 1).applyQuaternion(SPIN).toArray() })
  } else for (const x of [1, -1]) {
    const w = s.wheel, a = Math.max(-1.05, Math.min(1.05, helmOf(steer))) + (x > 0 ? 0.25 : Math.PI - 0.25), c = Math.cos(w.tilt), d = Math.sin(w.tilt), X = Math.cos(a) * w.r, Y = Math.sin(a) * w.r, tx = -Math.sin(a) * x, ty = Math.cos(a) * x
    hands.push({ at: [w.at[0] + X, w.at[1] + Y * c, w.at[2] + Y * d], thumb: [tx, ty * c, ty * d], fingers: [-x * 0.35, -0.35, 1] })
  }
  const pegs = two ? [1, -1].map((x, i) => (s.pedals ? [s.pegs[0] * x, s.pegs[1] + Math.cos(crank + i * Math.PI) * s.pedals, s.pegs[2] + Math.sin(crank + i * Math.PI) * s.pedals] : [s.pegs[0] * x, s.pegs[1], s.pegs[2] - (n ? 0.3 : 0)])) : null
  return { k, two, seat, hands, pegs, crank: s.pedals && !n ? crank : undefined, roof: s.roof, pedal: s.feet && [0, s.feet[0], seat[2] + (n > 1 || (k === 'bus' && n) ? s.feet[2] : s.feet[1])], gap: n ? s.seats[0][2] - seat[2] : 0 }
}
void KNOB; void shadeOf
