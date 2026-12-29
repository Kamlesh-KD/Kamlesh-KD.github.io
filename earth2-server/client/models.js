// Every object on the planet, built from simple shapes so nothing has to be downloaded.
import * as THREE from 'three'
import { SKINS, SHIRTS } from '../shared/earth.js'
import { ANIMALS, VEHICLES } from '../shared/species.js'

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
  palm: merge([[rod(0.1, 0.17, 2.6), '#8a6a48', 0, 1.2], ...[0, 1, 2, 3, 4, 5].map((i) => [cone(0.32, 1.9, 4), i % 2 ? '#3f9a45' : '#54ad4f', Math.cos(i * 1.047) * 0.75, 2.45, Math.sin(i * 1.047) * 0.75, Math.sin(i * 1.047) * 1.9, -Math.cos(i * 1.047) * 1.9]), [ball(0.45), '#358a3f', 0, 2.55]]),
  acacia: merge([[rod(0.09, 0.16, 1.7), '#6f5236', 0, 0.8], [new THREE.CylinderGeometry(1.5, 1.1, 0.35, 8), '#8ea24a', 0, 1.8], [new THREE.CylinderGeometry(0.8, 1.2, 0.3, 7), '#9db556', 0.2, 2.1]]),
  rock: merge([[ball(0.85, 0), '#8f8a94', 0, 0.35], [ball(0.5, 0), '#a5a0a8', 0.6, 0.2, 0.3]]),
  iron: merge([[ball(0.8, 0), '#77717a', 0, 0.35], ...[[0.45, 0.65, 0.35], [-0.4, 0.75, 0.2], [0.1, 0.9, -0.35], [-0.2, 0.4, 0.65]].map(([x, y, z]) => [ball(0.2, 0), '#c8643c', x, y, z])]),
  bush: merge([[ball(0.55), '#4d9a42', 0, 0.4], [ball(0.4), '#5fae4c', 0.4, 0.35, 0.2], ...[[0.3, 0.75, 0.25], [-0.3, 0.7, 0.2], [0, 0.6, 0.52], [0.6, 0.5, 0.45], [-0.45, 0.4, -0.2], [0.1, 0.85, -0.2]].map(([x, y, z]) => [ball(0.09, 0), '#c62f55', x, y, z])]),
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
// How people move, by what they are doing: 0 still, 1 walk, 2 run, 3 swim, 4 in the air, 5 climb, 6 down, 7 ride, 8 wave, 9 strike, 10 sit, 11 dance
export function animatePerson(g, t, dt, doing) {
  const u = g.userData, k = Math.min(1, dt * 14), run = doing === 2
  u.stride += dt * (run ? 13 : 8.5)
  const s = Math.sin(u.stride), amp = run ? 1.05 : 0.6
  let legL = 0, legR = 0, armL = 0, armR = 0, zL = 0.12, zR = -0.12, y = 0, tilt = 0, spin = 0
  if (doing === 1 || run) { legL = s * amp; legR = -s * amp; armL = -s * amp; armR = s * amp; tilt = run ? 0.16 : 0.04; y = Math.abs(Math.cos(u.stride)) * 0.05 }
  if (doing === 3) { tilt = 1.25; y = 0.55; legL = s * 0.4; legR = -s * 0.4; armL = -2.4 + s * 0.9; armR = -2.4 - s * 0.9 }
  if (doing === 4) { legL = 0.5; legR = -0.3; zL = 1.1; zR = -1.1 }
  if (doing === 5) { armL = -2.6 + s * 0.4; armR = -2.6 - s * 0.4; legL = -0.5 + s * 0.4; legR = -0.5 - s * 0.4 }
  if (doing === 6) { tilt = -1.5; y = 0.2; zL = 0.9; zR = -0.7 }
  if (doing === 7) { y = -0.5; legL = legR = -1.45; armL = armR = -1.15 }
  if (doing === 8) zR = -2.6 + Math.sin(t * 11) * 0.35
  if (doing === 9) { armR = -2.2 + ((t * 2.4) % 1) * 2.4; tilt = 0.12 }
  if (doing === 10) { y = -0.55; legL = legR = -1.5; armL = armR = -0.4 }
  if (doing === 11) { y = Math.abs(Math.sin(t * 7)) * 0.2; spin = Math.sin(t * 3.5) * 0.9; zL = 1.7 + Math.sin(t * 7) * 0.9; zR = -1.7 + Math.sin(t * 7) * 0.9; legL = Math.sin(t * 7) * 0.4; legR = -legL }
  const to = (o, a, v) => { o.rotation[a] += (v - o.rotation[a]) * k }
  to(u.legL, 'x', legL); to(u.legR, 'x', legR); to(u.armL, 'x', armL); to(u.armR, 'x', armR); to(u.armL, 'z', zL); to(u.armR, 'z', zR); to(u.body, 'x', tilt); to(u.body, 'y', spin)
  u.body.position.y += (y - u.body.position.y) * k
}
export function giveAxe(g) {
  if (g.userData.axe) return
  const o = new THREE.Group(), add = (geo, c, x, y, z) => { const m = new THREE.Mesh(geo, mat(c)); m.position.set(x, y, z); o.add(m) }
  add(box(0.05, 0.05, 0.75), '#7a5236', 0, 0, 0.25); add(box(0.04, 0.24, 0.16), '#b9bfc9', 0, -0.06, 0.58)
  o.position.set(0, -0.54, 0); g.userData.armR.add(o); g.userData.axe = o
}

export function makeAnimal(k) {
  const a = ANIMALS[k], g = new THREE.Group(), body = new THREE.Group(), main = mat(a.color), other = mat(a.patch ?? new THREE.Color(a.color).multiplyScalar(0.72)), dark = mat('#1d1820'), legs = []
  const add = (geo, m, x, y, z, rx = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.x = rx; o.castShadow = true; body.add(o); return o }
  const leg = (x, y, z, len, w) => { const j = new THREE.Group(); j.position.set(x, y, z); const o = new THREE.Mesh(box(w, len, w), a.trunk || a.upright ? main : other); o.position.y = -len / 2; o.castShadow = true; j.add(o); body.add(j); legs.push(j) }
  if (k === 'penguin') {
    add(new THREE.CapsuleGeometry(0.32, 0.5, 4, 10), main, 0, 0.75, 0); add(new THREE.CapsuleGeometry(0.26, 0.42, 4, 10), other, 0, 0.7, 0.1); add(ball(0.22, 2), main, 0, 1.32, 0.02); add(cone(0.07, 0.24, 5), mat('#f2a03a'), 0, 1.3, 0.28, 1.57)
    leg(0.13, 0.22, 0.05, 0.2, 0.14); leg(-0.13, 0.22, 0.05, 0.2, 0.14); add(box(0.08, 0.5, 0.2), main, 0.36, 0.8, 0); add(box(0.08, 0.5, 0.2), main, -0.36, 0.8, 0)
  } else if (a.upright) { // kangaroo
    add(new THREE.CapsuleGeometry(0.3, 0.55, 4, 9), main, 0, 0.95, 0, 0.35); add(ball(0.2, 1), main, 0, 1.6, 0.3); add(ball(0.12, 1), other, 0, 1.54, 0.48); add(cone(0.06, 0.34, 5), main, 0.09, 1.88, 0.25); add(cone(0.06, 0.34, 5), main, -0.09, 1.88, 0.25); add(cone(0.14, 1.3, 6), main, 0, 0.42, -0.7, -1.95)
    leg(0.2, 0.75, -0.05, 0.75, 0.17); leg(-0.2, 0.75, -0.05, 0.75, 0.17); add(box(0.08, 0.4, 0.08), main, 0.2, 1.1, 0.4, -0.7); add(box(0.08, 0.4, 0.08), main, -0.2, 1.1, 0.4, -0.7)
  } else {
    const cat = a.bite && !k.includes('bear'), thick = a.trunk ? 0.5 : k.includes('bear') ? 0.42 : cat ? 0.25 : 0.33, H = a.trunk ? 0.72 : cat ? 0.55 : 0.68
    add(new THREE.CapsuleGeometry(thick, 0.75, 4, 10), main, 0, H + thick * 0.7, 0, Math.PI / 2)
    if (a.patch) for (const z of [-0.4, -0.13, 0.14, 0.41]) { const ring = new THREE.Mesh(new THREE.TorusGeometry(thick * 0.99, 0.045, 5, 14), other); ring.position.set(0, H + thick * 0.7, z); body.add(ring) }
    const neck = cat || a.trunk || k.includes('bear') ? 0.12 : 0.42, hy = H + thick + neck, hz = 0.78 + (a.trunk ? 0.15 : 0)
    if (neck > 0.2) add(rod(0.13, 0.19, 0.62), main, 0, H + thick + 0.12, 0.62, 0.5)
    if (k === 'lion') add(ball(0.36, 1), other, 0, hy, hz - 0.1)
    add(ball(a.trunk ? 0.38 : 0.22, 1), main, 0, hy, hz); add(box(0.2, 0.18, 0.3), a.trunk ? main : other, 0, hy - 0.05, hz + 0.24)
    for (const x of [0.1, -0.1]) { add(ball(0.03, 0), dark, x, hy + 0.06, hz + 0.2); add(a.trunk ? box(0.05, 0.5, 0.42) : cone(0.07, 0.2, 4), main, x * (a.trunk ? 4 : 1.3), hy + (a.trunk ? 0 : 0.24), hz - 0.06) }
    if (a.trunk) { add(rod(0.07, 0.14, 0.9), main, 0, hy - 0.45, hz + 0.45, -0.25); for (const x of [0.16, -0.16]) add(cone(0.05, 0.5, 5), mat('#f3ecd8'), x, hy - 0.25, hz + 0.5, 1.2) }
    if (a.horns) for (const x of [0.12, -0.12]) { add(rod(0.025, 0.04, 0.5, 5), mat('#c9b48e'), x * 1.6, hy + 0.42, hz - 0.08); add(rod(0.02, 0.025, 0.28, 5), mat('#c9b48e'), x * 2.3, hy + 0.5, hz, 0.7) }
    if (a.hump) add(ball(0.32, 1), main, 0, H + thick * 2 + 0.05, -0.05)
    add(rod(0.03, 0.05, cat ? 0.7 : 0.45, 5), main, 0, H + thick * 0.8, -0.85, cat ? 1 : 0.35)
    for (const [x, z] of [[0.19, 0.45], [-0.19, 0.45], [0.19, -0.45], [-0.19, -0.45]]) leg(x * (thick / 0.33), H + 0.05, z, H + 0.05, a.trunk ? 0.26 : 0.13)
  }
  g.add(body); g.scale.setScalar(a.size); g.userData = { body, legs, stride: Math.random() * 6, size: a.size, hop: a.upright && k !== 'penguin' }
  return g
}
export function animateAnimal(g, dt, doing) {
  const u = g.userData, fast = doing === 2
  u.stride += dt * (fast ? 14 : 6)
  const s = doing === 1 || fast ? Math.sin(u.stride) * (fast ? 0.85 : 0.42) : 0, k = Math.min(1, dt * 10)
  u.legs.forEach((l, i) => { l.rotation.x += ((u.hop ? s : (i === 0 || i === 3 ? s : -s)) - l.rotation.x) * k })
  const down = doing === 6
  u.body.rotation.z += ((down ? 1.5 : 0) - u.body.rotation.z) * k
  u.body.position.y += ((down ? 0.25 : fast ? Math.abs(Math.sin(u.stride * 0.5)) * (u.hop ? 0.7 : 0.14) : 0) - u.body.position.y) * k
}

const PAINTS = ['#c23b2e', '#2f6fb5', '#f0ede6', '#33333b', '#d9a02c', '#3b7d5a', '#8a93a0']
export function makeVehicle(k, color) {
  const g = new THREE.Group(), body = new THREE.Group(), paint = mat(PAINTS[color] ?? PAINTS[0]), glass = mat('#31414f'), dark = mat('#232128'), light = new THREE.MeshBasicMaterial({ color: '#fff3cf' }), rear = new THREE.MeshBasicMaterial({ color: '#d42d2d' }), wheels = []
  const add = (geo, m, x, y, z, rx = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.x = rx; o.castShadow = true; body.add(o); return o }
  const wheel = (x, z, r, w) => { const j = new THREE.Group(); j.position.set(x, r, z); const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 14), dark); o.rotation.z = Math.PI / 2; o.castShadow = true; const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.5, r * 0.5, w + 0.03, 6), mat('#b9bdc6')); hub.rotation.z = Math.PI / 2; const spin = new THREE.Group(); spin.add(o, hub); j.add(spin); g.add(j); wheels.push({ j, spin, r, front: z > 0 }) }
  if (k === 'bike') {
    add(box(0.28, 0.32, 0.9), paint, 0, 0.72, 0.05); add(box(0.26, 0.12, 0.75), dark, 0, 0.9, -0.42); add(rod(0.03, 0.03, 0.75), mat('#b9bdc6'), 0.09, 0.7, 0.72, -0.42); add(rod(0.03, 0.03, 0.75), mat('#b9bdc6'), -0.09, 0.7, 0.72, -0.42); add(box(0.72, 0.05, 0.05), dark, 0, 1.08, 0.5); add(ball(0.11, 1), light, 0, 0.92, 0.68)
    wheel(0, 0.75, 0.34, 0.13); wheel(0, -0.7, 0.34, 0.16)
  } else {
    const long = VEHICLES[k].long, wide = VEHICLES[k].wide, up = k === 'pickup' ? 0.16 : 0
    add(box(wide, 0.55, long), paint, 0, 0.62 + up, 0)
    if (k === 'car') { add(box(wide * 0.86, 0.5, long * 0.48), glass, 0, 1.13, -0.2); add(box(wide * 0.8, 0.07, long * 0.42), paint, 0, 1.41, -0.2) }
    else { add(box(wide * 0.88, 0.62, 1.7), glass, 0, 1.36, 0.45); add(box(wide * 0.84, 0.08, 1.6), paint, 0, 1.7, 0.45); for (const x of [0.92, -0.92]) add(box(0.1, 0.35, 2), paint, x, 1.2, -1.45); add(box(wide, 0.35, 0.1), paint, 0, 1.2, -2.42) }
    for (const x of [0.62, -0.62]) { add(box(0.34, 0.16, 0.06), light, x, 0.72 + up, long / 2 + 0.01); add(box(0.34, 0.14, 0.06), rear, x, 0.74 + up, -long / 2 - 0.01) }
    add(box(wide * 0.96, 0.16, 0.12), dark, 0, 0.42 + up, long / 2); add(box(wide * 0.96, 0.16, 0.12), dark, 0, 0.42 + up, -long / 2)
    const r = k === 'pickup' ? 0.42 : 0.34
    for (const x of [wide / 2 - 0.1, -wide / 2 + 0.1]) { wheel(x, long * 0.31, r, 0.24); wheel(x, -long * 0.31, r, 0.24) }
  }
  g.add(body); g.userData = { body, wheels, paint }
  return g
}
export const SEATS = { car: [[0.42, 0.06, 0.05], [-0.42, 0.06, 0.05], [0.42, 0.06, -0.85], [-0.42, 0.06, -0.85]], pickup: [[0.45, 0.72, 0.5], [-0.45, 0.72, 0.5], [0.45, 0.72, -1.2], [-0.45, 0.72, -1.2]], bike: [[0, 0.5, -0.25], [0, 0.5, -0.7]] } // facing +z, +x is on the left
