// Creatures: they wander, eat, breed with small mutations, and die.
// Nothing tells them what to become. God's physics decides who survives.
import { RADIUS, TRAITS, clamp, unit, dot, height, temperature, moisture, food } from './planet.js'

export const MAX_CREATURES = 90
const rnd = (a, b) => a + Math.random() * (b - a)

export function randomDirection() {
  const y = rnd(-1, 1), a = rnd(0, Math.PI * 2), s = Math.sqrt(1 - y * y)
  return [Math.cos(a) * s, y, Math.sin(a) * s]
}
export function landNear(d, spread, world) {
  for (let i = 0; i < 40; i++) {
    const p = unit(d.map((v) => v + rnd(-spread, spread)))
    if (height(p, world) > world.physics.sea + 0.3) return p
  }
  return null
}
export function randomLand(world, maxLat = 1) {
  for (let i = 0; i < 300; i++) {
    const d = randomDirection()
    if (Math.abs(d[1]) < maxLat && height(d, world) > world.physics.sea + 0.6) return d
  }
  return unit([1, 0.1, 0.2])
}

// A mild green place, for people who have just arrived.
export function pleasantLand(world) {
  let best, most = -1
  for (let i = 0; i < 60; i++) {
    const d = randomLand(world, 0.6), h = height(d, world)
    const score = food(h, temperature(d, h, world.physics), moisture(d, world.seed), world.physics) - Math.max(0, h - world.physics.sea - 3) * 0.3
    if (score > most) { most = score; best = d }
  }
  return best
}

let nextId = 1
export function makeCreature(d, parent) {
  const g = {}
  for (const [k, [lo, hi]] of Object.entries(TRAITS)) {
    g[k] = parent ? clamp(parent.g[k] + rnd(-0.09, 0.09) * (hi - lo), lo, hi) : rnd(lo + (hi - lo) * 0.2, hi - (hi - lo) * 0.3)
  }
  return { id: nextId++, d, g, turn: rnd(0, 6.28), energy: 8, age: 0, gen: parent ? parent.gen + 1 : 1 }
}

// Thick fur suits the cold, bare skin suits the heat.
export const comfort = (fur) => 38 - 40 * fur

export function step(creatures, world, dt) {
  const p = world.physics, born = []
  const crowd = creatures.length / MAX_CREATURES
  for (const c of creatures) {
    c.age += dt
    c.turn += rnd(-0.6, 0.6)
    const up = c.d
    const east = unit(Math.abs(up[1]) > 0.98 ? [1, 0, 0] : [up[2], 0, -up[0]])
    const north = [up[1] * east[2] - up[2] * east[1], up[2] * east[0] - up[0] * east[2], up[0] * east[1] - up[1] * east[0]]
    const pace = (c.g.speed * dt) / RADIUS / Math.sqrt(Math.max(0.5, p.gravity))
    const next = unit(up.map((v, i) => v + (Math.cos(c.turn) * east[i] + Math.sin(c.turn) * north[i]) * pace))
    let h = height(next, world)
    if (h > p.sea + 0.1) c.d = next
    else { c.turn += 2.2; h = height(c.d, world) }

    const t = temperature(c.d, h, p)
    const stress = Math.max(0, Math.abs(t - comfort(c.g.fur)) - 8) * 0.03
    const eaten = food(h, t, moisture(c.d, world.seed), p) * (0.45 + 0.4 * c.g.speed) * (1.25 - crowd)
    const cost = 0.1 + 0.16 * c.g.size * p.gravity + 0.09 * c.g.speed ** 2 + stress
    const drowning = h < p.sea ? 1.5 : 0
    c.energy = Math.min(c.energy + (eaten * (0.7 + 0.3 * c.g.size) - cost - drowning) * dt, 16)
    if (c.energy > 14 && creatures.length + born.length < MAX_CREATURES) {
      c.energy -= 8
      born.push(makeCreature(c.d, c))
    }
  }
  return creatures.filter((c) => c.energy > 0 && c.age < 420).concat(born)
}

export function summary(creatures) {
  const n = creatures.length
  if (!n) return { n: 0, gen: 0, size: 0, speed: 0, fur: 0 }
  const avg = (f) => +(creatures.reduce((s, c) => s + f(c), 0) / n).toFixed(2)
  return { n, gen: Math.max(...creatures.map((c) => c.gen)), size: avg((c) => c.g.size), speed: avg((c) => c.g.speed), fur: avg((c) => c.g.fur) }
}
export const pack = (c) => [c.id, ...c.d.map((v) => +v.toFixed(4)), +c.g.size.toFixed(2), +c.g.speed.toFixed(2), +c.g.fur.toFixed(2)]
export { dot }
