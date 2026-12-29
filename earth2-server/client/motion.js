// How a human body moves. Nothing here is a recorded animation: feet are planted on the real ground and stay there until
// they are lifted, the hips ride over them, joints bend to fit, and weight, lean and recoil come from springs and gravity.
// Everything is worked out in the body's own space (x left, y up, z forward), then written to the bones.
import * as THREE from 'three'
import { B, UPPER, FORE, THIGH, SHIN, SOLE, HIPS } from './human.js'

const { sin, cos, min, max, abs, PI, hypot, sqrt, exp, atan2, acos, floor } = Math, TAU = PI * 2
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }, mix = (a, b, k) => a + (b - a) * k
const wrap = (a) => atan2(sin(a), cos(a)), near = (rate, dt) => 1 - exp(-rate * dt)
// vectors and turns, as plain arrays
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a) => hypot(a[0], a[1], a[2]), unit = (a) => mul(a, 1 / (len(a) || 1)), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], lerp = (a, b, k) => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)]
const by = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]]
const back = (q) => [-q[0], -q[1], -q[2], q[3]], rx = (a) => [sin(a / 2), 0, 0, cos(a / 2)], ry = (a) => [0, sin(a / 2), 0, cos(a / 2)], rz = (a) => [0, 0, sin(a / 2), cos(a / 2)]
const turned = (q, v) => { const [x, y, z, w] = q, a = w * v[0] + y * v[2] - z * v[1], b = w * v[1] + z * v[0] - x * v[2], c = w * v[2] + x * v[1] - y * v[0], d = -x * v[0] - y * v[1] - z * v[2]; return [a * w - d * x - b * z + c * y, b * w - d * y - c * x + a * z, c * w - d * z - a * y + b * x] }
const blend = (a, b, k) => { const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1, q = [0, 1, 2, 3].map((i) => a[i] * (1 - k) + b[i] * s * k), l = hypot(...q) || 1; return q.map((v) => v / l) }
const axes = (x, y, z) => { // a turn from three axes at right angles
  const t = x[0] + y[1] + z[2]
  if (t > 0) { const s = 0.5 / sqrt(t + 1); return [(y[2] - z[1]) * s, (z[0] - x[2]) * s, (x[1] - y[0]) * s, 0.25 / s] }
  if (x[0] > y[1] && x[0] > z[2]) { const s = 2 * sqrt(1 + x[0] - y[1] - z[2]); return [0.25 * s, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s] }
  if (y[1] > z[2]) { const s = 2 * sqrt(1 + y[1] - x[0] - z[2]); return [(y[0] + x[1]) / s, 0.25 * s, (z[1] + y[2]) / s, (z[0] - x[2]) / s] }
  const s = 2 * sqrt(1 + z[2] - x[0] - y[1]); return [(z[0] + x[2]) / s, (z[1] + y[2]) / s, 0.25 * s, (x[1] - y[0]) / s]
}
const ypr = (y, p = 0, r = 0) => by(ry(y), by(rx(p), rz(r)))
const along = (down, front) => { const y = mul(unit(down), -1); let x = cross(y, front); if (len(x) < 1e-4) x = cross(y, [0, 0.01, 1]); x = unit(x); return axes(x, y, cross(x, y)) } // a bone that points `down`, with its front towards `front`
export const grip = (thumb, fingers) => { const y = mul(unit(fingers), -1), z = unit(sub(thumb, mul(y, dot(thumb, y)))); return axes(cross(y, z), y, z) }
export const holds = (rod, fingers) => { const z = unit(rod), y = mul(unit(sub(fingers, mul(z, dot(fingers, z)))), -1); return axes(cross(y, z), y, z) } // a hand around a rod, thumb towards its end
// Two bones that must reach a point: where the knee or elbow goes, given the side it bends towards.
function reach(from, to, a, b, side) {
  const d = sub(to, from), l = clamp(len(d), abs(a - b) + 0.05, (a + b) * 0.9985), n = unit(d), s = unit(sub(side, mul(n, dot(side, n)))), c = (a * a + l * l - b * b) / (2 * a * l), h = a * sqrt(max(0, 1 - c * c)), mid = add(from, add(mul(n, a * c), mul(s, h)))
  return { mid, end: add(from, mul(n, l)) }
}
const spring = (s, to, k, c, dt) => { for (let n = max(1, Math.ceil(dt / 0.016)), h = dt / n; n--;) { s.v += ((to - s.x) * k - s.v * c) * h; s.x += s.v * h } return s.x }
const key = (t, l) => { if (t <= l[0][0]) return l[0][1]; for (let i = 1; i < l.length; i++) if (t < l[i][0]) { const a = l[i - 1], b = l[i], k = ss(0, 1, (t - a[0]) / (b[0] - a[0])); return Array.isArray(a[1]) ? a[1].map((v, j) => mix(v, b[1][j], k)) : mix(a[1], b[1], k) } return l.at(-1)[1] }
const wander = (t, s) => sin(t * 0.61 + s * 1.7) * 0.5 + sin(t * 1.07 + s * 2.9) * 0.3 + sin(t * 1.73 + s) * 0.2
const SIDES = [1, -1], NAMES = ['L', 'R'], S0 = () => ({ x: 0, v: 0 })

function begin(u) {
  return { t: Math.random() * 9, vel: [0, 0, 0], acc: [0, 0, 0], run: 0, going: 0, ph: 0, feet: null, squat: S0(), pitch: S0(), roll: S0(), twist: S0(), lift: S0(), arms: [0, 1].map(() => [0, 0, 0, 0, 0].map(S0)), legs: [0, 1].map(() => [0, 0, 0, 0].map(S0)), ikA: [0, 0], look: [0, 0], cycle: 0, off: null, offT: 1, offD: 0.25, mode: '', out: null, hips: [0, HIPS, 0], swing: null, hand: 0, limp: null }
}
// Begins a blow: 'punch', 'chop' with an axe, 'throw', 'reach' for something, or 'kick'. `high` is how far up it lands.
export function swing(g, kind, high = 1.15) { const m = (g.userData.m ??= begin(g.userData)); if (m.swing && m.swing.t < m.swing.long * 0.55) return; m.hand ^= 1; m.swing = { kind, t: 0, high, hand: kind === 'punch' ? m.hand : 1, long: { punch: 0.52, chop: 0.72, throw: 0.7, reach: 0.75, kick: 0.62 }[kind] ?? 0.5 } }
export const HITS = { punch: 0.17, chop: 0.27, throw: 0.24, reach: 0.26, kick: 0.2 } // seconds until it lands
export function flinch(g, force = 1, side = 0) { const m = g.userData.m; if (!m) return; m.pitch.v -= 2.6 * force; m.roll.v += side * 2 * force; m.squat.v -= 0.7 * force; m.twist.v += (side || 0.6) * 2.2 * force }

// One frame. `x` says what the body is doing:
//  doing (see below), P where it stands (metres from the Earth's centre), up, ahead and side (its directions there), v speed if known,
//  air, vy, high (metres above the ground), floor(P) the ground's distance from the centre, look [turn, tilt], load, ride, talk, axe, rod.
// doing: 0 still, 1 walk, 2 run, 3 swim, 4 in the air, 5 climb, 6 down, 7 ride, 8 wave, 10 sit, 11 dance, 12 fish, 13 glide, 14 thrown.
export function moveBody(g, x) {
  const u = g.userData, m = (u.m ??= begin(u)), dt = min(0.1, x.dt), s = u.size, doing = x.doing
  if (dt <= 0 && m.out) return
  m.t += dt
  const P = x.P, abs3 = (l) => [0, 1, 2].map((i) => P[i] + (x.side[i] * l[0] + x.up[i] * l[1] + x.ahead[i] * l[2]) * s), here = (A) => { const d = sub(A, P); return [dot(d, x.side) / s, dot(d, x.up) / s, dot(d, x.ahead) / s] }
  // How fast it goes, and how that changes: the lean of a body is the answer to both.
  const jumped = !m.P || len(sub(P, m.P)) > 4, raw = x.v ?? (jumped || dt <= 0 ? m.vel : mul(sub(P, m.P), 1 / dt)), flat = sub(raw, mul(x.up, dot(raw, x.up))), was = m.vel
  m.vel = jumped ? flat : lerp(m.vel, flat, near(x.v ? 40 : 12, dt)); const push = jumped ? [0, 0, 0] : mul(sub(m.vel, was), 1 / max(dt, 0.004)); m.acc = lerp(m.acc, push, near(9, dt)); m.P = P.slice(); if (jumped) { m.feet = null; m.rise = null }
  const spin = m.b === undefined || jumped ? 0 : wrap(x.b - m.b) / max(dt, 0.004); m.b = x.b; m.spin = mix(m.spin ?? 0, clamp(spin, -7, 7), near(10, dt))
  const v = len(m.vel), local = [dot(m.vel, x.side), 0, dot(m.vel, x.ahead)], a = [dot(m.acc, x.side), dot(m.acc, x.ahead)]
  const o = { hip: [0, HIPS - 0.012, 0], hr: [0, 0, 0], sp: [0, 0, 0], look: null, arms: [[0.03, 0.13, 0, 0.24, 0], [0.03, 0.13, 0, 0.24, 0]], hands: [null, null], legs: [null, null], feet: [null, null], curl: [0.45, 0.45], stiff: 170, damp: 21, limp: null, roll: 0 }
  const c = { u, m, x, dt, s, o, v, local, a, abs3, here }

  const mode = doing === 6 || doing === 14 ? 'limp' : x.ride ? 'ride' : doing === 3 ? (v > 0.45 ? (x.under ? 'dive' : 'crawl') : 'tread') : doing === 5 ? 'climb' : doing === 13 ? 'glide' : doing === 10 ? 'sit' : x.air || doing === 4 ? 'air' : 'feet'
  if (mode !== m.mode) { // carry on from the pose we were in, and let the difference fade
    m.off = null; m.offFrom = m.out; m.offT = 0; m.offD = m.mode === 'limp' ? 0.95 : mode === 'air' || m.mode === 'air' ? 0.14 : 0.32
    if (m.mode === 'limp') { m.squat.x = -0.42; m.squat.v = 0.1; m.pitch.x = 0.5 }
    if (m.mode === 'air' && mode === 'feet') { m.squat.v -= clamp(-(m.fell ?? 0), 0, 9) * 0.95; m.pitch.v += clamp(-(m.fell ?? 0), 0, 9) * 0.35 }
    if (mode === 'feet') m.feet = null; if (mode === 'limp') m.limp = null
    m.cycle = 0; m.mode = mode
  }
  if (mode === 'air') m.fell = x.vy ?? -3
  MODES[mode](c)
  if (mode === 'feet' || mode === 'air' || mode === 'sit') { if (m.swing) blow(c); else if (doing === 8) wave(c); else if (doing === 12) fish(c); else if (x.talk && v < 0.5) talk(c) } else if (m.swing && (mode === 'tread' || mode === 'crawl' || mode === 'dive')) blow(c)
  if (m.swing && (m.swing.t += dt) > m.swing.long) m.swing = null

  if (o.limp) return finish(c, o.limp)
  // ---------- the trunk ----------
  const squat = clamp(spring(m.squat, 0, 130, 17, dt), -0.55, 0.12), bend = spring(m.pitch, 0, 120, 16, dt), tip = spring(m.roll, 0, 120, 14, dt), wring = spring(m.twist, 0, 110, 15, dt)
  o.hip[1] += squat; o.sp[1] += bend - min(0, squat) * 1.5; o.hr[1] += -min(0, squat) * 0.5; o.hip[2] += min(0, squat) * 0.25; o.sp[2] += tip; o.sp[0] += wring
  const breath = sin(m.t * (1.5 + min(1.6, v * 0.3) + (x.puffed ? 1.5 : 0)) * 1.05), tired = x.puffed ? 2.2 : 1
  const Q = [], at = u.frame, P3 = [], pos = (n) => { const f = u.by ?? (u.by = Object.fromEntries(at.map((f) => [f.i, f]))), b = f[n]; return b.up < 0 ? o.hip : add(P3[b.up], turned(Q[b.up], b.at)) }
  P3[B.hips] = o.hip; Q[B.hips] = o.q ?? ypr(...o.hr)
  P3[B.spine] = pos(B.spine); Q[B.spine] = by(Q[B.hips], ypr(o.sp[0] * 0.4, o.sp[1] * 0.45, o.sp[2] * 0.45))
  P3[B.chest] = pos(B.chest); Q[B.chest] = by(Q[B.spine], ypr(o.sp[0] * 0.6, o.sp[1] * 0.55 - breath * 0.008 * tired, o.sp[2] * 0.55))
  P3[B.neck] = pos(B.neck)
  { // the head: it looks where it wants to and stays level while the body moves under it
    const face = turned(Q[B.chest], [0, 0, 1]), body = atan2(face[0], face[2]), idle = [wander(m.t * 0.55, u.seed) * 0.45, wander(m.t * 0.4, u.seed + 5) * 0.12], aim = o.look ?? (x.look ? [x.look[0], x.look[1]] : v > 0.5 ? [clamp(-m.spin * 0.12, -0.5, 0.5), 0.04] : idle)
    m.look[0] += (clamp(wrap(aim[0] - (o.free ? 0 : body)), -1.25, 1.25) + (o.free ? 0 : body) - m.look[0]) * near(x.look ? 11 : 3.5, dt); m.look[1] += (clamp(aim[1], -0.9, 0.8) - m.look[1]) * near(x.look ? 11 : 4, dt)
    const free = o.free ? by(Q[B.chest], ypr(o.free[0], o.free[1], o.free[2] ?? 0)) : ypr(m.look[0], m.look[1], (o.hr[2] + o.sp[2]) * 0.18)
    Q[B.head] = free; Q[B.neck] = blend(Q[B.chest], free, 0.5); P3[B.head] = pos(B.head)
  }
  Q[B.breath] = Q[B.chest]
  // ---------- arms ----------
  for (const i of [0, 1]) {
    const S = SIDES[i], n = NAMES[i], A = m.arms[i], to = o.arms[i]; for (let k = 0; k < 5; k++) if (o.direct) { A[k].v = 0; A[k].x += (to[k] - A[k].x) * near(30, dt); if (k === 0) A[k].x = to[k] } else spring(A[k], to[k], o.stiff, o.damp, dt)
    const [flex, wide, twist, elbow, wrist] = A.map((q) => q.x), raise = ss(1.2, 2.6, max(abs(flex), wide)) * 0.35
    P3[B['clav' + n]] = pos(B['clav' + n]); Q[B['clav' + n]] = by(Q[B.chest], ypr(-S * 0.12 * clamp(flex, -1, 1.5), 0, S * (raise + breath * 0.012 * tired)))
    const sh = (P3[B['arm' + n]] = pos(B['arm' + n])), root = Q[B.chest], up = by(root, by(rz(S * wide), by(rx(-flex), ry(S * twist)))), fo = by(up, rx(-max(0.02, elbow))), ha = by(fo, by(ry(-S * 0.25), rx(-wrist)))
    const h = o.hands[i], k = (m.ikA[i] += ((h ? h.k ?? 1 : 0) - m.ikA[i]) * near(h?.fast ?? 13, dt)); if (h) m.last ??= [], (m.last[i] = h)
    const w = h ?? (k > 0.02 ? m.last?.[i] : null)
    if (w && k > 0.02) {
      const r = reach(sh, w.p, UPPER, FORE, w.elbow ?? [S * 0.55, -0.75, -0.45]), down = sub(r.mid, sh), low = sub(r.end, r.mid), bendy = cross(low, down), hinge = len(bendy) > 1e-4 ? unit(bendy) : unit(cross(down, [S, 0, 0])), qa = axes(hinge, mul(unit(down), -1), cross(hinge, mul(unit(down), -1))), qf = axes(hinge, mul(unit(low), -1), cross(hinge, mul(unit(low), -1)))
      Q[B['arm' + n]] = blend(up, qa, k); Q[B['fore' + n]] = blend(fo, w.q ? blend(qf, along(low, turned(w.q, [0, 0, 1])), 0.55) : qf, k); Q[B['hand' + n]] = blend(ha, w.q ?? qf, k)
    } else { Q[B['arm' + n]] = up; Q[B['fore' + n]] = fo; Q[B['hand' + n]] = ha }
    P3[B['fore' + n]] = pos(B['fore' + n]); P3[B['hand' + n]] = pos(B['hand' + n]); const curl = o.curl[i]
    m.curl ??= [0.4, 0.4]; m.curl[i] += (curl - m.curl[i]) * near(16, dt); Q[B['fing' + n]] = by(Q[B['hand' + n]], rz(-S * m.curl[i])); Q[B['tip' + n]] = by(Q[B['fing' + n]], rz(-S * m.curl[i] * 1.05))
  }
  Q[B.prop] = o.tool ? by(Q[B.handR], rx(o.tool)) : Q[B.handR]
  // ---------- legs ----------
  for (const i of [0, 1]) {
    const S = SIDES[i], n = NAMES[i]; P3[B['thigh' + n]] = pos(B['thigh' + n]); const hip = P3[B['thigh' + n]]; let to = o.feet[i]
    if (!to) { // free legs: joints are given, and the ground is only a limit
      const L = m.legs[i], w = o.legs[i] ?? [0.05, 0.03, 0.1, 0]; for (let k = 0; k < 4; k++) if (o.direct) { L[k].x = mix(L[k].x, w[k], near(26, dt)); L[k].v = 0 } else spring(L[k], w[k], 190, 22, dt)
      const up = by(Q[B.hips], by(rz(S * L[1].x), rx(-L[0].x))), lo = by(up, rx(max(0.03, L[2].x))), ft = by(lo, rx(L[3].x)), knee = add(hip, turned(up, [0, -THIGH, 0])), an = add(knee, turned(lo, [0, -SHIN, 0])), sole = o.floor ?? -1e9
      if (an[1] < sole + SOLE) { an[1] = sole + SOLE; to = { p: an, pole: add(turned(up, [0, 0, 1]), [0, 0.1, 0.3]), q: blend(ft, ypr(0, 0, 0), 0.8) } } else { Q[B['thigh' + n]] = up; Q[B['shin' + n]] = lo; Q[B['foot' + n]] = ft; Q[B['toe' + n]] = by(ft, rx(L[3].x > 0.3 ? 0.15 : 0)) }
    } else { const L = m.legs[i]; for (const q of L) q.v = 0 }
    if (to) { const r = reach(hip, to.p, THIGH, SHIN, to.pole); Q[B['thigh' + n]] = along(sub(r.mid, hip), to.pole); Q[B['shin' + n]] = along(sub(r.end, r.mid), to.pole); Q[B['foot' + n]] = to.q; Q[B['toe' + n]] = to.toe ?? to.q; const L = m.legs[i], h = turned(back(Q[B.hips]), unit(sub(r.mid, hip))); L[0].x = atan2(h[2], -h[1]); L[2].x = PI - acos(clamp(dot(unit(sub(hip, r.mid)), unit(sub(r.end, r.mid))), -1, 1)); L[1].x = 0.03; L[3].x = 0 }
  }
  finish(c, Q)
}
// Fades out what is left of the last pose, puts every bone at the end of the one before it, and writes them down.
function finish({ u, m, dt, o }, Q) {
  if (m.offFrom && !m.off) { m.off = Q.map((q, i) => by(m.offFrom[i] ?? q, back(q))); m.offHip = sub(m.hips, o.hip); m.offFrom = null }
  m.offT += dt; const k = m.off ? 1 - ss(0, 1, m.offT / m.offD) : 0
  if (k > 0) Q = Q.map((q, i) => by(blend([0, 0, 0, 1], m.off[i], k), q)); else m.off = null
  const hip = k > 0 ? add(o.hip, mul(m.offHip, k)) : o.hip, P3 = []; m.out = Q; m.hips = hip
  for (const f of u.frame) { P3[f.i] = f.up < 0 ? hip : add(P3[f.up], turned(Q[f.up], f.at)); const b = u.bones[f.i], q = Q[f.i], p = P3[f.i]; b.matrix.compose(V.set(p[0], p[1], p[2]), W.set(q[0], q[1], q[2], q[3]), ONE); b.matrixWorldNeedsUpdate = true }
  m.at = P3; m.trueQ = Q
}
const V = new THREE.Vector3(), W = new THREE.Quaternion(), ONE = new THREE.Vector3(1, 1, 1)
export const jointAt = (g, b) => g.userData.m?.at?.[B[b]], jointTurn = (g, b) => g.userData.m?.trueQ?.[B[b]]
export function eyesOf(g) { const m = g.userData.m; return m?.at ? add(m.at[B.head], turned(m.trueQ[B.head], [0, 0.125, 0.085])) : [0, 1.62, 0.08] }

const MODES = {
  // ---------- on your feet: standing, stepping, walking, running, turning, stairs and slopes ----------
  feet(c) {
    const { m, x, dt, s, o, v, local, a, abs3, here, u } = c, up = x.up, fresh = !m.feet
    m.run += (ss(2.35, 3.1, v) - m.run) * near(7, dt); const run = m.run, pace = v / s, w = ss(0.15, 1.1, v), fwd = v > 0.2 ? local[2] / v : 1
    // People take longer and quicker steps the faster they go; a runner has both feet in the air between steps.
    const beat = mix(0.95 + 0.72 * pace, 2.35 + 0.135 * pace, run) * (fwd < -0.3 ? 1.12 : 1) * (0.85 + 0.15 * sqrt(clamp(x.gravity ?? 1, 0.1, 3))), T = 2 / beat, duty = mix(0.61 - 0.02 * min(2, pace), clamp(0.44 - 0.032 * pace, 0.205, 0.4), run)
    const tall = (A) => x.floor(A), ground = (A) => { const r = tall(A), mine = len(P0); return mul(unit(A), clamp(r, mine - 0.62, mine + 0.62)) }, P0 = x.P, home = (i) => ground(abs3([SIDES[i] * 0.105, 0, -0.01 + (i ? 0.03 : -0.02)]))
    if (fresh) { m.feet = [0, 1].map((i) => { const f = m.at ? abs3([m.at[B['foot' + NAMES[i]]][0], 0, m.at[B['foot' + NAMES[i]]][2]]) : home(i); return { F: ground(len(sub(f, P0)) > 0.7 ? home(i) : f), b: x.b - SIDES[i] * 0.12, air: false, k: 0.3, tilt: 0, A: null, pitch: 0 } }); m.going = 0 }
    const feet = m.feet, going = m.going ? v > 0.22 : v > 0.38, headed = v > 0.2 ? mul(m.vel, 1 / v) : x.ahead
    if (going && !m.going) { const lag = feet.map((f) => dot(sub(f.F, P0), headed)); m.ph = lag[0] < lag[1] ? duty : duty + 0.5 } // the foot that is behind goes first
    m.going = going; if (going) m.ph = (m.ph + dt / T) % 1
    const wide = mix(0.085, 0.035, run) * (fwd < 0.5 ? 1.5 : 1)
    const land = (i, left) => ground(add(add(P0, mul(m.vel, left + duty * T * mix(0.5, 0.42, run))), mul(x.side, SIDES[i] * wide * s)))
    const plant = (f, i, A) => { f.F = A; f.b = x.b - SIDES[i] * mix(0.12, 0.05, w); f.air = false; m.steps = (m.steps ?? 0) + 1; const n = ground(add(A, mul(x.ahead, 0.13 * s))); f.tilt = clamp(atan2(len(n) - len(A), 0.13 * s), -0.6, 0.6) }
    const lift = (f) => { f.air = true; f.from = { A: f.A ?? add(f.F, mul(up, SOLE * s)), pitch: f.pitch, b: f.b }; f.k = 0; f.to = f.F }
    feet.forEach((f, i) => {
      if (going) {
        const ph = (m.ph + i * 0.5) % 1
        if (ph < duty) { if (f.air) plant(f, i, f.to ?? land(i, 0)); f.k = ph / duty } else { if (!f.air) lift(f); f.k = (ph - duty) / (1 - duty); f.to = f.k < 0.85 || !f.to ? land(i, (1 - f.k) * (1 - duty) * T) : f.to }
      } else if (f.air) { f.k += dt / 0.3; f.to = home(i); if (f.k >= 1) plant(f, i, f.to) }
      else { const other = feet[1 - i], off = len(sub(f.F, home(i))), turn_ = abs(wrap(f.b - x.b + SIDES[i] * 0.12)), else_ = other.air ? -1 : len(sub(other.F, home(1 - i))) + abs(wrap(other.b - x.b - SIDES[i] * 0.12)) * 0.3; f.k = 0.3; if (!other.air && (off > 0.17 * s || turn_ > 0.55) && off + turn_ * 0.3 >= else_) lift(f) }
    })
    // The ground under the hips, without the jolts of single steps.
    const r = len(P0); m.rise = m.rise == null || abs(m.rise - r) > 0.7 ? r : m.rise + (r - m.rise) * near(15, dt)
    const lead = ss(0, 1, min(1, v / 1.5)), h = [], amp = mix(0.021 * min(1.25, pace / 1.4), 0.036 + 0.004 * pace, run) * w, bob = -mix(cos(TAU * (2 * m.ph - 0.08)), cos(TAU * 2 * (m.ph - duty / 2)), run) * amp
    let hip = HIPS - 0.006 - 0.014 * w * (1 - run) - (0.055 + 0.004 * pace) * run + (m.rise - r) / s + bob - (x.load ?? 0) * 0.02 - (x.crouch ?? 0) * 0.2
    feet.forEach((f, i) => {
      const e = f.air ? f.from.b + wrap(x.b - SIDES[i] * mix(0.12, 0.05, w) - f.from.b) * ss(0.1, 0.8, f.k) : f.b, yaw = -wrap(e - x.b), F = [sin(yaw), 0, cos(yaw)]; let A, pitch, toe
      const dir = (n) => add(mul(x.side, F[0] * n[0]), add(mul(x.ahead, F[2] * n[0]), mul(up, n[1])))
      if (!f.air) { // heel first, then flat, then over the ball of the foot
        const back_ = fwd < 0 ? 0.3 : 1, strike = going ? mix(0.34, 0.1, run) * w * back_ * (1 - ss(0, 0.17, f.k)) : 0, off = going ? ss(mix(0.52, 0.42, run), 1, f.k) * mix(0.72, 1.0, run) * min(1, pace / 1.3 + 0.25) * back_ : (x.crouch ?? 0) * 0.35
        pitch = strike - off; const n = strike > 0 ? [-0.05 + 0.05 * cos(strike) - SOLE * sin(strike), SOLE * cos(strike) + 0.05 * sin(strike)] : [0.13 - 0.13 * cos(off) + SOLE * sin(off), SOLE * cos(off) + 0.13 * sin(off)]; A = add(f.F, mul(dir(n), s)); toe = off > 0.02 ? 0 : pitch; pitch += f.tilt; toe += f.tilt; f.off = off
      } else { // the swing: up and forward in an arc, higher and further back for a runner, over whatever is in the way
        const k = f.k, q = going ? mix(k, ss(0, 1, k), 0.72) : ss(0, 1, k), end = add(f.to, mul(dir([-0.01, SOLE + 0.012]), s)), high = going ? mix(0.05 + 0.02 * w, 0.2 + 0.035 * pace, run) : 0.07, hump = sin(PI * k ** mix(0.8, 0.72, run)), climb = max(0, len(f.to) - len(f.from.A)) * 0.9
        A = add(add(f.from.A, mul(sub(end, f.from.A), q)), mul(up, (high * s + climb) * hump)); if (run > 0.05) A = add(A, mul(headed, -0.16 * run * sin(PI * min(1, k * 1.5)) * (k < 0.667 ? 1 : 0) * s))
        pitch = k < 0.5 ? mix(f.from.pitch, mix(-0.12, -0.45, run), ss(0, 0.5, k)) : mix(mix(-0.12, -0.45, run), going ? mix(0.32, 0.08, run) * w : 0, ss(0.5, 1, k)); toe = pitch * 0.85
      }
      f.A = A; f.pitch = pitch; const p = here(A); h[i] = p; o.feet[i] = { p, q: ypr(yaw, -pitch), toe: ypr(yaw, -toe), pole: [F[0] * 0.8 + SIDES[i] * 0.06, 0.12, F[2] * 0.8 + 0.25] }
    })
    // Hips: sway over the standing leg, turn with the step, drop on the free side, and lean against gravity in turns and starts.
    const p = m.ph * TAU, stand = going ? 0 : 1, shift = stand * wander(m.t * 0.32, u.seed) * 0.028, g = 9.81 * (x.gravity ?? 1), leanF = clamp(a[1] / g, -0.45, 0.45) * 0.62 + 0.015 * w * (1 - run) + run * (0.075 + 0.011 * pace) + (x.slope ?? 0) * 0.35, leanS = clamp((a[0] * 0.6 + v * -m.spin * 0.4) / g, -0.4, 0.4)
    m.leanF = mix(m.leanF ?? 0, leanF, near(8, dt)); m.leanS = mix(m.leanS ?? 0, leanS, near(8, dt)); const F_ = m.leanF, L_ = m.leanS
    if (stand) { const mid = lerp(h[0], h[1], 0.5); m.mid = m.mid ? lerp(m.mid, mid, near(8, dt)) : mid } else m.mid = null
    o.hip[0] = mix(0.024, 0.008, run) * w * sin(p) + shift + L_ * 0.85 + (m.mid ? m.mid[0] * 0.5 : 0); o.hip[2] = F_ * 0.55 - 0.012 + (m.mid ? m.mid[2] * 0.5 : 0) - (x.crouch ?? 0) * 0.1
    const yaw = -mix(0.085, 0.15, run) * w * cos(p) * lead, drop = mix(0.045, 0.06, run) * w * sin(p)
    o.hr = [yaw, F_ * 0.5 + run * 0.06 + (x.crouch ?? 0) * 0.45, drop - L_ * 0.8 - shift * 1.4]; o.sp = [-yaw * mix(2, 2.1, run), F_ * 0.5 + (x.crouch ?? 0) * 0.35 + (x.load ?? 0) * 0.1, -drop * 1.5 - L_ * 0.25 + shift * 1.8]
    for (let i = 0; i < 2; i++) if (!feet[i].air || !going) { const H = o.hip[0] + SIDES[i] * 0.09, d = hypot(h[i][0] - H, h[i][2] - o.hip[2]), most = h[i][1] + sqrt(max(0.1, (THIGH + SHIN) ** 2 * 0.996 - d * d)) + 0.02; hip = min(hip, max(most, HIPS - 0.085 - 0.075 * run - (x.crouch ?? 0) * 0.3 - (m.rise ? abs(m.rise - r) / s : 0))) } // further than that and the heel simply leaves the ground
    m.hipY = fresh || m.hipY === undefined ? hip : m.hipY + (hip - m.hipY) * near(hip < m.hipY ? 45 : 22, dt); o.hip[1] = m.hipY
    // Arms are pendulums that answer the legs: each goes forward with the opposite foot.
    const sway = (i) => (i ? 1 : -1) * cos(p) * lead
    for (const i of [0, 1]) { const q = sway(i), A = mix(0.4 * min(1.3, pace / 1.4), 0.62 + 0.035 * pace, run) * w; o.arms[i] = [0.03 + q * A * fwd + run * 0.12 + wander(m.t * 0.5, u.seed + i * 3) * 0.03 * stand + (x.crouch ?? 0) * -0.8, 0.12 + run * 0.1 + abs(L_) * 0.4 - run * max(0, q) * 0.12, run * max(0, q) * 0.5, mix(0.22 + max(0, q) * 0.28 * w, 1.42 + q * 0.32, run), 0] }
    if (x.axe) { const i = 1; o.arms[i][3] = max(o.arms[i][3], 0.75); o.arms[i][0] = o.arms[i][0] * 0.45 + 0.08; o.curl[1] = 1.45 } o.curl[0] = 0.4 + run * 0.65; if (!x.axe) o.curl[1] = 0.4 + run * 0.65
    if (abs(m.spin) < 0.1 && x.deep > 0.4) for (const i of [0, 1]) { o.arms[i][1] += 0.5; o.arms[i][3] = 0.9 } // arms up out of the water
    o.stiff = mix(105, 210, run); o.damp = mix(13.5, 22, run)
    if (x.doing === 11) dance(c, h)
  },
  // ---------- in the air: the legs tuck, the arms go up, and then everything gets ready for the ground ----------
  air(c) {
    const { m, x, o, u } = c, vy = x.vy ?? 0, g = 9.81 * (x.gravity ?? 1), high = max(0, x.high ?? 1), left = (vy + sqrt(max(0, vy * vy + 2 * g * high))) / g, soon = ss(0.3, 0.06, left) * (vy < 0 ? 1 : 0), rise = ss(0.5, 3, vy), long = ss(7, 12, -vy), r = m.run, f = m.t * 9, lead = m.ph < 0.5 ? 1 : 0
    const tuck = (1 - soon) * (1 - rise * 0.75)
    for (const i of [0, 1]) { const front = i === lead ? 1 : -1; o.legs[i] = [0.08 + tuck * 0.5 + r * front * 0.62 * (1 - soon) + soon * 0.32 + long * sin(f + i * PI) * 0.35, 0.05 + long * 0.12, 0.12 + tuck * (0.95 - r * front * 0.35) + soon * 0.42, rise * 0.75 - soon * 0.12 + tuck * 0.25]; o.arms[i] = [mix(0.5 + rise * 1.15 - soon * 0.25, 0.25 - front * 0.75, r * 0.8) + long * sin(f * 1.2 + i * 2.4) * 0.9, 0.35 + tuck * 0.35 + soon * 0.45 + long * 0.9, 0, mix(0.65, 1.2, r), 0] }
    o.hip[1] = HIPS - 0.02 - tuck * 0.03; m.hipY = o.hip[1]; o.hr = [0, 0.06 + r * 0.12 + soon * 0.1, 0]; o.sp = [0, 0.08 + tuck * 0.16 - rise * 0.12, 0]; o.floor = -high; m.feet = null; m.rise = null; o.look = x.look ? null : [0, soon * 0.35 + 0.05]; void u
  },
  // ---------- water ----------
  crawl(c) { // front crawl: long pulls, a roll from the hips, a breath every other stroke, and a steady kick
    const { m, dt, o, v } = c; m.cycle += dt * (0.42 + 0.17 * v); const p = m.cycle * TAU, roll = sin(p) * 0.5; o.direct = true
    o.hip = [0, 1.06 + sin(p * 2) * 0.015, -0.35]; o.q = by(rx(1.44), ry(roll)); o.sp = [roll * 0.25, -0.12, 0]
    for (const i of [0, 1]) { const a = (m.cycle + i * 0.5) % 1, pull = a < 0.58, k = pull ? a / 0.58 : (a - 0.58) / 0.42, S = SIDES[i]; o.arms[i] = pull ? [mix(2.95, -0.35, ss(0, 1, k)), 0.12 + sin(PI * k) * 0.18, 0, sin(PI * k) * 1.25 + 0.06, 0] : [mix(-0.35, -PI * 2 + 2.95, ss(0, 1, k)), 0.35 + sin(PI * k) * 0.4, 0, sin(PI * k) * 1.55 + 0.06, 0]; o.legs[i] = [sin(p * 3 + i * PI) * 0.24 - 0.02, 0.03, max(0.05, -cos(p * 3 + i * PI) * 0.35 + 0.18), 0.85]; void S }
    const breathe = ss(0.2, 0.9, sin(p)) * (floor(m.cycle) % 2 ? 0 : 1); o.free = [-breathe * 1.0, -0.75 + breathe * 0.25, 0]; o.curl = [0.12, 0.12]
  },
  dive(c) { // breaststroke under water
    const { m, x, dt, o, v } = c; m.cycle = (m.cycle + dt * (0.45 + 0.12 * v)) % 1; const k = m.cycle, pull = ss(0, 0.35, k) * (1 - ss(0.35, 0.6, k)), glide = ss(0.6, 0.75, k), kick = ss(0.38, 0.55, k) * (1 - ss(0.58, 0.72, k)), tilt = clamp(-(x.vy ?? 0) / max(0.6, v), -0.9, 0.9); m.tilt = mix(m.tilt ?? 0, tilt, near(4, dt)); o.direct = true
    o.hip = [0, 0.95, -0.35]; o.q = rx(1.5 + m.tilt * 0.8 - pull * 0.15); o.sp = [0, -0.15 - pull * 0.15, 0]
    for (const i of [0, 1]) { o.arms[i] = [mix(x.inside ? 2.45 : 2.95, 1.5, pull), (x.inside ? 0.32 : 0.1) + pull * 0.85, 0, 0.08 + ss(0.2, 0.4, k) * (1 - ss(0.42, 0.62, k)) * 1.9, 0]; o.legs[i] = [kick * 0.95 - 0.04, 0.04 + kick * 0.7 + glide * (1 - ss(0.75, 0.95, k)) * 0.35, 0.08 + kick * 1.9, 0.7 - kick * 1.0] } o.free = [0, -0.85, 0]; o.curl = [0.12, 0.12]
  },
  tread(c) { // upright, hands sculling, legs like an eggbeater
    const { m, dt, o } = c; m.cycle += dt * 0.95; const p = m.cycle * TAU; o.hip = [0, HIPS + 0.02 + sin(p * 2) * 0.02, -0.05]; o.hr = [0, 0.16, sin(p) * 0.03]; o.sp = [0, 0.04, 0]
    for (const i of [0, 1]) { const q = p + i * PI, S = SIDES[i]; o.legs[i] = [0.75 + cos(q) * 0.32, 0.3 + sin(q) * 0.2, 1.25 - sin(q) * 0.5, 0.25]; o.hands[i] = { p: [S * (0.42 + sin(p) * 0.13), 1.18 + cos(p * 2) * 0.03, 0.3], q: grip([0, 0.25 * cos(p), 1], [S * 0.9, -0.1, 0.45]), fast: 8, elbow: [S, -0.6, -0.2] } } o.curl = [0.15, 0.15]
  },
  // ---------- a ladder: hands and feet hold real rungs while the body goes up past them ----------
  climb(c) {
    const { m, x, o, s } = c, y = len(x.P) / s, step = 0.6; m.base ??= y; const n = (off) => { const k = y / step + off, b = floor(k), f = k - b; return { at: (b + ss(0.55, 1, f)) * step - y - off * step, go: f > 0.55 ? sin(PI * (f - 0.55) / 0.45) : 0 } }
    const z = 0.3; o.hip = [0, HIPS - 0.03, -0.09]; let yaw = 0
    for (const i of [0, 1]) { const S = SIDES[i], h = n(i * 0.5), f = n(0.5 - i * 0.5); o.hands[i] = { p: [S * 0.17, 1.62 + h.at, z - 0.05 - h.go * 0.09], q: grip([-S, 0, 0], [0, 0.35, 0.9]), fast: 30, elbow: [S * 0.6, -0.8, -0.3] }; o.feet[i] = { p: [S * 0.12, SOLE + 0.32 + f.at, z - 0.12 - f.go * 0.12], q: ypr(-S * 0.1, 0.12 + f.go * 0.2), pole: [S * 0.35, 0.1, 1] }; yaw += S * f.at }
    o.hr = [0, 0.08, yaw * 0.12]; o.sp = [0, 0.04, -yaw * 0.12]; o.hip[0] = -yaw * 0.05; o.curl = [1.5, 1.5]; o.look = x.look ? null : [0, -0.45]
  },
  glide(c) { // hanging under a wing, hands on the bar, weight thrown to the side of the turn
    const { m, x, o, dt } = c, b = (m.bank = mix(m.bank ?? 0, x.bank ?? 0, near(5, dt))); o.hip = [-b * 0.22, 1.3, -0.42]; o.hr = [b * 0.12, 1.32, 0]; o.sp = [0, -0.2, 0]; o.free = [0, -0.95, 0]
    for (const i of [0, 1]) { const S = SIDES[i]; o.hands[i] = { p: [S * 0.26, 1.78, 0.68], q: grip([-S, 0, 0], [0, 0.2, 1]), elbow: [S, -0.4, -0.3], fast: 20 }; o.legs[i] = [-0.06 + wander(m.t, i) * 0.06, 0.04, 0.22 + i * 0.12, 0.8] } o.curl = [1.5, 1.5]
  },
  sit(c) { // on the ground, knees up, arms around them
    const { m, x, o, u } = c, slide = c.v > 1.5; o.hip = [0, 0.115, -0.12]; o.hr = [0, slide ? -0.35 : -0.28, 0]; o.sp = [0, slide ? 0.2 : 0.5, 0]; void u
    for (const i of [0, 1]) { const S = SIDES[i]; o.feet[i] = { p: [S * 0.13, SOLE, slide ? 0.68 : 0.36], q: ypr(S * 0.15, slide ? -0.3 : 0), pole: [S * 0.18, 1, 0.3] }; o.hands[i] = slide ? { p: [S * 0.42, 0.09, -0.28], q: grip([0, 0, 1], [S * 0.6, -0.5, -0.4]) } : { p: [S * 0.1, 0.46 + sin(m.t * 1.4) * 0.004, 0.3 + i * 0.03], q: grip([0, 1, 0.2], [-S, -0.15, 0.1]), elbow: [S, -0.2, -0.1] } }
    m.feet = null; m.rise = null; void x
  },
  // ---------- riding ----------
  ride(c) {
    const { m, x, o, dt, s, a, u } = c, r = x.ride, seat = mul(r.seat, 1 / s), two = r.two, horse = r.k === 'horse', drive = r.drive, g = 9.81
    // The seat holds you up; your own weight still wants to go straight on.
    const jolt = clamp(r.lift ?? 0, -0.12, 0.12); m.lift.v -= (jolt - (m.jolt ?? jolt)) * 9; m.jolt = jolt; const bounce = clamp(spring(m.lift, 0, 240, 15, dt), -0.05, 0.07)
    const side = clamp(a[0] / g, -1, 1), front = clamp(a[1] / g, -1, 1); m.sway = m.sway ?? S0(); m.surge = m.surge ?? S0(); const sway = spring(m.sway, side, 60, 12, dt), surge = spring(m.surge, front, 60, 12, dt), steer = r.steer ?? 0
    const still = r.v < 0.6 && !horse, bum = two || horse ? 0.095 : 0.075
    o.hip = [seat[0] + (two ? -clamp(r.lean ?? 0, -1, 1) * 0.05 : 0), seat[1] + bum + max(0, bounce) * (horse ? 1.4 : 1), seat[2]]
    if (!two && !horse) { // in a car: leaning back against the seat, thrown a little by every bend and brake
      const room_ = (r.roof - 0.03) / s - seat[1] - 0.05, lie = clamp(acos(clamp(room_ / 0.83, 0.2, 1)), 0.2, 0.95); if (lie > 0.6) o.hip[1] -= 0.035
      o.hip[2] -= 0.05; o.hr = [0, -lie * 0.75, 0]; o.sp = [drive ? steer * 0.12 : 0, -lie * 0.25 + 0.06 - surge * 0.35, sway * 0.32]; const pedal = r.pedal
      for (const i of [0, 1]) { const S = SIDES[i], press = drive ? (i ? clamp(r.gas ?? 0.3, 0, 1) : 0) : 0; o.feet[i] = { p: [seat[0] + S * 0.12, pedal[1] / s + SOLE * 0.8 + 0.02, pedal[2] / s + press * 0.03 - (i ? 0 : 0.03)], q: ypr(-S * 0.08, -0.62 + press * 0.3), pole: [S * 0.18, 1, 0.35] }
        if (drive) hold(i, 0.12); else o.hands[i] = { p: [seat[0] + S * 0.13, seat[1] + 0.19, seat[2] + 0.24], q: grip([-S * 0.5, 0.2, 0.6], [-S * 0.25, -0.15, 1]), elbow: [S, -0.3, -0.5] } }
      o.look = x.look ? null : drive ? [-steer * 0.55, 0.06] : [wander(m.t * 0.4, u.seed) * 0.9, 0.05]
    } else if (horse) { // astride: the hips follow the back, the shoulders stay still
      const canter = ss(5, 8, r.v), trot_ = ss(1.5, 3, r.v) * (1 - canter); o.hip[1] += -r.bob * 0.35 / s + trot_ * max(0, sin(r.beat ?? 0)) * 0.05 + canter * 0.05; o.hip[2] += canter * 0.04
      o.hr = [0, 0.06 + canter * 0.3 - surge * 0.1 + (r.nod ?? 0) * 0.5, -sway * 0.1]; o.sp = [0, 0.02 + canter * 0.18 - surge * 0.25, sway * 0.15]
      for (const i of [0, 1]) { const S = SIDES[i], t = mul(r.pegs[i], 1 / s); o.feet[i] = { p: add(t, [0, SOLE + 0.01, -0.06]), q: ypr(S * 0.22, -0.16), pole: [S * 0.75, 0.35, 1] }; o.hands[i] = { p: mul(add(r.grips[i], [0, 0, -0.04]), 1 / s), q: grip([-S * 0.25, 1, 0.25], [-S * 0.35, -0.1, 1]), elbow: [S * 0.35, -1, -0.5], fast: 22 } }
      o.curl = [1.5, 1.5]
    } else { // two wheels: rider and machine lean as one, and at a stop a foot goes down
      const sport = r.k === 'bike', cycle = r.k === 'bicycle', low = sport ? 0.62 : cycle ? 0.52 : 0.2, tuck = ss(12, 34, r.v) * (sport ? 0.2 : 0.05), lean = clamp(r.lean ?? 0, -1, 1), hard = cycle && drive ? ss(1.5, 2.6, a[1]) : 0
      const back_ = drive ? 0 : -0.35; o.hr = [lean * 0.12, (low + tuck) * 0.62 - surge * 0.06 + back_ * 0.4, lean * 0.1]; o.sp = [0, (low + tuck) * 0.5 + (r.v > 1 ? surge * 0.12 : 0) + back_ * 0.4, lean * 0.12 + sway * 0.05]; o.hip[1] += hard * 0.06; o.hip[2] += hard * 0.05
      o.look = x.look ? null : [-steer * 0.9 - lean * 0.35, 0.03]
      for (const i of [0, 1]) {
        const S = SIDES[i]; let p = mul(r.pegs[i], 1 / s), tilt = 0.05
        if (r.crank !== undefined && drive) { const q = r.crank + (i ? PI : 0); tilt = 0.18 + sin(q) * 0.22 } // the ball of the foot is on the pedal
        const down = still && i === 0 && drive ? 1 : 0; m.down = mix(m.down ?? 0, still && drive ? 1 : 0, near(7, dt)); const k = i === 0 && drive ? m.down : 0, foot = add(p, r.crank !== undefined && drive ? [0, SOLE * cos(tilt) + 0.13 * sin(tilt) + 0.012, -0.12] : [0, SOLE + 0.005, sport ? -0.06 : -0.02]), flat = [seat[0] + 0.27, (r.ground?.(0.27) ?? 0) / s + 0.155, seat[2] + 0.12]; void down
        o.feet[i] = { p: add(lerp(foot, flat, k), [0, sin(PI * k) * 0.05, 0]), q: blend(ypr(S * 0.05, tilt), ypr(0.25, 0.62), k), toe: k > 0.5 ? ypr(0.25, 0) : undefined, pole: [S * (sport ? 0.3 : 0.12) + k * 0.4, 0.5, 1] }
        if (drive) hold(i, 0.3); else o.hands[i] = { p: [S * 0.17, seat[1] + 0.2, seat[2] + (r.gap ?? 0.35) / s - 0.02], q: grip([0, 1, 0], [-S * 0.6, -0.1, 1]), elbow: [S, -0.4, -0.3], fast: 16 }
      }
    }
    function hold(i, droop) { // hands on the handlebar or the wheel, wherever it has been turned to
      const h = r.hands[i], q = holds(h.thumb, h.fingers ?? [0, -droop, 1]); o.hands[i] = { p: sub(mul(h.at, 1 / s), turned(q, [SIDES[i] * -0.03, -0.085, 0])), q, elbow: [SIDES[i] * (two ? 0.75 : 0.7), -0.8, -0.35], fast: 24 }; o.curl[i] = 1.5
    }
    m.feet = null; m.rise = null; m.hipY = undefined
  },
  // ---------- knocked out, thrown, or dead: a body of sticks and weights falls by itself ----------
  limp(c) {
    const { m, x, dt, o, s, abs3, here } = c; let l = m.limp
    if (!l) {
      const A = m.at ?? defaultPose(), n = (b) => A[B[b]].slice(); l = m.limp = { p: { hL: n('thighL'), hR: n('thighR'), sL: n('armL'), sR: n('armR'), nk: n('neck'), hd: add(n('head'), [0, 0.12, 0]), eL: n('foreL'), eR: n('foreR'), wL: n('handL'), wR: n('handR'), kL: n('shinL'), kR: n('shinR'), aL: n('footL'), aR: n('footR') }, o: {}, P: x.P.slice(), age: 0, plane: null, planeAt: 0 }
      const w = x.thrown ? [3.5 + Math.random() * 3, (Math.random() - 0.5) * 5, (Math.random() - 0.5) * 3] : [1.3 * (Math.random() < 0.5 ? 1 : -1), (Math.random() - 0.5) * 1.5, (Math.random() - 0.5) * 1.6]
      const L = (a, b) => len(sub(l.p[a], l.p[b])); for (const k in l.p) { const v = cross(w, sub(l.p[k], [0, x.thrown ? 0.8 : 0.1, 0])); l.o[k] = sub(l.p[k], mul(v, 0.016)) }
      const hs = 0.18, sh = L('sL', 'sR'), tor = 0.45; void hs
      l.sticks = [['hL', 'hR', 0.18], ['sL', 'sR', sh], ['hL', 'sL', tor], ['hR', 'sR', tor], ['hL', 'sR', hypot(tor, sh / 2 + 0.09)], ['hR', 'sL', hypot(tor, sh / 2 + 0.09)], ['nk', 'sL', hypot(sh / 2, 0.055)], ['nk', 'sR', hypot(sh / 2, 0.055)], ['nk', 'hL', 0.53], ['nk', 'hR', 0.53], ['hd', 'nk', 0.195], ...['L', 'R'].flatMap((i) => [['s' + i, 'e' + i, UPPER], ['e' + i, 'w' + i, FORE], ['h' + i, 'k' + i, THIGH], ['k' + i, 'a' + i, SHIN]])]
      l.apart = [['hd', 'sL', 0.22], ['hd', 'sR', 0.22], ['aL', 'hL', 0.36], ['aR', 'hR', 0.36], ['wL', 'sL', 0.24], ['wR', 'sR', 0.24], ['kL', 'kR', 0.13], ['aL', 'aR', 0.12], ['kL', 'sL', 0.34], ['kR', 'sR', 0.34], ['eL', 'hR', 0.22], ['eR', 'hL', 0.22]]
    }
    l.age += dt; const moved = here(l.P); l.P = x.P.slice(); for (const k in l.p) { l.p[k] = add(l.p[k], moved); l.o[k] = add(l.o[k], moved) } // the body falls in the world, not with its owner's feet
    const mid = lerp(l.p.hL, l.p.hR, 0.5)
    if (!l.plane || l.age > l.planeAt) { const h = (q) => { const A = abs3([q[0], 0, q[2]]); return (x.floor(A) - len(x.P)) / s }, h0 = h(mid), hx = h(add(mid, [0.4, 0, 0])), hz = h(add(mid, [0, 0, 0.4])); l.plane = [h0 - mid[0] * clamp((hx - h0) / 0.4, -1.2, 1.2) - mid[2] * clamp((hz - h0) / 0.4, -1.2, 1.2), clamp((hx - h0) / 0.4, -1.2, 1.2), clamp((hz - h0) / 0.4, -1.2, 1.2)]; l.planeAt = l.age + 0.15 }
    const ground = (q) => l.plane[0] + l.plane[1] * q[0] + l.plane[2] * q[2], R_ = { hL: 0.095, hR: 0.095, sL: 0.075, sR: 0.075, nk: 0.075, hd: 0.095, eL: 0.045, eR: 0.045, wL: 0.03, wR: 0.03, kL: 0.06, kR: 0.06, aL: 0.055, aR: 0.055 }
    if (l.age < 6 || x.thrown) for (let n = clamp(Math.ceil(dt / 0.0125), 1, 8), h = dt / n; n--;) {
      const grav = -9.81 * (x.gravity ?? 1) * h * h, tug = near(x.thrown ? 7 : 1.2, h), c0 = lerp(l.p.hL, l.p.hR, 0.5)
      for (const k in l.p) { const p = l.p[k], q = l.o[k], low = p[1] - ground(p) < R_[k] + 0.004, d = low ? 0.62 ** (h * 60) : 0.996, vx = clamp((p[0] - q[0]) * d, -0.2, 0.2), vy = clamp((p[1] - q[1]) * 0.996, -0.3, 0.3), vz = clamp((p[2] - q[2]) * d, -0.2, 0.2); l.o[k] = p; l.p[k] = [p[0] + vx - c0[0] * tug * 0.5, p[1] + vy + grav, p[2] + vz - c0[2] * tug * 0.5]; l.o[k] = [l.o[k][0] - c0[0] * tug * 0.5, l.o[k][1], l.o[k][2] - c0[2] * tug * 0.5] }
      for (let it = 0; it < 9; it++) {
        const fix = (a, b, want, ka = 0.5) => { const d = sub(l.p[b], l.p[a]), n = len(d) || 1e-5, e = mul(d, (n - want) / n); l.p[a] = add(l.p[a], mul(e, ka)); l.p[b] = sub(l.p[b], mul(e, 1 - ka)) }
        for (const [a, b, w] of l.sticks) fix(a, b, w); for (const [a, b, w] of l.apart) if (len(sub(l.p[a], l.p[b])) < w) fix(a, b, w)
        for (const k in l.p) { const g = ground(l.p[k]) + R_[k]; if (l.p[k][1] < g) l.p[k][1] = g }
      }
    }
    // Read the bones off the sticks.
    const p = l.p, Q = [], hm = lerp(p.hL, p.hR, 0.5), sm = lerp(p.sL, p.sR, 0.5), frame3 = (l_, r_, a, b) => { const y = unit(sub(b, a)); let X = sub(l_, r_); X = unit(sub(X, mul(y, dot(X, y)))); return axes(X, y, cross(X, y)) }
    Q[B.hips] = frame3(p.hL, p.hR, hm, sm); Q[B.chest] = frame3(p.sL, p.sR, hm, sm); Q[B.spine] = blend(Q[B.hips], Q[B.chest], 0.5); const hz = turned(Q[B.chest], [0, 0, 1])
    Q[B.head] = (() => { const y = unit(sub(p.hd, p.nk)); let X = turned(Q[B.chest], [1, 0, 0]); X = unit(sub(X, mul(y, dot(X, y)))); return axes(X, y, cross(X, y)) })(); Q[B.neck] = blend(Q[B.chest], Q[B.head], 0.5); Q[B.breath] = Q[B.chest]
    for (const [i, n] of NAMES.entries()) {
      Q[B['clav' + n]] = Q[B.chest]; const S = SIDES[i], hinge = (a, b, c_, front) => { const d1 = sub(b, a), d2 = sub(c_, b); let X = cross(front > 0 ? d1 : d2, front > 0 ? d2 : d1); X = len(X) < 0.004 ? turned(Q[front > 0 ? B.hips : B.chest], [1, 0, 0]) : unit(X); if (front > 0) X = mul(X, 1); return [d1, d2].map((d) => { const y = mul(unit(d), -1), x_ = unit(sub(X, mul(y, dot(X, y)))); return axes(x_, y, cross(x_, y)) }) }
      const [qa, qf] = hinge(p['s' + n], p['e' + n], p['w' + n], -1), [qt, qs] = hinge(p['h' + n], p['k' + n], p['a' + n], 1)
      const same = (q, ref) => { const f = turned(q, [1, 0, 0]), g_ = turned(ref, [1, 0, 0]); return dot(f, g_) < 0 ? by(q, ry(PI)) : q } // knees and elbows never fold the wrong way round
      Q[B['arm' + n]] = same(qa, Q[B.chest]); Q[B['fore' + n]] = same(qf, Q[B.chest]); Q[B['hand' + n]] = Q[B['fore' + n]]; Q[B['fing' + n]] = by(Q[B['hand' + n]], rz(-S * 0.5)); Q[B['tip' + n]] = by(Q[B['fing' + n]], rz(-S * 0.5)); Q[B['thigh' + n]] = same(qt, Q[B.hips]); Q[B['shin' + n]] = same(qs, Q[B.hips]); Q[B['foot' + n]] = by(Q[B['shin' + n]], rx(0.55)); Q[B['toe' + n]] = Q[B['foot' + n]]
    }
    Q[B.prop] = Q[B.handR]; void hz; o.hip = add(hm, turned(Q[B.hips], [0, 0.02, 0])); o.limp = Q; m.offD = min(m.offD, 0.12); m.feet = null; m.rise = null; m.hipY = undefined
  },
}
function defaultPose() { const A = []; const put = (b, p) => (A[B[b]] = p); put('neck', [0, 1.455, 0]); put('head', [0, 1.53, 0]); for (const [n, x] of [['L', 1], ['R', -1]]) { put('thigh' + n, [0.09 * x, 0.93, 0]); put('arm' + n, [0.18 * x, 1.4, 0]); put('fore' + n, [0.21 * x, 1.11, -0.02]); put('hand' + n, [0.22 * x, 0.86, 0.05]); put('shin' + n, [0.09 * x, 0.5, 0.02]); put('foot' + n, [0.1 * x, 0.07, 0]) } return A }

// ---------- what the upper body does on its own ----------
function blow({ m, x, o }) { // power starts in the legs, goes through hips and shoulders, and reaches the hand last
  const w = m.swing, t = w.t / w.long, i = w.hand, S = SIDES[i], hi = clamp(w.high, 0.15, 1.9), low = clamp((1.12 - hi) / 0.95, 0, 1), hipT = key(t, [[0, 0], [0.18, -1], [0.34, 1], [0.55, 0.7], [1, 0]]), chestT = key(t, [[0, 0], [0.22, -1], [0.38, 1.15], [0.58, 0.7], [1, 0]]), bend = key(t, [[0, 0], [0.18, 0.35], [0.36, 1], [0.6, 0.85], [1, 0]]), guard = key(t, [[0, 0], [0.12, 1], [0.7, 1], [1, 0]])
  const guardHand = () => { o.hands[1 - i] = { p: [-S * 0.1, 1.34 - low * bend * 0.4 + o.hip[1] - HIPS, 0.27 + bend * low * 0.3], q: grip([S * 0.4, 1, 0], [S * 0.5, 0.6, 0.6]), k: guard, fast: 22 }; o.curl[1 - i] = 1.55 }
  const crouch = low * bend; o.hip[1] -= crouch * 0.3 + bend * 0.035; o.hip[2] += hipT * 0.055 - crouch * 0.1; o.hr[1] += crouch * 0.55 + bend * 0.05; o.sp[1] += crouch * 0.6 + bend * 0.1
  if (w.kind === 'punch') {
    o.hr[0] += S * hipT * 0.38; o.sp[0] += S * chestT * 0.42; const p = key(t, [[0, [S * 0.2, 1.18, 0.18]], [0.2, [S * 0.24, 1.32 - low * 0.35, 0.04]], [0.34, [S * 0.03, hi, 0.68]], [0.42, [S * 0.02, hi - 0.01, 0.69]], [0.72, [S * 0.16, 1.28 - low * 0.2, 0.25]], [1, [S * 0.22, 1.0, 0.18]]])
    o.hands[i] = { p, q: grip([-S, key(t, [[0.2, 1], [0.33, 0.1]]), 0], [0, 0, 1]), k: key(t, [[0, 0.3], [0.12, 1], [0.7, 1], [1, 0]]), fast: 60, elbow: [S * 0.8, -0.7, -0.3] }; o.curl[i] = 1.6; guardHand()
  } else if (w.kind === 'chop') { // both hands on the haft, up over the shoulder and down through the target
    o.hr[0] -= hipT * 0.3; o.sp[0] -= chestT * 0.4; o.sp[1] += key(t, [[0, 0], [0.26, -0.28], [0.42, 0.42], [0.65, 0.3], [1, 0]])
    const haft = key(t, [[0, 0.5], [0.27, 2.35], [0.4, hi < 0.7 ? -0.75 : -0.1], [0.6, hi < 0.7 ? -0.75 : -0.15], [1, 0.35]]), p = key(t, [[0, [-0.2, 1.05, 0.25]], [0.27, [-0.2, 1.66, 0.02]], [0.4, [-0.03, hi + 0.06, 0.42]], [0.6, [-0.02, hi + 0.03, 0.4]], [1, [-0.2, 1.0, 0.25]]]), dir = [key(t, [[0.2, 0.25], [0.4, 0.05]]), sin(haft), cos(haft)], fing = [0.55, 0.2 + cos(haft) * -0.75, 0.65 + sin(haft) * 0.4], k = key(t, [[0, 0.4], [0.12, 1], [0.75, 1], [1, 0]])
    o.hands[1] = { p, q: holds(dir, fing), k, fast: 50, elbow: [-0.9, -0.5, -0.2] }; o.hands[0] = { p: add(p, add(mul(unit(dir), 0.2), [0.05, -0.02, -0.03])), q: holds(dir, [-0.75, fing[1], fing[2]]), k, fast: 50, elbow: [0.9, -0.6, 0] }; o.curl = [1.5, 1.5]
  } else if (w.kind === 'throw') {
    o.hr[0] -= hipT * 0.45; o.sp[0] -= chestT * 0.55; o.sp[1] += key(t, [[0, 0], [0.25, -0.2], [0.42, 0.3], [1, 0]]); o.hip[2] += hipT * 0.05
    o.hands[1] = { p: key(t, [[0, [-0.25, 1.1, 0.2]], [0.27, [-0.36, 1.66, -0.32]], [0.36, [-0.24, 1.86, 0.16]], [0.44, [-0.08, 1.55, 0.6]], [0.62, [0.16, 0.95, 0.42]], [1, [-0.22, 0.95, 0.15]]]), q: null, k: key(t, [[0, 0.4], [0.12, 1], [0.7, 1], [1, 0]]), fast: 55, elbow: [-1, -0.2, -0.3] }; o.curl[1] = t < 0.36 ? 1 : 0.1; o.hands[0] = { p: key(t, [[0, [0.2, 1.0, 0.2]], [0.27, [0.16, 1.5, 0.55]], [0.45, [0.24, 1.15, 0.1]], [1, [0.22, 0.95, 0.12]]]), q: null, k: guard, fast: 20 }
  } else if (w.kind === 'kick') { // plant one foot, swing the other through
    const f = o.feet[1], a = key(t, [[0, 0], [0.2, -0.75], [0.36, 0.85], [0.55, 0.95], [1, 0]]), k = key(t, [[0, 0.15], [0.2, 1.35], [0.33, 0.25], [0.6, 0.15], [1, 0.1]]); if (f) { const H = add(o.hip, [-0.1, -0.02, 0]), leg = add(H, [0, -cos(a) * THIGH - cos(a - k) * SHIN, sin(a) * THIGH + sin(a - k) * SHIN]), q = key(t, [[0, 0], [0.14, 1], [0.75, 1], [1, 0]]); o.feet[1] = { p: lerp(f.p, leg, q), q: blend(f.q, ypr(0, -a + k + 0.5), q), pole: [0, 0.2, 1] } }
    o.hr[0] += hipT * 0.3; o.sp[1] += key(t, [[0, 0], [0.2, -0.12], [0.4, 0.2], [1, 0]]); o.hip[0] += guard * 0.05; o.arms[0] = [a * 0.9, 0.7 * guard + 0.13, 0, 0.5, 0]; o.arms[1] = [-a * 0.8, 0.5 * guard + 0.13, 0, 0.5, 0]
  } else for (const k of [0, 1]) { const q = SIDES[k]; o.hands[k] = { p: key(t, [[0, [q * 0.22, 0.95, 0.2]], [0.35, [q * 0.1, hi, 0.52 + (k ? 0 : -0.04)]], [0.6, [q * 0.09, hi + 0.02, 0.48]], [1, [q * 0.16, 1.05, 0.22]]]), q: grip([-q * 0.4, 1, 0.2], [-q * 0.3, -0.35, 1]), k: guard * (k ? 1 : 0.85), fast: 18 }; o.curl[k] = t > 0.4 ? 1.2 : 0.2 }
  if (!x.look) o.look = [0, 0.1 + low * 0.5]
}
function wave({ m, o }) { const t = m.t * 8.5; o.arms[1] = [0.35, 2.35 + sin(t) * 0.12, 0, 0.75 + sin(t) * 0.38, 0]; o.sp[2] += -0.05; o.curl[1] = 0.05; o.stiff = 140; o.damp = 17 }
function talk({ m, o, u }) { const t = m.t * 1.35, a = ss(-0.1, 0.7, wander(t, u.seed)), b = ss(0, 0.8, wander(t, u.seed + 7)); o.arms[1] = [0.42 * a + 0.05, 0.2, -0.35 * a, 0.3 + a * (1.25 + sin(m.t * 5.2) * 0.18), 0.2]; o.arms[0] = [0.4 * b + 0.05, 0.2, -0.35 * b, 0.3 + b * (1.2 + sin(m.t * 4.6 + 1) * 0.18), 0.2]; o.curl = [0.25, 0.25]; o.sp[1] += a * 0.03; o.stiff = 80; o.damp = 13; o.nodding = sin(m.t * 3.1) * 0.05 }
function fish({ m, o }) { const d = sin(m.t * 1.3) * 0.015; o.hands[1] = { p: [-0.12, 1.08 + d, 0.34], q: holds([0.05, 0.45, 1], [0.5, -0.3, 0.5]) }; o.hands[0] = { p: [0.02, 1.13 + d, 0.52], q: holds([-0.05, 0.45, 1], [-0.7, -0.4, 0.2]) }; o.curl = [1.45, 1.45]; o.sp[1] += 0.04 }
function dance({ m, o, u, dt }, h) { // a side step on the beat, hips first, arms last
  m.beat = (m.beat ?? 0) + dt * 1.05; const b = m.beat * TAU, s = sin(b), q = abs(cos(b)), n = floor(m.beat / 8 + u.seed) % 3
  o.hip[0] += s * 0.075; o.hip[1] -= 0.015 + q * 0.022; o.hr = [s * 0.22, 0.04, s * 0.1]; o.sp = [-s * 0.42, 0.05 + q * 0.05, -s * 0.2]
  for (const i of [0, 1]) { const S = SIDES[i], up = max(0, S * -s); h[i][1] += up ** 2 * 0.07; h[i][0] += S * 0.05; o.feet[i] = { ...o.feet[i], p: h[i], q: ypr(S * 0.2, up * 0.35) }; o.arms[i] = n === 0 ? [0.75 + S * s * 0.55, 0.3, 0.2, 1.7, 0] : n === 1 ? [0.5, 1.9 + S * s * 0.45, 0, 1.0 + s * 0.4, 0] : [1.1 + sin(b * 2 + i) * 0.35, 0.35, 0.5, 1.9, 0] }
  o.stiff = 120; o.damp = 14; o.look = [s * 0.25, q * 0.08]
}
