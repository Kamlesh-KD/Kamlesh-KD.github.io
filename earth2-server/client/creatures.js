// Animals: a skin of muscle over a simple skeleton, each kind with its own build, coat and way of moving.
import * as THREE from 'three'
import { ANIMALS } from '../shared/species.js'
import { Geo, T, solid, shadeOf } from './gfx.js'

const ball = new THREE.SphereGeometry(1, 14, 10), small = new THREE.SphereGeometry(1, 8, 6), cone = new THREE.ConeGeometry(1, 1, 8)
// len: length of the body, high: height of its back, deep: depth of the chest, neck [length, lift], head size, muzzle length
const BUILD = {
  cow: { len: 1.5, high: 1.12, deep: 0.36, neck: [0.42, 0.12], head: 0.17, nose: 0.26, leg: 0.075, coat: 'patches', ears: 'side', horns: 'short', tail: 'tuft', udder: 1 },
  yak: { len: 1.5, high: 1.12, deep: 0.42, neck: [0.4, -0.02], head: 0.17, nose: 0.24, leg: 0.085, coat: 'fur', ears: 'side', horns: 'long', tail: 'bush', shag: 1 },
  sheep: { len: 1.15, high: 0.92, deep: 0.38, neck: [0.32, 0.2], head: 0.13, nose: 0.2, leg: 0.045, coat: 'plain', wool: 1, ears: 'side', tail: 'stub', face: '#3a332f' },
  horse: { len: 1.5, high: 1.2, deep: 0.3, neck: [0.62, 0.58], head: 0.13, nose: 0.34, leg: 0.06, coat: 'fur', ears: 'up', tail: 'long', mane: '#241a16' },
  zebra: { len: 1.4, high: 1.12, deep: 0.3, neck: [0.55, 0.5], head: 0.13, nose: 0.3, leg: 0.058, coat: 'zebra', ears: 'up', tail: 'tuft', mane: '#26222a' },
  deer: { len: 1.25, high: 1.12, deep: 0.23, neck: [0.5, 0.52], head: 0.11, nose: 0.23, leg: 0.036, coat: 'fur', ears: 'up', horns: 'antler', tail: 'stub', belly: '#e6d6bb' },
  camel: { len: 1.5, high: 1.3, deep: 0.33, neck: [0.85, 0.55], head: 0.13, nose: 0.3, leg: 0.062, coat: 'fur', ears: 'up', tail: 'tuft', hump: 1 },
  elephant: { len: 1.55, high: 1.22, deep: 0.56, neck: [0.25, 0.1], head: 0.34, nose: 0, leg: 0.15, coat: 'hide', ears: 'fan', tail: 'tuft', trunk: 1 },
  capybara: { len: 1.25, high: 0.72, deep: 0.33, neck: [0.25, 0.12], head: 0.19, nose: 0.24, leg: 0.065, coat: 'fur', ears: 'dot', tail: 'none' },
  lion: { len: 1.4, high: 0.92, deep: 0.27, neck: [0.32, 0.2], head: 0.19, nose: 0.15, leg: 0.07, coat: 'fur', ears: 'dot', tail: 'tuft', ruff: '#7a4a24', paws: 1 },
  tiger: { len: 1.5, high: 0.88, deep: 0.27, neck: [0.3, 0.16], head: 0.19, nose: 0.15, leg: 0.072, coat: 'tiger', ears: 'dot', tail: 'cat', paws: 1, belly: '#f2e8d6' },
  jaguar: { len: 1.35, high: 0.82, deep: 0.25, neck: [0.28, 0.14], head: 0.18, nose: 0.14, leg: 0.068, coat: 'spots', ears: 'dot', tail: 'cat', paws: 1 },
  wolf: { len: 1.2, high: 0.92, deep: 0.23, neck: [0.32, 0.22], head: 0.14, nose: 0.23, leg: 0.045, coat: 'fur', ears: 'up', tail: 'bush', belly: '#cfcac0' },
  bear: { len: 1.4, high: 0.98, deep: 0.42, neck: [0.32, 0.08], head: 0.22, nose: 0.2, leg: 0.11, coat: 'fur', ears: 'dot', tail: 'stub', shag: 1, paws: 1 },
  polarbear: { len: 1.5, high: 0.98, deep: 0.41, neck: [0.45, 0.1], head: 0.2, nose: 0.23, leg: 0.115, coat: 'fur', ears: 'dot', tail: 'stub', paws: 1 },
}
const kept = new Map()
function build(k, color, saddle) {
  const key = `${k}.${color ?? ''}.${saddle ?? ''}`
  if (kept.has(key)) return kept.get(key)
  const a = ANIMALS[k], main = color ?? a.color, body = new Geo(), legs = [], dark = '#1a1614'; let out
  const limb = (x, y, z, parts) => { const g = new Geo(); parts(g); legs.push({ at: [x, y, z], geo: g.build() }) }
  if (k === 'penguin') {
    const o = { layer: T.fur, repeat: [3, 2] }; body.add(ball, main, [0, 0.72, 0], [0.31, 0.56, 0.29], [0.06, 0, 0], o); body.add(ball, a.patch, [0, 0.7, 0.07], [0.26, 0.5, 0.25], [0.06, 0, 0], o); body.add(ball, main, [0, 1.36, 0.04], [0.17, 0.19, 0.18], [0, 0, 0], o); for (const s of [1, -1]) { body.add(small, '#f2b134', [s * 0.13, 1.33, 0.03], [0.05, 0.09, 0.07]); body.add(small, '#111', [s * 0.1, 1.41, 0.15], [0.02], [0, 0, 0], { gloss: 200 }); body.add(ball, main, [s * 0.34, 0.8, -0.02], [0.045, 0.36, 0.12], [0.1, 0, s * 0.18], o) } body.add(cone, '#2a2420', [0, 1.35, 0.27], [0.04, 0.2, 0.05], [1.65, 0, 0], { gloss: 80 }); body.add(cone, main, [0, 0.24, -0.26], [0.1, 0.28, 0.06], [-2, 0, 0])
    for (const s of [1, -1]) limb(s * 0.13, 0.16, 0.05, (g) => { g.limb([0, 0, 0], [0, -0.12, 0.02], 0.05, 0.045, '#e08a2c'); g.add(ball, '#e08a2c', [0, -0.135, 0.09], [0.09, 0.025, 0.13]) }); out = { body: body.build(), legs }
  } else if (a.upright) {
    const roo = k === 'kangaroo', o = { layer: T.fur, repeat: [3, 2] }, light = shadeOf(main, 1.3), s0 = roo ? 1 : 0.8
    body.add(ball, main, [0, 0.72 * s0, -0.06], [0.27, 0.38, 0.27], [0.45, 0, 0], o); body.add(ball, main, [0, 1.12 * s0, 0.12], [0.2, 0.34, 0.18], [0.35, 0, 0], o); body.add(ball, light, [0, 0.92 * s0, 0.1], [0.19, 0.4, 0.17], [0.4, 0, 0], o); body.limb([0, 1.34 * s0, 0.2], [0, 1.56 * s0, 0.28], 0.1, 0.085, main, { layer: T.fur }); body.add(ball, roo ? main : light, [0, 1.62 * s0, 0.32], [0.11, 0.115, 0.13], [0, 0, 0], o); body.add(ball, light, [0, 1.58 * s0, roo ? 0.46 : 0.42], [0.06, 0.055, roo ? 0.13 : 0.07], [0.25, 0, 0], o); body.add(small, dark, [0, 1.6 * s0, roo ? 0.58 : 0.48], [0.025], [0, 0, 0], { gloss: 120 })
    for (const s of [1, -1]) { roo ? body.add(ball, main, [s * 0.08, 1.84 * s0, 0.26], [0.045, 0.17, 0.025], [-0.1, 0, -s * 0.22], o) : body.add(ball, light, [s * 0.12, 1.63 * s0, 0.3], [0.02, 0.05, 0.045]); body.add(small, '#0c0a0a', [s * 0.07, 1.66 * s0, 0.42], [0.02], [0, 0, 0], { gloss: 230 }); const l = roo ? 0.26 : 0.42; body.limb([s * 0.17, 1.26 * s0, 0.18], [s * 0.21, 1.26 * s0 - l * 0.7, 0.34], 0.045, 0.035, main, { layer: T.fur }); body.limb([s * 0.21, 1.26 * s0 - l * 0.7, 0.34], [s * 0.17, 1.26 * s0 - l * 1.05, 0.5], 0.034, 0.028, main, { layer: T.fur }) }
    let t = [0, 0.5 * s0, -0.24]; for (const q of roo ? [[0, 0.24, -0.62], [0, 0.1, -1.05], [0, 0.08, -1.45]] : [[0, 0.5, -0.55], [0, 0.75, -0.75], [0, 0.95, -0.62]]) { body.limb(t, q, roo ? 0.13 * (1 + t[2] * 0.55) + 0.02 : 0.035, roo ? 0.13 * (1 + q[2] * 0.55) + 0.02 : 0.028, main, { layer: T.fur }); t = q }
    for (const s of [1, -1]) limb(s * 0.18, 0.62 * s0, -0.06, (g) => { g.add(ball, main, [0, -0.08, 0.02], [0.115, 0.24, 0.17], [0.3, 0, 0], o); g.limb([0, -0.26 * s0, 0.12], [0, -0.48 * s0, -0.1], 0.055, 0.035, main, { layer: T.fur }); g.limb([0, -0.48 * s0, -0.1], [0, -0.58 * s0, 0.02], 0.035, 0.035, main, { layer: T.fur }); g.add(ball, shadeOf(main, 0.6), [0, -0.59 * s0, 0.12], [0.05, 0.03, roo ? 0.21 : 0.12]) }); out = { body: body.build(), legs }
  } else {
    const b = BUILD[k], coat = T[b.coat], o = { layer: coat, repeat: b.coat === 'fur' || b.coat === 'hide' ? [3, 2] : [1.5, 1] }, L = b.len / 2, H = b.high, D = b.deep, my = H - D * 0.95, leg = b.leg, face = b.face ?? main, wool = b.wool ? { layer: T.render, repeat: [5, 4] } : o, part = (col, p, s, r = [0, 0, 0], q = wool) => body.add(ball, col, p, s, r, q)
    part(main, [0, my, 0], [D * 0.86, D, L * 0.98]); part(main, [0, my + D * 0.08, L * 0.5], [D * 0.84, D * 1.02, D * 1.25]); part(main, [0, my + D * 0.1, -L * 0.52], [D * 0.88, D * 0.96, D * 1.2]) // ribs, shoulder, haunch
    if (b.belly) part(b.belly, [0, my - D * 0.16, 0], [D * 0.72, D * 0.88, L * 0.8])
    if (b.wool) for (let i = 0; i < 40; i++) { const u = i * 2.4, v = -0.55 + (i / 40) * 1.55, r = Math.sqrt(Math.max(0.05, 1 - v * v)); body.add(small, shadeOf(main, 0.92 + (i % 5) * 0.03), [Math.cos(u) * r * D * 0.92, my + v * D * 0.95, Math.sin(u) * r * L * 0.98], [0.13, 0.12, 0.13], [0, 0, 0], { layer: T.render }) }
    if (b.shag) for (let i = 0; i < 26; i++) { const s = i % 2 ? 1 : -1, z = -L * 0.8 + (i / 26) * L * 1.6; body.add(cone, shadeOf(main, 0.85), [s * D * 0.72, my - D * 0.62, z], [0.09, 0.36 * (k === 'bear' ? 0.5 : 1), 0.09], [Math.PI, 0, s * 0.12], { layer: T.fur }) }
    if (b.hump) { part(main, [0, my + D * 1.12, -0.02], [D * 0.55, D * 0.8, D * 0.85]) } if (b.udder) part('#e0a59a', [0, my - D * 0.9, -L * 0.4], [0.12, 0.1, 0.14], [0, 0, 0], { layer: T.skin })
    const n0 = [0, my + D * 0.35, L * 0.78], n1 = [0, n0[1] + b.neck[1], n0[2] + Math.sqrt(Math.max(0.01, b.neck[0] ** 2 - b.neck[1] ** 2) || 0.05)], hs = b.head
    if (k === 'camel') { const m = [0, n0[1] - 0.02, n0[2] + 0.38]; body.limb(n0, m, D * 0.5, 0.13, main, o, 10); body.limb(m, n1, 0.13, 0.095, main, o, 10) } else body.limb([0, n0[1] - D * 0.1, n0[2] - 0.12], n1, D * (b.trunk ? 0.8 : 0.62), hs * (b.neck[0] > 0.45 ? 0.78 : 0.95), main, o, 12)
    if (b.ruff) for (let i = 0; i < 34; i++) { const u = i * 2.4, r = 0.2 + (i % 4) * 0.035; body.add(small, shadeOf(b.ruff, 0.75 + (i % 6) * 0.09), [Math.cos(u) * r, n1[1] + Math.sin(u) * r * 1.1 - 0.03, n1[2] - 0.05 - (i % 3) * 0.09], [0.11, 0.14, 0.11], [0, 0, 0], { layer: T.fur }) }
    if (b.mane) for (let i = 0; i < 9; i++) { const t = i / 8, y = n0[1] + D * 0.45 + (n1[1] + hs * 0.9 - n0[1] - D * 0.45) * t, z = n0[2] - 0.1 + (n1[2] - n0[2] + 0.03) * t; body.add(ball, b.mane, [k === 'horse' ? 0.035 : 0, y, z], [0.03, 0.13, 0.085], [-0.6, 0, 0], { layer: T.fur }) }
    const hy = n1[1], hz = n1[2], drop = b.neck[0] > 0.45 ? 0.55 : 0.22, e = b.nose, tip = [0, hy - Math.sin(drop) * e * 1.15, hz + Math.cos(drop) * e * 1.15 + hs * 0.35]
    part(face, [0, hy, hz], [hs * 0.92, hs, hs * 1.1], [0, 0, 0], o); if (e) { body.limb([0, hy - hs * 0.1, hz + hs * 0.35], tip, hs * 0.72, hs * 0.46, face, o, 10); part(b.belly && !b.paws ? b.belly : shadeOf(face, k === 'horse' || k === 'cow' ? 0.62 : 0.9), tip, [hs * 0.47, hs * 0.42, hs * 0.42], [0, 0, 0], { layer: T.skin }); body.add(small, dark, [0, tip[1] + hs * 0.2, tip[2] + hs * 0.32], [hs * 0.2, hs * 0.12, hs * 0.12], [0, 0, 0], { gloss: 130 }) }
    for (const s of [1, -1]) {
      body.add(small, '#0b0909', [s * hs * 0.74, hy + hs * 0.28, hz + hs * 0.62], [hs * 0.15], [0, 0, 0], { gloss: 240 })
      if (b.ears === 'up') body.add(cone, main, [s * hs * 0.6, hy + hs * 1.25, hz - hs * 0.2], [hs * 0.3, hs * 1.1, hs * 0.16], [-0.12, 0, -s * 0.24], { layer: T.fur }); if (b.ears === 'side') body.add(ball, main, [s * hs * 1.45, hy + hs * 0.35, hz - hs * 0.15], [hs * 0.62, hs * 0.2, hs * 0.34], [0, 0, -s * 0.2], { layer: T.fur }); if (b.ears === 'dot') body.add(ball, shadeOf(main, 0.85), [s * hs * 0.72, hy + hs * 0.88, hz - hs * 0.1], [hs * 0.3, hs * 0.32, hs * 0.14], [0, 0, 0], { layer: T.fur })
      if (b.ears === 'fan') { body.add(ball, main, [s * 0.52, hy - 0.05, hz - 0.12], [0.34, 0.48, 0.035], [0, s * 0.55, s * 0.1], o); body.limb([s * 0.16, hy - 0.22, hz + 0.22], [s * 0.2, hy - 0.42, hz + 0.5], 0.045, 0.036, '#efe6d0', { gloss: 90 }); body.limb([s * 0.2, hy - 0.42, hz + 0.5], [s * 0.17, hy - 0.36, hz + 0.76], 0.036, 0.012, '#efe6d0', { gloss: 90 }) }
      if (b.horns === 'short' || b.horns === 'long') { const l = b.horns === 'long' ? 1.6 : 1; body.limb([s * hs * 0.6, hy + hs * 0.75, hz], [s * hs * (1.2 + l * 0.35), hy + hs * 1.05, hz + 0.02], 0.032, 0.026, '#d9ccb0', { gloss: 60 }); body.limb([s * hs * (1.2 + l * 0.35), hy + hs * 1.05, hz + 0.02], [s * hs * (1.35 + l * 0.35), hy + hs * (1.3 + l * 0.6), hz + 0.05], 0.026, 0.006, '#4a4038', { gloss: 60 }) }
      if (b.horns === 'antler') { const p = [[s * 0.05, hy + 0.1, hz - 0.03], [s * 0.17, hy + 0.34, hz - 0.14], [s * 0.3, hy + 0.58, hz - 0.08], [s * 0.27, hy + 0.78, hz + 0.05]]; for (let i = 0; i < 3; i++) body.limb(p[i], p[i + 1], 0.02 - i * 0.004, 0.016 - i * 0.004, '#a58a64', {}, 5); body.limb(p[1], [s * 0.13, hy + 0.46, hz + 0.08], 0.013, 0.004, '#a58a64', {}, 4); body.limb(p[2], [s * 0.42, hy + 0.72, hz - 0.12], 0.012, 0.004, '#a58a64', {}, 4) }
    }
    if (b.trunk) { let p = [0, hy - 0.12, hz + 0.28]; for (const [i, q] of [[0, hy - 0.42, hz + 0.46], [0, hy - 0.72, hz + 0.45], [0, hy - 0.98, hz + 0.4], [0, hy - 1.14, hz + 0.5]].entries()) { body.limb(p, q, 0.14 - i * 0.024, 0.116 - i * 0.024, main, o, 10); p = q } }
    const tz = -L * 0.98 - 0.02, ty = my + D * 0.55; if (b.tail === 'tuft' || b.tail === 'cat' || b.tail === 'long') { const p1 = [0, ty - 0.22, tz - (b.tail === 'cat' ? 0.22 : 0.1)], p2 = b.tail === 'cat' ? [0, ty - 0.32, tz - 0.55] : [0, ty - 0.52, tz - 0.1]; if (b.tail === 'long') body.add(ball, b.mane, [0, ty - 0.32, tz - 0.08], [0.06, 0.38, 0.075], [0.12, 0, 0], { layer: T.fur }); else { body.limb([0, ty, tz + 0.08], p1, 0.036, 0.028, main, o); body.limb(p1, p2, 0.028, 0.024, main, o); if (b.tail === 'tuft') body.add(ball, shadeOf(main, 0.4), p2, [0.045, 0.09, 0.045], [0, 0, 0], { layer: T.fur }) } }
    if (b.tail === 'bush') body.add(ball, main, [0, ty - 0.2, tz - 0.14], [0.085, 0.3, 0.1], [0.5, 0, 0], { layer: T.fur }); if (b.tail === 'stub') part(b.belly ?? main, [0, ty - 0.02, tz], [0.06, 0.08, 0.06])
    if (saddle) { body.add(ball, '#7b2f2a', [0, my + D * 0.42, -0.02], [D * 0.95, D * 0.72, 0.34], [0, 0, 0], { layer: T.fabric, repeat: [4, 2] }); body.add(ball, '#4a2c1c', [0, my + D * 0.98, -0.02], [0.17, 0.07, 0.25], [0, 0, 0], { gloss: 90 }); body.add(ball, '#4a2c1c', [0, my + D * 1.12, -0.24], [0.15, 0.09, 0.05], [0, 0, 0], { gloss: 90 }); for (const s of [1, -1]) { body.limb([s * D * 0.92, my + D * 0.6, 0.04], [s * D * 1.02, my - D * 0.75, 0.06], 0.012, 0.012, '#3b2216'); body.add(new THREE.TorusGeometry(0.06, 0.01, 4, 12), '#b9bdc4', [s * D * 1.02, my - D * 0.95, 0.06], [1], [0, Math.PI / 2, 0], { gloss: 190 }); body.limb([s * hs * 0.5, tip[1] + 0.02, tip[2] - 0.05], [s * 0.1, my + D * 1.15, 0.25], 0.008, 0.008, '#2b1a10', {}, 4) } }
    const hoof = b.paws || b.trunk ? shadeOf(main, 0.8) : '#26201c', lh = my - D * 0.15
    for (const [x, z, hind] of [[1, L * 0.62, 0], [-1, L * 0.62, 0], [1, -L * 0.62, 1], [-1, -L * 0.62, 1]]) limb(x * D * 0.56, lh, z, (g) => {
      const kx = hind ? -0.055 : 0.02, q = { layer: coat, repeat: o.repeat }, c = b.wool ? face : main; g.add(ball, main, [0, -lh * 0.1, 0], [leg * 1.75, lh * 0.36, leg * (hind ? 2.9 : 2.2)], [hind ? 0.18 : 0, 0, 0], q); g.limb([0, -lh * 0.22, hind ? 0.05 : 0], [0, -lh * 0.54, kx], leg * 1.25, leg * 0.85, c, q, 8); g.limb([0, -lh * 0.54, kx], [0, -lh * 0.9, hind ? 0.01 : 0], leg * 0.82, leg * 0.66, c, q, 8); g.add(ball, hoof, [0, -lh * 0.955, b.paws ? 0.05 : 0.012], [leg * (b.paws ? 1.35 : 1), lh * 0.05, leg * (b.paws ? 1.9 : 1.25)], [0, 0, 0], { gloss: 30 })
    })
    out = { body: body.build(), legs }
  }
  out.body.userData.shared = true; for (const l of out.legs) l.geo.userData.shared = true
  kept.set(key, out)
  return out
}
// Animals of the sea have no legs: they swim with a tail that beats.
function swimmer(k) {
  if (kept.has(k)) return kept.get(k)
  const a = ANIMALS[k], g = new Geo(), t = new Geo(), o = { layer: k === 'turtle' ? T.hide : T.skin, repeat: [3, 3], gloss: 70 }, main = a.color, pale = a.patch
  if (k === 'turtle') { g.add(ball, main, [0, 0.12, 0], [0.42, 0.2, 0.52], [0, 0, 0], { layer: T.scales, repeat: [3, 3], gloss: 70 }); g.add(ball, pale, [0, 0.04, 0], [0.38, 0.12, 0.48], [0, 0, 0], o); g.add(ball, '#7a8a5a', [0, 0.12, 0.62], [0.1, 0.09, 0.14], [0, 0, 0], o); for (const s of [1, -1]) { g.add(ball, '#66764a', [s * 0.5, 0.06, 0.28], [0.34, 0.03, 0.12], [0, s * 0.6, 0], o); g.add(ball, '#66764a', [s * 0.32, 0.05, -0.42], [0.16, 0.025, 0.09], [0, -s * 0.7, 0], o) } t.add(small, main, [0, 0.05, -0.1], [0.03, 0.02, 0.1]) }
  else {
    const fat = k === 'whale' ? 0.34 : k === 'shark' ? 0.2 : 0.19; g.add(ball, main, [0, 0, 0.1], [fat, fat * 1.02, 0.82], [0, 0, 0], o); g.add(ball, pale, [0, -fat * 0.18, 0.12], [fat * 0.9, fat * 0.88, 0.76], [0, 0, 0], o)
    if (k === 'dolphin') { g.limb([0, -0.02, 0.8], [0, -0.05, 1.08], 0.07, 0.03, main, o); g.add(ball, main, [0, 0.05, 0.72], [0.12, 0.11, 0.16], [0, 0, 0], o) } if (k === 'shark') g.add(cone, main, [0, 0.01, 0.98], [0.13, 0.36, 0.1], [1.5708, 0, 0], o); if (k === 'whale') for (let i = -4; i <= 4; i++) g.limb([i * 0.05, -0.27 + Math.abs(i) * 0.012, 0.75], [i * 0.055, -0.3 + Math.abs(i) * 0.012, 0.05], 0.008, 0.006, '#8b969c', {}, 3)
    g.add(cone, main, [0, fat * 0.92 + 0.1, k === 'whale' ? -0.35 : 0], [0.035, k === 'whale' ? 0.16 : 0.32, 0.17], [-0.5, 0, 0], o); for (const s of [1, -1]) { g.add(ball, main, [s * (fat + 0.14), -0.08, 0.36], [0.24, 0.02, 0.1], [0, s * 0.55, -s * 0.4], o); g.add(small, '#0c0c0e', [s * fat * 0.72, 0.03, 0.66], [0.022], [0, 0, 0], { gloss: 240 }) }
    t.limb([0, 0, 0.1], [0, 0.01, -0.42], fat * 0.72, 0.05, main, o, 10); if (k === 'shark') { t.add(cone, main, [0, 0.2, -0.52], [0.025, 0.44, 0.12], [-0.7, 0, 0], o); t.add(cone, main, [0, -0.12, -0.48], [0.02, 0.26, 0.09], [-2.4, 0, 0], o) } else for (const s of [1, -1]) t.add(ball, main, [s * 0.18, 0.01, -0.5], [0.22, 0.02, 0.1], [0, s * 0.5, 0], o)
  }
  const out = { body: g.build(), tail: t.build() }; out.body.userData.shared = out.tail.userData.shared = true; kept.set(k, out); return out
}
export function makeAnimal(k, color, saddle) {
  const a = ANIMALS[k], g = new THREE.Group(), body = new THREE.Group(), legs = [], add = (geo, to) => { const o = new THREE.Mesh(geo, solid); o.castShadow = o.receiveShadow = true; to.add(o); return o }
  if (a.sea) { const s = swimmer(k), tail = new THREE.Group(); tail.position.z = k === 'turtle' ? -0.45 : -0.55; add(s.body, body); add(s.tail, tail); body.add(tail); g.add(body); g.scale.setScalar(a.size); g.userData = { body, legs, tail, stride: Math.random() * 6, size: a.size, sea: k }; return g }
  const s = build(k, color, saddle); add(s.body, body); for (const l of s.legs) { const j = new THREE.Group(); j.position.set(...l.at); add(l.geo, j); body.add(j); legs.push(j) }
  g.add(body); g.scale.setScalar(a.size * (1 + ((a.upright ? 0 : 1) * 0))); g.userData = { body, legs, stride: Math.random() * 6, size: a.size, hop: k === 'kangaroo', waddle: k === 'penguin' }
  return g
}
export function animateAnimal(g, dt, doing) {
  const u = g.userData, fast = doing === 2, k = Math.min(1, dt * 10), down = doing === 6
  if (u.sea) { u.stride += dt * (fast ? 9 : 4); const b = Math.sin(u.stride); if (u.sea === 'shark') { u.tail.rotation.y = b * 0.4; u.body.rotation.y = -b * 0.07 } else { u.tail.rotation.x = b * 0.35; u.body.rotation.x = -b * 0.07 } u.body.rotation.z += ((down ? 3 : 0) - u.body.rotation.z) * k; return }
  u.stride += dt * (fast ? 13 : 5.5)
  const s = Math.sin(u.stride), c = Math.cos(u.stride), walk = doing === 1 || fast, w = fast ? 0.8 : 0.36
  // A walk moves the legs one after another; a gallop throws the front pair, then the back pair.
  u.legs.forEach((l, i) => { const at = !walk ? 0 : u.hop ? s * 0.8 : fast ? (i < 2 ? Math.sin(u.stride + i * 0.5) : Math.sin(u.stride + 2.6 + i * 0.4)) * w : Math.sin(u.stride + [0, 3.14, 4.71, 1.57][i]) * w; l.rotation.x += (at - l.rotation.x) * k * 1.6 })
  const rest = doing === 4 && !u.waddle && !u.hop; if (rest) u.legs.forEach((l, i) => { l.rotation.x += ((i < 2 ? -1.35 : 1.35) - l.rotation.x) * k })
  const graze = doing === 3 ? 0.16 : 0, roll = u.waddle && walk ? s * 0.14 : 0
  u.body.rotation.z += ((down ? 1.5 : roll) - u.body.rotation.z) * k; u.body.rotation.x += ((down ? 0 : fast && !u.hop ? c * 0.07 : graze) - u.body.rotation.x) * k
  u.body.position.y += ((down ? 0.25 : rest ? -0.42 : fast ? Math.abs(Math.sin(u.stride * 0.5)) * (u.hop ? 0.7 : 0.12) : walk ? Math.abs(s) * 0.018 : 0) - u.body.position.y) * k
}
