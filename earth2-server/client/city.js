// Builds cities, villages and roads from the plans in shared/earth.js.
import * as THREE from 'three'
import * as E from '../shared/earth.js'
import { shine } from './models.js'
import { PLACES } from '../shared/items.js'

const R = E.RADIUS
const tile = (draw, w = 64, h = 64) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t }
const walls = tile((g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.fillStyle = '#5b7288'; g.fillRect(14, 14, 36, 34); g.fillStyle = '#86a3ba'; g.fillRect(14, 14, 36, 10); g.fillStyle = '#e4e4e4'; g.fillRect(30, 14, 4, 34); g.fillStyle = '#d0d0d0'; g.fillRect(0, 60, w, 4) })
const lit = tile((g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); const on = [1, 0, 1, 1, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 1]; on.forEach((v, i) => { if (v) { g.fillStyle = i % 3 ? '#ffd98a' : '#fff1c9'; g.fillRect((i % 4) * 64 + 14, Math.floor(i / 4) * 64 + 14, 36, 34) } }) }, 256, 256)
const panes = tile((g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.fillRect(14, 14, 16, 34); g.fillRect(34, 14, 16, 34) }) // only the glass reflects
export const wallMat = new THREE.MeshPhongMaterial({ specularMap: panes, specular: '#555b66', shininess: 90, reflectivity: 0.62, combine: THREE.MixOperation, map: walls, vertexColors: true, emissiveMap: lit, emissive: '#ffffff', emissiveIntensity: 0 })
lit.repeat.set(0.25, 0.25)
const plain = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })
export const tar = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 60, specular: '#3a3d44', reflectivity: 0, combine: THREE.MixOperation }) // roads shine when wet
const signs = tile((g, w, h) => { Object.entries(PLACES).forEach(([k, name], i) => { g.fillStyle = { shop: '#17805f', cafe: '#b5532a', clinic: '#c23b46', wear: '#7a3f9d', home: '#5b4a3a' }[k]; g.fillRect(0, i * 64, w, 64); g.fillStyle = '#fff'; g.font = '600 42px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(name, w / 2, i * 64 + 34) }) }, 256, 320)
const signMat = new THREE.MeshBasicMaterial({ map: signs, side: THREE.DoubleSide })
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
  // One outside wall. With a door, the wall leaves a gap for it.
  wall(b, side) {
    const [nx, nz] = E.ladderSide(side), long = nx ? b.d : b.w, off = (nx ? b.w : b.d) / 2, n = Math.max(1, Math.round(long / 3.2)), up = b.h / 3.2, G = 0.85, H = 2.35
    const at = (t, y) => (nx ? [b.x + nx * off, y, b.z + t] : [b.x + t, y, b.z + nz * off]), u = (t) => ((t + long / 2) / long) * n
    const part = (t0, t1, y0, y1) => this.quad(at(t0, y0), at(t1, y0), at(t1, y1), at(t0, y1), b.color, [u(t0), (y0 / b.h) * up, u(t1), (y1 / b.h) * up])
    if (side !== b.door) return part(-long / 2, long / 2, 0, b.h)
    part(-long / 2, -G, 0, b.h); part(G, long / 2, 0, b.h); part(-G, G, H, b.h)
  }
  cone(x, y, z, r0, r1, h, color, n = 9, open = null, half = 0) { for (let i = 0; i < n; i++) { let a = (i / n) * 6.2832, b = ((i + 1) / n) * 6.2832; if (open !== null) { const w = (6.2832 - half * 2) / n; a = open + half + i * w; b = a + w } this.quad([x + Math.cos(b) * r0, y, z + Math.sin(b) * r0], [x + Math.cos(a) * r0, y, z + Math.sin(a) * r0], [x + Math.cos(a) * r1, y + h, z + Math.sin(a) * r1], [x + Math.cos(b) * r1, y + h, z + Math.sin(b) * r1], color) } }
  mesh(mat) {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
    g.computeVertexNormals()
    const m = new THREE.Mesh(g, mat)
    m.castShadow = m.receiveShadow = true
    return m
  }
}

// Everything inside a ground floor: floor, ceiling, plastered walls, and what makes it a shop or a home.
function furnish(solid, sign, b) {
  const w = b.w / 2 - 0.25, d = b.d / 2 - 0.25, T = E.ROOM, [nx, nz] = E.ladderSide(b.door), paint = { shop: '#e9e2cf', cafe: '#e8c9a4', clinic: '#e6f0f2', wear: '#efe3ee', home: '#e3d8c6' }[b.kind], floor = { shop: '#a8896a', cafe: '#7c5a40', clinic: '#cfd8da', wear: '#b08d6c', home: '#9c7650' }[b.kind]
  const p = (x, y, z) => [b.x + x, y, b.z + z]
  solid.quad(p(-w, 0.03, -d), p(w, 0.03, -d), p(w, 0.03, d), p(-w, 0.03, d), floor); solid.quad(p(-w, T, -d), p(w, T, -d), p(w, T, d), p(-w, T, d), '#f4efe6')
  for (let s = 0; s < 4; s++) {
    const [ax, az] = E.ladderSide(s), long = ax ? d : w, at = ax ? w : d, q = (t, y) => (ax ? p(ax * at, y, t) : p(t, y, az * at)), part = (t0, t1, y0, y1) => solid.quad(q(t0, y0), q(t1, y0), q(t1, y1), q(t0, y1), paint)
    if (s !== b.door) { part(-long, long, 0, T); continue }
    part(-long, -0.85, 0, T); part(0.85, long, 0, T); part(-0.85, 0.85, 2.35, T)
    const o = (t, y, k) => (ax ? [b.x + ax * (b.w / 2 + k), y, b.z + t] : [b.x + t, y, b.z + az * (b.d / 2 + k)]) // frame and sign outside
    for (const t of [-0.92, 0.92]) solid.quad(o(t - 0.08, 0, 0.03), o(t + 0.08, 0, 0.03), o(t + 0.08, 2.45, 0.03), o(t - 0.08, 2.45, 0.03), '#4a3426')
    if (b.kind !== 'home') { const v = { shop: 0, cafe: 1, clinic: 2, wear: 3 }[b.kind], f = ax ? ax : -az; sign.quad(o(-1.5 * f, 2.5, 0.12), o(1.5 * f, 2.5, 0.12), o(1.5 * f, 3.15, 0.12), o(-1.5 * f, 3.15, 0.12), '#fff', [0, 1 - (v + 1) / 5, 1, 1 - v / 5]) }
  }
  // Furniture stands along the back wall, facing the door. u runs away from the door, v runs sideways.
  const deep = nx ? w : d, wide = nx ? d : w, put = (u, v, y, du, h, dv, color) => solid.box(b.x + (nx ? -nx * u : v), y, b.z + (nx ? v : -nz * u), nx ? du : dv, h, nx ? dv : du, color)
  if (b.kind === 'home') {
    put(deep - 1.15, -wide + 1, 0, 2.1, 0.4, 1.6, '#7a5236'); put(deep - 1.15, -wide + 1, 0.4, 2, 0.18, 1.5, '#e8e4da'); put(deep - 1.45, -wide + 1, 0.58, 1.4, 0.06, 1.52, '#4f7fa8'); put(deep - 0.45, -wide + 1, 0.58, 0.4, 0.12, 1.1, '#fff')
    put(0.4, wide - 1.6, 0.7, 1.1, 0.07, 1.1, '#8a5f3c'); put(0.4, wide - 1.6, 0, 0.12, 0.7, 0.12, '#6b4630'); for (const o of [-0.9, 0.9]) { put(0.4 + o, wide - 1.6, 0, 0.42, 0.45, 0.42, '#a8764a'); put(0.4 + o * 1.2, wide - 1.6, 0.45, 0.06, 0.5, 0.42, '#a8764a') }
    put(deep - 0.3, wide * 0.4, 0, 0.5, 2, 1.7, '#8a6a4a'); put(0, 0, 0.04, 2.4, 0.015, 1.8, '#a8453f')
  } else if (b.kind === 'wear') { // rails of clothes, shelves of shoes, a mirror and a counter
    const C = ['#5329c5', '#e4572e', '#17805f', '#f2b134', '#2f7fd1', '#d64a8a', '#f4f1ea', '#26262b', '#7a2030', '#51617c']
    for (const v of [-0.62, 0.62]) for (const u of [-deep * 0.3, deep * 0.25]) {
      for (const o of [-1.2, 1.2]) put(u + o, v * wide, 0, 0.05, 1.55, 0.05, '#8d9098')
      put(u, v * wide, 1.52, 2.5, 0.04, 0.04, '#8d9098')
      for (let i = 0; i < 11; i++) put(u - 1.05 + i * 0.21, v * wide, 0.68 + (i % 3) * 0.05, 0.1, 0.82 - (i % 3) * 0.05, 0.46, C[(i * 3 + (v > 0 ? 4 : 0) + (u > 0 ? 7 : 0)) % 10])
    }
    put(deep - 1.7, wide * 0.3, 0, 0.6, 1, 2.2, '#7a5236'); put(deep - 1.7, wide * 0.3, 1, 0.72, 0.05, 2.35, '#d8c7a6')
    for (let y = 0.45; y < 2.2; y += 0.55) { put(deep - 0.22, 0, y, 0.36, 0.04, Math.min(7, wide * 1.6), '#a8764a'); for (let i = -6; i <= 6; i++) if (Math.abs(i * 0.5) < wide * 0.75 - 0.2) put(deep - 0.22, i * 0.5, y + 0.04, 0.26, 0.11, 0.13, C[Math.abs(i * 7 + Math.round(y * 5)) % 10]) }
    put(-deep + 0.9, wide - 0.12, 0.25, 1, 2, 0.05, '#6b4a32'); put(-deep + 0.9, wide - 0.16, 0.32, 0.86, 1.86, 0.03, '#c9dbe6')
  } else {
    put(deep - 2.2, 0, 0, 0.6, 1, Math.min(6, wide * 1.3), b.kind === 'clinic' ? '#f7fafa' : '#8a5f3c'); put(deep - 2.2, 0, 1, 0.75, 0.06, Math.min(6.2, wide * 1.35), '#d8c7a6')
    for (let y = 0.5; y < 2.3; y += 0.6) { put(deep - 0.25, 0, y, 0.4, 0.05, Math.min(7, wide * 1.6), '#6b4a32'); for (let i = -4; i <= 4; i++) if (Math.abs(i * 0.75) < Math.min(3.3, wide * 0.75)) put(deep - 0.25, i * 0.75, y + 0.05, 0.22, 0.2 + ((i * i + y * 7) % 3) * 0.07, 0.4, b.kind === 'clinic' ? ['#fff', '#c23b46', '#7fb5c4'][Math.abs(i) % 3] : ['#c9553f', '#e0b04a', '#4f8a5f', '#4f7fa8'][Math.abs(i + Math.round(y)) % 4]) }
    if (b.kind === 'cafe') for (const v of [-1, 1]) for (const u of [-deep * 0.35, deep * 0.12]) { put(u, v * wide * 0.55, 0.7, 0.9, 0.06, 0.9, '#5b3d2a'); put(u, v * wide * 0.55, 0, 0.1, 0.7, 0.1, '#3b2a20'); for (const o of [-0.8, 0.8]) put(u + o, v * wide * 0.55, 0, 0.38, 0.45, 0.38, '#b5532a') }
    if (b.kind === 'clinic') { put(0, wide - 0.9, 0, 2, 0.6, 0.95, '#cfd8da'); put(0, wide - 0.9, 0.6, 2, 0.14, 0.9, '#fff') }
  }
}
export const reflect = () => { wallMat.envMap = shine.map; wallMat.needsUpdate = true }

export function cityMesh(c) {
  const P = c.d.map((v) => v * R), plan = E.plan(c), group = new THREE.Group(), S = E.STREET, W = E.ROAD
  const place = (x, y, z) => { const d = E.fromLocal(c, x, z), r = R + c.base + y; return [d[0] * r - P[0], d[1] * r - P[1], d[2] * r - P[2]] }
  const wall = new Build(place), solid = new Build(place), road = new Build(place), lamp = new Build(place), sign = new Build(place)
  for (const b of plan.boxes) {
    for (let i = 0; i < 4; i++) wall.wall(b, i)
    furnish(solid, sign, b)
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
      solid.cone(h.x, 0, h.z, h.r, h.r * 0.96, 2.1, '#b98a5a', 14, h.dir, 0.8 / h.r); solid.cone(h.x, 2, h.z, h.r + 0.7, 0.05, 2.3, '#cda85f'); solid.cone(h.x, 1.9, h.z, h.r + 0.7, h.r + 0.7, 0.14, '#a98343')
      const dx = Math.cos(h.dir), dz = Math.sin(h.dir)
      solid.box(h.x - dx * h.r * 0.55, 0, h.z - dz * h.r * 0.55, 1.2, 0.35, 1.2, '#8a5a3c'); solid.box(h.x - dx * h.r * 0.55, 0.35, h.z - dz * h.r * 0.55, 1.1, 0.1, 1.1, '#c9553f')
      if (h.kind !== 'home') { const v = { shop: 0, clinic: 2 }[h.kind], o = 0.9, y = 2.15, q = (t, yy) => [h.x + dx * (h.r + 0.5) - dz * t, yy, h.z + dz * (h.r + 0.5) + dx * t]; sign.quad(q(-o, y), q(o, y), q(o, y + 0.45), q(-o, y + 0.45), '#fff', [0, 1 - (v + 1) / 5, 1, 1 - v / 5]) }
    }
    for (const at of [0]) for (const along of [true, false]) for (let t = -c.r; t < c.r; t += 12) { const q = (u, v) => (along ? [v, 0.05, u] : [u, 0.06, v]); along ? road.quad(q(t, 2), q(t, -2), q(t + 12, -2), q(t + 12, 2), '#a88a5d') : road.quad(q(t, -2), q(t, 2), q(t + 12, 2), q(t + 12, -2), '#a88a5d') }
    for (let i = 0; i < 9; i++) solid.box(Math.cos(i * 0.7) * 1.7, 0, Math.sin(i * 0.7) * 1.7, 0.5, 0.35, 0.5, '#8f8a94')
    lamp.cone(0, 0.1, 0, 0.6, 0.05, 1.2, '#fff', 6)
    for (let i = 0; i < 40; i++) { const a = (i / 40) * 6.2832; if (Math.min(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))) < 0.09) continue; solid.box(Math.cos(a) * (c.r - 2), 0, Math.sin(a) * (c.r - 2), 0.18, 1.2, 0.18, '#8a6238') }
  }
  for (const [b, m] of [[wall, wallMat], [solid, plain], [road, tar], [lamp, glow], [sign, signMat]]) if (b.pos.length) { const mesh = b.mesh(m); if (b === road) mesh.castShadow = false; group.add(mesh) }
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
