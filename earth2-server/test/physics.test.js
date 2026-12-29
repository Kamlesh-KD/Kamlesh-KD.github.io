// Checks the Earth and the physics directly, without a browser.
import { test, before } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as E from '../shared/earth.js'
import { ANIMALS, VEHICLES, nativeTo, fallHurt, crashHurt } from '../shared/species.js'
import { load, ITEMS, COOK, GOODS, PRICE, TOOLS } from '../shared/items.js'
import { stepBall, BALL } from '../shared/ball.js'
import { movePerson, moveCar, floorAt } from '../client/body.js'

const world = { physics: E.startingPhysics(), edits: [] }
const NY = E.CITIES.find((c) => c.name === 'New York')
before(() => E.loadEarth(new Response(readFileSync(new URL('../client/earth.bin.gz', import.meta.url)))))
const still = { go: 0, turn: 0, run: false, jump: false }
const person = (d, y) => ({ d, y: y ?? floorAt(d, -1e4, world), v: [0, 0, 0], vy: 0, b: 0, yaw: 0 })
function live(me, want, seconds, w = world, solids = []) {
  const got = { falls: [], jumps: 0, splashes: 0, top: me.y }
  const io = { jump: () => got.jumps++, land() {}, splash: () => got.splashes++, kick() {}, bump() {}, fall: (v, wet) => got.falls.push([v, wet]) }
  for (let t = 0; t < seconds; t += 1 / 60) { movePerson(me, want, 1 / 60, w, solids, io); got.top = Math.max(got.top, me.y) }
  return got
}
const near = (a, b, by) => assert.ok(Math.abs(a - b) <= by, `${a} is not within ${by} of ${b}`)
const sea = () => E.fromLatLon(35, -45)

test('the Earth is 1:100 and in the right shape', () => {
  near(2 * Math.PI * E.RADIUS, 400_300, 100)
  const at = (la, lo) => E.height(E.fromLatLon(la, lo), world)
  assert.ok(at(30, -40) < -5 && at(0, -140) < -5, 'oceans')
  assert.ok(at(28, 86.9) > 35 && at(-32.6, -70) > 20, 'Himalaya and Andes')
  const plains = Array.from({ length: 60 }, (_, i) => E.height(E.walk(E.fromLatLon(38.5, -98), 1, i * 15), world))
  assert.ok(Math.max(...plains) - Math.min(...plains) < 2, 'Kansas is flat')
  assert.equal(E.climateAt(E.fromLatLon(23, 10)), E.DESERT)
  assert.equal(E.climateAt(E.fromLatLon(-5, -62)), E.JUNGLE)
  assert.equal(E.climateAt(E.fromLatLon(72, -40)), E.ICE)
  assert.ok(nativeTo(E.fromLatLon(23, 10), E.DESERT).join() === 'camel')
})
test('walking and running have human speeds', () => {
  for (const [run, speed] of [[false, 3.6], [true, 7.2]]) { const me = person(E.fromLocal(NY, 0, -200)), from = me.d; live(me, { ...still, go: 1, run }, 5); near(E.metres(from, me.d) / 5, speed, 0.3) }
})
test('a jump is about a metre, and higher when god weakens gravity', () => {
  const jump = (w) => { const me = person(E.fromLocal(NY, 0, 0)); const y = me.y; return live(me, { ...still, jump: true }, 0.4, w).top - y }
  near(jump(world), 0.98, 0.08)
  const light = { ...world, physics: { ...world.physics, gravity: 0.2 } }, me = person(E.fromLocal(NY, 0, 0)), y = me.y
  assert.ok(live(me, { ...still, jump: true }, 3, light).top - y > 4)
})
test('falls: small ones are free, big ones hurt, and very big ones kill', () => {
  const drop = (h) => { const me = person(E.fromLocal(NY, 0, 0), NY.base + h), f = live(me, still, 8).falls; return f.length ? fallHurt(f[0][0], f[0][1]) : 0 }
  assert.equal(drop(2.5), 0)
  const mid = drop(8); assert.ok(mid > 20 && mid < 60, `8 m costs ${mid}`)
  assert.ok(drop(18) >= 100)
})
test('water holds you up, forbids jumping, and softens a fall', () => {
  const me = person(sea(), 12), got = live(me, still, 8)
  assert.equal(got.splashes, 1)
  near(me.y, -1.15, 0.15)
  assert.ok(me.swim)
  const y = me.y, tried = live(me, { ...still, jump: true }, 2)
  assert.equal(tried.jumps, 0); assert.ok(tried.top - y < 0.1)
  assert.ok(fallHurt(got.falls[0][0], true) < 25)
})
test('walls stop you and ladders take you to the roof', () => {
  const box = E.plan(NY).boxes.find((b) => b.ladder === 3 && b.h > 9 && b.h < 20)
  const me = person(E.fromLocal(NY, box.x, box.z - box.d / 2 - 2))
  for (let i = 0; i < 24 && me.y < NY.base + box.h - 0.1; i++) live(me, { ...still, go: 1 }, 0.5)
  live(me, still, 1); near(me.y, NY.base + box.h, 0.1)
  const wall = E.plan(NY).boxes.find((b) => b.ladder < 0 && b.door !== 3), other = person(E.fromLocal(NY, wall.x, wall.z - wall.d / 2 - 2))
  live(other, { ...still, go: 1 }, 4); near(other.y, NY.base, 0.01)
  assert.ok(E.toLocal(NY, other.d)[1] < wall.z - wall.d / 2)
})
function drive(car, want, seconds, w = world, solids = [], animals = []) {
  const got = { crash: 0, ram: 0, fall: 0, top: 0 }
  const io = { crash: (v) => (got.crash = Math.max(got.crash, v)), ram: (a, v) => (got.ram = v), bump() {}, fall: (v) => (got.fall = v), drown() {}, kick() {}, cough() {}, skid() { got.skid = true }, leap() { got.leap = true } }
  for (let t = 0; t < seconds; t += 1 / 60) { moveCar(car, want, 1 / 60, w, solids, animals, io); got.top = Math.max(got.top, car.v) }
  return got
}
const auto = (d, b, k = 'car') => ({ k, d, b, v: 0, vy: 0, y: floorAt(d, -1e4, world), steer: 0, pitch: 0, hp: 100, fuel: 100 })
test('cars speed up, slow down, and crash into what they hit', () => {
  const car = auto(E.fromLocal(NY, 0, -260), 0), run = drive(car, { gas: 1, turn: 0 }, 6)
  assert.ok(run.top > 20 && run.top < VEHICLES.car.top, `reached ${run.top}`)
  assert.equal(run.crash, 0)
  drive(car, { gas: 0, turn: 0, stop: true }, 3); near(car.v, 0, 0.3)
  const wall = E.plan(NY).boxes[0], dead = auto(E.fromLocal(NY, wall.x, wall.z - wall.d / 2 - 12), 0)
  dead.v = 22
  const hit = drive(dead, { gas: 1, turn: 0 }, 1)
  assert.ok(hit.crash > 18 && crashHurt(hit.crash) > 30, `hit at ${hit.crash}`)
  assert.ok(E.toLocal(NY, dead.d)[1] < wall.z - wall.d / 2, 'stays outside')
  const d = E.fromLocal(NY, 0, -260), tree = { id: 't', d: E.walk(d, 0, 20), solid: 0.4 }, two = auto(d, 0)
  two.v = 15; assert.ok(drive(two, { gas: 0, turn: 0 }, 2, world, [tree]).crash > 10)
  const cow = { id: 'a', k: 'cow', d: E.walk(d, 0, 20) }, three = auto(d, 0)
  three.v = 15; assert.ok(drive(three, { gas: 0, turn: 0 }, 2, world, [], [cow]).ram > 10)
})
test('roads join cities over land, and things to gather are where the ids say', () => {
  assert.ok(E.roads.length > 60)
  for (const r of E.roads) for (const p of r.points) assert.ok(p.h > 1)
  const d = E.fromLatLon(-5, -62), nodes = [...E.blocksNear(d, 200).values()].flatMap((b) => E.nodesInBlock(...b, world))
  assert.ok(nodes.filter((n) => n.kind === 'tree').length > 100)
  for (const n of nodes.slice(0, 200)) assert.deepEqual(E.findNode(n.id, world), n)
})
test('every building can be entered through its door, but not through its walls', () => {
  for (const c of [NY, E.CITIES.find((x) => x.name === 'Ghandruk')]) for (const b of [...E.plan(c).boxes.slice(0, 25), ...E.plan(c).huts]) {
    const out = E.doorOf(c, b), me = person(out), mid = E.fromLocal(c, b.x, b.z)
    me.yaw = E.bearingTo(out, mid); live(me, { ...still, go: 1 }, 1.2)
    assert.equal(E.inside(me.d, me.y)?.b, b, `${c.name} ${b.kind}`)
    live(me, { ...still, go: 1 }, 12); assert.equal(E.inside(me.d, me.y)?.b, b, 'the far wall holds')
  }
})
test('a full bag slows you down, ice makes you slide, and a blow throws you back', () => {
  const run = (load) => { const me = Object.assign(person(E.fromLocal(NY, 0, -200)), { load }), a = me.d; live(me, { ...still, go: 1, run: true }, 4); return E.metres(a, me.d) }
  assert.ok(run(1) < run(0) * 0.8)
  const slide = (d) => { const me = person(d); live(me, { ...still, go: 1, run: true }, 3); const a = me.d; live(me, still, 2); return E.metres(a, me.d) }
  assert.ok(slide(E.fromLatLon(74, -40)) > 3 * slide(E.fromLocal(NY, 0, 0)))
})
test('an empty tank stops a car, a flat tyre slows it, and the handbrake makes it slide', () => {
  const go = (more, want = { gas: 1, turn: 0 }, t = 5) => { const c = Object.assign(auto(E.fromLocal(NY, 0, -260), 0), more); return { c, got: drive(c, want, t) } }
  assert.ok(go({ fuel: 0 }).got.top < 0.5)
  assert.ok(go({ flat: true }, undefined, 8).got.top < 18)
  assert.ok(go({ v: 20 }, { gas: 0, turn: 1, stop: true }, 0.8).got.skid)
})
test('horses need no fuel, gallop and jump', () => {
  const h = auto(E.fromLocal(NY, 0, -260), 0, 'horse'); h.fuel = 0
  const got = drive(h, { gas: 1, turn: 0, run: true }, 5); assert.ok(got.top > 10 && got.top < 14)
  const y = h.y; assert.ok(drive(h, { gas: 1, turn: 0, run: true, stop: true }, 0.4).leap); assert.ok(h.y > y + 0.5)
})
test('footballs roll, bounce off walls and come to rest', () => {
  const b = { d: E.fromLocal(NY, 0, -200), y: NY.base + BALL, v: E.heading(E.fromLocal(NY, 0, -200), 0).map((x) => x * 12), vy: 4 }, from = b.d
  let t = 0; while (stepBall(b, 0.02, world) && t < 60) t += 0.02
  assert.ok(t < 40 && E.metres(from, b.d) > 10)
  const w = E.plan(NY).boxes.find((x) => x.door !== 3), c = { d: E.fromLocal(NY, w.x, w.z - w.d / 2 - 3), y: NY.base + BALL, vy: 0 }
  c.v = E.heading(c.d, 0).map((x) => x * 10); for (let i = 0; i < 60; i++) stepBall(c, 0.02, world)
  assert.ok(E.dot(c.v, E.heading(c.d, 0)) < 0, 'it came back')
})
test('items, goods and prices fit together', () => {
  assert.equal(load({ wood: 4, stone: 2 }), 8)
  for (const k of Object.values(GOODS).flat()) assert.ok(PRICE[k] > 0 && (ITEMS[k] || TOOLS[k]), k)
  for (const [k, n] of Object.entries(ITEMS)) if (PRICE[k]) assert.ok(PRICE[k] > n.sell, 'no money machine: ' + k)
  for (const [a, b] of Object.entries(COOK)) assert.ok(ITEMS[b].food > ITEMS[a].food)
})
