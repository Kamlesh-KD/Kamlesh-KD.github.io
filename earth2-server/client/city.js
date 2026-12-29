// Builds cities, villages, roads, rivers and fuel stations from the plans in shared/earth.js.
import * as THREE from 'three'
import * as E from '../shared/earth.js'
import { PLACES } from '../shared/items.js'
import { Geo, T, solid, shadeOf } from './gfx.js'

const R = E.RADIUS, H = E.STOREY
const signs = (() => { const w = 256, c = document.createElement('canvas'); c.width = w; c.height = 384; const g = c.getContext('2d'); [...Object.entries(PLACES), ['fuel', 'Fuel']].forEach(([k, name], i) => { g.fillStyle = { shop: '#17805f', cafe: '#8d3f22', clinic: '#c23b46', wear: '#5e2f7a', home: '#5b4a3a', fuel: '#d23b2a' }[k]; g.fillRect(0, i * 64, w, 64); g.fillStyle = '#fff8ea'; g.font = '600 40px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(name, w / 2, i * 64 + 34) }); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t })()
const SIGNS = [...Object.keys(PLACES), 'fuel'], signMat = new THREE.MeshBasicMaterial({ map: signs, side: THREE.DoubleSide }), glow = new THREE.MeshBasicMaterial({ color: '#4a4a50' })
export function nightLights(v) { glow.color.set('#6a6a70').lerp(new THREE.Color('#ffe3a1'), v); signMat.color.setScalar(0.72 + v * 0.5) }
class Sign { constructor(place) { this.place = place; this.p = []; this.u = []; this.i = [] }
  quad(a, b, c, d, k) { const n = this.p.length / 3, v = SIGNS.indexOf(k); for (const q of [a, b, c, d]) { const e = this.place(...q, [0, 1, 0]); this.p.push(e[0], e[1], e[2]) } this.u.push(0, 1 - (v + 1) / 6, 1, 1 - (v + 1) / 6, 1, 1 - v / 6, 0, 1 - v / 6); this.i.push(n, n + 1, n + 2, n, n + 2, n + 3) }
  mesh() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setIndex(this.i); return new THREE.Mesh(g, signMat) } }
const ball = new THREE.SphereGeometry(1, 14, 8), dome = new THREE.SphereGeometry(1, 20, 8, 0, 6.2832, 0, 1.5708), drum = new THREE.CylinderGeometry(1, 1, 1, 16, 1, true), bump = new THREE.IcosahedronGeometry(1, 1)

// Turns metres in a city (east, up, north) into a place near the city's middle.
const cityPlace = (c, P) => (x, y, z, n) => { const d = E.fromLocal(c, x, z), r = R + c.base + y, q = [d[0] * r - P[0], d[1] * r - P[1], d[2] * r - P[2]]; q.n = [0, 1, 2].map((i) => c.e[i] * n[0] + d[i] * n[1] + c.n[i] * n[2]); return q }
// Works in the building's own directions: u away from the door, v sideways, both from its middle.
const inHouse = (b) => { const s = b.stair; return (u, y, v) => [b.x + s.ux * u + s.vx * v, y, b.z + s.uz * u + s.vz * v] }
function slab(g, b, u0, u1, v0, v1, y, col, o, down) { const q = inHouse(b); down ? g.quad(q(u0, y, v0), q(u1, y, v0), q(u1, y, v1), q(u0, y, v1), col, { ...o, normal: [0, -1, 0] }) : g.quad(q(u0, y, v1), q(u1, y, v1), q(u1, y, v0), q(u0, y, v0), col, { ...o, normal: [0, 1, 0] }) }
// A floor that leaves the stairwell open.
function floorOf(g, b, U, V, y, col, o, hole, down) {
  if (!hole) return slab(g, b, -U, U, -V, V, y, col, o, down)
  const a = b.stair.at, r = E.RUN, l = E.LANE
  slab(g, b, -U, -r, -V, V, y, col, o, down); slab(g, b, r, U, -V, V, y, col, o, down); slab(g, b, -r, r, -V, a - l, y, col, o, down); if (a + l < V) slab(g, b, -r, r, a + l, V, y, col, o, down)
}
const alongU = (b, t) => (b.stair.ux ? t.w : t.d) / 2, alongV = (b, t) => (b.stair.ux ? t.d : t.w) / 2

function house(g, sign, b) {
  const S = E.HOUSES[b.style], face = { layer: T[S.wall], mode: 1, seed: b.seed }, bare = { brick: T.brickwall, newari: T.brickwall, panel: T.cement, painted: T.cement, sand: T.render }[b.style] ?? T.render, trim = shadeOf(b.color, 1.14), dark = shadeOf(b.color, 0.72), rise = (i) => (i ? b.tiers[i - 1].h : 0)
  b.tiers.forEach((t, i) => {
    for (let s = 0; s < 4; s++) {
      const [nx, nz] = E.ladderSide(s), long = nx ? t.d : t.w, off = (nx ? t.w : t.d) / 2, bays = Math.max(1, Math.round(long / 3.2)), at = (q, y) => (nx ? [b.x + nx * off, y, b.z - nx * q] : [b.x + nz * q, y, b.z + nz * off])
      const part = (a, e, y0, y1, o = face) => g.quad(at(a, y0), at(e, y0), at(e, y1), at(a, y1), b.color, { ...o, uv: o.mode ? [((a + long / 2) / long) * bays, y0 / H, ((e + long / 2) / long) * bays, y1 / H] : undefined })
      let from = rise(i)
      if (!i) { // the ground floor, with a door on one side and big windows where there is a shop
        const open = b.kind !== 'home', o = open && s === b.door ? { layer: T.shopfront, mode: 1, seed: b.seed } : face
        if (s !== b.door) part(-long / 2, long / 2, 0, H)
        else {
          part(-long / 2, -0.85, 0, H, o); part(0.85, long / 2, 0, H, o); part(-0.85, 0.85, 2.35, H, { layer: bare })
          const f = (q, y, k) => (nx ? [b.x + nx * (off + k), y, b.z - nx * q] : [b.x + nz * q, y, b.z + nz * (off + k)]), block = (q, y, w, h, k, d, c, l) => { const p = f(q, y, k); g.box(p[0], p[1], p[2], nx ? d : w, h, nx ? w : d, c, { layer: l }) }
          g.quad(f(-0.85, 0, -0.35), f(0.85, 0, -0.35), f(0.85, 2.35, -0.35), f(-0.85, 2.35, -0.35), '#15130f', { mode: 3 })
          for (const q of [-0.93, 0.93]) block(q, 0, 0.16, 2.5, 0.02, 0.16, trim, T.render); block(0, 2.42, 2.02, 0.16, 0.04, 0.24, trim, T.render); block(0, 0, 2.3, 0.1, 0.35, 0.8, '#a8a298', T.cement)
          const leaf = f(0.83, 0, -0.42); g.box(leaf[0], 0.04, leaf[2], nx ? 0.82 : 0.06, 2.28, nx ? 0.06 : 0.82, ['#7a3b2a', '#2f4f63', '#3f5b3c', '#5c4632'][b.seed % 4], { layer: T.wood })
          if (open) {
            sign.quad(f(1.5, 2.72, 0.1), f(-1.5, 2.72, 0.1), f(-1.5, 3.2, 0.1), f(1.5, 3.2, 0.1), b.kind) // a city's own directions are mirrored, so its writing is too
            const wide = Math.min(long / 2 - 0.3, 5.5); for (let q = -wide; q < wide - 0.1; q += 0.55) { const e = Math.min(wide, q + 0.55), c = Math.round((q + wide) / 0.55) % 2 ? '#f1ece0' : { shop: '#2c7d60', cafe: '#a8482a', clinic: '#c24a52', wear: '#74459a' }[b.kind]; g.quad(f(q, 2.45, 1.35), f(e, 2.45, 1.35), f(e, 2.72, 0.04), f(q, 2.72, 0.04), c, { layer: T.fabric, both: true }) }
            if (b.kind === 'cafe') for (const q of [-3, 3]) if (long / 2 > 4) { const p = f(q, 0, 1.5); g.limb([p[0], 0, p[2]], [p[0], 0.72, p[2]], 0.05, 0.05, '#3a3a40', { gloss: 60 }); g.add(drum, '#c9b48e', [p[0], 0.74, p[2]], [0.42, 0.05, 0.42], [0, 0, 0], { layer: T.wood }); g.box(p[0], 0.74, p[2], 0.6, 0.03, 0.6, '#c9b48e', { layer: T.wood }); for (const e of [-0.75, 0.75]) { const z = f(q + e, 0, 1.5); g.box(z[0], 0, z[2], 0.4, 0.45, 0.4, '#8d3f22', { layer: T.wood }) } }
          }
        }
        from = H
      }
      if (t.h > from) part(-long / 2, long / 2, from, t.h)
      if (b.style === 'painted' && s === b.door && t.h > H * 1.5) for (let y = H; y < t.h - 0.5; y += H) { // balconies
        const w = Math.min(long * 0.6, 6), p = nx ? [b.x + nx * (off + 0.5), y - 0.12, b.z] : [b.x, y - 0.12, b.z + nz * (off + 0.5)]; g.box(p[0], p[1], p[2], nx ? 1 : w, 0.14, nx ? w : 1, trim, { layer: T.cement, under: true })
        const r = nx ? [b.x + nx * (off + 0.97), y, b.z] : [b.x, y, b.z + nz * (off + 0.97)]; g.box(r[0], r[1], r[2], nx ? 0.05 : w, 0.85, nx ? w : 0.05, dark, { layer: T.metal })
      }
    }
    const ring = (y, out, tall, c, l = bare) => { for (const s of [1, -1]) { g.box(b.x, y, b.z + s * (t.d / 2 + out / 2 - 0.06), t.w + out * 2 - 0.1, tall, out + 0.12, c, { layer: l, under: true }); g.box(b.x + s * (t.w / 2 + out / 2 - 0.06), y, b.z, out + 0.12, tall, t.d + out * 2 - 0.1, c, { layer: l, under: true }) } }
    if (['deco', 'haussmann', 'brick', 'terrace'].includes(b.style)) { ring(H - 0.12, 0.14, 0.2, trim); ring(t.h - 0.42, 0.3, 0.34, trim) }
    if (b.style === 'newari' || b.style === 'plaster') for (let y = H; y < t.h - 1; y += H) ring(y - 0.08, 0.1, 0.13, b.style === 'newari' ? '#5a3522' : trim, b.style === 'newari' ? T.wood : bare)
    const next = b.tiers[i + 1], grey = { layer: T.cement }, floor = b.style === 'sand' ? b.color : '#a7a39b'
    if (next) { // the ledge where a tower steps back
      const U = alongU(b, t), V = alongV(b, t), u = alongU(b, next), v = alongV(b, next); slab(g, b, -U, -u, -V, V, t.h, floor, grey); slab(g, b, u, U, -V, V, t.h, floor, grey); slab(g, b, -u, u, -V, -v, t.h, floor, grey); slab(g, b, -u, u, v, V, t.h, floor, grey); ring(t.h, 0.02, 0.3, trim)
    }
  })
  const t = b.tiers.at(-1), U = alongU(b, t), V = alongV(b, t), q = inHouse(b), y = t.h
  if (b.open) {
    floorOf(g, b, U, V, y, b.style === 'sand' ? b.color : '#9d9a94', { layer: T.cement }, true)
    for (const s of [1, -1]) { g.box(b.x, y, b.z + s * (t.d / 2 - 0.09), t.w, 0.32, 0.18, trim, { layer: bare }); g.box(b.x + s * (t.w / 2 - 0.09), y, b.z, 0.18, 0.32, t.d, trim, { layer: bare }) }
    const a = b.stair.at, post = (u, v) => { const p = q(u, y, v); g.box(p[0], y, p[2], 0.12, 2.3, 0.12, '#6d6a66', { layer: T.metal }) } // a shelter over the stairs
    for (const u of [-E.RUN, E.RUN]) for (const v of [a - E.LANE, a + E.LANE]) post(u, v)
    const m = q(0, y, a); g.box(m[0], y + 2.3, m[2], b.stair.ux ? E.RUN * 2 + 0.6 : E.LANE * 2 + 0.5, 0.14, b.stair.ux ? E.LANE * 2 + 0.5 : E.RUN * 2 + 0.6, '#77736d', { layer: T.metal, under: true })
    const r = (k) => E.hash(b.seed, k, Math.round(b.x * 7), 17), free = -V + (a - E.LANE + V) / 2, thing = (k) => q((r(k) - 0.5) * U * 1.3, y, free + (r(k + 9) - 0.5) * Math.max(0.2, a - E.LANE + V - 2.4))
    if (b.style === 'brick' && r(1) < 0.45) { const p = thing(2); for (const [i, j] of [[0.6, 0.6], [-0.6, 0.6], [0.6, -0.6], [-0.6, -0.6]]) g.limb([p[0] + i, y, p[2] + j], [p[0] + i * 0.9, y + 1.6, p[2] + j * 0.9], 0.05, 0.05, '#4c4038'); g.add(drum, '#8a6644', [p[0], y + 2.7, p[2]], [1, 2.2, 1], [0, 0, 0], { layer: T.wood, repeat: [6, 1] }); g.add(new THREE.ConeGeometry(1.12, 0.7, 14), '#5d5148', [p[0], y + 4.15, p[2]], [1], [0, 0, 0], { layer: T.slate }) }
    else if (b.style === 'painted') for (let i = 0; i < 2; i++) { const p = thing(i + 3); g.add(drum, i ? '#26262b' : '#e6e4de', [p[0], y + 0.75, p[2]], [0.55, 1.2, 0.55]); g.add(dome, i ? '#26262b' : '#e6e4de', [p[0], y + 1.34, p[2]], [0.55, 0.22, 0.55]) }
    else for (let i = 0; i < (U * V > 60 ? 3 : 1); i++) { const p = thing(i + 5); g.box(p[0], y, p[2], 1.5, 1.05, 1.1, '#c4c6c6', { layer: T.metal }); g.box(p[0], y + 1.05, p[2], 0.8, 0.12, 0.8, '#4d5054', { layer: T.metal }) }
    if (b.roof === 'crown') { let w = Math.min(U, V) * 0.85, h0 = y; const p = q(-U * 0.25, y, -V + w + 0.4); w = Math.min(w, (a - E.LANE + V) / 2 - 0.4); if (w > 1.6) { for (let k = 0; k < 4; k++) { const s = w * (1 - k * 0.22) * 2, tall = 2.6 - k * 0.3; g.box(p[0], h0, p[2], s, tall, s, k % 2 ? trim : b.color, { layer: T.stone, mode: 1, seed: b.seed, uv: [0, 0, 2, 1] }); h0 += tall } g.limb([p[0], h0, p[2]], [p[0], h0 + 7, p[2]], 0.22, 0.03, '#c9ccd0', { gloss: 160 }) } }
    if (b.high > 12) { const p = thing(8); g.limb([p[0], y, p[2]], [p[0], y + 5, p[2]], 0.05, 0.03, '#b33a30', { gloss: 60 }, 5) }
  } else roofOf(g, b, t, trim, bare)
  if (b.ladder >= 0) { // the way up from outside
    const [nx, nz] = E.ladderSide(b.ladder), lx = b.x + nx * (b.w / 2 + 0.12), lz = b.z + nz * (b.d / 2 + 0.12)
    for (const o of [-0.32, 0.32]) g.box(lx + nz * o, 0, lz + nx * o, 0.07, b.h + 0.9, 0.07, '#b5502f', { layer: T.metal, gloss: 40 })
    for (let k = 0.4; k < b.h; k += 0.4) g.box(lx, k, lz, nz ? 0.64 : 0.05, 0.05, nx ? 0.64 : 0.05, '#b5502f', { layer: T.metal, gloss: 40 })
  }
}
function roofOf(g, b, t, trim, bare) {
  const y = t.h, r = b.rise, e = 0.45, w = t.w / 2, d = t.d / 2, long = t.w > t.d, tile = b.style === 'haussmann' ? { layer: T.slate, scale: 3 } : { layer: T.tiles, scale: 2.4 }, col = { haussmann: '#6b7480', newari: '#8c4a36', terrace: ['#7c4a3a', '#59606a', '#8a5240'][b.seed % 3], plaster: '#c4714a', sand: '#d8c08c' }[b.style] ?? '#9a5a44'
  const X = (a, h, c) => (long ? [b.x + a, y + h, b.z + c] : [b.x - c, y + h, b.z + a]), L = long ? w : d, D = long ? d : w // a runs along the ridge
  g.quad([b.x - w, y, b.z + d], [b.x + w, y, b.z + d], [b.x + w, y, b.z - d], [b.x - w, y, b.z - d], '#8a8378', { layer: T.cement })
  if (b.roof === 'gable') {
    const drop = (r / D) * e
    for (const s of [1, -1]) g.quad(X(-(L + e) * s, -drop, (D + e) * s), X((L + e) * s, -drop, (D + e) * s), X((L + e) * s, r, 0), X(-(L + e) * s, r, 0), col, { ...tile, both: true })
    for (const s of [1, -1]) { const n = long ? [s, 0, 0] : [0, 0, s], k = g.point(X(L * s, 0, -D), n, b.color, bare, 0, 0, 0); g.point(X(L * s, 0, D), n, b.color, bare, 0, D, 0); g.point(X(L * s, r, 0), n, b.color, bare, 0, D / 2, r / 2); s > 0 ? g.i.push(k, k + 2, k + 1) : g.i.push(k, k + 1, k + 2) }
    const c = X(L * 0.55, r * 0.35, D * 0.3); g.box(c[0], c[1], c[2], 0.75, r * 0.65 + 1, 0.75, '#8d5a48', { layer: T.brickwall }); for (const k of [-0.18, 0.18]) g.limb([c[0] + k, c[1] + r * 0.65 + 1, c[2]], [c[0] + k, c[1] + r * 0.65 + 1.35, c[2]], 0.1, 0.09, '#b06a48')
    return
  }
  const cone = (a0, c0, h0, a1, c1, h1, col_, o) => { for (const s of [1, -1]) { g.quad(X(-a0 * s, h0, c0 * s), X(a0 * s, h0, c0 * s), X(a1 * s, h1, c1 * s), X(-a1 * s, h1, c1 * s), col_, { ...o, both: true }); g.quad(X(a0 * s, h0, c0 * s), X(a0 * s, h0, -c0 * s), X(a1 * s, h1, -c1 * s), X(a1 * s, h1, c1 * s), col_, { ...o, both: true }) } }
  if (b.roof === 'hip') return cone(L + e, D + e, -0.25, Math.max(0.05, L - D), 0.05, r, col, tile)
  if (b.roof === 'mansard') {
    cone(L + 0.12, D + 0.12, 0, L - 0.75, D - 0.75, r, col, tile); g.quad(X(-L + 0.75, r, D - 0.75), X(L - 0.75, r, D - 0.75), X(L - 0.75, r, -D + 0.75), X(-L + 0.75, r, -D + 0.75), '#7d8790', { layer: T.metal, scale: 3, both: true })
    for (const s of [1, -1]) for (let a = -L + 2; a <= L - 1.9; a += 3.2) { const p = X(a, 0.3, (D - 0.42) * s); g.box(p[0], p[1], p[2], long ? 1.15 : 0.9, 1.5, long ? 0.9 : 1.15, trim, { layer: T.render }); const q = X(a, 0.5, (D + 0.05) * s), f = X(a + 0.42 * s, 0.5, (D + 0.05) * s), h = X(a + 0.42 * s, 1.65, (D + 0.05) * s), j = X(a - 0.42 * s, 1.65, (D + 0.05) * s), i = X(a - 0.42 * s, 0.5, (D + 0.05) * s); g.quad(i, f, h, j, '#5b6d7c', { gloss: 190 }); void q }
    for (const a of [-L * 0.6, L * 0.6]) { const p = X(a, r, 0); g.box(p[0], p[1], p[2], 0.7, 1.1, 1.5, '#c9a183', { layer: T.brickwall }) }
    return
  }
  if (b.roof === 'dome') { const m = Math.min(L, D) * 0.72; g.add(drum, b.color, [b.x, y + 0.4, b.z], [m, 0.8, m], [0, 0, 0], { layer: bare, repeat: [8, 0.5] }); g.add(dome, '#e9e0c8', [b.x, y + 0.8, b.z], [m, m * 0.95, m], [0, 0, 0], { layer: T.render, repeat: [6, 3], gloss: 40 }); g.limb([b.x, y + 0.8 + m * 0.93, b.z], [b.x, y + 1.9 + m * 0.93, b.z], 0.07, 0.02, '#d8b23e', { gloss: 200 }); return }
  // The tiered roofs of the Kathmandu valley, wide eaves on slanting wooden struts.
  for (let k = 0, h0 = -0.35, l = L, m = D; k < 2; k++) { cone(l + 1.15, m + 1.15, h0, l * 0.62, m * 0.62, h0 + 1.5, col, tile); if (!k) { const p = X(0, 0, 0); g.box(p[0], y + 0.9, p[2], (long ? l : m) * 1.2, 1.4, (long ? m : l) * 1.2, '#7a4a30', { layer: T.carved, mode: 1, uv: [0, 0, 2, 1] }) } for (const s of [1, -1]) for (let a = -l; a <= l + 0.1; a += l / 2) { const f = X(a, h0 - 0.75, m * s), q = X(a, h0 + 0.06, (m + 0.95) * s); g.limb(f, q, 0.06, 0.06, '#5a3522', { layer: T.wood }, 4) } l *= 0.6; m *= 0.6; h0 = 1.95 }
  cone(L * 0.25, D * 0.25, 3.3, 0.04, 0.04, 4.1, col, tile); g.limb(X(0, 4, 0), X(0, 5, 0), 0.12, 0.02, '#d8a93e', { gloss: 210 })
}

export function cityMesh(c) {
  const P = c.d.map((v) => v * R), plan = E.plan(c), group = new THREE.Group(), S = E.STREET, W = E.ROAD, place = cityPlace(c, P)
  const g = new Geo(place, true), ground = new Geo(place, true), lamp = new Sign(place), sign = new Sign(place)
  for (const b of plan.boxes) house(g, sign, b)
  if (c.kind === 'city') {
    const n = Math.ceil(c.r / S), tar = { layer: T.asphalt, scale: 6 }, inside = (x, z) => Math.hypot(x, z) < c.r - 6
    const flat = (x0, z0, x1, z1, y, col, o) => ground.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], col, { ...o, normal: [0, 1, 0] })
    const strip = (along, at) => { // a street, cut into short pieces so that it follows the curve of the Earth
      const half = Math.sqrt(Math.max(0, c.r ** 2 - at ** 2)), f = (a, b, w0, w1, col, h, o) => (along ? flat(w0, a, w1, b, h, col, o) : flat(a, w0, b, w1, h, col, o))
      for (let t = -half; t < half; t += 16) {
        const e = Math.min(half, t + 16), y = along ? 0.05 : 0.062, near = Math.abs((t + 8) / S - Math.round((t + 8) / S)) * S
        f(t, e, at - W, at + W, '#6d6c72', y, tar)
        if (near > 8.5) f(t + 3, Math.min(e, t + 10), at - 0.09, at + 0.09, '#e9e4d4', y + 0.015, { layer: T.asphalt })
      }
      for (let k = -n; k < n; k++) { const a = k * S + W, b = (k + 1) * S - W; if (Math.abs(a) < half && Math.abs(b) < half) for (const s of [1, -1]) { const m = (a + b) / 2, z = at + s * (W + 0.09); along ? ground.box(z, 0, m, 0.18, 0.13, b - a, '#b9b5ac', { layer: T.cement }) : ground.box(m, 0, z, b - a, 0.13, 0.18, '#b9b5ac', { layer: T.cement }) } } // kerbs
    }
    for (let i = -n + 1; i < n; i++) { strip(true, i * S); strip(false, i * S) }
    for (let i = -n + 1; i < n; i++) for (let j = -n + 1; j < n; j++) if (inside(Math.abs(i * S) + 8, Math.abs(j * S) + 8)) for (const s of [1, -1]) for (let k = -3; k <= 3; k++) { flat(i * S + k * 1.15 - 0.28, j * S + s * 6.4 - 1, i * S + k * 1.15 + 0.28, j * S + s * 6.4 + 1, 0.075, '#dedacd', { layer: T.asphalt }); flat(i * S + s * 6.4 - 1, j * S + k * 1.15 - 0.28, i * S + s * 6.4 + 1, j * S + k * 1.15 + 0.28, 0.075, '#dedacd', { layer: T.asphalt }) } // crossings
    for (let i = 0; i < 90; i++) { const a = (i / 90) * 6.2832, b = ((i + 1) / 90) * 6.2832, p = (t, r) => [Math.cos(t) * r, 0.04, Math.sin(t) * r]; ground.quad(p(b, c.r - W), p(b, c.r + W), p(a, c.r + W), p(a, c.r - W), '#6d6c72', { ...tar, normal: [0, 1, 0] }) }
    for (const [i, l] of plan.lamps.entries()) {
      if (!inside(l.x, l.z)) continue
      g.limb([l.x, 0, l.z], [l.x, 0.8, l.z], 0.13, 0.09, '#33373b', { gloss: 60 }, 6); g.limb([l.x, 0.8, l.z], [l.x, 5.4, l.z], 0.06, 0.045, '#33373b', { gloss: 60 }, 6); g.limb([l.x, 5.4, l.z], [l.x - 1.1, 5.75, l.z], 0.045, 0.035, '#33373b', { gloss: 60 }, 5); g.box(l.x - 1.35, 5.68, l.z, 0.75, 0.1, 0.24, '#33373b', { gloss: 60 })
      lamp.quad([l.x - 1.68, 5.67, l.z - 0.1], [l.x - 1.02, 5.67, l.z - 0.1], [l.x - 1.02, 5.67, l.z + 0.1], [l.x - 1.68, 5.67, l.z + 0.1], 'shop')
      if (i % 3 === 0) { g.box(l.x + 1.6, 0, l.z + 0.4, 0.5, 0.85, 0.5, '#3f5a48', { layer: T.metal, gloss: 30 }); g.add(drum, '#b8392c', [l.x + 3, 0.32, l.z], [0.13, 0.62, 0.13], [0, 0, 0], { gloss: 80 }); g.add(ball, '#b8392c', [l.x + 3, 0.66, l.z], [0.15, 0.11, 0.15], [0, 0, 0], { gloss: 80 }) } // a bin and a hydrant
      if (i % 3 === 1 && Math.hypot(l.x, l.z) < c.r * 0.7) { const x = l.x - 0.4, z = l.z - 0.9; g.limb([x, 0, z], [x, 3.6, z], 0.06, 0.05, '#4a4d50', {}, 5); g.box(x, 2.7, z, 0.28, 0.85, 0.26, '#26282a', {}); ['#c9352b', '#d99a2b', '#3fae5a'].forEach((q, k) => g.add(bump, q, [x, 3.38 - k * 0.27, z - 0.13], [0.085, 0.085, 0.04], [0, 0, 0], { gloss: 120 })) }
    }
    for (const p of plan.parks) {
      for (const s of [1, -1]) { flat(p.x - 19, p.z + s * 1.2 - 0.9, p.x + 19, p.z + s * 1.2 + 0.9, 0.03, '#c9b48c', { layer: T.sand }); flat(p.x + s * 1.2 - 0.9, p.z - 19, p.x + s * 1.2 + 0.9, p.z + 19, 0.035, '#c9b48c', { layer: T.sand }) }
      g.add(drum, '#bdb6a8', [p.x, 0.25, p.z], [2.6, 0.5, 2.6], [0, 0, 0], { layer: T.cement, repeat: [8, 0.3] }); g.add(drum, '#bdb6a8', [p.x, 0.25, p.z], [-2.3, 0.5, 2.3], [0, 0, 0], { layer: T.cement, repeat: [8, 0.3] }); g.add(new THREE.CircleGeometry(1, 20), '#6fa3ad', [p.x, 0.4, p.z], [2.35], [-1.5708, 0, 0], { gloss: 215 }); g.limb([p.x, 0, p.z], [p.x, 1.4, p.z], 0.3, 0.14, '#bdb6a8', { layer: T.cement }); g.add(dome, '#bdb6a8', [p.x, 1.55, p.z], [0.75, -0.22, 0.75], [0, 0, 0], { layer: T.cement })
      for (const [x, z] of [[8, 3.2], [-8, 3.2], [8, -3.2], [-8, -3.2]]) { for (const k of [0, 0.16, 0.32]) g.box(p.x + x, 0.42, p.z + z + k * Math.sign(z), 1.7, 0.05, 0.13, '#8a5f3c', { layer: T.wood, under: true }); for (const k of [0.62, 0.8]) g.box(p.x + x, k, p.z + z + 0.45 * Math.sign(z), 1.7, 0.13, 0.05, '#8a5f3c', { layer: T.wood }); for (const k of [-0.7, 0.7]) g.box(p.x + x + k, 0, p.z + z + 0.2 * Math.sign(z), 0.07, 0.44, 0.45, '#2f3336', { gloss: 50 }) }
    }
  } else village(c, plan, g, ground, sign, lamp)
  const add = (m, cast) => { m.castShadow = cast; m.receiveShadow = true; group.add(m) }
  if (g.size) add(g.mesh(solid), true)
  add(ground.mesh(solid), false)
  const l = lamp.mesh(); l.material = glow; glow.side = THREE.DoubleSide; group.add(l); if (sign.p.length) group.add(sign.mesh())
  group.userData.P = P
  return group
}

const MAKE = { Ulgii: 'yurt', Sápmi: 'tipi', Navajo: 'hogan', Yakutia: 'cabin', Inuvik: 'cabin', Ghandruk: 'stone', Namche: 'stone', Cusco: 'stone', Timbuktu: 'mud', Dogon: 'mud', Siwa: 'mud', Borneo: 'reed', Papua: 'reed', Yanomami: 'reed', Xingu: 'reed' }
function village(c, plan, g, ground, sign, lamp) {
  const make = MAKE[c.name] ?? 'round'
  for (const [i, h] of plan.huts.entries()) {
    const r = h.r, dx = Math.cos(h.dir), dz = Math.sin(h.dir), at = (f, s, y) => [h.x + dx * f - dz * s, y, h.z + dz * f + dx * s], k = E.hash(c.id, i, 3, 8)
    const [wall, layer, col, roof, rl, high] = { yurt: [1.9, T.fabric, '#efe8da', '#e2d8c4', T.fabric, 1.3], tipi: [0.1, T.hide, '#b99a72', '#b99a72', T.hide, 5], hogan: [2, T.wood, '#9a6a48', '#a8754c', T.render, 1.4], cabin: [2.2, T.wood, '#8a6040', '#6d665c', T.wood, 1.9], stone: [2.4, T.rock, '#a8a095', '#5d6570', T.slate, 1.7], mud: [2.7, T.render, '#c79a64', '#b98a55', T.render, 0.25], reed: [2.1, T.wood, '#a98a58', '#a08a52', T.thatch, 3], round: [2.1, T.render, '#c08d5c', '#c2a460', T.thatch, 2.5] }[make]
    const n = make === 'hogan' ? 8 : make === 'stone' || make === 'cabin' || make === 'mud' ? 4 : 18, turn = n === 4 ? Math.PI / 4 : 0, R0 = n === 4 ? r * 1.25 : r, gap = 0.8 / R0, tint = shadeOf(col, 0.85 + k * 0.3)
    for (let j = 0; j < n * (n === 4 ? 6 : 1); j++) { // walls, leaving a doorway
      const m = n === 4 ? 24 : n, a = h.dir + (j / m) * 6.2832 + 3.14159 / m, b = h.dir + ((j + 1) / m) * 6.2832 + 3.14159 / m, square = (t) => (n === 4 ? R0 * 0.8 / Math.max(Math.abs(Math.cos(t - h.dir)), Math.abs(Math.sin(t - h.dir))) : R0), off = Math.abs(Math.atan2(Math.sin((a + b) / 2 - h.dir), Math.cos((a + b) / 2 - h.dir))) < gap, y0 = off ? 1.75 : 0
      if (wall < y0) continue
      const p = (t, y, s = 1) => [h.x + Math.cos(t) * square(t) * s, y, h.z + Math.sin(t) * square(t) * s]; g.quad(p(b, y0), p(a, y0), p(a, wall), p(b, wall), tint, { layer, both: true, scale: 1.6 })
      const e = make === 'mud' ? 1 : 1.18, top = make === 'tipi' ? 0.08 : 0.02; g.quad(p(b, wall - (e - 1) * 0.9, e), p(a, wall - (e - 1) * 0.9, e), p(a, wall + high, top), p(b, wall + high, top), shadeOf(roof, 0.9 + k * 0.2), { layer: rl, both: true, scale: 1.8 })
    }
    if (make === 'mud') for (let j = 0; j < 8; j++) { const a = h.dir + j * 0.785 + 0.39, q = [Math.cos(a), Math.sin(a)]; g.limb([h.x + q[0] * r * 0.9, 2.2, h.z + q[1] * r * 0.9], [h.x + q[0] * r * 1.3, 2.25, h.z + q[1] * r * 1.3], 0.05, 0.05, '#6b4a30', { layer: T.wood }, 4); g.add(ball, tint, [h.x + q[0] * r, 2.8, h.z + q[1] * r], [0.2, 0.42, 0.2], [0, 0, 0], { layer }) }
    if (make === 'tipi') for (let j = 0; j < 6; j++) { const a = j * 1.05; g.limb([h.x + Math.cos(a) * 0.1, wall + high - 0.3, h.z + Math.sin(a) * 0.1], [h.x + Math.cos(a) * 0.5, wall + high + 1, h.z + Math.sin(a) * 0.5], 0.04, 0.03, '#7a5a3a', {}, 4) }
    if (make === 'yurt') { g.add(drum, '#b5452f', [h.x, 1.75, h.z], [R0 * 1.01, 0.22, R0 * 1.01], [0, 0, 0], { layer: T.fabric, repeat: [12, 0.2] }) }
    if (make === 'cabin' || make === 'stone') { const p = at(-r * 0.5, r * 0.4, 2); g.box(p[0], 2, p[2], 0.6, 2.4, 0.6, '#837a70', { layer: T.rock }) }
    const bed = at(-r * 0.5, 0, 0); g.box(bed[0], 0, bed[2], 1.3, 0.35, 1.3, '#8a5a3c', { layer: T.wood }); g.box(bed[0], 0.35, bed[2], 1.2, 0.12, 1.2, ['#c9553f', '#4f7fa8', '#c79a3e', '#6f8a52'][i % 4], { layer: T.fabric }); g.add(new THREE.CircleGeometry(r * 0.98, 16), '#a98a62', [h.x, 0.03, h.z], [1], [-1.5708, 0, 0], { layer: T.litter, repeat: [2, 2] })
    if (h.kind !== 'home') sign.quad(at(r + 0.55, -0.9, 2.05), at(r + 0.55, 0.9, 2.05), at(r + 0.55, 0.9, 2.45), at(r + 0.55, -0.9, 2.45), h.kind)
    const wood = at(r * 0.3, r + 0.7, 0); for (let j = 0; j < 6; j++) g.limb([wood[0] - 0.5, 0.12 + Math.floor(j / 3) * 0.2, wood[2] + (j % 3) * 0.21], [wood[0] + 0.5, 0.12 + Math.floor(j / 3) * 0.2, wood[2] + (j % 3) * 0.21], 0.1, 0.1, '#8a6a4a', { layer: T.bark }, 6)
  }
  for (const along of [true, false]) for (let t = -c.r; t < c.r; t += 12) along ? ground.quad([-2, 0.05, t + 12], [2, 0.05, t + 12], [2, 0.05, t], [-2, 0.05, t], '#b3946a', { layer: T.sand, normal: [0, 1, 0] }) : ground.quad([t, 0.06, 2], [t + 12, 0.06, 2], [t + 12, 0.06, -2], [t, 0.06, -2], '#b3946a', { layer: T.sand, normal: [0, 1, 0] })
  for (let i = 0; i < 11; i++) g.add(bump, '#9a938a', [Math.cos(i * 0.571) * 1.5, 0.12, Math.sin(i * 0.571) * 1.5], [0.36, 0.28, 0.32], [i, i * 2, 0], { layer: T.rock, cast: 0.6 })
  for (let i = 0; i < 5; i++) g.limb([Math.cos(i * 1.26) * 0.8, 0.05, Math.sin(i * 1.26) * 0.8], [0, 0.75, 0], 0.09, 0.06, '#4a3222', { layer: T.bark }, 5)
  for (let i = 0; i < 7; i++) { const a = i * 0.9, h = 0.7 + (i % 3) * 0.25; lamp.quad([Math.cos(a) * 0.32, 0.1, Math.sin(a) * 0.32], [-Math.cos(a) * 0.32, 0.1, -Math.sin(a) * 0.32], [0, h, 0], [0, h, 0], 'shop') }
  for (let i = 0; i < 46; i++) { const a = (i / 46) * 6.2832, b = ((i + 1) / 46) * 6.2832, p = (t, y) => [Math.cos(t) * (c.r - 2), y, Math.sin(t) * (c.r - 2)]; if (Math.min(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))) < 0.09) continue; g.limb(p(a, 0), p(a, 1.25), 0.08, 0.07, '#8a6a48', { layer: T.bark }, 5); if (Math.min(Math.abs(Math.cos(b)), Math.abs(Math.sin(b))) > 0.09) for (const y of [0.5, 0.95]) g.limb(p(a, y), p(b, y), 0.045, 0.045, '#97764f', { layer: T.bark }, 4) }
}

// ---------- inside ----------
// Floors, stairs, plastered walls and furniture, for the storey you are on and the ones you can see from it.
export function roomsOf(c, b, storey) {
  const P = c.d.map((v) => v * R), g = new Geo(cityPlace(c, P), true), q = inHouse(b), S = b.stair, top = b.open ? b.high : b.high - 1
  const box = (u, v, y, du, h, dv, col, o) => { const p = q(u, y, v); g.box(p[0], y, p[2], S.ux ? du : dv, h, S.ux ? dv : du, col, o) }, paints = { shop: '#e9e2cf', cafe: '#e3c39c', clinic: '#e6f0f2', wear: '#ece0ea' }
  for (let k = Math.max(0, storey - 1); k <= Math.min(b.high - 1, storey + 1); k++) {
    const t = b.tiers.find((x) => x.h > k * H + 0.3), U = alongU(b, t) - 0.24, V = alongV(b, t) - 0.24, y = k * H, tone = k ? ['#e6dcc6', '#d9e0dc', '#e3d2c0', '#d6d9e2'][(b.seed + k) % 4] : paints[b.kind] ?? '#e6dcc6', ceil = y + E.ROOM
    floorOf(g, b, U, V, y + 0.03, k || b.kind === 'home' || b.kind === 'cafe' ? '#a8784e' : '#c9c2b4', { layer: k || b.kind === 'home' || b.kind === 'cafe' ? T.floor : T.paving, scale: 3 }, k > 0 && k <= b.flights)
    floorOf(g, b, U, V, ceil, '#efeadf', { layer: T.render, scale: 3 }, k < b.flights, true)
    for (const [a, e] of [[ceil, y + H]]) if (k < b.flights) { const s = S.at, r = E.RUN, l = E.LANE; for (const [f, h] of [[[-r, s - l], [r, s - l]], [[r, s + l], [-r, s + l]], [[r, s - l], [r, s + l]], [[-r, s + l], [-r, s - l]]]) g.quad(q(f[0], a, f[1]), q(h[0], a, h[1]), q(h[0], e, h[1]), q(f[0], e, f[1]), '#cfc6b4', { layer: T.render, both: true }) }
    const wall = (f, h, door) => { // seen from inside
      const long = Math.hypot(h[0] - f[0], h[1] - f[1]), bays = Math.max(1, Math.round(long / 3.2)), at = (m, yy) => q(f[0] + ((h[0] - f[0]) * m) / long, yy, f[1] + ((h[1] - f[1]) * m) / long), part = (m0, m1, y0, y1, win) => g.quad(at(m0, y0), at(m1, y0), at(m1, y1), at(m0, y1), tone, win ? { layer: T.indoors, mode: 1, seed: 7, uv: [(m0 / long) * bays, 0, (m1 / long) * bays, 0.93], both: true } : { layer: T.render, both: true })
      if (!door) return part(0, long, y, ceil, true)
      part(0, long / 2 - 0.85, y, ceil, true); part(long / 2 + 0.85, long, y, ceil, true); part(long / 2 - 0.85, long / 2 + 0.85, y + 2.35, ceil)
    }
    wall([-U, -V], [-U, V], !k); wall([U, V], [U, -V]); wall([-U, V], [U, V]); wall([U, -V], [-U, -V])
    if (k < b.flights) { // stairs climb in two lanes, back and forth
      const lane = k % 2 ? 1 : -1, v = S.at + (lane * E.LANE) / 2, dir = k % 2 ? -1 : 1, n = 16
      for (let i = 0; i < n; i++) { const h = ((i + 1) / n) * H; box(dir * (-E.RUN + ((i + 0.5) / n) * 2 * E.RUN), v, y + h - 0.24, (2 * E.RUN) / n + 0.02, 0.24, E.LANE - 0.06, '#b08a5e', { layer: T.wood, under: true }) }
      for (const s of [S.at + lane * 0.02]) for (let i = 0; i <= n; i += 4) { const u = dir * (-E.RUN + (i / n) * 2 * E.RUN), h = y + (i / n) * H; g.limb(q(u, h, s), q(u, h + 0.95, s), 0.03, 0.03, '#4a3526', {}, 5); if (i < n) g.limb(q(u, h + 0.95, s), q(dir * (-E.RUN + ((i + 4) / n) * 2 * E.RUN), y + ((i + 4) / n) * H + 0.95, s), 0.035, 0.035, '#6b4a32', { layer: T.wood }, 5) }
    }
    const a = -V, e = S.at - E.LANE - 0.25, w = e - a, m = (a + e) / 2 // the part of the room beside the stairs
    if (!k && b.kind !== 'home') fitOut(b.kind, box, U, a, w, m)
    else if (w > 1.7) { // somebody's flat
      const r = (i) => E.hash(b.seed, k, i, 12), cloth = ['#5f7fa0', '#a85c4a', '#6f8a62', '#8a6a9a', '#c2934a'][Math.floor(r(1) * 5)], f = r(2) < 0.5 ? 1 : -1
      box(f * (U - 1.05), a + 0.95, y + 0.03, 2.05, 0.34, 1.55, '#7a5236', { layer: T.wood }); box(f * (U - 1.05), a + 0.95, y + 0.37, 1.98, 0.2, 1.48, '#efeae0', { layer: T.fabric }); box(f * (U - 1.35), a + 0.95, y + 0.56, 1.35, 0.07, 1.52, cloth, { layer: T.fabric }); box(f * (U - 0.4), a + 0.95, y + 0.57, 0.42, 0.13, 1.1, '#f4f1ea', { layer: T.fabric })
      box(-f * (U - 1), a + 0.45, y + 0.03, 1.8, 0.42, 0.8, cloth, { layer: T.fabric }); box(-f * (U - 1), a + 0.14, y + 0.45, 1.8, 0.45, 0.24, shadeOf(cloth, 0.85), { layer: T.fabric }); box(-f * (U - 1), a + 1.35, y + 0.03, 0.9, 0.36, 0.5, '#8a5f3c', { layer: T.wood })
      box(-f * (U - 0.2), m, y + 0.03, 0.34, 1.95, 1.3, '#8a6a4a', { layer: T.wood }); for (let i = 0; i < 8; i++) box(-f * (U - 0.4), m - 0.55 + i * 0.15, y + 0.9 + (i % 2) * 0.5, 0.05, 0.3, 0.1, ['#a83f35', '#3f6a8a', '#c9a04a', '#4f7a55'][i % 4])
      box(0, m, y + 0.035, 2.3, 0.012, Math.min(1.8, w * 0.7), shadeOf(cloth, 1.2), { layer: T.fabric }); if (w > 3) { box(0.2, e - 0.6, y + 0.72, 1.2, 0.05, 0.8, '#a8764a', { layer: T.wood }); box(0.2, e - 0.6, y + 0.03, 0.1, 0.7, 0.1, '#6b4630'); for (const s of [-0.85, 0.85]) { box(0.2 + s, e - 0.6, y + 0.03, 0.4, 0.44, 0.4, '#8a5f3c', { layer: T.wood }); box(0.2 + s * 1.2, e - 0.6, y + 0.47, 0.05, 0.45, 0.4, '#8a5f3c', { layer: T.wood }) } }
    }
  }
  void top; const mesh = g.mesh(solid, false); mesh.receiveShadow = true; mesh.userData.P = P
  return mesh
}
function fitOut(kind, box, U, a, w, m) {
  const C = ['#5329c5', '#c9553f', '#17805f', '#e0b04a', '#2f7fd1', '#b8476f', '#f4f1ea', '#2b2b30', '#7a2030', '#51617c'], wood = { layer: T.wood }, y = 0.03
  if (kind === 'wear') {
    for (const u of [-U * 0.35, U * 0.3]) { for (const o of [-1.1, 1.1]) box(u + o, a + 0.75, y, 0.05, 1.55, 0.05, '#8d9098', { gloss: 120 }); box(u, a + 0.75, 1.55, 2.3, 0.04, 0.04, '#8d9098', { gloss: 120 }); for (let i = 0; i < 12; i++) box(u - 1 + i * 0.18, a + 0.75, 0.7 + (i % 3) * 0.05, 0.09, 0.82 - (i % 3) * 0.05, 0.46, C[(i * 3 + (u > 0 ? 7 : 0)) % 10], { layer: T.fabric }) }
    box(U - 1.3, m + w * 0.2, y, 0.6, 1, Math.min(2, w * 0.6), '#7a5236', wood); box(U - 1.3, m + w * 0.2, 1.03, 0.72, 0.05, Math.min(2.2, w * 0.65), '#d8c7a6', wood)
    for (let h = 0.45; h < 2.2; h += 0.55) { box(U - 0.2, m, h, 0.36, 0.04, w * 0.8, '#a8764a', wood); for (let v = -w * 0.36; v < w * 0.36; v += 0.45) box(U - 0.22, m + v, h + 0.04, 0.26, 0.11, 0.13, C[Math.abs(Math.round(v * 7 + h * 5)) % 10], { gloss: 50 }) }
    box(-U + 0.9, a + 0.1, 0.25, 1, 2, 0.05, '#6b4a32', wood); box(-U + 0.9, a + 0.14, 0.32, 0.86, 1.86, 0.03, '#c9dbe6', { gloss: 250 })
    return
  }
  const pale = kind === 'clinic'
  box(U - 1.9, m, y, 0.6, 1, Math.min(5, w * 0.72), pale ? '#f7fafa' : '#8a5f3c', pale ? {} : wood); box(U - 1.9, m, 1.03, 0.75, 0.06, Math.min(5.2, w * 0.76), '#d8c7a6', { ...wood, gloss: 40 })
  for (let h = 0.5; h < 2.3; h += 0.6) { box(U - 0.25, m, h, 0.4, 0.05, w * 0.82, '#6b4a32', wood); for (let v = -w * 0.37, i = 0; v < w * 0.37; v += 0.42, i++) box(U - 0.25, m + v, h + 0.05, 0.22, 0.2 + ((i * i + h * 7) % 3) * 0.07, 0.3, pale ? ['#fff', '#c23b46', '#7fb5c4'][i % 3] : C[(i + Math.round(h * 5)) % 5 + 1], { gloss: 40 }) }
  if (kind === 'cafe') for (const u of [-U * 0.6, -U * 0.05]) { box(u, a + 0.9, 0.7, 0.85, 0.05, 0.85, '#5b3d2a', { ...wood, gloss: 60 }); box(u, a + 0.9, y, 0.1, 0.7, 0.1, '#2b2624'); for (const o of [-0.75, 0.75]) { box(u + o, a + 0.9, y, 0.38, 0.45, 0.38, '#b5532a', wood); box(u + o * 1.22, a + 0.9, 0.48, 0.05, 0.45, 0.38, '#b5532a', wood) } }
  if (kind === 'clinic') { box(-U * 0.4, a + 0.7, y, 2, 0.6, 0.95, '#cfd8da', { gloss: 60 }); box(-U * 0.4, a + 0.7, 0.63, 2, 0.14, 0.9, '#fff', { layer: T.fabric }) }
  if (kind === 'shop') for (const u of [-U * 0.55, -U * 0.05]) if (w > 2.4) for (const h of [0.35, 0.85, 1.35]) { box(u, a + 0.5, h, 1.7, 0.04, 0.5, '#d9dce0', { layer: T.metal }); for (let i = 0; i < 7; i++) box(u - 0.7 + i * 0.23, a + 0.5, h + 0.04, 0.17, 0.26, 0.3, C[(i * 3 + Math.round(h * 9)) % 10], { gloss: 30 }) }
}

// ---------- roads, bridges and rivers ----------
export function roadMesh(road, from, count, world) {
  const pts = road.points.slice(from, from + count + 1), P = pts[0].d.map((v) => v * R), g = new Geo()
  const edge = pts.map((p, i) => { // left, right and middle of the road at every point, square to the way it runs
    const k = from + i, a = road.points[Math.max(0, k - 1)].d, z = road.points[Math.min(road.points.length - 1, k + 1)].d, side = E.unit(E.cross([z[0] - a[0], z[1] - a[1], z[2] - a[2]], p.d))
    return (o, y) => [0, 1, 2].map((q) => p.d[q] * (R + p.h + y) + side[q] * o - P[q])
  }), mix = (p, q, t) => p.map((v, i) => v + (q[i] - v) * t)
  for (let i = 0; i < edge.length - 1; i++) {
    const A = edge[i], B = edge[i + 1], up = pts[i].d, at = (o, y, t) => mix(A(o, y), B(o, y), t), lay = (o0, o1, y, t0, t1, col, l) => g.quad(at(o0, y, t0), at(o1, y, t0), at(o1, y, t1), at(o0, y, t1), col, { layer: l, scale: 4, normal: up })
    for (let k = 0; k < 4; k++) lay(-4.2, 4.2, 0.1, k / 4, (k + 1) / 4, '#716f74', T.asphalt)
    for (const o of [3.75, -3.85]) lay(o, o + 0.12, 0.125, 0, 1, '#dedacd', T.asphalt)
    for (let k = 0; k < 7; k++) lay(-0.07, 0.07, 0.125, k / 7, (k + 0.42) / 7, '#d9a63a', T.asphalt)
    for (const s of [1, -1]) if (i % 2 === 0) { const a = at(s * 5, 0, 0.5), b = at(s * 5, 0.95, 0.5); g.limb(a, b, 0.05, 0.05, '#e6e2d8', {}, 4) } // marker posts
    for (let k = 0; k < 6; k++) { // where the ground falls away under the road there is a bridge
      const t = (k + 0.5) / 6, d = E.unit([0, 1, 2].map((q) => pts[i].d[q] * (1 - t) + pts[i + 1].d[q] * t)); if (E.deck(d, world) < -1e3) continue
      const t0 = k / 6, t1 = (k + 1) / 6, col = '#a8a196', o = { layer: T.cement }
      for (const s of [1, -1]) { const c = [at(s * 4.6, 0.12, t0), at(s * 4.6, 0.12, t1), at(s * 4.6, -0.9, t0), at(s * 4.6, -0.9, t1), at(s * 4.6, 1.05, t0), at(s * 4.6, 1.05, t1)], flip = (a, b, e, f) => (s > 0 ? g.quad(a, b, e, f, col, { ...o, both: true }) : g.quad(b, a, f, e, col, { ...o, both: true })); flip(c[2], c[3], c[1], c[0]); g.limb(c[4], c[5], 0.07, 0.07, '#8f979c', { gloss: 60 }, 5); g.limb(at(s * 4.6, 0.6, t0), at(s * 4.6, 0.6, t1), 0.045, 0.045, '#8f979c', { gloss: 60 }, 4); g.limb(at(s * 4.6, 0.1, t0), c[4], 0.06, 0.06, '#8f979c', {}, 4); lay(s > 0 ? 4.2 : -4.6, s > 0 ? 4.6 : -4.2, 0.12, t0, t1, col, T.cement) }
      g.quad(at(4.6, -0.9, t0), at(-4.6, -0.9, t0), at(-4.6, -0.9, t1), at(4.6, -0.9, t1), col, { ...o, normal: up.map((v) => -v) })
      if (k % 2 === 0) for (const s of [2.8, -2.8]) g.limb(at(s, -0.8, t), at(s, -9, t), 0.6, 0.75, col, o, 10)
    }
  }
  const m = new THREE.Mesh(g.build(), solid); m.receiveShadow = true; m.userData.P = P
  return m
}
export function riverMesh(river, from, count, material, world) {
  const pts = river.points.slice(from, from + count + 1), P = pts[0].d.map((v) => v * R), pos = [], nor = [], col = [], idx = [], across = [-1, -0.8, -0.4, 0, 0.4, 0.8, 1], n = across.length
  pts.forEach((p, i) => {
    const k = from + i, a = river.points[Math.max(0, k - 1)].d, z = river.points[Math.min(river.points.length - 1, k + 1)].d, side = E.unit(E.cross([z[0] - a[0], z[1] - a[1], z[2] - a[2]], p.d))
    for (const t of across) { const o = t * (p.w + 2.5), f = Math.min(1, Math.abs(o) / p.w), deep = Math.max(0.02, Math.min(4.5, 0.8 + p.w * 0.17) * (1 - f * f) ** 0.7), r = R + p.h - (p.h < world.physics.sea + 0.06 ? 0.05 : 0); for (let q = 0; q < 3; q++) pos.push(p.d[q] * r + side[q] * o - P[q]); nor.push(p.d[0] * 127, p.d[1] * 127, p.d[2] * 127, 0); const ice = E.temperature(p.d, 0, world.physics) < E.FREEZE; col.push(...(ice ? [232, 243, 249] : [70 - deep * 8, 122 - deep * 9, 112 - deep * 4]), Math.min(255, (deep / 8) * 255)) }
    if (i) for (let j = 0; j < n - 1; j++) { const e = (i - 1) * n + j; idx.push(e, e + 1, e + n, e + 1, e + n + 1, e + n) }
  })
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(nor), 4, true)); g.setAttribute('tint', new THREE.BufferAttribute(new Uint8Array(col), 4, true)); g.setIndex(idx); g.computeBoundingSphere()
  const m = new THREE.Mesh(g, material); m.renderOrder = 1; m.userData.P = P
  return m
}

// ---------- fuel stations ----------
export const PUMPS = [[-3, 0], [3, 0]] // where the pumps stand: along the road, and away from it
export function stationMesh(s) {
  const P = s.d.map((v) => v * R), f = E.heading(s.d, s.b), side = E.cross(f, s.d), place = (x, y, z, n) => { const q = [0, 1, 2].map((i) => f[i] * x + s.d[i] * (s.h + y) + side[i] * z); q.n = [0, 1, 2].map((i) => f[i] * n[0] + s.d[i] * n[1] + side[i] * n[2]); return q }
  const g = new Geo(place), sign = new Sign(place), white = '#eeece6', red = '#cf3a2a', group = new THREE.Group()
  // Which way is z? cross(f, up) points to the right of the road, so the shop stands at positive z, further from it.
  g.quad([-11, 0.06, 10], [11, 0.06, 10], [11, 0.06, -10], [-11, 0.06, -10], '#8f8d89', { layer: T.cement, scale: 5, normal: [0, 1, 0] }); if (!s.c) g.quad([-7, 0.05, -10], [7, 0.05, -10], [10, 0.05, -17], [-10, 0.05, -17], '#716f74', { layer: T.asphalt, scale: 5, normal: [0, 1, 0] })
  for (const x of [-5, 5]) g.box(x, 0, 0, 0.32, 4.5, 0.32, white, { gloss: 60 })
  g.box(0, 4.5, 0, 15, 0.75, 8.4, white, { under: true, gloss: 50 }); for (const z of [4.23, -4.23]) g.box(0, 4.62, z, 15.05, 0.5, 0.06, red, { gloss: 90 }); for (const x of [7.53, -7.53]) g.box(x, 4.62, 0, 0.06, 0.5, 8.45, red, { gloss: 90 })
  for (const [x, z] of PUMPS) { g.box(x, 0, z, 2.6, 0.18, 1.1, '#b9b5ac', { layer: T.cement }); g.box(x, 0.18, z, 0.95, 1.5, 0.55, red, { gloss: 110 }); g.box(x, 1.68, z, 1.02, 0.28, 0.62, white, { gloss: 90 }); for (const k of [0.285, -0.285]) { g.box(x, 1.15, z + k, 0.6, 0.35, 0.02, '#1c2a24', { gloss: 200 }); g.limb([x + 0.4, 1, z + k], [x + 0.62, 0.45, z + k * 1.5], 0.022, 0.022, '#18181a', {}, 5); g.limb([x + 0.62, 0.45, z + k * 1.5], [x + 0.5, 1.2, z + k * 1.35], 0.022, 0.022, '#18181a', {}, 5) } }
  const wall = (a, b, o) => g.quad([a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], 3.2, b[1]], [a[0], 3.2, a[1]], white, o)
  wall([4.5, 5.6], [-4.5, 5.6], { layer: T.shopfront, mode: 1, uv: [0, 0, 3, 1], seed: 4 }); wall([-4.5, 9.4], [4.5, 9.4], { layer: T.render }); wall([-4.5, 5.6], [-4.5, 9.4], { layer: T.render }); wall([4.5, 9.4], [4.5, 5.6], { layer: T.render }); g.box(0, 3.2, 7.5, 9.6, 0.3, 4.6, red, { under: true, gloss: 60 })
  g.box(-9, 0, -7.5, 0.25, 5.6, 0.25, '#55585c', { gloss: 60 }); g.box(-9, 4.2, -7.5, 2.3, 2.1, 0.22, white, { gloss: 60 }); for (const k of [0.13, -0.13]) { const [l, r] = k > 0 ? [-10, -8] : [-8, -10]; sign.quad([l, 5.5, -7.5 + k], [r, 5.5, -7.5 + k], [r, 6.15, -7.5 + k], [l, 6.15, -7.5 + k], 'fuel') } sign.quad([1.6, 3.62, 5.5], [-1.6, 3.62, 5.5], [-1.6, 4.3, 5.5], [1.6, 4.3, 5.5], 'fuel')
  const lamp = new Sign(place); for (const [x, z] of [[-3, 2], [3, 2], [-3, -2], [3, -2]]) lamp.quad([x - 0.7, 4.48, z - 0.3], [x + 0.7, 4.48, z - 0.3], [x + 0.7, 4.48, z + 0.3], [x - 0.7, 4.48, z + 0.3], 'shop')
  const m = g.mesh(solid); group.add(m, sign.mesh()); const l = lamp.mesh(); l.material = glow; group.add(l); group.userData.P = P
  return group
}
// Things at a station that stop you, as circles.
export const stationSolids = (s) => { const f = s.b, at = (x, z) => E.walk(E.walk(s.d, f, x), f + Math.PI / 2, z); return (s.stops ??= [...PUMPS.map(([x, z]) => ({ id: 'pump', d: at(x, z), solid: 0.75, top: s.h + 2 })), ...[-3, 0, 3].map((x) => ({ id: 'kiosk', d: at(x, 7.5), solid: 2.1, top: s.h + 3.2 }))]) }
