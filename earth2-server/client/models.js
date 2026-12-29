// Every object on the planet, built from simple shapes so nothing has to be downloaded.
import * as THREE from 'three'
import { Geo, T } from './gfx.js'
import { B } from './human.js'

function merge(parts) {
  const pos = [], nor = [], col = [], c = new THREE.Color()
  for (const [geo, color, x = 0, y = 0, z = 0, rx = 0, rz = 0] of parts) {
    const g = (geo.index ? geo.toNonIndexed() : geo).clone()
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, rz)), new THREE.Vector3(1, 1, 1)))
    g.computeVertexNormals()
    pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array)
    c.set(color)
    for (let i = 0; i < g.attributes.position.count; i++) col.push(c.r, c.g, c.b)
  }
  const out = new THREE.BufferGeometry()
  for (const [k, a] of [['position', pos], ['normal', nor], ['color', col]]) out.setAttribute(k, new THREE.Float32BufferAttribute(a, 3))
  return out
}
const ball = (r, d = 1) => new THREE.IcosahedronGeometry(r, d)
const cone = (r, h, n = 7) => new THREE.ConeGeometry(r, h, n)
const rod = (a, b, h, n = 6) => new THREE.CylinderGeometry(a, b, h, n)
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z)

const old = {
  broadleaf: merge([[rod(0.12, 0.2, 1.4), '#7a5236', 0, 0.6], [ball(0.85), '#5fae4c', 0, 1.9], [ball(0.6), '#77c25a', 0.45, 2.35, 0.2], [ball(0.5), '#4d9a42', -0.45, 1.6, -0.25]]),
  conifer: merge([[rod(0.1, 0.17, 1), '#6b4a34', 0, 0.4], [cone(0.9, 1.4), '#2f7355', 0, 1.4], [cone(0.7, 1.2), '#3b8562', 0, 2.1], [cone(0.45, 1), '#4b9a72', 0, 2.8]]),
  cactus: merge([[rod(0.2, 0.22, 1.7, 8), '#4f9a5b', 0, 0.8], [ball(0.2), '#4f9a5b', 0, 1.65], [rod(0.11, 0.11, 0.45), '#5aa866', 0.32, 0.9, 0, 0, 1.57], [rod(0.11, 0.11, 0.6), '#5aa866', 0.5, 1.15], [rod(0.1, 0.1, 0.4), '#5aa866', -0.3, 0.65, 0, 0, 1.57], [rod(0.1, 0.1, 0.45), '#5aa866', -0.46, 0.84]]),
  tree: merge([[rod(0.14, 0.22, 1.5), '#8a5a3b', 0, 0.7], [ball(0.95), '#f08fb0', 0, 2.1], [ball(0.6), '#f7b3c8', 0.55, 2.5, 0.1], [ball(0.55), '#e2739a', -0.5, 1.8, 0.3]]),
  fire: merge([[rod(0.07, 0.07, 1), '#5b3a26', 0, 0.12, 0, 1.4, 0.7], [rod(0.07, 0.07, 1), '#6b4630', 0, 0.12, 0, 1.4, -0.7], [cone(0.3, 0.9, 6), '#ff7a2e', 0, 0.55], [cone(0.17, 0.6, 5), '#ffd64f', 0.05, 0.45, 0.14], ...[0, 1, 2, 3, 4, 5].map((i) => [ball(0.14, 0), '#8f8a94', Math.cos(i * 1.05) * 0.6, 0.05, Math.sin(i * 1.05) * 0.6])]),
  cairn: merge([[ball(0.48, 0), '#8f8a94', 0, 0.22], [ball(0.36, 0), '#a9a4ac', 0.04, 0.72], [ball(0.26, 0), '#7e7985', -0.03, 1.12], [ball(0.16, 0), '#c4c0c6', 0.02, 1.42]]),
  flower: merge([...[[0, 0], [0.32, 0.14], [-0.24, 0.22], [0.08, -0.3]].flatMap(([x, z], i) => [[rod(0.025, 0.03, 0.5, 4), '#4d9a42', x, 0.22, z], [ball(0.13, 0), ['#e4572e', '#f2b134', '#d64a8a', '#ffffff'][i], x, 0.52, z]])]),
  palm: merge([[rod(0.1, 0.17, 2.6), '#8a6a48', 0, 1.2], ...[0, 1, 2, 3, 4, 5].map((i) => [cone(0.32, 1.9, 4), i % 2 ? '#3f9a45' : '#54ad4f', Math.cos(i * 1.047) * 0.75, 2.45, Math.sin(i * 1.047) * 0.75, Math.sin(i * 1.047) * 1.9, -Math.cos(i * 1.047) * 1.9]), [ball(0.45), '#358a3f', 0, 2.55]]),
  acacia: merge([[rod(0.09, 0.16, 1.7), '#6f5236', 0, 0.8], [new THREE.CylinderGeometry(1.5, 1.1, 0.35, 8), '#8ea24a', 0, 1.8], [new THREE.CylinderGeometry(0.8, 1.2, 0.3, 7), '#9db556', 0.2, 2.1]]),
  rock: merge([[ball(0.85, 0), '#8f8a94', 0, 0.35], [ball(0.5, 0), '#a5a0a8', 0.6, 0.2, 0.3]]),
  iron: merge([[ball(0.8, 0), '#77717a', 0, 0.35], ...[[0.45, 0.65, 0.35], [-0.4, 0.75, 0.2], [0.1, 0.9, -0.35], [-0.2, 0.4, 0.65]].map(([x, y, z]) => [ball(0.2, 0), '#c8643c', x, y, z])]),
  tent: merge([[new THREE.CylinderGeometry(0.05, 1.9, 1.9, 4, 1), '#d98a3d', 0, 0.95], [new THREE.CylinderGeometry(0.03, 0.62, 1.25, 3, 1), '#4a2f1e', 0, 0.6, 0.93], [rod(0.03, 0.03, 0.4), '#6b4630', 0, 2]]),
  log: merge([[rod(0.12, 0.13, 0.8, 9), '#8a5f3c', 0, 0.13, 0, 0, 1.57], [rod(0.11, 0.12, 0.8, 9), '#7a5236', 0, 0.13, 0.26, 0, 1.57], [rod(0.11, 0.12, 0.8, 9), '#96704a', 0, 0.35, 0.13, 0, 1.57]]),
  stones: merge([[ball(0.18, 0), '#9a95a0', 0, 0.12], [ball(0.14, 0), '#b3aeb6', 0.25, 0.1, 0.08], [ball(0.12, 0), '#86818c', -0.05, 0.1, 0.25]]),
  ore: merge([[ball(0.17, 0), '#77717a', 0, 0.12], [ball(0.1, 0), '#d2703f', 0.1, 0.22, 0.05], [ball(0.13, 0), '#c8643c', 0.22, 0.1, 0.1]]),
  food: merge([[ball(0.13, 1), '#c4473a', 0, 0.12], [ball(0.11, 1), '#a8342c', 0.18, 0.1, 0.05], [rod(0.02, 0.02, 0.3), '#efe6d6', -0.08, 0.14, 0.05, 0, 1.3]]),
  sack: merge([[ball(0.2, 1), '#b08a58', 0, 0.18], [cone(0.1, 0.16, 6), '#9a7646', 0, 0.4]]),
  bush: merge([[ball(0.55), '#4d9a42', 0, 0.4], [ball(0.4), '#5fae4c', 0.4, 0.35, 0.2], ...[[0.3, 0.75, 0.25], [-0.3, 0.7, 0.2], [0, 0.6, 0.52], [0.6, 0.5, 0.45], [-0.45, 0.4, -0.2], [0.1, 0.85, -0.2]].map(([x, y, z]) => [ball(0.09, 0), '#c62f55', x, y, z])]),
}

const COATS = { fire: T.wood, cairn: T.rock, tent: T.fabric, log: T.bark, stones: T.rock, ore: T.rock, sack: T.fabric }
// The small things people make and drop, dressed in the same pictures as everything else.
export const shapes = Object.fromEntries(['fire', 'cairn', 'flower', 'tent', 'log', 'stones', 'ore', 'food', 'sack'].map((k) => {
  const g = new Geo(), { position: p, normal: n, color: c } = old[k].attributes
  for (let i = 0; i < p.count; i++) { const flat = Math.abs(n.getY(i)) > 0.7; g.point([p.getX(i), p.getY(i), p.getZ(i)], [n.getX(i), n.getY(i), n.getZ(i)], [c.getX(i), c.getY(i), c.getZ(i)].map((v) => Math.sqrt(v) * 255), COATS[k] ?? 0, 0, (flat ? p.getX(i) : p.getX(i) + p.getZ(i)) * 0.6 + 8, (flat ? p.getZ(i) : p.getY(i)) * 0.6 + 8); g.i.push(i) }
  return [k, g.build()]
}))

const mat = (color) => new THREE.MeshLambertMaterial({ color })
export const gloss = (color, reflectivity, shininess = 80) => { const m = new THREE.MeshPhongMaterial({ color, reflectivity, shininess, specular: '#8a8f99' }); void reflectivity; return m }

export function wing(g, open) {
  const u = g.userData
  if (!open) { g.remove(u.wing); u.wing = null; return }
  const sail = new THREE.BufferGeometry(), o = new THREE.Group(), A = [0, 2.5, 1.5], B = [2.9, 2.35, -0.9], C = [0, 2.45, -0.5], D = [-2.9, 2.35, -0.9], U = [0, 2.78, 0.2]
  sail.setAttribute('position', new THREE.Float32BufferAttribute([A, B, U, B, C, U, C, D, U, D, A, U].flat(), 3)); sail.computeVertexNormals()
  const cloth = new THREE.Mesh(sail, new THREE.MeshLambertMaterial({ color: '#e4572e', side: THREE.DoubleSide, flatShading: true })); cloth.castShadow = true; o.add(cloth)
  const bar = (x0, y0, z0, x1, y1, z1) => { const a = new THREE.Vector3(x0, y0, z0), b = new THREE.Vector3(x1, y1, z1), m = new THREE.Mesh(tube(0.018, 0.018, a.distanceTo(b), 5), mat('#c9ced8')); m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.sub(a).normalize()); o.add(m) }
  bar(0, 2.5, 1.5, 2.9, 2.35, -0.9); bar(0, 2.5, 1.5, -2.9, 2.35, -0.9); bar(-0.45, 1.75, 0.75, 0.45, 1.75, 0.75); bar(-0.45, 1.75, 0.75, 0, 2.6, 0.2); bar(0.45, 1.75, 0.75, 0, 2.6, 0.2)
  g.add(o); u.wing = o
}
export function hold(g, what) { // an axe or a fishing rod in the right hand
  const u = g.userData
  if (u.holds === what) return
  u.holds = what
  const hand = u.bones[B.prop]
  if (u.item) { hand.remove(u.item); u.item.traverse((o) => { o.geometry?.dispose(); o.material?.dispose() }); u.item = null }
  if (!what) return
  const o = new THREE.Group(), add = (geo, m, x, y, z, rx = 0) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); q.rotation.x = rx; q.castShadow = true; o.add(q) }
  if (what === 'axe') { add(tube(0.013, 0.016, 0.66), mat('#8a5f3c'), 0, 0, 0.22, Math.PI / 2); add(box(0.022, 0.17, 0.085), gloss('#b9bfc9', 0.35), 0, -0.045, 0.5) }
  else { add(tube(0.004, 0.013, 2.1), mat('#7a5236'), 0, 0, 0.9, Math.PI / 2); add(tube(0.0015, 0.0015, 2.5, 4), mat('#e8e8e8'), 0, -1.14, 1.44, 0.42) }
  hand.add(o); u.item = o
}
const tube = (a, b, h, n = 10) => new THREE.CylinderGeometry(a, b, h, n)
