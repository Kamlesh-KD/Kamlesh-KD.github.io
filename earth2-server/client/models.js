// Every object on the planet, built from simple shapes so nothing has to be downloaded.
import * as THREE from 'three'
import { SKINS } from '../shared/earth.js'
import { DYES, firstClothes, seedOf } from '../shared/clothes.js'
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
  tent: merge([[new THREE.CylinderGeometry(0.05, 1.9, 1.9, 4, 1), '#d98a3d', 0, 0.95], [new THREE.CylinderGeometry(0.03, 0.62, 1.25, 3, 1), '#4a2f1e', 0, 0.6, 0.93], [rod(0.03, 0.03, 0.4), '#6b4630', 0, 2]]),
  log: merge([[rod(0.12, 0.13, 0.8, 9), '#8a5f3c', 0, 0.13, 0, 0, 1.57], [rod(0.11, 0.12, 0.8, 9), '#7a5236', 0, 0.13, 0.26, 0, 1.57], [rod(0.11, 0.12, 0.8, 9), '#96704a', 0, 0.35, 0.13, 0, 1.57]]),
  stones: merge([[ball(0.18, 0), '#9a95a0', 0, 0.12], [ball(0.14, 0), '#b3aeb6', 0.25, 0.1, 0.08], [ball(0.12, 0), '#86818c', -0.05, 0.1, 0.25]]),
  ore: merge([[ball(0.17, 0), '#77717a', 0, 0.12], [ball(0.1, 0), '#d2703f', 0.1, 0.22, 0.05], [ball(0.13, 0), '#c8643c', 0.22, 0.1, 0.1]]),
  food: merge([[ball(0.13, 1), '#c4473a', 0, 0.12], [ball(0.11, 1), '#a8342c', 0.18, 0.1, 0.05], [rod(0.02, 0.02, 0.3), '#efe6d6', -0.08, 0.14, 0.05, 0, 1.3]]),
  sack: merge([[ball(0.2, 1), '#b08a58', 0, 0.18], [cone(0.1, 0.16, 6), '#9a7646', 0, 0.4]]),
  bush: merge([[ball(0.55), '#4d9a42', 0, 0.4], [ball(0.4), '#5fae4c', 0.4, 0.35, 0.2], ...[[0.3, 0.75, 0.25], [-0.3, 0.7, 0.2], [0, 0.6, 0.52], [0.6, 0.5, 0.45], [-0.45, 0.4, -0.2], [0.1, 0.85, -0.2]].map(([x, y, z]) => [ball(0.09, 0), '#c62f55', x, y, z])]),
}

const mat = (color) => new THREE.MeshLambertMaterial({ color })
export const shine = { map: null, all: [] } // what shiny things reflect; main.js keeps it up to date
export const gloss = (color, reflectivity, shininess = 80) => { const m = new THREE.MeshPhongMaterial({ color, reflectivity, shininess, specular: '#8a8f99', envMap: shine.map, combine: THREE.MixOperation }); return m }

// ---------- people ----------
// Each part of the body is one smooth mesh, so a whole person costs ten draws.
const cloth = new THREE.MeshLambertMaterial({ vertexColors: true })
function mould(parts) {
  const pos = [], nor = [], col = [], c = new THREE.Color(), q = new THREE.Quaternion(), e = new THREE.Euler()
  for (const [geo, color, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0] of parts) {
    const g = (geo.index ? geo.toNonIndexed() : geo.clone()).applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), new THREE.Vector3(sx, sy, sz)))
    for (const v of g.attributes.position.array) pos.push(v)
    for (const v of g.attributes.normal.array) nor.push(v)
    c.set(color)
    for (let i = 0; i < g.attributes.position.count; i++) col.push(c.r, c.g, c.b)
  }
  const out = new THREE.BufferGeometry()
  for (const [k, a] of [['position', pos], ['normal', nor], ['color', col]]) out.setAttribute(k, new THREE.Float32BufferAttribute(a, 3))
  const m = new THREE.Mesh(out, cloth)
  m.castShadow = true
  return m
}
const round = new THREE.SphereGeometry(1, 11, 8), tube = (a, b, h, n = 10) => new THREE.CylinderGeometry(a, b, h, n), pill = (r, h) => new THREE.CapsuleGeometry(r, h, 2, 7), cap = (from) => new THREE.SphereGeometry(1, 16, 10, 0, 6.2832, 0, from)
const HAIR = ['#1b1512', '#2e1f16', '#4d3222', '#7a4f2a', '#b98a4e', '#8a8580', '#5a2a1a']
export function makePerson(p) {
  const seed = seedOf(p.name), pick = (list, n) => list[Math.floor(seed / n) % list.length], woman = p.sex === 1, wear = p.wear ?? firstClothes(p)
  const skin = SKINS[p.skin] ?? SKINS[0], hair = pick(p.skin > 1 ? HAIR.slice(0, 3) : HAIR, 3), dye = (slot) => DYES[wear[slot]?.[1]] ?? '#888', is = (slot) => wear[slot]?.[0]
  const tone = (c, k) => '#' + new THREE.Color(c).multiplyScalar(k).getHexString(), lips = woman ? '#a8453f' : tone(skin, 0.72)
  const top = is('top'), shirt = dye('top'), low = is('legs'), pants = dye('legs'), feet = is('feet'), shoe = dye('feet'), whole = top === 'dress', long = !['tshirt', 'dress'].includes(top), thick = { coat: 1.16, hoodie: 1.08, jacket: 1.07 }[top] ?? 1
  const g = new THREE.Group(), body = new THREE.Group()
  const hang = (parent, mesh, x, y, z = 0) => { const j = new THREE.Group(); j.position.set(x, y, z); j.add(mesh); parent.add(j); return j }
  const w = woman ? 0.9 : 1, W = w * thick, box = (x, y, z) => new THREE.BoxGeometry(x, y, z), belt = 0.118 * thick

  const trunk = [
    [round, shirt, 0, 1.3, 0, 0.185 * W, 0.17, 0.118 * thick], [tube(0.165 * W, (woman ? 0.128 : 0.15) * thick, 0.24, 16), shirt, 0, 1.17, 0, 1, 1, 0.68], [tube((woman ? 0.128 : 0.15) * thick, (woman ? 0.17 : 0.158) * thick, 0.16, 16), shirt, 0, 0.99, 0, 1, 1, 0.72],
    [round, shirt, 0, 1.372, -0.004, 0.212 * W, 0.062, 0.082 * thick], [tube(0.05, 0.062, 0.13), skin, 0, 1.475, -0.006],
    [round, whole ? shirt : pants, 0, 0.88, 0, woman ? 0.172 : 0.158, 0.09, 0.122],
  ]
  if (woman) trunk.push([round, shirt, 0, 1.29, 0.05, 0.125 * thick, 0.075, 0.075 * thick])
  if (!whole && !['coat', 'kurta', 'hoodie'].includes(top)) trunk.push([tube(0.162, 0.162, 0.045, 16), '#2b2320', 0, 0.925, 0, woman ? 1.02 : 0.99, 1, 0.75], [box(0.04, 0.034, 0.015), '#c9b26a', 0, 0.925, 0.122])
  const collar = (c, r = 0.068, y = 1.425) => trunk.push([new THREE.TorusGeometry(r, 0.016, 6, 14), c, 0, y, 0, 1, 1, 1, 1.45])
  const strip = (c, wide, y, tall, z = belt) => trunk.push([box(wide, tall, 0.012), c, 0, y, z])
  if (top === 'tshirt' || whole) collar(tone(shirt, 0.75))
  if (whole) trunk.push([new THREE.CylinderGeometry(0.15, 0.27, 0.46, 18, 1), shirt, 0, 0.7, 0, 1, 1, 0.85], [tube(0.142, 0.142, 0.035, 16), tone(shirt, 0.6), 0, 1.06, 0, 1, 1, 0.74])
  if (top === 'shirt') { collar(tone(shirt, 1.15), 0.07, 1.432); strip(tone(shirt, 0.78), 0.03, 1.17, 0.42); for (let i = 0; i < 5; i++) trunk.push([round, '#efeae0', 0, 1.34 - i * 0.082, belt + 0.009, 0.0075, 0.0075, 0.004]); trunk.push([box(0.07, 0.07, 0.01), tone(shirt, 0.85), 0.085, 1.31, 0.112]) }
  if (top === 'kurta') { collar(tone(shirt, 1.2), 0.064, 1.44); strip(tone(shirt, 1.25), 0.05, 1.28, 0.24); trunk.push([new THREE.CylinderGeometry(0.155, 0.205, 0.44, 18, 1), shirt, 0, 0.75, 0, 1, 1, 0.82], [tube(0.206, 0.207, 0.025, 18), tone(shirt, 1.3), 0, 0.54, 0, 1, 1, 0.82]) }
  if (top === 'hoodie') { trunk.push([new THREE.TorusGeometry(0.082, 0.036, 7, 14), tone(shirt, 0.88), 0, 1.432, -0.022, 1, 1, 1, 1.25], [round, tone(shirt, 0.88), 0, 1.4, -0.105, 0.1, 0.09, 0.05], [box(0.2, 0.1, 0.02), tone(shirt, 0.86), 0, 1.03, 0.115], [tube(0.172 * W, 0.168 * W, 0.05, 16), tone(shirt, 0.8), 0, 0.925, 0, 1, 1, 0.76]); for (const x of [-0.03, 0.03]) trunk.push([tube(0.005, 0.005, 0.13, 5), '#f0ede6', x, 1.31, 0.132]) }
  if (top === 'jacket') { strip('#efeae0', 0.085, 1.2, 0.42); strip('#b9bcc4', 0.012, 1.02, 0.12, belt + 0.01); for (const x of [-1, 1]) trunk.push([box(0.055, 0.17, 0.018), tone(shirt, 0.72), x * 0.066, 1.36, belt - 0.004, 1, 1, 1, 0, 0, x * 0.3]); trunk.push([tube(0.172 * W, 0.17 * W, 0.05, 16), tone(shirt, 0.65), 0, 0.93, 0, 1, 1, 0.76]) }
  if (top === 'coat') { trunk.push([new THREE.CylinderGeometry(0.178, 0.215, 0.36, 18, 1), shirt, 0, 0.79, 0, 1, 1, 0.8], [tube(0.186, 0.184, 0.045, 18), tone(shirt, 0.55), 0, 0.99, 0, 1, 1, 0.76], [new THREE.TorusGeometry(0.082, 0.042, 8, 16), '#d8cdb8', 0, 1.435, -0.006, 1, 1, 1, 1.4]); strip(tone(shirt, 0.7), 0.02, 1.0, 0.72, belt + 0.02); for (let i = 0; i < 4; i++) trunk.push([round, '#2b2320', 0.035, 1.33 - i * 0.11, belt + 0.012, 0.011, 0.011, 0.006]) }
  if (low === 'skirt' && !whole) trunk.push([new THREE.CylinderGeometry(0.16, 0.25, 0.36, 18, 1), pants, 0, 0.77, 0, 1, 1, 0.84], [tube(0.25, 0.252, 0.02, 18), tone(pants, 0.7), 0, 0.6, 0, 1, 1, 0.84])
  body.add(mould(trunk))

  const face = [
    [round, skin, 0, 0.12, 0, 0.088, 0.112, 0.1], [round, skin, 0, 0.062, 0.018, 0.066, 0.06, 0.072], // skull and jaw
    [round, skin, 0.088, 0.112, -0.004, 0.014, 0.027, 0.018], [round, skin, -0.088, 0.112, -0.004, 0.014, 0.027, 0.018],
    [new THREE.ConeGeometry(0.014, 0.046, 6), skin, 0, 0.112, 0.103, 1, 1, 1.1, -0.35], [round, skin, 0, 0.094, 0.106, 0.015, 0.011, 0.013],
    [round, lips, 0, 0.058, 0.086, 0.026, 0.0075, 0.01],
    ...[1, -1].flatMap((x) => [[round, '#f7f5f0', 0.034 * x, 0.131, 0.083, 0.0165, 0.0105, 0.011], [round, pick(['#3b2616', '#2b1a10', '#4a6a7a', '#4f6b3a'], 13), 0.034 * x, 0.131, 0.0925, 0.0072, 0.0078, 0.004], [round, tone(hair, 0.8), 0.035 * x, 0.153, 0.087, 0.021, 0.0045, 0.008, 0, 0, -0.12 * x]]),
  ]
  const style = Math.floor(seed / 5) % 3, hat = is('head'), felt = dye('head')
  if (hat !== 'helmet') face.push([cap(1.45), hair, 0, 0.128, -0.008, 0.095, 0.114, 0.106, -0.28])
  if (woman) {
    if (style === 0) face.push([round, hair, 0, 0.06, -0.068, 0.086, 0.16, 0.05], [round, hair, 0.076, 0.055, -0.022, 0.024, 0.12, 0.045], [round, hair, -0.076, 0.055, -0.022, 0.024, 0.12, 0.045]) // long
    else if (style === 1) { face.push([round, hair, 0, 0.12, -0.05, 0.088, 0.08, 0.06]); if (!hat) face.push([round, hair, 0, 0.19, -0.098, 0.044, 0.044, 0.044]) } // bun
    else face.push([round, hair, 0, 0.12, -0.05, 0.088, 0.08, 0.06], [pill(0.027, 0.2), hair, 0, 0.03, -0.125, 1, 1, 1, 0.25]) // ponytail
    face.push([round, '#e0c060', 0.094, 0.082, 0, 0.006, 0.006, 0.006], [round, '#e0c060', -0.094, 0.082, 0, 0.006, 0.006, 0.006])
  } else {
    face.push([round, hair, 0, 0.105, -0.045, 0.089, 0.07, 0.062])
    if (style === 0 && !hat) face.push([round, hair, 0, 0.215, 0.045, 0.062, 0.028, 0.05]) // quiff
    if (style === 1) face.push([round, tone(hair, 0.9), 0, 0.03, 0.034, 0.058, 0.036, 0.06], [round, tone(hair, 0.9), 0, 0.072, 0.09, 0.028, 0.006, 0.01]) // beard
  }
  if (hat === 'cap') face.push([cap(1.5), felt, 0, 0.142, -0.006, 0.103, 0.108, 0.115, -0.1], [round, tone(felt, 0.8), 0, 0.158, 0.125, 0.074, 0.008, 0.07, 0.14], [round, tone(felt, 0.7), 0, 0.25, -0.004, 0.012, 0.007, 0.012])
  if (hat === 'beanie') face.push([cap(1.62), felt, 0, 0.142, -0.01, 0.104, 0.124, 0.116, -0.12], [new THREE.TorusGeometry(0.1, 0.019, 7, 18), tone(felt, 0.72), 0, 0.158, -0.004, 1, 1.1, 1.1, 1.47], [round, tone(felt, 1.25), 0, 0.28, -0.02, 0.03, 0.03, 0.03])
  if (hat === 'sunhat') face.push([cap(1.57), '#d9bd84', 0, 0.165, -0.006, 0.106, 0.1, 0.116], [tube(0.23, 0.236, 0.01, 22), '#d9bd84', 0, 0.172, 0], [tube(0.109, 0.11, 0.028, 18), felt, 0, 0.19, -0.006, 1, 1, 1.09])
  if (hat === 'helmet') face.push([cap(1.85), felt, 0, 0.13, -0.008, 0.122, 0.135, 0.136, -0.12], [box(0.03, 0.006, 0.2), '#f4f1ea', 0, 0.262, -0.01], ...[1, -1].map((x) => [box(0.008, 0.1, 0.014), '#26262b', 0.09 * x, 0.06, 0.02, 1, 1, 1, 0, 0, 0.18 * x]))
  if (is('eyes')) { const c = dye('eyes'), dark = is('eyes') === 'sunglasses'; for (const x of [1, -1]) face.push(dark ? [round, '#15151a', 0.035 * x, 0.13, 0.1, 0.025, 0.019, 0.006] : [new THREE.TorusGeometry(0.0215, 0.0032, 5, 16), c, 0.035 * x, 0.131, 0.102], [box(0.004, 0.005, 0.1), c, 0.088 * x, 0.137, 0.05]); face.push([box(0.018, 0.005, 0.005), c, 0, 0.137, 0.106]) }
  const head = hang(body, mould(face), 0, 1.5)

  const arm = (x) => {
    const upper = hang(body, mould([[pill(0.044 * W, 0.2), shirt, 0, -0.125, 0], [tube(0.05 * W, 0.054 * W, 0.05), long ? shirt : tone(shirt, 0.85), 0, -0.235, 0]]), 0.196 * W * x, 1.375)
    const sleeve = long ? [[tube(0.047 * W, 0.04 * W, 0.23), shirt, 0, -0.115, 0], [round, shirt, 0, 0, 0, 0.048 * W, 0.045, 0.048 * W], [tube(0.0415 * W, 0.042 * W, 0.035), tone(shirt, 0.75), 0, -0.222, 0]] : []
    const lower = hang(upper, mould([...sleeve, [tube(0.036 * w, 0.028 * w, 0.24), skin, 0, -0.12, 0], [round, skin, 0, 0, 0, 0.037 * w, 0.037, 0.037 * w], [round, skin, 0, -0.275, 0.006, 0.024, 0.048, 0.034], [pill(0.009, 0.03), skin, -0.02 * x, -0.262, 0.03, 1, 1, 1, 0.5], ...[-0.018, -0.006, 0.006, 0.018].map((z) => [pill(0.0085, 0.038), skin, 0, -0.325, z + 0.006])]), 0, -0.265)
    return { upper, lower }
  }
  const bare = whole || low === 'skirt', half = low === 'shorts' && !whole, thigh = bare ? skin : pants, shin = bare || half ? skin : pants
  const leg = (x) => {
    const upper = hang(body, mould([[tube(0.082, 0.058, 0.42, 12), thigh, 0, -0.2, 0], ...(half ? [[tube(0.086, 0.082, 0.33, 12), pants, 0, -0.17, 0]] : [])]), 0.083 * x, 0.88)
    const boot = feet === 'boots', foot = feet === 'sandals'
      ? [[round, skin, 0, -0.42, 0.045, 0.04, 0.03, 0.105], [box(0.09, 0.016, 0.22), tone(shoe, 0.6), 0, -0.452, 0.045], [new THREE.TorusGeometry(0.043, 0.008, 5, 12), shoe, 0, -0.418, 0.085], [new THREE.TorusGeometry(0.041, 0.008, 5, 12), shoe, 0, -0.395, 0.0, 1, 1, 1, 1.2]]
      : [[round, shoe, 0, -0.415, 0.05, boot ? 0.053 : 0.047, boot ? 0.05 : 0.042, 0.115], [box(0.088, feet === 'sneakers' ? 0.03 : 0.022, 0.215), feet === 'sneakers' ? '#f4f1ea' : tone(shoe, 0.5), 0, -0.45, 0.045]]
    if (feet === 'sneakers') for (const s of [1, -1]) foot.push([box(0.004, 0.02, 0.09), '#f4f1ea', 0.046 * s, -0.412, 0.05, 1, 1, 1, 0.35])
    if (boot) foot.push([tube(0.058, 0.05, 0.19, 12), shoe, 0, -0.33, 0], [tube(0.061, 0.06, 0.025, 12), tone(shoe, 1.35), 0, -0.235, 0])
    if (low === 'jeans' && !bare && !boot) foot.push([tube(0.047, 0.048, 0.03, 12), tone(pants, 1.45), 0, -0.375, 0])
    const lower = hang(upper, mould([[tube(0.056, 0.04, 0.4, 12), shin, 0, -0.2, 0], [round, shin, 0, 0, 0, 0.057, 0.057, 0.057], ...foot]), 0, -0.415)
    return { upper, lower }
  }
  const [aL, aR, lL, lR] = [arm(1), arm(-1), leg(1), leg(-1)]
  g.add(body)
  g.scale.setScalar((woman ? 0.96 : 1.02) + (seed % 7) * 0.008)
  g.userData = { body, head, armL: aL.upper, armR: aR.upper, foreL: aL.lower, foreR: aR.lower, legL: lL.upper, legR: lR.upper, shinL: lL.lower, shinR: lR.lower, stride: seed % 6, seed }
  return g
}
// How people move, by what they are doing: 0 still, 1 walk, 2 run, 3 swim, 4 in the air, 5 climb, 6 down, 7 ride,
// 8 wave, 9 strike, 10 sit, 11 dance, 12 fish. Angles are for left, then right.
export function animatePerson(g, t, dt, doing, riding) {
  const u = g.userData, k = Math.min(1, dt * 13), run = doing === 2
  u.stride += dt * (run ? 11.5 : doing === 3 ? 6 : 7.6)
  const s = Math.sin(u.stride), c = Math.cos(u.stride), breathe = Math.sin(t * 1.7 + u.seed) * 0.02
  let leg = [0, 0], shin = [0.04, 0.04], arm = [breathe, -breathe], fore = [-0.18, -0.18], out = [0.09, -0.09], y = 0, tilt = 0, spin = 0, nod = Math.sin(t * 0.6 + u.seed) * 0.05, face = Math.sin(t * 0.37 + u.seed * 3) * 0.28
  if (doing === 1 || run) {
    const a = run ? 0.95 : 0.5
    leg = [s * a, -s * a]; shin = [Math.max(0.06, -c * (run ? 1.7 : 0.85)), Math.max(0.06, c * (run ? 1.7 : 0.85))] // the knee bends as the leg swings forward
    arm = [-s * a * 0.85, s * a * 0.85]; fore = run ? [-1.5, -1.5] : [-0.3 - Math.max(0, s) * 0.25, -0.3 - Math.max(0, -s) * 0.25]
    tilt = run ? 0.2 : 0.045; y = Math.abs(c) * (run ? 0.05 : 0.022) - 0.02; spin = s * 0.07; nod = 0; face = 0
  }
  if (doing === 3) { tilt = 1.32; y = 0.72; leg = [s * 0.35, -s * 0.35]; shin = [0.2 + c * 0.2, 0.2 - c * 0.2]; arm = [-1.6 - s * 1.5, -1.6 + s * 1.5]; fore = [-0.4, -0.4]; nod = -0.9; face = 0 }
  if (doing === 4) { leg = [-0.55, 0.25]; shin = [0.9, 0.7]; out = [0.9, -0.9]; fore = [-0.5, -0.5] }
  if (doing === 5) { arm = [-2.5 + s * 0.4, -2.5 - s * 0.4]; fore = [-0.6, -0.6]; leg = [-0.8 + s * 0.5, -0.8 - s * 0.5]; shin = [1.2, 1.2]; nod = -0.3 }
  if (doing === 6) { tilt = -1.52; y = 0.12; out = [0.8, -0.6]; arm = [0, 0]; leg = [0.05, -0.1]; nod = 0; face = 0.5 }
  if (doing === 7) { const horse = riding === 'horse'; y = -0.66; leg = horse ? [-1.05, -1.05] : [-1.45, -1.45]; shin = horse ? [1.15, 1.15] : [1.1, 1.1]; arm = horse ? [-0.75, -0.75] : [-1.15, -1.15]; fore = [-0.55, -0.55]; if (horse || riding === 'bike') u.wide = 0.38; face *= 0.6 }
  if (doing === 8) { arm = [0, -2.75]; out = [0.1, -0.25 + Math.sin(t * 10) * 0.3]; fore = [-0.2, -0.35]; nod = -0.05; face = 0 }
  if (doing === 9) { const h = (t * 2.3) % 1; arm = [-0.5, -2.5 + h * 2.3]; fore = [-0.6, -0.7 + h * 0.6]; tilt = 0.1 + h * 0.15; leg = [0.25, -0.25]; spin = 0.25 - h * 0.5 }
  if (doing === 10) { y = -0.76; leg = [-1.5, -1.5]; shin = [0.35, 0.35]; arm = [-0.55, -0.55]; fore = [-0.7, -0.7] }
  if (doing === 11) { const b = Math.sin(t * 6.5), q = Math.cos(t * 6.5); y = -Math.abs(b) * 0.06; spin = b * 0.45; arm = [-0.8 - b, -0.8 + b]; out = [0.5, -0.5]; fore = [-1.4, -1.4]; leg = [q * 0.25 - 0.1, -q * 0.25 - 0.1]; shin = [0.3 + Math.max(0, q) * 0.5, 0.3 + Math.max(0, -q) * 0.5]; nod = b * 0.15 }
  if (doing === 12) { arm = [-1.05, -1.2]; fore = [-0.5, -0.35 + Math.sin(t * 1.3) * 0.05]; tilt = 0.05 }
  if (doing === 13) { tilt = 0.75; y = 0.1; arm = [-2.5, -2.5]; out = [0.25, -0.25]; fore = [-0.2, -0.2]; leg = [0.35, 0.25]; shin = [0.25, 0.35]; nod = -0.6; face = 0 }
  if (doing === 14) { const f = Math.sin(t * 9); arm = [-1.6 + f * 0.7, -1.2 - f * 0.6]; out = [1.1, -0.9]; fore = [-0.6, -0.8]; leg = [-0.7 + f * 0.3, 0.2 - f * 0.3]; shin = [1, 0.6]; nod = 0.2; face = 0 }
  if ((doing === 13) !== !!u.wing) wing(g, doing === 13)
  const to = (o, a, v) => { o.rotation[a] += (v - o.rotation[a]) * k }, wide = doing === 7 ? u.wide ?? 0 : 0
  to(u.legL, 'x', leg[0]); to(u.legR, 'x', leg[1]); to(u.legL, 'z', wide); to(u.legR, 'z', -wide); to(u.shinL, 'x', shin[0]); to(u.shinR, 'x', shin[1])
  to(u.armL, 'x', arm[0]); to(u.armR, 'x', arm[1]); to(u.armL, 'z', out[0]); to(u.armR, 'z', out[1]); to(u.foreL, 'x', fore[0]); to(u.foreR, 'x', fore[1])
  to(u.body, 'x', tilt); to(u.body, 'y', spin); to(u.head, 'x', nod - (run ? 0.12 : 0)); to(u.head, 'y', face)
  u.body.position.y += (y - u.body.position.y) * k
}
function wing(g, open) {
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
  if (u.item) { u.foreR.remove(u.item); u.item = null }
  if (!what) return
  const o = new THREE.Group(), add = (geo, m, x, y, z, rx = 0) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); q.rotation.x = rx; q.castShadow = true; o.add(q) }
  if (what === 'axe') { add(tube(0.014, 0.017, 0.6), mat('#8a5f3c'), 0, 0, 0.2, Math.PI / 2); add(box(0.022, 0.15, 0.1), gloss('#b9bfc9', 0.35), 0, -0.04, 0.45) }
  else { add(tube(0.004, 0.013, 2.1), mat('#7a5236'), 0, 0.35, 0.9, 1.15); add(tube(0.0015, 0.0015, 2.3, 4), mat('#e8e8e8'), 0, -0.35, 1.86) }
  o.position.set(0, -0.3, 0.01); u.foreR.add(o); u.item = o
}

export function makeAnimal(k, color) {
  const a = ANIMALS[k], g = new THREE.Group(), body = new THREE.Group(), main = mat(color ?? a.color), other = mat(a.patch ?? new THREE.Color(a.color).multiplyScalar(0.72)), dark = mat('#1d1820'), legs = []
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
  if (k === 'horse') {
    const g = new THREE.Group(), h = makeAnimal('horse', ['#6a4028', '#3a2820', '#c9a878', '#8a8580', '#e8e2d6', '#4a2f22', '#9a6238'][color]), b = h.userData.body, add = (geo, c, x, y, z, rx = 0) => { const o = new THREE.Mesh(geo, mat(c)); o.position.set(x, y, z); o.rotation.x = rx; o.castShadow = true; b.add(o) }
    add(box(0.5, 0.06, 0.55), '#7b2f2a', 0, 1.24, -0.02); add(box(0.34, 0.1, 0.42), '#4a2c1c', 0, 1.29, -0.02); add(box(0.3, 0.14, 0.07), '#3b2216', 0, 1.36, -0.24)
    for (const x of [0.3, -0.3]) add(box(0.03, 0.42, 0.05), '#3b2216', x, 1.02, 0.05)
    for (let i = 0; i < 6; i++) add(box(0.07, 0.16, 0.1), '#241a16', 0, 1.62 - i * 0.075, 0.72 - i * 0.085, 0.4)
    g.add(h); g.userData = { body: h, animal: h, wheels: [], paint: { color: new THREE.Color() } }
    return g
  }
  const g = new THREE.Group(), body = new THREE.Group(), paint = gloss(PAINTS[color] ?? PAINTS[0], 0.28), glass = gloss('#22303c', 0.62, 140), dark = mat('#232128'), light = new THREE.MeshBasicMaterial({ color: '#fff3cf' }), rear = new THREE.MeshBasicMaterial({ color: '#d42d2d' }), wheels = []
  const add = (geo, m, x, y, z, rx = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.x = rx; o.castShadow = true; body.add(o); return o }
  const wheel = (x, z, r, w) => { const j = new THREE.Group(); j.position.set(x, r, z); const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 14), dark); o.rotation.z = Math.PI / 2; o.castShadow = true; const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.5, r * 0.5, w + 0.03, 6), gloss('#c9ced8', 0.5)); hub.rotation.z = Math.PI / 2; const spin = new THREE.Group(); spin.add(o, hub); j.add(spin); g.add(j); wheels.push({ j, spin, r, front: z > 0 }) }
  if (k === 'bike') {
    add(box(0.28, 0.32, 0.9), paint, 0, 0.72, 0.05); add(box(0.26, 0.12, 0.75), dark, 0, 0.9, -0.42); add(rod(0.03, 0.03, 0.75), gloss('#c9ced8', 0.5), 0.09, 0.7, 0.72, -0.42); add(rod(0.03, 0.03, 0.75), gloss('#c9ced8', 0.5), -0.09, 0.7, 0.72, -0.42); add(box(0.72, 0.05, 0.05), dark, 0, 1.08, 0.5); add(ball(0.11, 1), light, 0, 0.92, 0.68)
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
export const SEATS = { car: [[0.4, 0.5, 0], [-0.4, 0.5, 0], [0.4, 0.5, -0.85], [-0.4, 0.5, -0.85]], pickup: [[0.43, 0.84, 0.5], [-0.43, 0.84, 0.5], [0.45, 1.05, -1.2], [-0.45, 1.05, -1.2]], bike: [[0, 0.98, -0.25], [0, 0.98, -0.7]], horse: [[0, 1.78, -0.05]] } // facing +z, +x is on the left
