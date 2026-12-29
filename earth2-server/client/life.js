// Small life that needs no server: shoals of fish that shy away from you, and birds overhead.
// Where they are depends on place and time, so people side by side see the same shoals.
import * as THREE from 'three'
import * as E from '../shared/earth.js'
import { Geo, T, solid, twoSided } from './gfx.js'
import { upright } from './terrain.js'

const R = E.RADIUS, ball = new THREE.SphereGeometry(1, 9, 6), M = new THREE.Matrix4(), K = new THREE.Matrix4()
function fish(back, belly, long, tall, stripe) {
  const g = new Geo(), o = { layer: T.scales, repeat: [3, 2], gloss: 130 }
  g.add(ball, back, [0, 0, 0], [0.05 * tall, 0.09 * tall, long / 2], [0, 0, 0], { ...o, paint: (p) => (p.y < -0.012 ? belly : stripe && Math.abs(((p.z / long + 5) * 4) % 1) < 0.35 ? stripe : back) })
  for (const [a, b, c, d] of [[[0, 0.01, -long * 0.42], [0, 0.11 * tall, -long * 0.72], [0, 0, -long * 0.6], [0, -0.1 * tall, -long * 0.72]], [[0, 0.07 * tall, long * 0.16], [0, 0.15 * tall, -0.02], [0, 0.12 * tall, -long * 0.18], [0, 0.06 * tall, -long * 0.22]]]) g.quad(a, b, c, d, back, { layer: T.scales, both: true, gloss: 60 })
  for (const s of [1, -1]) g.add(ball, '#101014', [s * 0.036 * tall, 0.018, long * 0.34], [0.012], [0, 0, 0], { gloss: 240 })
  return g.build()
}
const FISH = { clown: ['#f07a24', '#f29a4a', 0.32, 0.9, '#fbf6ee'], tang: ['#2a62c9', '#f0c431', 0.36, 1.2], butter: ['#f3cc3a', '#f8efcf', 0.3, 1.4, '#3a3a34'], parrot: ['#2aa598', '#e27fa0', 0.55, 1.2], mackerel: ['#4f7f93', '#e6ecee', 0.5, 0.8, '#2c4a58'], cod: ['#7d7354', '#d9d2bc', 0.75, 1.2], trout: ['#7f7a4c', '#e2c9a2', 0.5, 0.9, '#a55c48'], piranha: ['#5a6a72', '#c9502f', 0.32, 1.3] }
const home = (d, river) => { const t = Math.abs(d[1]); return river ? (t < 0.3 ? ['piranha', 'parrot'] : ['trout', 'trout']) : t < 0.45 ? ['clown', 'tang', 'butter', 'parrot'] : t < 0.8 ? ['mackerel', 'mackerel', 'cod'] : ['cod', 'mackerel'] }

export class Life {
  constructor(scene) {
    this.scene = scene; this.shoals = new Map(); this.shapes = {}
    for (const [k, f] of Object.entries(FISH)) { const m = new THREE.InstancedMesh(fish(...f), solid, 90); m.count = 0; m.visible = false; m.frustumCulled = false; scene.add(m); this.shapes[k] = m }
    const wing = new Geo(), body = new Geo(); wing.quad([0, 0, 0.09], [0.42, 0.02, 0.05], [0.42, 0.02, -0.07], [0, 0, -0.1], '#fff', { both: true, layer: T.fur }); wing.quad([0.42, 0.02, 0.05], [0.85, -0.03, -0.08], [0.8, -0.03, -0.12], [0.42, 0.02, -0.07], '#9a9a9a', { both: true, layer: T.fur }); body.add(ball, '#fff', [0, 0, 0], [0.075, 0.07, 0.24], [0, 0, 0], { layer: T.fur }); body.quad([-0.03, 0, -0.18], [0.03, 0, -0.18], [0.09, 0, -0.38], [-0.09, 0, -0.38], '#ddd', { both: true }); body.add(new THREE.ConeGeometry(0.02, 0.09, 5), '#e8a52c', [0, 0, 0.27], [1], [1.57, 0, 0])
    const make = (g, n) => { const m = new THREE.InstancedMesh(g.build(), twoSided, n); m.count = 0; m.frustumCulled = false; scene.add(m); return m }
    this.wings = make(wing, 80); this.bodies = make(body, 40); this.nearest = null; this.flocks = []; this.at = null
  }
  look(d, world) { // which shoals and flocks are around; asked a few times a second
    if (this.at && E.metres(this.at, d) < 8) return
    this.at = d.slice(); const [f, ci, cj] = E.cubeCell(d), keep = new Map(), sea = world.physics.sea
    for (let i = ci - 2; i <= ci + 2; i++) for (let j = cj - 2; j <= cj + 2; j++) {
      const key = `${f}.${i}.${j}`; let s = this.shoals.get(key)
      if (s === undefined) { s = null; const q = E.cubeDir(f, ((i + 0.5) / E.CELLS) * 2 - 1, ((j + 0.5) / E.CELLS) * 2 - 1), top = E.water(q, world), bed = E.height(q, world); if (top - bed > 1.1 && E.temperature(q, 0, world.physics) > E.FREEZE && E.hash(i, j, f, 71) < 0.62) { const kinds = home(q, top > sea + 0.02), a = E.hash(i, j, f, 72); s = { q, top, bed, k: kinds[Math.floor(a * kinds.length)], n: 7 + Math.floor(E.hash(i, j, f, 73) * 13), a, r: Math.min(8, 2.5 + (top - bed) * 1.2), shy: 0 } } }
      keep.set(key, s)
    }
    this.shoals = keep
    const [g, a, b] = E.cubeCell(d, 280); this.flocks = []; for (let i = a - 1; i <= a + 1; i++) for (let j = b - 1; j <= b + 1; j++) { const h = E.hash(i, j, g, 81); if (h < 0.45) { const q = E.cubeDir(g, ((i + 0.3 + h) / 280) * 2 - 1, ((j + E.hash(i, j, g, 82)) / 280) * 2 - 1); this.flocks.push({ q, h: Math.max(E.height(q, world), sea) + 24 + h * 50, n: 5 + Math.floor(h * 14), r: 35 + h * 60, a: h * 9, dark: E.hash(i, j, g, 83) < 0.4 }) } }
  }
  swim(t, O, d, y, under, rain) {
    const n = Object.fromEntries(Object.keys(this.shapes).map((k) => [k, 0])); this.nearest = null; let best = 2.4
    const put = (mesh, i, q, h, b, s, tilt, roll = 0) => { upright(q, b, 0, s, [0, 0, 0], M); if (tilt) M.multiply(K.makeRotationX(tilt)); if (roll) M.multiply(K.makeRotationZ(roll)); const r = R + h; M.setPosition(q[0] * r - O[0], q[1] * r - O[1], q[2] * r - O[2]); mesh.setMatrixAt(i, M) }
    for (const s of this.shoals.values()) if (s) {
      const m = this.shapes[s.k], far = E.metres(s.q, d); if (far > 60) continue
      s.shy += ((under && far < s.r + 5 ? 1 : 0) - s.shy) * 0.03
      for (let i = 0; i < s.n && n[s.k] < 90; i++) {
        const a = E.hash(i, 1, 1, 90 + s.n), w = t * (0.22 + s.shy * 0.5) * (s.a < 0.5 ? 1 : -1) + s.a * 40 + i * 0.13 + a, r = s.r * (0.55 + a * 0.6) * (1 + s.shy * 0.8), q = E.walk(s.q, w, r), deep = s.bed + 0.35 + (s.top - s.bed - 0.7) * (0.25 + 0.55 * E.hash(i, 2, 2, 91)) + Math.sin(t * 0.7 + i) * 0.12
        put(m, n[s.k]++, q, deep, w + (s.a < 0.5 ? 1.6 : -1.6) + Math.sin(t * 7 + i * 2) * 0.12, 0.8 + a * 0.6, 0)
        if (under) { const z = Math.hypot(E.metres(q, d), deep - y - 1); if (z < best) { best = z; this.nearest = { d: q, k: s.k } } }
      }
    }
    for (const k in this.shapes) { const m = this.shapes[k]; m.count = n[k]; m.visible = n[k] > 0; if (n[k]) m.instanceMatrix.needsUpdate = true }
    let b = 0, w = 0
    if (rain < 0.5) for (const f of this.flocks) for (let i = 0; i < f.n && b < 40; i++) { // a loose V that circles on the wind
      const at = t * 0.09 + f.a + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.045, q = E.walk(f.q, at, f.r + Math.ceil(i / 2) * 1.6), h = f.h + Math.sin(t * 0.4 + i) * 1.4, way = at + 1.5708, beat = Math.sin(t * 6 + i * 1.7) * (Math.sin(t * 0.5 + f.a) > -0.2 ? 0.55 : 0.08) + 0.12
      put(this.bodies, b++, q, h, way, 1.25, 0, -0.2); put(this.wings, w++, q, h, way, 1.25, 0, beat - 0.2); upright(q, way, 0, 1.25, [0, 0, 0], M); M.multiply(K.makeRotationZ(-beat - 0.2)).multiply(K.makeScale(-1, 1, 1)); const r = R + h; M.setPosition(q[0] * r - O[0], q[1] * r - O[1], q[2] * r - O[2]); this.wings.setMatrixAt(w++, M)
    }
    this.bodies.count = b; this.wings.count = w; this.bodies.visible = this.wings.visible = b > 0; if (b) this.bodies.instanceMatrix.needsUpdate = this.wings.instanceMatrix.needsUpdate = true
  }
}
