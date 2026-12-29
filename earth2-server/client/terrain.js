// Draws the ground at just the detail you can see: coarse from space, down to 2 m patches under your feet.
import * as THREE from 'three'
import * as E from '../shared/earth.js'
import { shapes, shine } from './models.js'
import { cityMesh, roadMesh } from './city.js'

const N = 24, DEEP = 11, R = E.RADIUS, FACE = (R * Math.PI) / 2
const TINT = ['#e6d5a0', '#f3f7fa', '#a9b38c', '#5d8a5c', '#5fa04e', '#93c05c', '#e3bc7a', '#43953f', '#c3b45e'].map((c) => new THREE.Color(c))
const SAND = new THREE.Color('#e6d5a0'), BED = new THREE.Color('#4d7d8c'), ROCK = new THREE.Color('#8b8588'), SNOW = new THREE.Color('#f5f8fb'), PAVE = new THREE.Color('#b9b4ac'), DIRT = new THREE.Color('#b99b6f'), LAWN = new THREE.Color('#7fb35a'), HOT = new THREE.Color('#b86a42')
const DEEPSEA = new THREE.Color('#1f6fb0'), SHALLOW = new THREE.Color('#3fb0c8'), PACK = new THREE.Color('#e8f3f9')
const C = new THREE.Color()

const index = (() => { // one triangle list serves every patch, with a skirt that hides the seams
  const w = N + 3, out = []
  for (let j = 0; j < w - 1; j++) for (let i = 0; i < w - 1; i++) { const a = j * w + i; out.push(a, a + 1, a + w, a + 1, a + w + 1, a + w) }
  return new THREE.BufferAttribute(new Uint16Array(out), 1)
})()

export class Terrain {
  constructor(scene, world) {
    this.scene = scene; this.world = world; this.patches = new Map(); this.shown = new Set(); this.queue = []
    this.land = new THREE.MeshLambertMaterial({ vertexColors: true })
    this.water = new THREE.MeshPhongMaterial({ vertexColors: true, transparent: true, opacity: 0.86, shininess: 160, specular: '#c8dce6', reflectivity: 0.75, combine: THREE.MixOperation })
    this.clock = { value: 0 }; this.offset = { value: new THREE.Vector3() }
    this.water.onBeforeCompile = (s) => { // small moving waves, and more reflection the flatter you look across the water
      Object.assign(s.uniforms, { clock: this.clock, offset: this.offset })
      s.vertexShader = 'varying vec3 seaAt;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nseaAt = (modelMatrix * vec4(position, 1.)).xyz;')
      s.fragmentShader = 'uniform float clock; uniform vec3 offset; varying vec3 seaAt;\n' + s.fragmentShader
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          vec3 q = seaAt + offset; float near = exp(-length(seaAt) * .012);
          vec3 ripple = vec3(sin(q.x * 1.3 + q.z * .7 + clock * 1.6) + .6 * sin(q.y * 2.7 - q.x * 1.9 + clock * 2.3), sin(q.y * 1.1 - q.z * 1.2 + clock * 1.3) + .6 * sin(q.z * 2.9 + q.x * 1.3 - clock * 2.1), sin(q.z * 1.4 + q.y * .9 - clock * 1.7));
          normal = normalize(normal + (viewMatrix * vec4(ripple, 0.)).xyz * .045 * near);`)
        .replace('#include <envmap_fragment>', `float gaze = 1. - max(0., dot(normalize(vViewPosition), normal)); specularStrength *= .12 + .88 * gaze * gaze * gaze;\n#include <envmap_fragment>`)
    }
    this.leafy = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })
    this.window = { value: 0 } // whatever stands between the camera and the player opens up
    this.leafy.onBeforeCompile = (s) => {
      s.uniforms.windowTo = this.window
      s.fragmentShader = 'uniform float windowTo;\n' + s.fragmentShader.replace('#include <clipping_planes_fragment>', 'if (vViewPosition.z < windowTo && length(vViewPosition.xy) < .5 + vViewPosition.z * .12) discard;\n#include <clipping_planes_fragment>')
    }
    const many = (shape, n) => { const m = new THREE.InstancedMesh(shapes[shape], this.leafy, n); m.count = 0; m.castShadow = true; m.frustumCulled = false; scene.add(m); return m }
    this.wild = Object.fromEntries([['broadleaf', 2600], ['conifer', 2600], ['palm', 3000], ['cactus', 500], ['acacia', 500], ['rock', 500], ['iron', 200], ['bush', 400]].map(([k, n]) => [k, many(k, n)]))
    this.placed = Object.fromEntries(['tree', 'fire', 'cairn', 'flower', 'tent'].map((k) => [k, many(k, k === 'tent' ? 300 : 1500)]))
    this.lying = Object.fromEntries(['log', 'stones', 'ore', 'food', 'sack'].map((k) => [k, many(k, 200)])); this.drops = new Map(); this.falling = []
    this.blocks = new Map(); this.gone = new Set(); this.things = new Map()
    this.anchor = [1, 0, 0]; this.dirty = true; this.cities = new Map(); this.roads = new Map()
  }
  reset(world) { this.world = world; for (const [k, p] of this.patches) this.drop(k, p); this.blocks.clear(); this.dirty = true }
  drop(k, p) { for (const m of [p.mesh, p.sea]) if (m) { this.scene.remove(m); m.geometry.dispose() } this.patches.delete(k); this.shown.delete(p) }

  // Forget the patches that a change touches, so that they are built again.
  touch(d, r) {
    for (const [k, p] of this.patches) if (E.metres(p.mid, d) < r + p.size) { p.stale = true }
    for (const [k, b] of this.blocks) if (E.metres(b.mid, d) < r + 200) this.blocks.delete(k)
    this.dirty = true
  }
  repaint() { for (const p of this.patches.values()) p.stale = true; this.blocks.clear(); this.dirty = true }

  update(eye, up, height, budget) {
    const horizon = Math.sqrt(Math.max(4, height) * (2 * R + Math.max(4, height))) + 3500, want = [], frame = ++this.frame || (this.frame = 1), use = []
    const visit = (f, l, i, j) => {
      const n = 2 ** l, size = FACE / n, key = `${f}.${l}.${i}.${j}`
      const mid = E.cubeDir(f, ((i + 0.5) / n) * 2 - 1, ((j + 0.5) / n) * 2 - 1)
      const far = Math.hypot(mid[0] * R - eye[0], mid[1] * R - eye[1], mid[2] * R - eye[2])
      if (far > horizon + size) return true
      const p = this.patches.get(key)
      if (p) p.used = frame
      if (!p || p.stale) want.push({ key, f, l, i, j, mid, size, far: far / size + l * 0.4 - (p ? 0 : 6) })
      if (l < DEEP && far < size * (l < 6 ? 4.2 : l < 8 ? 2.6 : 1.75)) {
        const from = use.length
        let ready = true
        for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]]) ready = visit(f, l + 1, i * 2 + x, j * 2 + y) && ready
        if (ready) return true
        if (p) { use.length = from; use.push(p); return true }
        return false
      }
      if (p) { use.push(p); return true }
      return false
    }
    for (let f = 0; f < 6; f++) visit(f, 0, 0, 0)
    const now = new Set(use)
    for (const p of this.shown) if (!now.has(p)) { p.mesh.visible = false; if (p.sea) p.sea.visible = false }
    for (const p of now) { p.mesh.visible = true; if (p.sea) p.sea.visible = true }
    this.shown = now
    want.sort((a, b) => a.far - b.far)
    const until = performance.now() + budget
    let built = 0
    for (const w of want) { if (built && performance.now() > until) break; this.build(w); built++ }
    this.waiting = want.length - built
    if (this.patches.size > 900) for (const [k, p] of this.patches) if (p.used < frame - 200 && !now.has(p)) this.drop(k, p)
  }

  build({ key, f, l, i, j, mid, size }) {
    const old = this.patches.get(key), { world } = this, near = E.around(mid, size * 0.75 + 60, world), n = 2 ** l, w = N + 3, p = world.physics
    const pos = new Float32Array(w * w * 3), col = new Float32Array(w * w * 3), nor = new Float32Array(w * w * 3), hs = new Float32Array(w * w), P = mid.map((v) => v * R)
    const dirs = []
    let low = 1e9
    for (let b = 0; b < w; b++) for (let a = 0; a < w; a++) {
      const s = ((i + (a - 1) / N) / n) * 2 - 1, t = ((j + (b - 1) / N) / n) * 2 - 1, d = E.cubeDir(f, s, t), k = b * w + a, h = E.heightIn(d, near)
      hs[k] = h; dirs.push(d); low = Math.min(low, h)
      for (let q = 0; q < 3; q++) pos[k * 3 + q] = d[q] * (R + h) - P[q]
    }
    const at = (a, b) => { const k = (Math.min(w - 1, Math.max(0, b)) * w + Math.min(w - 1, Math.max(0, a))) * 3; return [pos[k], pos[k + 1], pos[k + 2]] }
    for (let b = 0; b < w; b++) for (let a = 0; a < w; a++) {
      const k = b * w + a, x0 = at(a - 1, b), x1 = at(a + 1, b), y0 = at(a, b - 1), y1 = at(a, b + 1)
      const g = E.unit(E.cross([x1[0] - x0[0], x1[1] - x0[1], x1[2] - x0[2]], [y1[0] - y0[0], y1[1] - y0[1], y1[2] - y0[2]]))
      nor.set(g, k * 3)
      this.colour(dirs[k], hs[k], E.dot(g, dirs[k]), p, near)
      C.toArray(col, k * 3)
    }
    for (let b = 0; b < w; b++) for (let a = 0; a < w; a++) if (!a || !b || a === w - 1 || b === w - 1) { // the skirt
      const k = b * w + a, ia = Math.min(w - 2, Math.max(1, a)), ib = Math.min(w - 2, Math.max(1, b)), m = ib * w + ia, d = dirs[m], drop = size * 0.02 + 0.6
      for (let q = 0; q < 3; q++) { pos[k * 3 + q] = pos[m * 3 + q] - d[q] * drop; nor[k * 3 + q] = nor[m * 3 + q]; col[k * 3 + q] = col[m * 3 + q] }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(index)
    const mesh = new THREE.Mesh(g, this.land)
    mesh.receiveShadow = l > 8; mesh.userData.P = P; mesh.visible = false
    const made = { mesh, mid, size, used: this.frame, sea: low < p.sea ? this.sea(f, l, i, j, mid, hs, w) : null }
    if (old) { made.used = old.used; const vis = old.mesh.visible; this.drop(key, old); mesh.visible = vis; if (made.sea) made.sea.visible = vis; if (vis) this.shown.add(made) }
    this.scene.add(mesh); if (made.sea) this.scene.add(made.sea)
    this.patches.set(key, made)
  }
  colour(d, h, flat, p, near) {
    const j = E.hash(Math.round(d[0] * 9e4), Math.round(d[1] * 9e4), Math.round(d[2] * 9e4), 3), t = E.temperature(d, h, p)
    if (h < p.sea) return C.copy(SAND).lerp(BED, Math.min(1, (p.sea - h) / 5))
    const bio = E.climateAt(d)
    C.copy(TINT[bio])
    if (h - p.sea < 0.7 && bio !== E.ICE) C.lerp(SAND, 0.85)
    if (t > 42) C.lerp(HOT, Math.min(1, (t - 42) / 14))
    if (flat < 0.9) C.lerp(ROCK, E.smooth(0.9, 0.72, flat) * 0.9)
    if (h > 26) C.lerp(ROCK, E.smooth(26, 42, h) * 0.7)
    if (bio !== E.ICE) C.lerp(SNOW, E.smooth(0, -7, t + (j - 0.5) * 3))
    for (const c of near.cities) {
      const far = E.metres(c.d, d)
      if (far > c.r + 6) continue
      if (c.kind === 'village') { C.lerp(DIRT, 0.75 * (1 - E.smooth(c.r * 0.6, c.r + 6, far))); continue }
      const [x, z] = E.toLocal(c, d), S = E.STREET
      const park = E.plan(c).parks.some((q) => Math.abs(q.x - x) < S / 2 - 5 && Math.abs(q.z - z) < S / 2 - 5)
      C.copy(park ? LAWN : PAVE)
    }
    C.multiplyScalar(0.93 + j * 0.12)
  }
  sea(f, l, i, j, mid, hs, w) {
    const m = l < 8 ? N : 8, v = m + 1, n = 2 ** l, p = this.world.physics, P = mid.map((x) => x * R), pos = [], nor = [], col = [], idx = [], r = R + p.sea
    for (let b = 0; b < v; b++) for (let a = 0; a < v; a++) {
      const d = E.cubeDir(f, ((i + a / m) / n) * 2 - 1, ((j + b / m) / n) * 2 - 1), h = hs[(1 + (b * N) / m) * w + 1 + (a * N) / m], t = E.temperature(d, 0, p)
      pos.push(d[0] * r - P[0], d[1] * r - P[1], d[2] * r - P[2]); nor.push(...d)
      C.copy(SHALLOW).lerp(DEEPSEA, Math.min(1, (p.sea - h) / 9)); if (t < E.FREEZE) C.copy(PACK)
      col.push(C.r, C.g, C.b)
      if (a < m && b < m) { const k = b * v + a; idx.push(k, k + 1, k + v, k + 1, k + v + 1, k + v) }
    }
    const g = new THREE.BufferGeometry()
    for (const [k, x] of [['position', pos], ['normal', nor], ['color', col]]) g.setAttribute(k, new THREE.Float32BufferAttribute(x, 3))
    g.setIndex(idx)
    const mesh = new THREE.Mesh(g, this.water)
    mesh.userData.P = P; mesh.visible = false; mesh.renderOrder = 1
    return mesh
  }

  // ---------- trees, rocks, cities and roads near the player ----------
  fill(d, reach) {
    if (E.metres(d, this.anchor) > 45 || this.dirty) {
      this.dirty = false; this.anchor = d.slice()
      const want = E.blocksNear(d, reach)
      for (const k of this.blocks.keys()) if (!want.has(k)) this.blocks.delete(k)
      let made = 0
      for (const [k, b] of want) if (!this.blocks.has(k)) { if (++made > 5) { this.dirty = true; break } const nodes = E.nodesInBlock(...b, this.world); nodes.mid = nodes[0]?.d ?? d; this.blocks.set(k, nodes) }
      const n = Object.fromEntries(Object.keys(this.wild).map((k) => [k, 0]))
      for (const nodes of this.blocks.values()) for (const x of nodes) {
        if (this.gone.has(x.id)) continue
        const k = this.looks(x), m = this.wild[k]
        if (n[k] < m.instanceMatrix.count) m.setMatrixAt(n[k]++, upright(x.d, x.turn, x.h - 0.08, x.size * (x.kind === 'tree' ? 1.9 : 1), this.anchor))
      }
      for (const k in n) { const m = this.wild[k]; m.count = n[k]; m.instanceMatrix.needsUpdate = true; m.userData.P = this.anchor.map((v) => v * R) }
      this.arrange()
      for (const c of E.CITIES) this.near(this.cities, c.id, E.metres(c.d, d) < 3200, () => cityMesh(c))
      E.roads.forEach((r, i) => { for (let s = 0; s < r.points.length - 1; s += 10) this.near(this.roads, `${i}.${s}`, E.metres(r.points[s].d, d) < 1500, () => roadMesh(r, s, 10)) })
    }
  }
  near(map, key, wanted, make) {
    const have = map.get(key)
    if (wanted && !have) { const m = make(); map.set(key, m); this.scene.add(m) } else if (!wanted && have) { this.scene.remove(have); have.traverse((o) => o.geometry?.dispose()); map.delete(key) }
  }
  solids(d, reach) { // things that can be bumped into, or gathered
    const out = []
    for (const nodes of this.blocks.values()) for (const x of nodes) if (!this.gone.has(x.id) && E.metres(x.d, d) < reach) out.push(x)
    return out
  }
  scatter() { // what people and animals left on the ground
    const n = Object.fromEntries(Object.keys(this.lying).map((k) => [k, 0]))
    for (const x of this.drops.values()) if (E.metres(x.d, this.anchor) < 300) { const k = LOOKS[x.k] ?? 'sack'; if (n[k] < 200) this.lying[k].setMatrixAt(n[k]++, upright(x.d, x.d[0] * 9e5, E.height(x.d, this.world) + 0.02, 1.1, this.anchor)) }
    for (const k in n) { const m = this.lying[k]; m.count = n[k]; m.instanceMatrix.needsUpdate = true; m.userData.P = this.anchor.map((v) => v * R) }
  }
  looks(x) { return x.kind !== 'tree' ? x.kind : x.bio === E.JUNGLE ? 'palm' : x.bio === E.DESERT ? 'cactus' : x.bio === E.SAVANNA ? 'acacia' : x.bio === E.TAIGA || x.bio === E.TUNDRA || x.h > 22 ? 'conifer' : 'broadleaf' }
  fell(x, b) { // a felled tree topples away from whoever cut it
    const o = new THREE.Mesh(shapes[this.looks(x)], this.leafy), group = new THREE.Group()
    o.castShadow = true; o.scale.setScalar(x.size * 1.9); group.add(o); this.scene.add(group)
    this.falling.push({ group, o, x, b, a: 0.02, v: 0.05, t: 0 })
  }
  topple(dt, O, g) {
    this.falling = this.falling.filter((f) => {
      f.t += dt
      if (f.a < 1.5) { f.v += Math.sin(f.a) * 2.6 * g * dt; f.a += f.v * dt; if (f.a >= 1.5) { f.a = 1.5; this.onThud?.(f.x) } }
      upright(f.x.d, f.b, f.x.h - Math.max(0, f.t - 4) * 0.7, 1, f.x.d, f.group.matrix); f.group.matrixAutoUpdate = false
      const r = R + f.x.h - Math.max(0, f.t - 4) * 0.7
      f.group.matrix.setPosition(f.x.d[0] * r - O[0], f.x.d[1] * r - O[1], f.x.d[2] * r - O[2]); f.o.rotation.x = f.a
      if (f.t < 6) return true
      this.scene.remove(f.group)
      return false
    })
  }
  arrange() {
    this.scatter()
    const n = { tree: 0, fire: 0, cairn: 0, flower: 0, tent: 0 }
    for (const [id, t] of this.things) if (E.metres(t.d, this.anchor) < 900) this.placed[t.kind].setMatrixAt(n[t.kind]++, upright(t.d, id * 1.7, E.height(t.d, this.world), t.kind === 'tree' ? 1.7 : 1, this.anchor))
    for (const k in n) { const m = this.placed[k]; m.count = n[k]; m.instanceMatrix.needsUpdate = true; m.userData.P = this.anchor.map((v) => v * R) }
  }
}
const LOOKS = { wood: 'log', stone: 'stones', iron: 'ore', meat: 'food', fish: 'food', steak: 'food', grilled: 'food', berries: 'food' }
const M = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), S = new THREE.Vector3()
// Stand something upright, turned to a bearing, measured from an anchor so that numbers stay small and exact.
export function upright(d, b, h, scale, anchor, out = M) {
  const f = E.heading(d, b), r = R + h
  Y.fromArray(d); Z.fromArray(f); X.crossVectors(Y, Z)
  return out.makeBasis(X, Y, Z).scale(S.setScalar(scale)).setPosition(d[0] * r - anchor[0] * R, d[1] * r - anchor[1] * R, d[2] * r - anchor[2] * R)
}
