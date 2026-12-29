// Every object on the planet, built from simple shapes so nothing has to be downloaded.
import * as THREE from 'three'
import { SKINS, SHIRTS } from '../shared/planet.js'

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

export const shapes = {
  broadleaf: merge([[rod(0.12, 0.2, 1.4), '#7a5236', 0, 0.6], [ball(0.85), '#5fae4c', 0, 1.9], [ball(0.6), '#77c25a', 0.45, 2.35, 0.2], [ball(0.5), '#4d9a42', -0.45, 1.6, -0.25]]),
  conifer: merge([[rod(0.1, 0.17, 1), '#6b4a34', 0, 0.4], [cone(0.9, 1.4), '#2f7355', 0, 1.4], [cone(0.7, 1.2), '#3b8562', 0, 2.1], [cone(0.45, 1), '#4b9a72', 0, 2.8]]),
  cactus: merge([[rod(0.2, 0.22, 1.7, 8), '#4f9a5b', 0, 0.8], [ball(0.2), '#4f9a5b', 0, 1.65], [rod(0.11, 0.11, 0.45), '#5aa866', 0.32, 0.9, 0, 0, 1.57], [rod(0.11, 0.11, 0.6), '#5aa866', 0.5, 1.15], [rod(0.1, 0.1, 0.4), '#5aa866', -0.3, 0.65, 0, 0, 1.57], [rod(0.1, 0.1, 0.45), '#5aa866', -0.46, 0.84]]),
  tree: merge([[rod(0.14, 0.22, 1.5), '#8a5a3b', 0, 0.7], [ball(0.95), '#f08fb0', 0, 2.1], [ball(0.6), '#f7b3c8', 0.55, 2.5, 0.1], [ball(0.55), '#e2739a', -0.5, 1.8, 0.3]]),
  fire: merge([[rod(0.07, 0.07, 1), '#5b3a26', 0, 0.12, 0, 1.4, 0.7], [rod(0.07, 0.07, 1), '#6b4630', 0, 0.12, 0, 1.4, -0.7], [cone(0.3, 0.9, 6), '#ff7a2e', 0, 0.55], [cone(0.17, 0.6, 5), '#ffd64f', 0.05, 0.45, 0.14], ...[0, 1, 2, 3, 4, 5].map((i) => [ball(0.14, 0), '#8f8a94', Math.cos(i * 1.05) * 0.6, 0.05, Math.sin(i * 1.05) * 0.6])]),
  cairn: merge([[ball(0.48, 0), '#8f8a94', 0, 0.22], [ball(0.36, 0), '#a9a4ac', 0.04, 0.72], [ball(0.26, 0), '#7e7985', -0.03, 1.12], [ball(0.16, 0), '#c4c0c6', 0.02, 1.42]]),
  flower: merge([...[[0, 0], [0.32, 0.14], [-0.24, 0.22], [0.08, -0.3]].flatMap(([x, z], i) => [[rod(0.025, 0.03, 0.5, 4), '#4d9a42', x, 0.22, z], [ball(0.13, 0), ['#e4572e', '#f2b134', '#d64a8a', '#ffffff'][i], x, 0.52, z]])]),
  creature: merge([[ball(0.42), '#ffffff', 0, 0.62, 0], [ball(0.34), '#ffffff', 0, 0.6, -0.28], [ball(0.27), '#ffffff', 0, 0.95, 0.42], [cone(0.08, 0.24, 4), '#e8e0d8', 0.14, 1.22, 0.36], [cone(0.08, 0.24, 4), '#e8e0d8', -0.14, 1.22, 0.36], [ball(0.05, 0), '#1d1433', 0.12, 1, 0.66], [ball(0.05, 0), '#1d1433', -0.12, 1, 0.66], ...[[0.2, 0.2], [-0.2, 0.2], [0.2, -0.35], [-0.2, -0.35]].map(([x, z]) => [rod(0.08, 0.07, 0.5, 5), '#cfc4ba', x, 0.2, z])]),
}

const mat = (color) => new THREE.MeshLambertMaterial({ color })
export function makePerson(p) {
  const g = new THREE.Group(), body = new THREE.Group()
  const skin = mat(SKINS[p.skin] ?? SKINS[0]), shirt = mat(SHIRTS[p.shirt] ?? SHIRTS[0]), dark = mat('#2c2440')
  const add = (parent, geo, m, x, y, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; parent.add(o); return o }
  add(body, new THREE.CapsuleGeometry(0.27, 0.42, 4, 10), shirt, 0, 0.98)
  add(body, ball(0.25, 2), skin, 0, 1.62)
  add(body, new THREE.SphereGeometry(0.27, 12, 8, 0, 6.3, 0, 1.45), dark, 0, 1.66, -0.02)
  add(body, ball(0.032, 0), dark, 0.09, 1.62, 0.235); add(body, ball(0.032, 0), dark, -0.09, 1.62, 0.235)
  const limb = (x, y, len, m, w) => { const j = new THREE.Group(); j.position.set(x, y, 0); add(j, box(w, len, w), m, 0, -len / 2); body.add(j); return j }
  const parts = { legL: limb(0.13, 0.68, 0.66, dark, 0.17), legR: limb(-0.13, 0.68, 0.66, dark, 0.17), armL: limb(0.3, 1.24, 0.56, skin, 0.12), armR: limb(-0.3, 1.24, 0.56, skin, 0.12) }
  g.add(body)
  g.userData = { body, ...parts, stride: 0, emote: null, until: 0 }
  return g
}
export function animatePerson(g, t, dt, moving, airborne) {
  const u = g.userData, on = u.emote && t < u.until && !moving ? u.emote : null
  u.stride += dt * 10
  const swing = moving && !airborne ? Math.sin(u.stride) * 0.75 : 0
  let legL = swing, legR = -swing, armL = -swing, armR = swing, zL = 0.12, zR = -0.12, y = 0, spin = 0
  if (airborne) { legL = 0.5; legR = -0.3; zL = 1.2; zR = -1.2 }
  if (on === 'wave') zR = -2.6 + Math.sin(t * 11) * 0.35
  if (on === 'dance') { y = Math.abs(Math.sin(t * 7)) * 0.2; spin = Math.sin(t * 3.5) * 0.9; zL = 1.7 + Math.sin(t * 7) * 0.9; zR = -1.7 + Math.sin(t * 7) * 0.9; legL = Math.sin(t * 7) * 0.4; legR = -legL }
  if (on === 'sit') { y = -0.55; legL = legR = -1.5; armL = armR = -0.4 }
  const k = Math.min(1, dt * 14)
  const to = (o, a, v) => { o.rotation[a] += (v - o.rotation[a]) * k }
  to(u.legL, 'x', legL); to(u.legR, 'x', legR); to(u.armL, 'x', armL); to(u.armR, 'x', armR); to(u.armL, 'z', zL); to(u.armR, 'z', zR); to(u.body, 'y', spin)
  u.body.position.y += (y - u.body.position.y) * k
}
