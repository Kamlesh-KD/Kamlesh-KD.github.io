// The physics of your own body and of the vehicle you drive. Metres, seconds and real gravity (9.81 m/s²).
import * as E from '../shared/earth.js'
import { VEHICLES, ANIMALS } from '../shared/species.js'
import { CALM } from '../shared/weather.js'
import { worn } from '../shared/clothes.js'
const { clamp } = E
export const WALK = 2 // a brisk human walk
const TALL = 1.75, SWIM = 1.15 // you float with your shoulders out of the water

export const frozen = (d, p) => E.temperature(d, 0, p) < E.FREEZE
export function street(d) { // the asphalt of a city lies this far above its ground
  const c = E.cityAt(d, 5); if (!c || c.kind !== 'city') return 0
  const [x, z] = E.toLocal(c, d), r = Math.hypot(x, z), off = (v) => Math.abs(v - Math.round(v / E.STREET) * E.STREET)
  return (r < c.r && Math.min(off(x), off(z)) < E.ROAD) || Math.abs(r - c.r) < E.ROAD ? 0.06 : 0
}
export function floorAt(d, y, world) { // what would hold you up here: ground, sea ice or a roof
  const h = E.paved(d, world) + street(d), sea = E.water(d, world), on = E.deck(d, world)
  return Math.max(h < sea && frozen(d, world.physics) ? sea : h, E.roofUnder(d, y), y > on - 1.2 || y < -1e3 ? on : -Infinity)
}
export const wetness = (d, world) => (frozen(d, world.physics) ? 0 : E.water(d, world) - E.height(d, world))

export function surfaceAt(d, world) {
  const c = E.cityAt(d, 4)
  if (c) return c.kind === 'city' ? 'stone' : 'sand'
  if (E.onRoad(d, E.nearOf(d, world)) || E.stationNear(d, 14)) return 'stone'
  const h = E.height(d, world), bio = E.climateAt(d), t = E.temperature(d, h, world.physics)
  if (wetness(d, world) > 0.05) return 'water'
  if (bio === E.ICE || t < -3) return 'snow'
  if (bio === E.DESERT || h - E.water(d, world) < 0.7) return 'sand'
  return h > 34 ? 'stone' : 'grass'
}

// Something throws you: a car, a blast. You tumble, lie there for a moment, and get up again.
export function knock(me, way, speed, up) {
  const f = E.heading(me.d, way)
  me.v = me.v.map((v, i) => v + f[i] * speed); me.vy = Math.max(me.vy, up); me.y += 0.05
  me.leap = true; me.glide = false; me.stun = Math.max(me.stun ?? 0, 1.2); me.tumble = 1.1 + Math.min(1.2, speed * 0.06); me.roll = 0; me.spin = 4 + speed * 0.5
}
// Which way is down, and how steep it is there.
function slopeOf(d, world) {
  const h = E.height(d, world), n = (E.height(E.walk(d, 0, 0.7), world) - h) / 0.7, e = (E.height(E.walk(d, Math.PI / 2, 0.7), world) - h) / 0.7
  return { steep: Math.hypot(n, e), down: Math.atan2(-e, -n) }
}

// Air that rises: wind climbing a slope, and warm ground under a clear sky.
export function lift(d, y, world, wx) {
  const h = E.height(d, world), up = y - h
  if (up > 220) return 0
  const slope = wx.speed > 1 ? (E.height(E.walk(d, wx.dir, 30), world) - h) / 30 : 0
  return clamp(slope * wx.speed * 1.4, -2, 5) * E.smooth(120, 20, up) + E.smooth(0.3, 0.7, E.wave(d, 240, 51)) * 2.6 * (1 - wx.rain) * E.smooth(220, 140, up)
}
// Flying with a glider: always sinking through the air, but the air itself may rise.
function fly(me, want, dt, world, wx, io) {
  const g = world.physics.gravity, fast = want.y > 0.3 ? 17 : want.y < -0.3 ? 8 : 12, sink = (want.y > 0.3 ? 2.7 : want.y < -0.3 ? 1.25 : 1.05) * g
  me.yaw += (want.x ?? 0) * 0.95 * dt; me.b = turn(me.b, me.yaw, 6 * dt); me.bank = (me.bank ?? 0) + ((want.x ?? 0) * 0.55 - (me.bank ?? 0)) * Math.min(1, 4 * dt)
  const f = E.heading(me.d, me.yaw)
  for (let i = 0; i < 3; i++) me.v[i] += (f[i] * fast + wx.v[i] * 0.8 - me.v[i]) * Math.min(1, 1.1 * dt)
  me.vy += (lift(me.d, me.y, world, wx) - sink - me.vy) * Math.min(1, 2.2 * dt)
  const speed = Math.hypot(...me.v), to = E.walk(me.d, E.bearing(me.d, me.v), speed * dt), kept = E.keepOut(to, me.y, 0.8, true)
  if (kept.hit) { io.land(speed); if (speed > 8) io.fall(speed * 0.8, false); me.glide = false; me.v = me.v.map((v) => v * -0.2) } // into a wall
  me.d = kept.d; me.y += me.vy * dt; me.speed = speed; me.doing = 13; me.swim = false; me.climb = false; me.air = Math.min(100, (me.air ?? 100) + 12 * dt)
  const floor = floorAt(me.d, me.y, world)
  if (me.y <= Math.max(floor, wetness(me.d, world) > 0 ? E.water(me.d, world) - 0.5 : -1e9)) { io.land(-me.vy); if (-me.vy > 8) io.fall(-me.vy, wetness(me.d, world) > 0.8); me.y = Math.max(me.y, floor); me.vy = 0; me.glide = false; me.v = me.v.map((v) => v * 0.4) }
}

// One small step of time for a person. `io` reports what happened: land, splash, bump.
export function movePerson(me, want, dt, world, solids, io, wx = CALM) {
  if (me.tumble > 0) { want = { ...want, go: 0, jump: false, dive: false }; me.roll = (me.roll ?? 0) + (me.leap ? me.spin * dt : 0) }
  if (me.glide) return fly(me, want, dt, world, wx, io)
  const g = 9.81 * world.physics.gravity
  let floor = floorAt(me.d, me.y, world)
  const sea = E.water(me.d, world), deep = me.y > sea ? 0 : wetness(me.d, world), afloat = deep > SWIM && me.y < sea - SWIM + 0.35
  if (afloat && !me.swim) { io.splash(Math.min(1, -me.vy / 12)); if (me.vy < -8) io.fall(-me.vy, true) }
  me.swim = afloat
  const ground = me.y <= floor + 0.03 && me.vy <= 0

  // Breath runs down under water and in a sprint. Out of breath, you can only jog, or start to drown.
  const under = afloat && me.y + 1.5 < sea, hard = want.run && !me.spent && want.go > 0.1 && (ground || afloat)
  me.air = clamp((me.air ?? 100) + (under ? -4.5 : hard ? -6 : want.run && want.go > 0.1 ? 6 : me.spent ? 14 : 18) * dt, 0, 100)
  if (!me.air) me.spent = true; else if (me.air > 30) me.spent = false
  me.under = under
  if (under && !me.air) { me.gasp = (me.gasp ?? 0) + dt; if (me.gasp > 1) { me.gasp = 0; io.choke() } }
  const run = want.run && !me.spent

  // What you want to do can only change your speed while something holds you: ground, water or a ladder.
  const heavy = 1 - 0.3 * clamp(me.load ?? 0, 0, 1), icy = ground && (E.climateAt(me.d) === E.ICE || (deep <= 0 && floor <= sea + 0.02 && frozen(me.d, world.physics)))
  const top = heavy * (afloat ? (run ? 2.6 : 1.7) : (run ? 7.2 * (1 + (worn(me.look?.wear, 'feet').fast ?? 0)) : want.run && me.spent ? 3.4 : WALK) * (deep > 0.4 ? 0.55 : 1))
  const f = E.heading(me.d, me.yaw + want.turn), hold = worn(me.look?.wear, 'feet').grip ?? 0, slope = ground && !afloat && !E.cityAt(me.d) && E.roofUnder(me.d, me.y) < -1e3 && E.deck(me.d, world) < -1e3 ? slopeOf(me.d, world) : null, limit = (icy ? 0.22 : wx.rain > 0.5 ? 0.7 : 0.85) * (1 + hold), sliding = !!slope && slope.steep > limit, grip = afloat ? 2.5 : ground ? (sliding ? 0.5 : icy ? 1.6 + hold * 9 : 11) * (me.stun > 0 ? 0.15 : 1) : 0.6 // ice is slippery, and a blow knocks you off your feet
  for (let i = 0; i < 3; i++) me.v[i] += (f[i] * top * want.go - me.v[i]) * Math.min(1, grip * dt) + (ground || afloat ? wx.v[i] * Math.max(0, wx.speed - 7) * 0.05 : (wx.v[i] - me.v[i]) * 0.012 * Math.hypot(wx.v[0] - me.v[0], wx.v[1] - me.v[1], wx.v[2] - me.v[2])) * dt // strong wind shoves you, more so in the air
  // Too steep to stand on: gravity wins over the grip of your shoes, and down you go.
  if (sliding) { const pull = g * (slope.steep - limit * 0.6) / Math.hypot(1, slope.steep) ** 2, way = E.heading(me.d, slope.down); for (let i = 0; i < 3; i++) me.v[i] += way[i] * pull * dt - me.v[i] * 0.12 * dt }
  me.slide = sliding && Math.hypot(...me.v) > 2.5
  if (me.slide) me.b = turn(me.b, E.bearing(me.d, me.v), 5 * dt); else if (want.face) { if (want.go > 0.1 || Math.abs(Math.atan2(Math.sin(me.yaw - me.b), Math.cos(me.yaw - me.b))) > 0.7) me.facing = true; if (me.facing) me.b = turn(me.b, me.yaw, 9 * dt); if (want.go < 0.1 && Math.abs(Math.atan2(Math.sin(me.yaw - me.b), Math.cos(me.yaw - me.b))) < 0.06) me.facing = false } // seen from inside: the body follows your eyes
  else if (want.go > 0.1) me.b = turn(me.b, me.yaw + want.turn, 8.5 * dt)

  if (afloat) { const c = E.current(me.d, world); if (c) for (let i = 0; i < 3; i++) me.v[i] += c[i] * 2.2 * dt } // rivers carry you along
  me.stun = Math.max(0, (me.stun ?? 0) - dt); if (me.tumble > 0) { me.tumble -= ground || afloat ? dt : 0; if (me.tumble <= 0) me.roll = 0 }

  let speed = Math.hypot(...me.v)
  if (speed > 0.02) {
    const b = E.bearing(me.d, me.v), up = (E.height(E.walk(me.d, b, 0.6), world) - E.height(me.d, world)) / 0.6
    if (ground && !sliding && !E.cityAt(me.d)) speed *= clamp(1 - up * 0.75, 0.15, 1.15) // hills slow you down
    let to = E.walk(me.d, b, speed * dt)
    const kept = E.keepOut(to, me.y, 0.32)
    me.climb = false
    if (kept.hit) {
      const { c, b: box, nx, nz } = kept.hit
      if (box?.ladder >= 0 && want.go > 0.3) {
        const [lx, lz] = E.ladderSide(box.ladder), [x, z] = E.toLocal(c, kept.d)
        if (nx === lx && nz === lz && Math.abs(lx ? z - box.z : x - box.x) < 0.9) { me.climb = true; me.y += 2.4 * dt; me.vy = 0; if (me.y > c.base + box.h - 0.45) { me.y = c.base + box.h + 0.02; kept.d = E.fromLocal(c, x - lx * 0.8, z - lz * 0.8) } }
      }
    }
    to = kept.d
    for (const s of solids) {
      const r = (s.solid ?? 0) + 0.3, m = E.metres(s.d, to)
      if (s.ball) { if (m < 0.55 && speed > 0.6) io.kick(s, speed); continue }
      if (s.solid && m < r && me.y < (s.top ?? 1e4)) { const out = E.bearingTo(s.d, to); to = E.walk(s.d, out, r) }
    }
    me.d = to
  } else me.climb = false
  const next = floorAt(me.d, me.y, world)
  if (ground && next < floor && floor - next < 0.35 + speed * dt * 1.2 && !me.leap) me.y = next // feet follow the ground downhill
  floor = next

  // A jump starts with the knees: they bend for a tenth of a second, then push. No jumping out of water.
  if (me.wind > 0) { me.wind -= dt; if (me.wind <= 0 && ground && !afloat) { me.vy = 3.9 * Math.sqrt(heavy); me.leap = true; io.jump() } }
  else if (want.jump && ground && !afloat && deep < 0.55 && !me.leap) me.wind = 0.1
  if (!ground) me.wind = 0
  if (afloat) {
    me.leap = false
    me.vy += (want.dive ? (-2 - me.vy) * 3 : Math.min(7, (sea - SWIM - me.y) * 9) - me.vy * 3.4) * dt // water pushes you up and slows you
    me.y += me.vy * dt
    if (me.y < floor) { me.y = floor; me.vy = Math.max(0, me.vy) }
  } else if (!me.climb) {
    me.vy -= (g + 0.0035 * me.vy * Math.abs(me.vy)) * dt // gravity against air
    me.y += me.vy * dt
    if (me.vy > 0 && me.y > E.ceiling(me.d, floor) - TALL) { me.y = E.ceiling(me.d, floor) - TALL; me.vy = 0; io.bump() } // mind your head
    if (me.y <= floor) {
      const hit = -me.vy
      if (hit > 1.6) { io.land(hit); if (hit > 8) io.fall(hit, deep > 0.8) }
      me.y = floor; me.vy = 0; me.leap = false
    }
  }
  me.speed = speed
  me.doing = me.tumble > 0 ? 14 : me.slide ? 10 : me.climb ? 5 : me.swim ? 3 : me.y > floor + 0.35 ? 4 : speed > 4.6 ? 2 : speed > 0.4 ? 1 : 0
}
export const turn = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * Math.min(1, k)

// One small step for the vehicle you are driving.
export function moveCar(car, want, dt, world, solids, animals, io, wx = CALM) {
  const k = VEHICLES[car.k], g = 9.81 * world.physics.gravity, sea = E.water(car.d, world)
  const at = (o) => E.walk(car.d, car.b, o), hf = floorAt(at(k.base / 2), car.y, world), hb = floorAt(at(-k.base / 2), car.y, world), floor = (hf + hb) / 2
  const horse = car.k === 'horse', ice = E.climateAt(car.d) === E.ICE
  car.way ??= car.b
  let leapt = false
  const ground = car.y <= floor + 0.05, deep = car.y > sea ? 0 : wetness(car.d, world), two = !!k.two
  const paved = !!E.cityAt(car.d) || E.onRoad(car.d, E.nearOf(car.d, world)) || !!E.stationNear(car.d, 14), top = k.top * (paved || horse ? 1 : k.rough ?? 0.55) * (car.flat ? 0.45 : 1) * (car.hp < 45 && !horse ? 0.6 : 1) * (horse && !want.run ? 0.5 : 1)
  // A tired engine cuts out now and then, and an empty tank does nothing at all.
  if (!horse && k.use && car.hp < 45 && Math.random() < dt * 0.35) { car.cough = 0.7; io.cough() }
  car.cough = Math.max(0, (car.cough ?? 0) - dt)
  const gas = car.over || (!horse && k.use && (car.fuel <= 0 || car.cough > 0)) ? 0 : want.gas
  // How hard the tyres can push against the ground in any direction, in m/s². Rain, dirt and ice all take from it.
  const hold = g * (ice ? 0.22 : horse ? 1.3 : (paved ? 1 : 0.75) * (1 - 0.42 * wx.rain)), before = car.v
  if (car.over) car.v *= Math.exp(-2.5 * dt)
  if (ground) {
    const brake = want.gas * car.v < 0
    if (brake || gas) car.v += want.gas * (brake ? Math.min(15, hold * 1.15) : Math.min(hold, k.push) * Math.max(0, 1 - Math.abs(car.v) / (want.gas < 0 ? 9 : top))) * dt
    car.v -= Math.sign(car.v) * Math.min(Math.abs(car.v), ((gas ? 0.2 : 1.1) + (want.stop && !horse ? (Math.abs(want.turn) > 0.3 ? 6 : Math.min(16, hold * 1.2)) : 0) + 0.0016 * car.v * car.v + (Math.abs(car.v) > top ? 5 : 0)) * dt)
    car.v -= g * ((hf - hb) / k.base) * 0.8 * dt
    if (horse && want.stop && car.v > 2.5 && deep < 0.5) { car.vy = 4.6; leapt = true; io.leap() } // horses jump
    if (deep > 0.5) { car.v *= Math.exp(-3.5 * dt); if (deep > 1.4) io.drown(dt) }
    car.steer += (want.turn * k.turn + (car.flat && Math.abs(car.v) > 2 ? 0.09 : 0) - car.steer) * Math.min(1, 6 * dt) // a flat tyre pulls to one side
    const ask = car.over ? 0 : (car.v / k.base) * Math.tan(car.steer / (1 + Math.abs(car.v) * 0.03)), most = hold / Math.max(1, Math.abs(car.v)), yaw = clamp(ask, -most, most)
    if (Math.abs(ask) > most * 1.6 && Math.abs(car.v) > 9 && !horse) io.skid(0.2) // too fast for the bend: the car runs wide
    car.b += yaw * dt
    // The body leans in bends and dips when you brake. Bikes lean into the bend. Tall pickups can tip over.
    const side = car.v * yaw
    car.lean = (car.lean ?? 0) + ((two || horse ? Math.atan(side / 9.81) * (horse ? 0.4 : 1) : -side * 0.011) - (car.lean ?? 0)) * Math.min(1, 7 * dt)
    car.nod = (car.nod ?? 0) + (clamp((car.v - before) / dt, -14, 9) * 0.005 - (car.nod ?? 0)) * Math.min(1, 7 * dt)
    car.tip = k.tippy && Math.abs(side) > k.tippy * world.physics.gravity && Math.abs(car.v) > 13 ? (car.tip ?? 0) + dt : 0
    if (car.tip > 1.1 && !car.over) { car.over = true; car.tip = 0; io.roll() }
  }
  // Tyres hold the road until you ask too much of them. With the handbrake on, or on ice, the tail slides out.
  const slide = ground && !horse && Math.abs(car.v) > 7 && (want.stop && Math.abs(want.turn) > 0.3 || ice || deep > 0.1 || (wx.rain > 0.5 && Math.abs(want.turn) > 0.5 && car.v > 17))
  if (slide && want.stop) car.b += want.turn * 1.5 * dt
  if (ground) car.way = turn(car.way, car.b, dt * (slide ? 1.6 : 14))
  const drift = Math.abs(Math.atan2(Math.sin(car.b - car.way), Math.cos(car.b - car.way)))
  car.drift = drift
  if (drift > 0.12) { car.v *= 1 - Math.min(0.6, drift) * dt * 1.4; io.skid(drift) }
  const step = car.v * dt
  let to = E.walk(car.d, car.way, step)
  const face = E.heading(to, car.b), dir = Math.sign(car.v) || 1, half = k.long / 2 - k.wide / 2
  const bump = (n, id, mass) => { // n points from the obstacle to us
    const into = -(face[0] * n[0] + face[1] * n[1] + face[2] * n[2]) * car.v
    if (into > 1.2) { io.crash(into, id); car.v -= into * dir * (mass ? (1.2 * mass) / (mass + k.mass) : 1.25) * Math.min(1, into / Math.abs(car.v) + 0.15) } // light things give way
  }
  for (const o of [half * dir, 0, -half * dir]) {
    const p = E.walk(to, car.b, o), kept = E.keepOut(p, car.y, k.wide / 2, true)
    if (kept.hit) { const b = E.bearingTo(p, kept.d), m = E.metres(p, kept.d); to = E.walk(to, b, m); bump(E.heading(to, b)) }
    for (const s of solids) if (s.ball) { if (E.metres(p, s.d) < k.wide / 2 + 0.3 && Math.abs(car.v) > 1) io.kick(s, Math.abs(car.v)) } else if (s.solid && !(car.y > (s.top ?? 1e4))) { const m = E.metres(p, s.d), r = s.solid + k.wide / 2; if (m < r) {
      const b = E.bearingTo(s.d, p)
      if (s.mass && s.shoved > performance.now()) { s.d = E.walk(s.d, b + Math.PI, r - m); continue } // already flying: it moves, not us
      const v = car.v
      to = E.walk(to, b, r - m); bump(E.heading(to, b), s.id, s.mass)
      if (s.mass && v !== car.v && Math.abs(v) > 3) s.shoved = performance.now() + 700
    } }
    for (const a of animals) if (!a.dead && E.metres(p, a.d) < k.wide / 2 + ANIMALS[a.k].size * 0.45 && Math.abs(car.v) > 3 && !(a.rammed > performance.now())) { a.rammed = performance.now() + 700; io.ram(a, Math.abs(car.v)); car.v *= 1 - Math.min(0.75, ANIMALS[a.k].size * Math.min(0.5, 260 / k.mass)) }
  }
  car.d = to
  const next = (floorAt(at(k.base / 2), car.y, world) + floorAt(at(-k.base / 2), car.y, world)) / 2
  car.vy -= g * dt
  const rise = (next - floor) / dt
  car.y += car.vy * dt
  if (!leapt && (car.y <= next || (ground && next > car.y - 0.12 - Math.abs(step) * 0.12 && next <= car.y + 0.6))) {
    const hit = -car.vy + Math.min(0, rise)
    if (!ground && hit > 2) { io.bump(hit); if (hit > 9) io.fall(hit) }
    car.y = next; car.vy = ground ? clamp(rise, -6, 6) * 0.9 : 0
  }
  if (deep > 1) car.y = Math.max(car.y, sea - 1.1)
  car.pitch += (Math.atan2(hf - hb, k.base) - car.pitch) * Math.min(1, 9 * dt)
  car.air = car.y > next + 0.3
}
