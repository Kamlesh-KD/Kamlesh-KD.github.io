// A football. The server and every browser roll it with the same code from the same kick.
import * as E from './earth.js'
export const BALL = 0.22
export function stepBall(b, dt, world) {
  const speed = Math.hypot(...b.v), g = 9.81 * world.physics.gravity
  let floor = E.height(b.d, world)
  const wet = floor < world.physics.sea; if (wet) floor = world.physics.sea - 0.1
  if (speed > 0.05) {
    const way = E.bearing(b.d, b.v), to = E.walk(b.d, way, speed * dt), kept = E.keepOut(to, b.y, BALL)
    if (kept.hit) { // bounce off walls
      const { c, nx, nz } = kept.hit, n = [0, 1, 2].map((i) => c.e[i] * nx + c.n[i] * nz), into = E.dot(b.v, n)
      if (into < 0) b.v = b.v.map((v, i) => (v - 1.6 * into * n[i]) * 0.85)
    }
    b.d = kept.d
    const slope = (E.height(E.walk(b.d, way, 0.5), world) - E.height(b.d, world)) / 0.5, low = b.y < floor + BALL + 0.05
    const drag = low ? (wet ? 3 : E.cityAt(b.d) ? 0.5 : 1.1) + (0.9 + slope * g * 0.7) / Math.max(speed, 0.3) : 0.05
    b.v = b.v.map((v) => v * Math.max(0, 1 - drag * dt))
  } else b.v = [0, 0, 0]
  b.vy -= g * dt; b.y += b.vy * dt
  if (b.y < floor + BALL) { b.y = floor + BALL; b.vy = b.vy < -0.9 ? -b.vy * 0.62 : 0 }
  return speed > 0.05 || Math.abs(b.vy) > 0.05
}
