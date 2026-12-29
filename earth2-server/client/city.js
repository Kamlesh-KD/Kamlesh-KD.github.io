// Builds cities, villages and roads from the plans in shared/earth.js.
import * as THREE from 'three'
import * as E from '../shared/earth.js'

const R = E.RADIUS
const tile = (draw, w = 64, h = 64) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t }
const walls = tile((g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.fillStyle = '#5b7288'; g.fillRect(14, 14, 36, 34); g.fillStyle = '#86a3ba'; g.fillRect(14, 14, 36, 10); g.fillStyle = '#e4e4e4'; g.fillRect(30, 14, 4, 34); g.fillStyle = '#d0d0d0'; g.fillRect(0, 60, w, 4) })
const lit = tile((g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); const on = [1, 0, 1, 1, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 1]; on.forEach((v, i) => { if (v) { g.fillStyle = i % 3 ? '#ffd98a' : '#fff1c9'; g.fillRect((i % 4) * 64 + 14, Math.floor(i / 4) * 64 + 14, 36, 34) } }) }, 256, 256)
const wallMat = new THREE.MeshLambertMaterial({ map: walls, vertexColors: true, emissiveMap: lit, emissive: '#ffffff', emissiveIntensity: 0 })
lit.repeat.set(0.25, 0.25)
const plain = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })
const tar = new THREE.MeshLambertMaterial({ vertexColors: true })
const glow = new THREE.MeshBasicMaterial({ color: '#4a4a50' })
export function nightLights(v) { wallMat.emissiveIntensity = v * 0.9; glow.color.set('#55555c').lerp(new THREE.Color('#ffe3a1'), v) }

class Build { // collects triangles for one mesh
  constructor(place) { this.place = place; this.pos = []; this.uv = []; this.col = []; this.c = new THREE.Color() }
  quad(a, b, c, d, color, uv = [0, 0, 1, 1]) {
    this.c.set(color)
    const p = [a, b, c, d].map((v) => this.place(...v)), t = [[uv[0], uv[1]], [uv[2], uv[1]], [uv[2], uv[3]], [uv[0], uv[3]]]
    for (const i of [0, 1, 2, 0, 2, 3]) { this.pos.push(...p[i]); this.uv.push(...t[i]); this.col.push(this.c.r, this.c.g, this.c.b) }
  }
  box(x, y, z, w, h, d, color, windows) {
    const a = x - w / 2, b = x + w / 2, c = z - d / 2, e = z + d / 2, t = y + h, u = windows ? [0, 0, Math.round(w / 3.2), Math.round(h / 3.2)] : undefined, v = windows ? [0, 0, Math.round(d / 3.2), Math.round(h / 3.2)] : undefined
    this.quad([a, y, c], [b, y, c], [b, t, c], [a, t, c], color, u); this.quad([b, y, e], [a, y, e], [a, t, e], [b, t, e], color, u)
    this.quad([a, y, e], [a, y, c], [a, t, c], [a, t, e], color, v); this.quad([b, y, c], [b, y, e], [b, t, e], [b, t, c], color, v)
    if (!windows) this.quad([a, t, c], [b, t, c], [b, t, e], [a, t, e], color)
  }
  cone(x, y, z, r0, r1, h, color, n = 9) { for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, b = ((i + 1) / n) * 6.2832; this.quad([x + Math.cos(b) * r0, y, z + Math.sin(b) * r0], [x + Math.cos(a) * r0, y, z + Math.sin(a) * r0], [x + Math.cos(a) * r1, y + h, z + Math.sin(a) * r1], [x + Math.cos(b) * r1, y + h, z + Math.sin(b) * r1], color) } }
  mesh(mat) {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
    g.computeVertexNormals()
    const m = new THREE.Mesh(g, mat)
    m.castShadow = m.receiveShadow = true
    return m
  }
}

export function cityMesh(c) {
  const P = c.d.map((v) => v * R), plan = E.plan(c), group = new THREE.Group(), S = E.STREET, W = E.ROAD
  const place = (x, y, z) => { const d = E.fromLocal(c, x, z), r = R + c.base + y; return [d[0] * r - P[0], d[1] * r - P[1], d[2] * r - P[2]] }
  const wall = new Build(place), solid = new Build(place), road = new Build(place), lamp = new Build(place)
  for (const b of plan.boxes) {
    wall.box(b.x, 0, b.z, b.w, b.h, b.d, b.color, true)
    solid.quad([b.x - b.w / 2, b.h, b.z - b.d / 2], [b.x + b.w / 2, b.h, b.z - b.d / 2], [b.x + b.w / 2, b.h, b.z + b.d / 2], [b.x - b.w / 2, b.h, b.z + b.d / 2], '#8d8a88')
    solid.box(b.x + b.w * 0.2, b.h, b.z - b.d * 0.2, 2.2, 1.3, 2.2, '#77757a')
    if (b.ladder >= 0) { // climb these to reach the roof
      const [nx, nz] = E.ladderSide(b.ladder), lx = b.x + nx * (b.w / 2 + 0.12), lz = b.z + nz * (b.d / 2 + 0.12)
      for (const o of [-0.32, 0.32]) solid.box(lx + nz * o, 0, lz + nx * o, 0.09, b.h + 0.9, 0.09, '#e4572e')
      for (let y = 0.4; y < b.h; y += 0.55) solid.box(lx, y, lz, nz ? 0.64 : 0.07, 0.06, nx ? 0.64 : 0.07, '#e4572e')
    }
  }
  if (c.kind === 'city') {
    const n = Math.ceil(c.r / S)
    const strip = (along, at) => { // a street, cut into short pieces so that it follows the curve of the Earth
      const half = Math.sqrt(Math.max(0, c.r ** 2 - at ** 2))
      for (let t = -half; t < half; t += 16) {
        const e = Math.min(half, t + 16), q = (u, v, y) => (along ? [v, y, u] : [u, y, v]), y = along ? 0.05 : 0.062
        const f = (a, b, w0, w1, col, h) => along ? road.quad(q(a, w1, h), q(a, w0, h), q(b, w0, h), q(b, w1, h), col) : road.quad(q(a, w0, h), q(a, w1, h), q(b, w1, h), q(b, w0, h), col)
        f(t, e, at - W, at + W, '#4b4a52', y)
        if (Math.abs(((t + 8) / S) - Math.round((t + 8) / S)) > 0.16) f(t + 3, Math.min(e, t + 10), at - 0.12, at + 0.12, '#e9e4d4', y + 0.02)
      }
    }
    for (let i = -n + 1; i < n; i++) { strip(true, i * S); strip(false, i * S) }
    for (let i = 0; i < 90; i++) { const a = (i / 90) * 6.2832, b = ((i + 1) / 90) * 6.2832, p = (t, r) => [Math.cos(t) * r, 0.04, Math.sin(t) * r]; road.quad(p(b, c.r - W), p(a, c.r - W), p(a, c.r + W), p(b, c.r + W), '#4b4a52') }
    for (const l of plan.lamps) { solid.box(l.x, 0, l.z, 0.14, 5, 0.14, '#4c4a55'); solid.box(l.x - 0.6, 5, l.z, 1.3, 0.1, 0.12, '#4c4a55'); lamp.box(l.x - 1.1, 4.86, l.z, 0.6, 0.12, 0.26, '#fff') }
    for (const p of plan.parks) for (let i = 0; i < 6; i++) { const x = p.x + ((i * 37) % 30) - 15, z = p.z + ((i * 53) % 30) - 15; solid.box(x, 0, z, 0.35, 2.2, 0.35, '#7a5236'); solid.cone(x, 1.8, z, 2.1, 1.5, 1.8, '#5fae4c', 7); solid.cone(x, 3.6, z, 1.5, 0.05, 1.6, '#74bf58', 7) }
  } else {
    for (const h of plan.huts) {
      solid.cone(h.x, 0, h.z, h.r, h.r * 0.96, 2.1, '#b98a5a'); solid.cone(h.x, 2, h.z, h.r + 0.7, 0.05, 2.3, '#cda85f'); solid.cone(h.x, 1.9, h.z, h.r + 0.7, h.r + 0.7, 0.14, '#a98343')
      const a = Math.atan2(-h.z, -h.x), dx = Math.cos(a) * h.r, dz = Math.sin(a) * h.r
      solid.box(h.x + dx * 0.97, 0, h.z + dz * 0.97, 1, 1.6, 1, '#4a3222')
    }
    for (const at of [0]) for (const along of [true, false]) for (let t = -c.r; t < c.r; t += 12) { const q = (u, v) => (along ? [v, 0.05, u] : [u, 0.06, v]); along ? road.quad(q(t, 2), q(t, -2), q(t + 12, -2), q(t + 12, 2), '#a88a5d') : road.quad(q(t, -2), q(t, 2), q(t + 12, 2), q(t + 12, -2), '#a88a5d') }
    for (let i = 0; i < 9; i++) solid.box(Math.cos(i * 0.7) * 1.7, 0, Math.sin(i * 0.7) * 1.7, 0.5, 0.35, 0.5, '#8f8a94')
    lamp.cone(0, 0.1, 0, 0.6, 0.05, 1.2, '#fff', 6)
    for (let i = 0; i < 40; i++) { const a = (i / 40) * 6.2832; if (Math.min(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))) < 0.09) continue; solid.box(Math.cos(a) * (c.r - 2), 0, Math.sin(a) * (c.r - 2), 0.18, 1.2, 0.18, '#8a6238') }
  }
  for (const [b, m] of [[wall, wallMat], [solid, plain], [road, tar], [lamp, glow]]) if (b.pos.length) { const mesh = b.mesh(m); if (b === road) mesh.castShadow = false; group.add(mesh) }
  group.traverse((o) => { if (o.material === tar) o.material.side = THREE.DoubleSide; if (o.material === plain || o.material === wallMat || o.material === glow) o.material.side = THREE.DoubleSide })
  group.userData.P = P
  return group
}

export function roadMesh(road, from, count) {
  const pts = road.points.slice(from, from + count + 1), P = pts[0].d.map((v) => v * R), b = new Build((x, y, z) => [x, y, z])
  const edge = pts.map((p, i) => { // left, right and middle of the road at every point, square to the way it runs
    const k = from + i, a = road.points[Math.max(0, k - 1)].d, z = road.points[Math.min(road.points.length - 1, k + 1)].d
    const side = E.unit(E.cross([z[0] - a[0], z[1] - a[1], z[2] - a[2]], p.d))
    return (o, y) => [0, 1, 2].map((q) => p.d[q] * (R + p.h + y) + side[q] * o - P[q])
  })
  const mix = (p, q, t) => p.map((v, i) => v + (q[i] - v) * t)
  for (let i = 0; i < edge.length - 1; i++) {
    const A = edge[i], B = edge[i + 1]
    b.quad(A(4.2, 0.1), A(-4.2, 0.1), B(-4.2, 0.1), B(4.2, 0.1), '#55535b')
    for (const o of [3.8, -3.8]) b.quad(A(o + 0.08, 0.13), A(o - 0.08, 0.13), B(o - 0.08, 0.13), B(o + 0.08, 0.13), '#e6e1d2')
    for (let k = 0; k < 6; k++) b.quad(mix(A(0.1, 0.13), B(0.1, 0.13), k / 6), mix(A(-0.1, 0.13), B(-0.1, 0.13), k / 6), mix(A(-0.1, 0.13), B(-0.1, 0.13), (k + 0.45) / 6), mix(A(0.1, 0.13), B(0.1, 0.13), (k + 0.45) / 6), '#f0c94c')
  }
  const m = b.mesh(tar)
  m.castShadow = false; tar.side = THREE.DoubleSide
  m.userData.P = P
  return m
}
