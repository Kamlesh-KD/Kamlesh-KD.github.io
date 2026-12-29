// The planet itself: ground, sea, air, wild plants, and everything people have placed.
import * as THREE from 'three'
import { RADIUS, baseHeight, moisture, editEffect, height, temperature, biome, clamp, unit } from '../shared/planet.js'
import { shapes } from './models.js'

const GROUND = { 'Sea ice': '#8a9a9c', Ocean: '#c9b98a', Snowfield: '#f4f7fa', Mountain: '#8d8791', Beach: '#ecd9a3', 'Scorched land': '#b5583a', Tundra: '#a9b38a', Desert: '#e3b66b', Jungle: '#4fa046', Forest: '#5fa850', Grassland: '#8cc25c' }
const tint = Object.fromEntries(Object.entries(GROUND).map(([k, v]) => [k, new THREE.Color(v)]))
const deep = new THREE.Color('#3f6f86'), water = new THREE.Color('#2f86c9'), shallow = new THREE.Color('#45b3cf'), ice = new THREE.Color('#e9f5fa')
const M = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), P = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color()

const T = new THREE.Triangle(), R = new THREE.Ray()

// Stand something upright on the planet, turned toward a direction.
export function stand(d, f, h, scale, out = M) {
  Y.fromArray(d)
  Z.fromArray(f).addScaledVector(Y, -Y.dot(Z.fromArray(f))).normalize()
  X.crossVectors(Y, Z)
  return out.makeBasis(X, Y, Z).scale(S.setScalar(scale)).setPosition(P.copy(Y).multiplyScalar(RADIUS + h))
}
const anyTangent = (d, a) => { const r = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]; const v = new THREE.Vector3().fromArray(r).cross(new THREE.Vector3(...d)).normalize().applyAxisAngle(new THREE.Vector3(...d), a); return v.toArray() }
const scatter = (i) => { const s = Math.sin(i * 127.1) * 43758.5453; return s - Math.floor(s) }

export class Globe extends THREE.Group {
  constructor() {
    super()
    this.ground = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 46), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }))
    this.ground.receiveShadow = true
    this.sea = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 34), new THREE.MeshPhongMaterial({ vertexColors: true, transparent: true, opacity: 0.86, shininess: 70, specular: '#8fb7d0', flatShading: true }))
    for (const m of [this.ground, this.sea]) {
      const n = m.geometry.attributes.position.count
      m.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3))
      m.geometry.deleteAttribute('uv')
      m.frustumCulled = false
      this.add(m)
    }
    this.dirs = Float32Array.from(this.ground.geometry.attributes.position.array)
    this.air = new THREE.Mesh(new THREE.SphereGeometry(RADIUS * 1.17, 48, 32), new THREE.ShaderMaterial({
      side: THREE.BackSide, transparent: true, depthWrite: false, uniforms: { sun: { value: new THREE.Vector3(1, 0, 0) }, tint: { value: new THREE.Color('#7cc4f5') } },
      vertexShader: 'varying vec3 n; varying vec3 v; void main(){ n = normalize(position); vec4 p = modelViewMatrix * vec4(position,1.); v = normalize((inverse(viewMatrix) * vec4(-p.xyz,0.)).xyz); gl_Position = projectionMatrix * p; }',
      fragmentShader: 'uniform vec3 sun; uniform vec3 tint; varying vec3 n; varying vec3 v; void main(){ float rim = clamp(-dot(n, v), 0., 1.); float day = smoothstep(-.35, .5, dot(n, sun)); gl_FragColor = vec4(tint, pow(rim * 1.75, 2.6) * (.12 + .88 * day)); }',
    }))
    this.add(this.air)

    const leafy = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })
    // Whatever stands between the camera and the player opens up, so nobody loses sight of themselves.
    this.window = { value: 0 }
    leafy.onBeforeCompile = (s) => {
      s.uniforms.windowTo = this.window
      s.fragmentShader = 'uniform float windowTo;\n' + s.fragmentShader.replace('#include <clipping_planes_fragment>',
        'if (vViewPosition.z < windowTo && length(vViewPosition.xy) < .6 + vViewPosition.z * .13) discard;\n#include <clipping_planes_fragment>')
    }
    const many = (shape, n) => { const m = new THREE.InstancedMesh(shapes[shape], leafy, n); m.count = 0; m.castShadow = true; m.frustumCulled = false; this.add(m); return m }
    this.wild = Object.fromEntries(['broadleaf', 'conifer', 'cactus'].map((k) => [k, many(k, 1500)]))
    this.placed = Object.fromEntries(['tree', 'fire', 'cairn', 'flower'].map((k) => [k, many(k, 1500)]))
    this.herd = many('creature', 120)
    this.herd.setColorAt(0, C.set('#fff'))
    this.things = new Map()
    this.creatures = new Map()
    this.spots = []
    for (let i = 0; i < 1500; i++) {
      const y = 1 - (2 * (i + 0.5)) / 1500, a = i * 2.39996 + scatter(i) * 0.6, s = Math.sqrt(1 - y * y)
      const d = unit([Math.cos(a) * s, y + (scatter(i + 9) - 0.5) * 0.03, Math.sin(a) * s])
      this.spots.push({ d, f: anyTangent(d, scatter(i + 3) * 6.28), size: 0.75 + scatter(i + 5) * 0.7, luck: scatter(i + 7) })
    }
  }

  build(world) {
    this.world = world
    const n = this.dirs.length / 3, d = [0, 0, 0]
    this.heights = new Float32Array(n)
    this.wet = new Float32Array(n / 3)
    const seen = new Map() // corners are shared by several triangles
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) d[k] = this.dirs[i * 3 + k]
      const key = d.map((v) => Math.round(v * 1e4)).join()
      let h = seen.get(key)
      if (h === undefined) { h = baseHeight(d, world.seed); for (const e of world.edits) h += editEffect(e, d); seen.set(key, h) }
      this.heights[i] = h
    }
    for (let i = 0; i < n / 3; i++) this.wet[i] = moisture(this.middle(i), world.seed)
    for (const s of this.spots) s.m = moisture(s.d, world.seed)
    this.shape()
    this.paint()
  }
  // The exact height of the drawn ground under a direction, so that feet touch it.
  surface(d) {
    const p = this.ground.geometry.attributes.position.array
    if (!this.cells) {
      this.cells = new Map()
      for (let i = 0; i < p.length / 9; i++) {
        const lo = [99, 99, 99], hi = [-1, -1, -1]
        for (let k = 0; k < 9; k++) { const v = Math.floor(this.dirs[i * 9 + k] * 14 + 14); lo[k % 3] = Math.min(lo[k % 3], v); hi[k % 3] = Math.max(hi[k % 3], v) }
        for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) {
          const key = x * 1e4 + y * 100 + z
          if (!this.cells.has(key)) this.cells.set(key, [])
          this.cells.get(key).push(i)
        }
      }
    }
    const [x, y, z] = d.map((v) => Math.floor(v * 14 + 14))
    for (const i of this.cells.get(x * 1e4 + y * 100 + z) ?? []) {
      T.a.fromArray(p, i * 9); T.b.fromArray(p, i * 9 + 3); T.c.fromArray(p, i * 9 + 6)
      R.origin.set(0, 0, 0); R.direction.fromArray(d)
      if (R.intersectTriangle(T.a, T.b, T.c, false, P)) return P.length() - RADIUS
    }
    return height(d, this.world)
  }
  middle(i) { const a = this.dirs, j = i * 9; return unit([a[j] + a[j + 3] + a[j + 6], a[j + 1] + a[j + 4] + a[j + 7], a[j + 2] + a[j + 5] + a[j + 8]]) }

  shape() {
    const pos = this.ground.geometry.attributes.position
    for (let i = 0; i < this.heights.length; i++) {
      const r = RADIUS + clamp(this.heights[i], -12, 20)
      pos.array[i * 3] = this.dirs[i * 3] * r; pos.array[i * 3 + 1] = this.dirs[i * 3 + 1] * r; pos.array[i * 3 + 2] = this.dirs[i * 3 + 2] * r
    }
    pos.needsUpdate = true
    this.ground.geometry.computeBoundingSphere()
  }

  // Colour everything again after the land or the climate changes.
  paint() {
    const p = this.world.physics, col = this.ground.geometry.attributes.color
    for (let i = 0; i < this.wet.length; i++) {
      const d = this.middle(i), h = clamp((this.heights[i * 3] + this.heights[i * 3 + 1] + this.heights[i * 3 + 2]) / 3, -12, 20)
      const b = biome(h, temperature(d, h, p), this.wet[i], p)
      C.copy(tint[b]).multiplyScalar(0.94 + scatter(i) * 0.1)
      if (h < p.sea) C.lerp(deep, clamp((p.sea - h) / 4, 0, 1))
      for (let k = 0; k < 3; k++) C.toArray(col.array, i * 9 + k * 3)
    }
    col.needsUpdate = true
    this.sea.scale.setScalar(RADIUS + p.sea)
    const sp = this.sea.geometry.attributes.position.array, sc = this.sea.geometry.attributes.color
    for (let i = 0; i < sp.length; i += 9) {
      const d = unit([sp[i] + sp[i + 3] + sp[i + 6], sp[i + 1] + sp[i + 4] + sp[i + 7], sp[i + 2] + sp[i + 5] + sp[i + 8]])
      const t = temperature(d, p.sea, p)
      C.copy(water).lerp(shallow, clamp((t - 8) / 26, 0, 1)).multiplyScalar(0.95 + scatter(i) * 0.08)
      if (t < -7) C.copy(ice).multiplyScalar(0.95 + scatter(i) * 0.05)
      for (let k = 0; k < 9; k += 3) C.toArray(sc.array, i + k)
    }
    sc.needsUpdate = true
    this.grow()
    this.arrange()
  }

  grow() {
    const p = this.world.physics, n = { broadleaf: 0, conifer: 0, cactus: 0 }
    for (const s of this.spots) {
      const h = this.surface(s.d), t = temperature(s.d, h, p), b = biome(h, t, s.m, p)
      const chance = { Forest: 0.95, Jungle: 1, Grassland: 0.22, Tundra: 0.3, Desert: 0.25, Snowfield: t > -12 ? 0.18 : 0 }[b] ?? 0
      if (s.luck > chance) continue
      const kind = b === 'Desert' ? 'cactus' : t < 13 ? 'conifer' : 'broadleaf'
      this.wild[kind].setMatrixAt(n[kind]++, stand(s.d, s.f, h - 0.1, s.size * (b === 'Jungle' ? 1.35 : 1)))
    }
    for (const k in n) { this.wild[k].count = n[k]; this.wild[k].instanceMatrix.needsUpdate = true }
  }

  edit(e) {
    const last = this.world.edits.at(-1)
    if (last && last.r === e.r && last.d.every((v, i) => v === e.d[i])) last.a += e.a
    else this.world.edits.push({ ...e })
    const d = [0, 0, 0]
    for (let i = 0; i < this.heights.length; i++) {
      for (let k = 0; k < 3; k++) d[k] = this.dirs[i * 3 + k]
      this.heights[i] += editEffect(e, d)
    }
    this.shape()
    this.stale = true // repainting is slower, so the main loop does it a few times a second
  }

  setThings(list) { this.things = new Map(list.map(([id, kind, ...d]) => [id, { kind, d, f: anyTangent(d, id * 1.7) }])); this.arrange() }
  arrange() {
    if (!this.world) return
    const n = { tree: 0, fire: 0, cairn: 0, flower: 0 }
    for (const t of this.things.values()) this.placed[t.kind].setMatrixAt(n[t.kind]++, stand(t.d, t.f, this.surface(t.d), 1))
    for (const k in n) { this.placed[k].count = n[k]; this.placed[k].instanceMatrix.needsUpdate = true }
  }

  setCreatures(list) {
    const now = new Map()
    for (const [id, x, y, z, size, speed, fur] of list) {
      const old = this.creatures.get(id), to = [x, y, z]
      const c = old ?? { at: to.slice(), f: anyTangent(to, id), size }
      if (old) { const f = to.map((v, i) => v - old.at[i]); if (Math.hypot(...f) > 1e-4) c.f = unit(f) }
      Object.assign(c, { to, h: this.surface(to), full: size, speed, fur })
      c.y ??= c.h
      now.set(id, c)
    }
    this.creatures = now
  }
  moveCreatures(t, dt) {
    let i = 0
    const k = Math.min(1, dt * 1.6)
    for (const [id, c] of this.creatures) {
      if (i >= 120) break
      c.at = unit(c.at.map((v, j) => v + (c.to[j] - v) * k))
      c.y += (c.h - c.y) * k
      this.herd.setMatrixAt(i, stand(c.at, c.f, c.y + Math.abs(Math.sin(t * 5 * c.speed + id)) * 0.09, c.full))
      this.herd.setColorAt(i++, C.set('#c9803f').lerp(ice, c.fur ** 1.3))
    }
    this.herd.count = i
    this.herd.instanceMatrix.needsUpdate = true
    if (this.herd.instanceColor) this.herd.instanceColor.needsUpdate = true
  }
}
