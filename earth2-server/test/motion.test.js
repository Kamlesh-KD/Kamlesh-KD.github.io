// The human body: feet that stay where they are put, riders that stay on their seat, and joints that hold together.
import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const out = join(await mkdtemp(join(tmpdir(), 'earth2-')), 'body.mjs')
await build({ stdin: { contents: "export * from './client/human.js'; export * from './client/motion.js'; export { makeVehicle, rigOf } from './client/vehicles.js'; export { animateAnimal } from './client/creatures.js'", resolveDir: process.cwd() }, bundle: true, format: 'esm', outfile: out, logLevel: 'error' })
const { makePerson, moveBody, swing, flinch, jointAt, eyesOf, makeVehicle, rigOf, animateAnimal, UPPER, FORE, THIGH, SHIN } = await import(out)
const R = 63710, card = (n) => ({ name: 'Test' + n, skin: n % 4, sex: n % 2, shirt: n % 5 }), far = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]))
const step = (g, s, more = {}) => moveBody(g, { dt: 1 / 60, doing: 0, P: [s.x ?? 0, R + (s.y ?? 0), s.z ?? 0], up: [0, 1, 0], ahead: [-Math.sin(s.b ?? 0), 0, Math.cos(s.b ?? 0)], side: [Math.cos(s.b ?? 0), 0, Math.sin(s.b ?? 0)], b: s.b ?? 0, floor: () => R, gravity: 1, high: s.y ?? 0, ...more })
const whole = (g, when) => { // no broken numbers, and bones keep their length
  const J = (b) => jointAt(g, b); for (const b of g.userData.bones) for (const v of b.matrix.elements) assert.ok(Number.isFinite(v), 'a broken number ' + when)
  for (const s of ['L', 'R']) for (const [a, b, l] of [['arm', 'fore', UPPER], ['fore', 'hand', FORE], ['thigh', 'shin', THIGH], ['shin', 'foot', SHIN]]) assert.ok(Math.abs(far(J(a + s), J(b + s)) - l) < 0.002, `${a}${s} stretched ${when}`)
}

test('feet stay where they are planted, at any pace and in bends', () => {
  for (const [v, most] of [[1.2, 0.003], [2, 0.006], [3.6, 0.01]]) {
    const g = makePerson(card(2)), s = { x: 0, z: 0, b: 0 }, size = g.userData.size; let worst = 0, steps = 0
    for (let i = 0; i < 600; i++) {
      if (i > 300) s.b += 0.8 / 60; s.z += (Math.cos(s.b) * v) / 60; s.x -= (Math.sin(s.b) * v) / 60; step(g, s, { doing: 1 }); if (i < 60) continue
      for (const [k, f] of g.userData.m.feet.entries()) { const t = jointAt(g, k ? 'toeR' : 'toeL'), w = [s.x + (Math.cos(s.b) * t[0] - Math.sin(s.b) * t[2]) * size, s.z + (Math.sin(s.b) * t[0] + Math.cos(s.b) * t[2]) * size], flat = !f.air && f.k > 0.18 && f.k < 0.4; if (flat && f.was) worst = Math.max(worst, far(w, f.was)); f.was = flat ? w : null }
    }
    steps = g.userData.m.steps / 10; whole(g, 'walking'); assert.ok(worst < most, `${v} m/s: slid ${worst}`); assert.ok(steps > 1.4 && steps < 3.5, `${v} m/s: ${steps} steps a second`)
  }
})
test('riders stay on the seat with their hands on the bars, however hard they lean and steer', () => {
  for (const k of ['bike', 'scooter', 'bicycle', 'horse', 'car', 'suv', 'van', 'bus', 'sports']) {
    const v = makeVehicle(k, 1), g = makePerson(card(3)), size = g.userData.size; let hip = [9, -9], side = 0, hands = 0
    for (let i = 0; i < 400; i++) {
      const lean = Math.sin(i / 25) * 0.85, steer = Math.sin(i / 25) * 0.4; if (k === 'horse') animateAnimal(v.userData.animal, 1 / 60, i > 200 ? 2 : 1)
      const rig = rigOf(k, 0, steer, i / 9, v.userData.animal); step(g, { z: i / 5, b: 0 }, { doing: 7, ride: { ...rig, drive: true, v: 12, lean, steer, lift: Math.sin(i) * 0.04, gas: 1 } }); if (i < 60) continue
      const h = jointAt(g, 'hips').map((q) => q * size), up = h[1] - rig.seat[1]; hip = [Math.min(hip[0], up), Math.max(hip[1], up)]; side = Math.max(side, Math.abs(h[0] - rig.seat[0]))
      for (const [n, s] of ['L', 'R'].entries()) hands = Math.max(hands, far(jointAt(g, 'hand' + s).map((q) => q * size), rig.hands?.[n].at ?? rig.grips[n]))
    }
    whole(g, 'on a ' + k); assert.ok(hip[0] > 0.02 && hip[1] < 0.26, `${k}: hips ${hip} above the seat`); assert.ok(side < 0.07, `${k}: ${side} m to the side`); assert.ok(hands < 0.18, `${k}: hands ${hands} m from the bars`)
  }
})
test('a jump, a blow and a fall end in a body that stands again', () => {
  const g = makePerson(card(1)); for (let i = 0; i < 60; i++) step(g, {})
  const tall = jointAt(g, 'head')[1]; for (let i = 0; i < 48; i++) { const q = i / 60, y = Math.max(0, 3.9 * q - 4.905 * q * q); step(g, { y }, { air: y > 0, vy: 3.9 - 9.81 * q }); whole(g, 'jumping') }
  let low = 9; for (let i = 0; i < 30; i++) { step(g, {}); low = Math.min(low, jointAt(g, 'hips')[1]) } assert.ok(low < 0.88, 'knees take up the landing')
  for (const k of ['punch', 'chop', 'throw', 'reach', 'kick']) { for (let i = 0; i < 40; i++) step(g, {}); const rest = jointAt(g, 'handR')[2]; swing(g, k, 1.1); let reach = 0; for (let i = 0; i < 50; i++) { step(g, {}); whole(g, k); reach = Math.max(reach, jointAt(g, 'handR')[2], jointAt(g, 'handL')[2], jointAt(g, 'footR')[2]) } assert.ok(reach > rest + 0.25, `${k} reaches ${reach}`) }
  flinch(g, 2, 1); for (let i = 0; i < 90; i++) { step(g, {}, { doing: 14, thrown: true }); whole(g, 'thrown') } let top = 0; for (let i = 0; i < 90; i++) { step(g, {}, { doing: 6 }); whole(g, 'down') } top = jointAt(g, 'head')[1]; assert.ok(top < 0.6, `lies down, head at ${top}`)
  for (let i = 0; i < 150; i++) step(g, {}); assert.ok(Math.abs(jointAt(g, 'head')[1] - tall) < 0.05, 'stands up again')
})
test('nothing breaks when movements follow each other at random', () => {
  let r = 7; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647
  for (let n = 0; n < 6; n++) { const g = makePerson(card(n)), s = { x: 0, y: 0, z: 0, b: 0 }; for (let k = 0; k < 60; k++) { const doing = Math.floor(rnd() * 15), v = rnd() * 9, w = (rnd() - 0.5) * 8, dt = rnd() < 0.1 ? 0.1 : 1 / 60; if (rnd() < 0.3) swing(g, ['punch', 'chop', 'throw', 'reach', 'kick'][Math.floor(rnd() * 5)], rnd() * 2); if (rnd() < 0.1) s.x += 500; for (let i = 0; i < 25; i++) { s.b += w * dt; s.z += Math.cos(s.b) * v * dt; s.x -= Math.sin(s.b) * v * dt; step(g, s, { dt, doing: doing === 7 ? 0 : doing, thrown: doing === 14, vy: (rnd() - 0.5) * 20, high: rnd() * 3, bank: rnd() - 0.5, look: rnd() < 0.3 ? [w, 0.3] : null }) } whole(g, 'doing ' + doing); assert.ok(eyesOf(g).every(Number.isFinite)) } }
})
