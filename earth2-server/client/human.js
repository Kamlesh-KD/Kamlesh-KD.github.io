// A human body: one smooth skin over a skeleton of 27 bones, in real proportions (1.75 m).
// The look is chosen here; how it moves is in motion.js.
import * as THREE from 'three'
import { SKINS } from '../shared/earth.js'
import { DYES, firstClothes, seedOf } from '../shared/clothes.js'
import { Geo, T, clad } from './gfx.js'

const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
// ---------- the skeleton. x is to the left, y up, z forward; metres, standing straight with arms hanging ----------
export const BONES = ['hips', 'spine', 'chest', 'neck', 'head', ...['L', 'R'].flatMap((s) => ['clav', 'arm', 'fore', 'hand', 'fing', 'tip', 'thigh', 'shin', 'foot', 'toe'].map((b) => b + s)), 'breath', 'prop']
export const B = Object.fromEntries(BONES.map((b, i) => [b, i]))
export const UPPER = 0.29, FORE = 0.255, THIGH = 0.43, SHIN = 0.43, SOLE = 0.07, HIPS = 0.95
export const SPLAY = 0.7 // the arms are held out like this while the skin is fitted, so that shoulders fold well
export function frameFor(woman) { // where each bone starts, seen from the one it hangs from
  const w = woman ? 0.9 : 1, o = { hips: [null, [0, HIPS, 0]], spine: ['hips', [0, 0.1, -0.01]], chest: ['spine', [0, 0.15, -0.005]], neck: ['chest', [0, 0.255, 0]], head: ['neck', [0, 0.044, 0.015]], breath: ['chest', [0, 0.08, 0.02]], prop: ['handR', [0, -0.085, 0.005]] }
  for (const [s, x] of [['L', 1], ['R', -1]]) Object.assign(o, {
    ['clav' + s]: ['chest', [0.03 * x, 0.215, 0.005]], ['arm' + s]: ['clav' + s, [0.145 * w * x, -0.022, -0.01]], ['fore' + s]: ['arm' + s, [0, -UPPER, 0]], ['hand' + s]: ['fore' + s, [0, -FORE, 0]], ['fing' + s]: ['hand' + s, [0, -0.09, 0]], ['tip' + s]: ['fing' + s, [0, -0.042, 0]],
    ['thigh' + s]: ['hips', [0.09 * x, -0.02, 0]], ['shin' + s]: ['thigh' + s, [0, -THIGH, 0]], ['foot' + s]: ['shin' + s, [0, -SHIN, 0]], ['toe' + s]: ['foot' + s, [0, -0.045, 0.13]],
  })
  const order = ['hips', 'spine', 'chest', 'neck', 'head', 'breath']; for (const s of ['L', 'R']) for (const b of ['clav', 'arm', 'fore', 'hand', 'fing', 'tip', 'thigh', 'shin', 'foot', 'toe']) order.push(b + s); order.push('prop')
  return order.map((b) => ({ i: B[b], up: o[b][0] === null ? -1 : B[o[b][0]], at: o[b][1] }))
}

// ---------- which bones pull on which part of the skin ----------
const mirrored = (s) => (s > 0 ? 'L' : 'R')
function onTrunk([x, y, z]) {
  const ax = Math.abs(x), s = mirrored(x), a = ss(1, 1.1, y), b = ss(1.14, 1.26, y), c = ss(1.435, 1.48, y), d = ss(1.485, 1.53, y), top = b * (1 - c), arm = ss(0.1, 0.175, ax) * ss(1.27, 1.37, y), low = ss(0.96, 0.84, y) * ss(0, 0.06, ax) * 0.8, air = ss(0, 0.09, z) * ss(1.12, 1.24, y) * ss(1.4, 1.3, y) * 0.5
  return [['hips', (1 - a) * (1 - low)], ['thigh' + s, (1 - a) * low], ['spine', a * (1 - b)], ['chest', top * (1 - arm) * (1 - air)], ['breath', top * (1 - arm) * air], ['clav' + s, top * arm * 0.9], ['arm' + s, top * arm * 0.1], ['neck', c * (1 - d)], ['head', d]]
}
const onSkirt = ([x, y]) => { const down = ss(0.97, 0.66, y) * 0.92, l = ss(-0.13, 0.13, x); return [['hips', 1 - down], ['thighL', down * l], ['thighR', down * (1 - l)]] }
const onHead = () => [['head', 1]], onArm = (s) => ([, y]) => {
  const t = -y, u = ss(-0.055, -0.02, t), e = ss(0.245, 0.335, t), h = ss(0.522, 0.568, t), f = ss(0.62, 0.65, t), k = ss(0.665, 0.69, t)
  return [['clav' + s, 1 - u], ['arm' + s, u * (1 - e)], ['fore' + s, e * (1 - h)], ['hand' + s, h * (1 - f)], ['fing' + s, f * (1 - k)], ['tip' + s, k]]
}, onLeg = (s) => ([, y, z]) => {
  const u = ss(0.99, 0.86, y), k = ss(0.56, 0.44, y), n = ss(0.13, 0.06, y), t = y < 0.1 ? ss(0.11, 0.155, z) : 0
  return [['hips', (1 - u) * 0.7], ['thigh' + s, (1 - (1 - u) * 0.7) * (1 - k)], ['shin' + s, k * (1 - n)], ['foot' + s, n * (1 - t)], ['toe' + s, n * t]]
}, just = (b) => () => [[b, 1]]

// Collects shapes, and for every corner the bones it follows.
class Flesh {
  constructor(shoulder) { this.g = new Geo(); this.b = []; this.w = []; this.shoulder = shoulder }
  add(shape, color, at, size, turn, o, pull, arm = 0) {
    const g = this.g, from = g.size; g.add(shape, color, at, size, turn, o)
    const c = Math.cos(SPLAY * arm), s = Math.sin(SPLAY * arm)
    for (let i = from; i < g.size; i++) {
      const p = [g.p[i * 3], g.p[i * 3 + 1], g.p[i * 3 + 2]]
      let l = pull(p).filter((x) => x[1] > 0.004).sort((x, y) => y[1] - x[1]).slice(0, 4); const sum = l.reduce((x, y) => x + y[1], 0); let left = 255
      l = l.map(([b, w], n) => { const v = n === l.length - 1 ? left : Math.min(left, Math.round((w / sum) * 255)); left -= v; return [B[b], v] }); while (l.length < 4) l.push([0, 0])
      for (const [b, w] of l) { this.b.push(b); this.w.push(w) }
      if (!arm) continue // arms are made hanging from the shoulder, then held out
      g.p[i * 3] = p[0] * c - p[1] * s + this.shoulder[0] * arm; g.p[i * 3 + 1] = p[0] * s + p[1] * c + this.shoulder[1]; g.p[i * 3 + 2] = p[2] + this.shoulder[2]
      const nx = g.n[i * 4], ny = g.n[i * 4 + 1]; g.n[i * 4] = nx * c - ny * s; g.n[i * 4 + 1] = nx * s + ny * c
    }
  }
  mesh(skeleton) {
    const geo = this.g.build(), m = new THREE.SkinnedMesh(geo, flesh)
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(this.b), 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array(this.w), 4, true))
    m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 2.2); m.castShadow = m.receiveShadow = true; m.bind(skeleton, new THREE.Matrix4())
    return m
  }
}
export const flesh = clad(new THREE.MeshPhongMaterial({ specular: '#777c85', shininess: 60 }), { bump: 0 })
export const ghost = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }) // your own head, seen from inside: only its shadow is left

// A smooth hull through rings: [height, half width, half depth, forward, sideways].
function loft(rings, n = 12, square = 2) {
  const rows = [...rings].sort((a, b) => a[0] - b[0]), p = [], idx = [], g = new THREE.BufferGeometry()
  for (const [y, rx, rz, z = 0, x = 0] of rows) for (let i = 0; i < n; i++) { const a = (i / n) * 6.28319, c = Math.cos(a), s = Math.sin(a), k = (Math.abs(c) ** square + Math.abs(s) ** square) ** (-1 / square); p.push(x + c * k * rx, y, z + s * k * rz) }
  for (let r = 0; r < rows.length - 1; r++) for (let i = 0; i < n; i++) { const a = r * n + i, c = r * n + ((i + 1) % n); idx.push(a, a + n, c, a + n, c + n, c) }
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx); g.computeVertexNormals()
  return g
}
const at = (rings, y) => { let a = rings[0]; for (const b of rings) { if (b[0] >= y) { const t = (y - a[0]) / Math.max(1e-6, b[0] - a[0]); return a.map((v, i) => v + ((b[i] ?? 0) - v) * t) } a = b } return a }
const round = new THREE.SphereGeometry(1, 11, 8), tube = (a, b, h, n = 10) => new THREE.CylinderGeometry(a, b, h, n), pill = (r, h) => new THREE.CapsuleGeometry(r, h, 2, 6), cap = (from) => new THREE.SphereGeometry(1, 16, 10, 0, 6.2832, 0, from), ring = (r, t, m = 6, n = 14) => new THREE.TorusGeometry(r, t, m, n), cube = (x, y, z) => new THREE.BoxGeometry(x, y, z)
const HAIRCAP = new THREE.SphereGeometry(1, 28, 12, 0, 6.2832, 0, 1.42)
const HAIR = ['#1b1512', '#2e1f16', '#4d3222', '#7a4f2a', '#b98a4e', '#8a8580', '#5a2a1a']

export function makePerson(p) {
  const seed = seedOf(p.name), pick = (list, n) => list[Math.floor(seed / n) % list.length], woman = p.sex === 1, wear = p.wear ?? firstClothes(p)
  const feel = new Map([[SKINS[p.skin] ?? SKINS[0], T.skin]]), skin = SKINS[p.skin] ?? SKINS[0], hair = pick(p.skin > 1 ? HAIR.slice(0, 3) : HAIR, 3), dye = (slot) => DYES[wear[slot]?.[1]] ?? '#888', is = (slot) => wear[slot]?.[0]
  const tone = (c, k) => { const t = '#' + new THREE.Color(c).multiplyScalar(k).getHexString(); if (feel.has(c)) feel.set(t, feel.get(c)); return t }, lips = woman ? '#a8453f' : tone(skin, 0.72)
  const top = is('top'), shirt = dye('top'), low = is('legs'), pants = dye('legs'), feet = is('feet'), shoe = dye('feet'), whole = top === 'dress', long = !['tshirt', 'dress'].includes(top), thick = { coat: 1.15, hoodie: 1.08, jacket: 1.07 }[top] ?? 1
  feel.set(hair, T.fur); for (const c of ['#f7f5f0', lips, '#3b2616', '#2b1a10', '#4a6a7a', '#4f6b3a']) feel.set(c, T.plain)
  const build = 0.95 + (Math.floor(seed / 11) % 5) * 0.03, W = (woman ? 0.9 : 1) * build, frame = frameFor(woman)
  const rest = [], bones = BONES.map(() => new THREE.Bone())
  for (const f of frame) rest[f.i] = f.up < 0 ? f.at.slice() : f.at.map((v, i) => v + rest[f.up][i])
  const shoulder = rest[B.armL], body = new Flesh(shoulder), top_ = new Flesh(shoulder)
  const put = (to, list, pull, arm = 0) => { for (const [geo, color, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0] of list) { const layer = feel.get(color) ?? T.fabric; to.add(geo, color, [x, y, z], [sx, sy, sz], [rx, ry, rz], { layer, cast: layer === T.fabric ? 4 : 2, gloss: color === '#c9b26a' || color === '#e0c060' ? 190 : color === '#15151a' ? 235 : 0 }, pull, arm) } }

  // ---------- trunk ----------
  const t = thick, torso = (woman
    ? [[0.955, 0.158, 0.106], [0.99, 0.155, 0.102], [1.06, 0.131, 0.09], [1.12, 0.128, 0.09], [1.19, 0.142, 0.1, 0.006], [1.25, 0.152, 0.118, 0.018], [1.3, 0.156, 0.116, 0.014], [1.35, 0.162, 0.096], [1.395, 0.165, 0.081, -0.006], [1.42, 0.147, 0.071, -0.01], [1.441, 0.124, 0.063, -0.01], [1.457, 0.084, 0.058, -0.01], [1.47, 0.056, 0.054, -0.006]]
    : [[0.955, 0.152, 0.106], [0.99, 0.15, 0.104], [1.06, 0.147, 0.1], [1.13, 0.154, 0.104], [1.2, 0.168, 0.112, 0.003], [1.27, 0.18, 0.12, 0.006], [1.32, 0.184, 0.116, 0.003], [1.365, 0.187, 0.1, -0.003], [1.4, 0.182, 0.086, -0.006], [1.424, 0.163, 0.076, -0.01], [1.446, 0.136, 0.069, -0.012], [1.464, 0.094, 0.064, -0.012], [1.48, 0.066, 0.061, -0.008]]).map(([y, x, z, f = 0]) => [y, x * build * (y > 1.4 ? 1 : t), z * build * (y > 1.4 ? 1 : t), f])
  const front = (y) => { const r = at(torso, y); return r[2] + r[3] }
  put(body, [[loft(torso, 18, 2.35), shirt]], onTrunk)
  const seat = [[0.842, 0.06, 0.05, -0.01], [0.858, 0.13, 0.082, -0.012], [0.89, woman ? 0.172 : 0.158, 0.108, -0.014], [0.925, woman ? 0.177 : 0.162, 0.115, -0.008], [0.965, woman ? 0.163 : 0.156, 0.109], [0.99, woman ? 0.152 : 0.15, 0.1]].map(([y, x, z, f]) => [y, x * build * 1.01, z * build * 1.01, f])
  put(body, [[loft(seat, 18, 2.2), whole ? shirt : pants]], onTrunk)
  put(top_, [[loft((woman ? [[1.42, 0.07, 0.062, -0.012], [1.455, 0.054, 0.054, -0.008], [1.49, 0.049, 0.051, 0], [1.54, 0.05, 0.056, 0.012]] : [[1.42, 0.08, 0.066, -0.012], [1.46, 0.064, 0.062, -0.008], [1.49, 0.059, 0.06, 0], [1.54, 0.059, 0.064, 0.012]]), 12), skin]], onTrunk)
  const patch = (x, w, y0, y1, lift, n = 4) => { const r = []; for (let i = 0; i <= n; i++) { const y = y0 + ((y1 - y0) * i) / n; r.push([y, w / 2, 0.006, front(y) + lift, x]) } return loft(r, 6, 4) }
  const band = (y0, y1, out) => { const a = at(torso, y0), b = at(torso, y1); return loft([[y0, a[1] + out, a[2] + out, a[3]], [y1, b[1] + out, b[2] + out, b[3]]], 18, 2.35) }, hem = (rows, n = 20) => loft(rows, n, 2.1)
  const detail = [], collar = (c, r = woman ? 0.061 : 0.072, y = woman ? 1.45 : 1.456) => put(top_, [[ring(r, 0.016), c, 0, y - 0.004, -0.006, 1, 1, 1, 1.45]], onTrunk)
  if (!whole && !['coat', 'kurta', 'hoodie'].includes(top)) { const a = at(seat, 0.965); detail.push([loft([[0.945, a[1] + 0.006, a[2] + 0.006], [0.985, a[1] + 0.004, a[2] + 0.004]], 18, 2.2), '#2b2320'], [cube(0.04, 0.034, 0.014), '#c9b26a', 0, 0.965, a[2] + 0.006]) }
  if (top === 'tshirt' || whole) collar(tone(shirt, 0.75))
  if (whole) { put(body, [[hem([[0.47, 0.262, 0.23], [0.6, 0.228, 0.198], [0.75, 0.196, 0.165], [0.87, 0.182, 0.136], [0.98, 0.16, 0.112]]), shirt], [hem([[0.465, 0.264, 0.232], [0.485, 0.262, 0.23]]), tone(shirt, 0.7)]], onSkirt); detail.push([band(1.05, 1.085, 0.005), tone(shirt, 0.6)]) }
  if (top === 'shirt') { collar(tone(shirt, 1.15), 0.071, 1.448); detail.push([patch(0, 0.03, 0.98, 1.41, 0.001, 6), tone(shirt, 0.78)], [patch(0.085, 0.07, 1.27, 1.34, -0.002, 2), tone(shirt, 0.85)]); for (let i = 0; i < 5; i++) { const y = 1.37 - i * 0.085; detail.push([round, '#efeae0', 0, y, front(y) + 0.008, 0.0075, 0.0075, 0.004]) } }
  if (top === 'kurta') { collar(tone(shirt, 1.2), 0.066, 1.455); detail.push([patch(0, 0.05, 1.2, 1.41, 0.002), tone(shirt, 1.25)]); put(body, [[hem([[0.56, 0.212, 0.172], [0.7, 0.196, 0.154], [0.86, 0.184, 0.136], [0.99, 0.158, 0.112]]), shirt], [hem([[0.553, 0.214, 0.174], [0.58, 0.212, 0.172]]), tone(shirt, 1.3)]], onSkirt) }
  if (top === 'hoodie') { put(top_, [[ring(0.086, 0.034, 7), tone(shirt, 0.88), 0, 1.445, -0.03, 1, 1, 1, 1.25], [round, tone(shirt, 0.88), 0, 1.41, -0.115, 0.1, 0.09, 0.05]], onTrunk); detail.push([patch(0, 0.2, 1.03, 1.13, 0.004, 2), tone(shirt, 0.86)], [band(0.935, 0.985, 0.004), tone(shirt, 0.8)]); for (const x of [-0.03, 0.03]) detail.push([patch(x, 0.009, 1.25, 1.38, 0.004, 3), '#f0ede6']) }
  if (top === 'jacket') { detail.push([patch(0, 0.085, 0.98, 1.4, 0.001, 6), '#efeae0'], [patch(0, 0.012, 0.98, 1.1, 0.006, 2), '#b9bcc4'], [band(0.935, 0.985, 0.004), tone(shirt, 0.65)]); for (const x of [-1, 1]) detail.push([patch(x * 0.062, 0.045, 1.27, 1.41, 0.005, 3), tone(shirt, 0.72)]) }
  if (top === 'coat') { put(top_, [[ring(0.086, 0.038, 8, 16), '#d8cdb8', 0, 1.45, -0.012, 1, 1, 1, 1.4]], onTrunk); put(body, [[hem([[0.6, 0.224, 0.182], [0.75, 0.206, 0.164], [0.88, 0.194, 0.148], [1.0, 0.176, 0.126]]), shirt]], onSkirt); detail.push([band(0.99, 1.035, 0.008), tone(shirt, 0.55)], [patch(0, 0.02, 1.0, 1.4, 0.003, 6), tone(shirt, 0.7)]); for (let i = 0; i < 4; i++) { const y = 1.36 - i * 0.1; detail.push([round, '#2b2320', 0.035, y, front(y) + 0.008, 0.011, 0.011, 0.006]) } }
  if (low === 'skirt' && !whole) put(body, [[hem([[0.58, 0.25, 0.215], [0.72, 0.214, 0.178], [0.86, 0.186, 0.14], [0.985, 0.156, 0.108]]), pants], [hem([[0.575, 0.252, 0.217], [0.6, 0.25, 0.214]]), tone(pants, 0.7)]], onSkirt)
  put(body, detail, onTrunk)

  // ---------- arms and hands ----------
  for (const s of [1, -1]) {
    const S = mirrored(s), pull = onArm(S), k = W, sleeve = (k0, more = 0) => [[0.034, 0.018, 0.022], [0.026, 0.036, 0.042], [0.002, 0.051, 0.056], [-0.05, 0.054, 0.057], [-0.13, 0.048, 0.052, 0.003], [-0.21, 0.042, 0.046], [-0.29, 0.038, 0.041, -0.002]].map(([y, x, z, f]) => [y, x * k * k0 + more, z * k * k0 + more, f]), wrist = [[-0.255, 0.039, 0.042, -0.002], [-0.3, 0.039, 0.043], [-0.35, 0.041, 0.043, 0.002], [-0.42, 0.034, 0.036], [-0.5, 0.026, 0.029], [-0.555, 0.022, 0.028]].map(([y, x, z, f]) => [y, x * (woman ? 0.88 : 1), z * (woman ? 0.88 : 1), f])
    const list = []
    if (!long) list.push([loft([...sleeve(0.94).slice(4, 6), ...wrist.slice(1)], 12), skin]); else list.push([loft(wrist.slice(3), 11), skin])
    if (long) list.push([loft([...sleeve(t, 0.003).slice(0, 6), ...wrist.slice(1).map(([y, x, z, f]) => [Math.max(y, -0.538), x * (0.98 + t * 0.06) + 0.006 * t, z * (0.98 + t * 0.06) + 0.006 * t, f])], 12), shirt], [loft([[-0.545, 0.032 * t, 0.036 * t], [-0.51, 0.034 * t, 0.038 * t]], 12), tone(shirt, 0.75)])
    else list.push([loft([...sleeve(1.02, 0.003).slice(0, 5), [-0.17, 0.056 * k, 0.06 * k]], 12), shirt], [loft([[-0.172, 0.0565 * k, 0.0605 * k], [-0.15, 0.0565 * k, 0.0605 * k]], 12), tone(shirt, 0.82)])
    const h = woman ? 0.9 : 1
    list.push([loft([[-0.545, 0.02 * h, 0.027 * h], [-0.58, 0.018 * h, 0.038 * h, 0.003], [-0.62, 0.0165 * h, 0.041 * h, 0.002], [-0.642, 0.013 * h, 0.038 * h, 0.002]], 10, 2.6), skin])
    for (const [z, l] of [[-0.029, 0.052], [-0.0095, 0.066], [0.0105, 0.071], [0.03, 0.062]]) list.push([pill(0.0092 * h, l), skin, 0, -0.638 - l / 2, z * h])
    put(body, list, pull, s)
    put(body, [[pill(0.0115 * h, 0.04), skin, -0.012 * s, -0.605, 0.05 * h, 1, 1, 1, -0.55, 0, -0.35 * s]], just('hand' + S), s)
  }

  // ---------- legs and feet ----------
  const bare = whole || low === 'skirt', half = low === 'shorts' && !whole
  for (const s of [1, -1]) {
    const S = mirrored(s), x = 0.09 * s, pull = onLeg(S), leg = [[0.955, 0.05, 0.06], [0.92, 0.078, 0.092], [0.86, 0.083, 0.095], [0.76, 0.078, 0.086, 0.004], [0.64, 0.066, 0.07, 0.006], [0.55, 0.054, 0.058, 0.006], [0.49, 0.051, 0.056, 0.008], [0.43, 0.049, 0.054, 0], [0.36, 0.053, 0.058, -0.013], [0.28, 0.047, 0.051, -0.013], [0.18, 0.035, 0.038, -0.006], [0.08, 0.033, 0.037, -0.002]].map(([y, a, b, f]) => [y, a * build, b * build, f, x])
    const cloth = (rows, k, more) => rows.map(([y, a, b, f, q]) => [y, a * k + more, b * k + more, f, q]), list = []
    if (bare || half) list.push([loft(leg, 12), skin]); else { const wide = low === 'jeans' ? 0.006 : 0.01; list.push([loft([...cloth(leg.slice(0, 9), 1.01, 0.004), [0.28, 0.049 * build + wide, 0.053 * build + wide, -0.011, x], [0.18, 0.042 * build + wide, 0.047 * build + wide, -0.005, x], [0.075, 0.043 + wide, 0.05 + wide, 0, x]], 12), pants]) }
    if (half) list.push([loft([...cloth(leg.slice(0, 4), 1.06, 0.006), [0.64, 0.083 * build, 0.09 * build, 0.004, x], [0.57, 0.082 * build, 0.088 * build, 0.004, x]], 12), pants])
    const boot = feet === 'boots'
    if (feet === 'sandals') list.push([loft([[0.018, 0.036, 0.11, 0.035, x], [0.04, 0.035, 0.1, 0.03, x], [0.07, 0.03, 0.06, 0.005, x], [0.1, 0.03, 0.036, -0.002, x]], 12), skin], [loft([[0.001, 0.044, 0.125, 0.04, x], [0.018, 0.044, 0.125, 0.04, x]], 14, 2.6), tone(shoe, 0.6)], [ring(0.043, 0.008, 5, 12), shoe, x, 0.036, 0.09], [ring(0.041, 0.008, 5, 12), shoe, x, 0.066, 0.02, 1, 1, 1, 1.2])
    else list.push([loft([[0.02, boot ? 0.05 : 0.046, 0.126, 0.038, x], [0.045, boot ? 0.05 : 0.045, 0.12, 0.034, x], [0.07, 0.041, 0.09, 0.016, x], [0.09, 0.039, 0.058, 0.002, x], [boot ? 0.25 : 0.108, boot ? 0.06 : 0.037, boot ? 0.064 : 0.044, -0.004, x]], 14, 2.3), shoe], [loft([[0.001, 0.048, 0.13, 0.04, x], [feet === 'sneakers' ? 0.032 : 0.024, 0.049, 0.131, 0.04, x]], 14, 2.5), feet === 'sneakers' ? '#f4f1ea' : tone(shoe, 0.5)])
    if (feet === 'sneakers') for (const q of [1, -1]) list.push([cube(0.004, 0.018, 0.08), '#f4f1ea', x + 0.044 * q, 0.056, 0.03, 1, 1, 1, 0.35])
    if (!boot && feet !== 'sandals') for (let i = 0; i < 3; i++) list.push([cube(0.04, 0.005, 0.008), feet === 'sneakers' ? '#f4f1ea' : tone(shoe, 1.6), x, 0.078 - i * 0.008, 0.066 + i * 0.019, 1, 1, 1, 0.5])
    if (boot) list.push([loft([[0.225, 0.064, 0.068, -0.004, x], [0.252, 0.064, 0.068, -0.004, x]], 14), tone(shoe, 1.35)])
    if (low === 'jeans' && !bare && !boot) list.push([loft([[0.072, 0.05, 0.057, 0, x], [0.1, 0.051, 0.058, 0, x]], 12), tone(pants, 1.45)])
    put(body, list, pull)
  }

  // ---------- head ----------
  const face = [
    [loft([[0.004, 0.018, 0.02, 0.05], [0.012, 0.034, 0.036, 0.042], [0.032, 0.05, 0.056, 0.031], [0.06, 0.061, 0.07, 0.021], [0.09, 0.07, 0.083, 0.011], [0.12, 0.076, 0.092, 0.004], [0.15, 0.08, 0.097, 0], [0.175, 0.076, 0.089, -0.004], [0.198, 0.06, 0.07, -0.008], [0.214, 0.036, 0.042, -0.01], [0.22, 0.014, 0.016, -0.01]], 22, 2.15), skin, 0, 0, 0], // chin, jaw and skull in one
    [round, skin, 0.083, 0.112, -0.004, 0.012, 0.028, 0.018], [round, skin, -0.083, 0.112, -0.004, 0.012, 0.028, 0.018],
    [new THREE.ConeGeometry(0.013, 0.048, 6), skin, 0, 0.114, 0.099, 1, 1, 1.1, -0.35], [round, skin, 0, 0.094, 0.103, 0.0145, 0.0105, 0.012],
    [round, lips, 0, 0.061, 0.087, 0.025, 0.0065, 0.009], [round, tone(lips, 1.08), 0, 0.054, 0.086, 0.021, 0.006, 0.009],
    ...[1, -1].flatMap((x) => [[round, '#f7f5f0', 0.033 * x, 0.131, 0.08, 0.0155, 0.0095, 0.011], [round, pick(['#3b2616', '#2b1a10', '#4a6a7a', '#4f6b3a'], 13), 0.033 * x, 0.131, 0.0895, 0.0068, 0.0072, 0.004], [round, tone(skin, 0.9), 0.033 * x, 0.1405, 0.082, 0.0175, 0.0042, 0.011], [round, tone(hair, 0.8), 0.034 * x, 0.153, 0.084, 0.0205, 0.0042, 0.008, 0, 0, 0.05 * x]]),
  ]
  const style = Math.floor(seed / 5) % 3, hat = is('head'), felt = dye('head')
  if (hat !== 'helmet') face.push([HAIRCAP, hair, 0, 0.124, -0.008, 0.09, 0.119, 0.111, -0.3])
  if (woman) {
    if (style === 0) face.push([round, hair, 0, 0.06, -0.068, 0.082, 0.15, 0.048], [round, hair, 0.072, 0.055, -0.022, 0.022, 0.115, 0.043], [round, hair, -0.072, 0.055, -0.022, 0.022, 0.115, 0.043]) // long
    else if (style === 1) { face.push([round, hair, 0, 0.12, -0.05, 0.084, 0.08, 0.06]); if (!hat) face.push([round, hair, 0, 0.19, -0.098, 0.044, 0.044, 0.044]) } // bun
    else face.push([round, hair, 0, 0.12, -0.05, 0.084, 0.08, 0.06], [pill(0.027, 0.2), hair, 0, 0.03, -0.125, 1, 1, 1, 0.25]) // ponytail
    face.push([round, '#e0c060', 0.089, 0.082, 0, 0.006, 0.006, 0.006], [round, '#e0c060', -0.089, 0.082, 0, 0.006, 0.006, 0.006])
  } else {
    face.push([round, hair, 0, 0.105, -0.045, 0.085, 0.07, 0.061])
    if (style === 0 && !hat) face.push([round, hair, 0, 0.215, 0.045, 0.058, 0.026, 0.048]) // quiff
    if (style === 1) face.push([round, tone(hair, 0.9), 0, 0.034, 0.034, 0.056, 0.036, 0.058], [round, tone(hair, 0.9), 0, 0.073, 0.086, 0.027, 0.0055, 0.01]) // beard
  }
  if (hat === 'cap') face.push([cap(1.5), felt, 0, 0.142, -0.006, 0.099, 0.108, 0.113, -0.1], [round, tone(felt, 0.8), 0, 0.158, 0.122, 0.072, 0.008, 0.07, 0.14], [round, tone(felt, 0.7), 0, 0.25, -0.004, 0.012, 0.007, 0.012])
  if (hat === 'beanie') face.push([cap(1.62), felt, 0, 0.142, -0.01, 0.1, 0.124, 0.114, -0.12], [ring(0.097, 0.019, 7, 18), tone(felt, 0.72), 0, 0.158, -0.004, 1, 1.1, 1.1, 1.47], [round, tone(felt, 1.25), 0, 0.28, -0.02, 0.03, 0.03, 0.03])
  if (hat === 'sunhat') face.push([cap(1.57), '#d9bd84', 0, 0.165, -0.006, 0.102, 0.1, 0.114], [tube(0.23, 0.236, 0.01, 22), '#d9bd84', 0, 0.172, 0], [tube(0.105, 0.106, 0.028, 18), felt, 0, 0.19, -0.006, 1, 1, 1.09])
  if (hat === 'helmet') face.push([cap(1.85), felt, 0, 0.13, -0.008, 0.118, 0.135, 0.134, -0.12], [cube(0.03, 0.006, 0.2), '#f4f1ea', 0, 0.262, -0.01], ...[1, -1].map((x) => [cube(0.008, 0.1, 0.014), '#26262b', 0.086 * x, 0.06, 0.02, 1, 1, 1, 0, 0, 0.18 * x]))
  if (is('eyes')) { const c = dye('eyes'), dark = is('eyes') === 'sunglasses'; for (const x of [1, -1]) face.push(dark ? [round, '#15151a', 0.034 * x, 0.13, 0.097, 0.025, 0.019, 0.006] : [ring(0.0215, 0.0032, 5, 16), c, 0.034 * x, 0.131, 0.099], [cube(0.004, 0.005, 0.1), c, 0.084 * x, 0.137, 0.048]); face.push([cube(0.018, 0.005, 0.005), c, 0, 0.137, 0.103]) }
  put(top_, face.map(([g, c, x, y, z, ...more]) => [g, c, x, y + rest[B.head][1] - 0.005, z + 0.004, ...more]), onHead)

  // ---------- fit the skin to the bones ----------
  const g = new THREE.Group(), inverse = BONES.map(() => new THREE.Matrix4()), one = new THREE.Vector3(1, 1, 1), hold = new THREE.Vector3(), lean = new THREE.Quaternion()
  for (const f of frame) {
    const n = BONES[f.i], s = /^(arm|fore|hand|fing|tip)L|^(arm|fore|hand|fing|tip)R|prop/.test(n) ? (n.endsWith('L') ? 1 : -1) : 0, S = rest[s > 0 ? B.armL : B.armR]; let q = rest[f.i]
    if (s) { const [x, y, z] = q.map((v, i) => v - S[i]), c = Math.cos(SPLAY * s), d = Math.sin(SPLAY * s); q = [S[0] + x * c - y * d, S[1] + x * d + y * c, S[2] + z]; lean.setFromAxisAngle(hold.set(0, 0, 1), SPLAY * s) } else lean.identity()
    inverse[f.i].compose(hold.fromArray(q), lean, one).invert()
  }
  for (const b of bones) { b.matrixAutoUpdate = false; g.add(b) }
  const skeleton = new THREE.Skeleton(bones, inverse), skinMesh = body.mesh(skeleton), headMesh = top_.mesh(skeleton)
  g.add(skinMesh, headMesh)
  g.userData = { person: true, bones, skeleton, frame, headMesh, seed, woman, size: (woman ? 0.95 : 1.01) + (seed % 7) * 0.008 }
  return g
}
