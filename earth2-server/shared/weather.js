// Weather drifts across the Earth. It depends only on place and time, so everyone in a town stands in the same rain.
import * as E from './earth.js'
const WET = { [E.JUNGLE]: 0.13, [E.FOREST]: 0.05, [E.TAIGA]: 0.04, [E.GRASS]: 0, [E.SAVANNA]: -0.06, [E.DESERT]: -0.3, [E.ICE]: -0.02, [E.TUNDRA]: 0.01, [E.OCEAN]: 0.05 }
export function weather(d, seconds, world) {
  const t = seconds / 420, k = E.RADIUS / 5200, at = (s, m) => E.noise(d[0] * k * m + t, d[1] * k * m, d[2] * k * m - t * 0.6, s)
  const rain = E.smooth(0.6, 0.8, at(61, 1) + (WET[E.climateAt(d)] ?? 0)), gust = 0.8 + 0.4 * E.noise(seconds * 0.35, d[0] * k * 9, d[2] * k * 9, 64)
  const speed = (1 + 9 * at(62, 0.6) ** 2 + rain * 9) * gust, dir = at(63, 0.5) * 12.566
  return { rain, snow: E.temperature(d, E.height(d, world), world.physics) < 0.5, speed, dir, v: E.heading(d, dir).map((x) => x * speed) }
}
export const CALM = { rain: 0, snow: false, speed: 0, dir: 0, v: [0, 0, 0] }

// A thrown stone: gravity pulls it down, air slows it, and wind carries it. False once it has hit the ground.
export function stepStone(s, dt, world, wind = CALM) {
  const r = s.v.map((v, i) => v - wind.v[i]), fast = Math.hypot(...r, s.vy), drag = 0.011 * fast * dt
  s.v = s.v.map((v, i) => v - r[i] * drag)
  s.vy -= 9.81 * world.physics.gravity * dt + s.vy * drag
  const speed = Math.hypot(...s.v), to = E.walk(s.d, E.bearing(s.d, s.v), speed * dt)
  s.speed = Math.hypot(speed, s.vy)
  const kept = E.keepOut(to, s.y, 0.08)
  s.d = kept.d; s.y += s.vy * dt
  if (kept.hit) { s.v = s.v.map((v) => v * -0.15); s.wall = true }
  const land = E.height(s.d, world), sea = world.physics.sea
  if (land < sea && s.y < sea && s.y - s.vy * dt >= sea - 0.01) { // it meets the water: fast and flat it skips, otherwise it sinks
    if (speed < 6 || -s.vy > speed * 0.5 || (s.skips ?? 0) > 14) { s.y = sea; s.sunk = true; return false }
    s.y = sea; s.vy = -s.vy * 0.62; s.v = s.v.map((v) => v * 0.8); s.skips = (s.skips ?? 0) + 1
    return true
  }
  const floor = Math.max(land, E.roofUnder(s.d, s.y))
  if (s.y > floor) return true
  s.y = floor
  return false
}
