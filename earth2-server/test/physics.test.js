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
  for (const [run, speed] of [[false, 2], [true, 7.2]]) { const me = person(E.fromLocal(NY, 0, -200)), from = me.d; live(me, { ...still, go: 1, run }, 5); near(E.metres(from, me.d) / 5, speed, 0.3) }
})
test('a jump bends the knees first, rises about three quarters of a metre, and is higher when god weakens gravity', () => {
  const jump = (w) => { const me = person(E.fromLocal(NY, 0, 0)); const y = me.y; return live(me, { ...still, jump: true }, 0.8, w).top - y }
  near(jump(world), 0.76, 0.06)
  const light = { ...world, physics: { ...world.physics, gravity: 0.2 } }, me = person(E.fromLocal(NY, 0, 0)), y = me.y
  assert.ok(live(me, { ...still, jump: true }, 3, light).top - y > 3.5)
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

// ---------- weather, breath, stones, gliding, grip ----------
const { weather, stepStone, CALM } = await import('../shared/weather.js')
const wind = (d, dir, speed, rain = 0) => ({ rain, snow: false, speed, dir, v: E.heading(d, dir).map((x) => x * speed) })
const quiet = { jump() {}, land() {}, splash() {}, kick() {}, bump() {}, fall() {}, choke() {} }
const flat = () => E.walk(E.fromLatLon(38.5, -98), 1, 300)
const run = (car, want, s, wx = CALM, more = {}) => {
  const got = { rolled: 0, skid: 0, crash: 0 }, io = { crash: () => got.crash++, ram() {}, bump() {}, fall() {}, drown() {}, kick() {}, cough() {}, skid: () => got.skid++, leap() {}, roll: () => got.rolled++ }
  for (let t = 0; t < s; t += 1 / 60) moveCar(car, { gas: 0, turn: 0, stop: false, ...want }, 1 / 60, world, more.solids ?? [], [], io, wx)
  return got
}
const vehicle = (k, d, v = 0) => ({ k, d, b: 1, y: floorAt(d, -1e4, world), v, vy: 0, steer: 0, pitch: 0, hp: 100, fuel: 100 })

test('weather is the same for everyone, varies by place, and favours jungles over deserts', () => {
  const share = (climate) => { let wet = 0, n = 0; for (let i = 0; i < 9000 && n < 700; i++) { const u = E.hash(i, 1, 5) * 2 - 1, a = E.hash(i, 2, 5) * 6.283, r = Math.sqrt(1 - u * u), d = [r * Math.cos(a), u, r * Math.sin(a)]; if (E.climateAt(d) !== climate) continue; n++; wet += weather(d, i * 977, world).rain > 0.15 } return wet / n }
  const dry = share(E.DESERT), wet = share(E.JUNGLE), grass = share(E.GRASS)
  assert.ok(dry < 0.03 && wet > grass && wet > 0.15 && wet < 0.7, `desert ${dry}, grass ${grass}, jungle ${wet}`)
  assert.deepEqual(weather(flat(), 5000, world), weather(flat(), 5000, world))
  let top = 0; for (let i = 0; i < 3000; i++) top = Math.max(top, weather(flat(), i * 300, world).speed)
  assert.ok(top > 8 && top < 30, `strongest wind ${top} m/s`)
})
test('sprinting runs out of breath, and breath comes back', () => {
  const me = person(E.fromLocal(NY, 0, -200)); live(me, { ...still, go: 1, run: true }, 18)
  assert.ok(me.spent && me.speed < 4.5, `speed ${me.speed}`)
  live(me, still, 8); assert.ok(me.air > 99 && !me.spent)
})
test('you can dive, you float back up, and without air you drown', () => {
  const me = person(sea(), -1.1); let chokes = 0; const io = { ...quiet, choke: () => chokes++ }
  const go = (want, s) => { for (let t = 0; t < s; t += 1 / 60) movePerson(me, { ...still, ...want }, 1 / 60, world, [], io) }
  go({ dive: true }, 3); assert.ok(me.y < -5 && me.under, `depth ${me.y}`)
  go({}, 6); near(me.y, -1.15, 0.2); assert.equal(chokes, 0)
  go({ dive: true }, 27); assert.ok(chokes >= 2, 'drowning')
})
test('strong wind pushes you in the air, a breeze hardly on foot', () => {
  const d = flat(), a = person(d); live(a, still, 3); assert.ok(E.metres(a.d, d) < 0.05)
  const b = person(d, a.y + 60); for (let t = 0; t < 3; t += 1 / 60) movePerson(b, still, 1 / 60, world, [], quiet, wind(d, 1, 15))
  assert.ok(E.metres(b.d, d) > 2, `carried ${E.metres(b.d, d)} m`)
})
test('a thrown stone flies like a real one, and wind carries it', () => {
  const fly = (wx) => { const d = flat(), y = E.height(d, world), s = { d, y: y + 1.6, v: E.heading(d, 0.7).map((x) => x * 17), vy: 17 }; let t = 0; while (stepStone(s, 0.01, world, wx) && t < 20) t += 0.01; return { m: E.metres(d, s.d), t, v: s.speed } }
  const calm = fly(CALM), tail = fly(wind(flat(), 0.7, 14))
  assert.ok(calm.m > 30 && calm.m < 60 && calm.t > 2.5 && calm.t < 3.8, JSON.stringify(calm)); assert.ok(tail.m > calm.m + 5)
})
test('a glider goes far from a roof, sinks slowly, and rides rising air', () => {
  const d = flat(), y = E.height(d, world), me = { ...person(d, y + 40), glide: true, vy: 0 }; let far = 0, t = 0
  while (me.glide && t < 200) { movePerson(me, { ...still, go: 1, x: 0, y: 0 }, 1 / 60, world, [], quiet, { ...CALM, rain: 1 }); t += 1 / 60 }
  far = E.metres(d, me.d); assert.ok(far > 250 && far < 700, `glided ${far} m in ${t} s`); near(me.y, floorAt(me.d, me.y, world), 0.1)
})
test('cars run wide when they are too fast for a bend, and more so in rain and snow', () => {
  const radius = (wx) => { const c = vehicle('car', flat(), 18); run(c, { gas: 0.5, turn: 1 }, 1, wx); const b = c.b, d = c.d; run(c, { gas: 0.5, turn: 1 }, 0.5, wx); return E.metres(d, c.d) / Math.abs(c.b - b) }
  const dry = radius(CALM), wet = radius(wind(flat(), 0, 0, 1)); assert.ok(wet > dry * 1.3, `dry ${dry} m, wet ${wet} m`)
  const c = vehicle('car', flat(), 18); let worst = 0; for (let i = 0; i < 120; i++) { const b = c.b; run(c, { gas: 1, turn: 1 }, 1 / 60); worst = Math.max(worst, Math.abs(c.v * (c.b - b) * 60)) } assert.ok(worst < 11, `${worst} m/s² sideways`)
})
test('braking takes longer in the rain', () => {
  const stop = (wx) => { const c = vehicle('car', flat(), 20), d = c.d; for (let i = 0; i < 1200 && c.v > 0.2; i++) run(c, { gas: -1 }, 1 / 60, wx); return E.metres(d, c.d) }
  assert.ok(stop(wind(flat(), 0, 0, 1)) > stop(CALM) * 1.25)
})
test('pickups tip over in hard fast bends, cars do not', () => {
  const inCity = E.CITIES.find((c) => c.name === 'New York'), d = E.streetSpot(inCity)
  const spin = (k) => { let r = 0; const c = vehicle(k, d); for (let i = 0; i < 400; i++) { c.d = d; c.y = floorAt(d, -1e4, world); c.v = 17; r += run(c, { gas: 1, turn: 1 }, 1 / 60).rolled } return r }
  assert.equal(spin('car'), 0); assert.equal(spin('pickup'), 1)
})
test('hitting something light costs less speed than hitting a wall', () => {
  const hit = (mass) => { const d = flat(), c = vehicle('pickup', d, 18), o = E.walk(d, 1, 9); run(c, { gas: 0 }, 1, CALM, { solids: [{ d: o, solid: 0.9, mass, id: 'x' }] }); return c.v }
  assert.ok(hit(230) > hit(undefined) + 5, `${hit(230)} and ${hit(undefined)}`)
})

// ---------- clothes, body heat, knocks, slopes, skipping stones ----------
const { WEAR, SLOTS, DYES, MUST, firstClothes, botClothes, warmth, feels, toughness } = await import('../shared/clothes.js')
const { knock } = await import('../client/body.js')
test('clothes fit together: every slot can be filled, the first set is free, and bots dress for the weather', () => {
  for (const [k, w] of Object.entries(WEAR)) assert.ok(SLOTS[w.slot] && w.name && w.price >= 0, k)
  const first = firstClothes({ name: 'Ada', shirt: 2 }); for (const s of MUST) assert.equal(WEAR[first[s][0]].price, 0)
  for (const name of ['Maya', 'Hugo', 'Zara', 'Ola', 'Rohan', 'Ines']) for (const sex of [0, 1]) for (const t of [-15, 8, 30]) for (const [slot, [k, c]] of Object.entries(botClothes({ name, sex }, t))) assert.ok(WEAR[k].slot === slot && DYES[c], `${slot} ${k} ${c}`)
  assert.ok(warmth(botClothes({ name: 'Maya', sex: 1 }, -12)) > warmth(botClothes({ name: 'Maya', sex: 1 }, 30)) + 6)
})
test('first clothes are enough in most towns, a coat is enough in all, and wet clothes are cold', () => {
  const at = (c, wear, more) => feels({ t: E.temperature(c.d, c.base, world.physics), wear, wind: 4, ...more }), first = firstClothes({ name: 'Ada' })
  const cold = E.CITIES.filter((c) => at(c, first) < 5).map((c) => c.name), warm = { top: ['coat', 0], legs: ['jeans', 0], feet: ['boots', 0], head: ['beanie', 0] }
  assert.ok(cold.length > 2 && cold.length < 14 && cold.includes('Moscow'), cold.join())
  assert.deepEqual(E.CITIES.filter((c) => at(c, warm) < 5).map((c) => c.name), [])
  assert.ok(at(NY, first, { wet: 1 }) < at(NY, first) - 10); assert.ok(at(NY, first, { sheltered: true }) >= 20)
  assert.ok(toughness({ head: ['helmet', 0] }) > 0.3)
})
test('every city has a clothes shop', () => { for (const c of E.CITIES) if (c.kind === 'city') assert.ok(E.plan(c).boxes.some((b) => b.kind === 'wear'), c.name) })
test('a car or a blast throws you, you tumble, and then you stand up again', () => {
  const me = person(E.fromLocal(NY, 0, -200)), from = me.d; knock(me, 1, 10, 4)
  live(me, { ...still, go: 1 }, 0.3); assert.equal(me.doing, 14); live(me, still, 5)
  const far = E.metres(from, me.d); assert.ok(far > 4 && far < 16, `${far} m`); assert.equal(me.doing, 0); assert.ok(!(me.tumble > 0) && !me.roll)
})
test('you slide down what is too steep to stand on, and boots hold better', () => {
  const c = flat(), hill = { physics: world.physics, edits: [{ d: c, r: 15, a: 17 }] }
  let at = null, steep = 0; for (let m = 1; m < 16; m += 0.5) { const p = E.walk(c, 0, m), s = Math.abs(E.height(E.walk(p, 0, 0.7), hill) - E.height(p, hill)) / 0.7; if (s > steep) { steep = s; at = p } }
  const go = (wear) => { const me = { ...person(at, E.height(at, hill)), look: { wear } }; for (let t = 0; t < 1.5; t += 1 / 60) movePerson(me, still, 1 / 60, hill, [], quiet); return E.metres(at, me.d) }
  assert.ok(steep > 1, `slope ${steep}`); const shoes = go({}), boots = go({ feet: ['boots', 0] })
  assert.ok(shoes > 1.5 && boots < shoes * 0.8, `${shoes} and ${boots} m`)
  const d = flat(), me = person(d); live(me, still, 2); assert.ok(E.metres(d, me.d) < 0.05, 'flat ground holds')
})
test('a flat fast stone skips on water, a steep one sinks', () => {
  const fly = (up, out) => { const d = sea(), s = { d, y: 1.5, v: E.heading(d, 1).map((x) => x * out), vy: up }; for (let i = 0; i < 4000 && stepStone(s, 0.01, world); i++); return s }
  assert.ok(fly(0.5, 22).skips >= 3); assert.ok(!fly(15, 6).skips); assert.ok(fly(15, 6).sunk)
})

// ---------- rivers, stairs, vehicles, stations ----------
const { burns, fillCost, ENGINE, PARKED, seaKinds } = await import('../shared/species.js')
const { TRADES, TEMPERS, FACTS, tongueOf, greet } = await import('../shared/people.js')
test('rivers run downhill to their mouth, carry you along, and roads cross them on bridges', () => {
  assert.ok(E.rivers.length > 40)
  for (const r of E.rivers) for (let i = 1; i < r.points.length; i++) assert.ok(r.points[i].h <= r.points[i - 1].h + 1e-9, r.name)
  const nile = E.rivers.find((r) => r.name === 'Nile'), p = nile.points[Math.floor(nile.points.length * 0.4)], level = E.water(p.d, world)
  assert.ok(level > E.height(p.d, world) + 1.5, 'deep enough to swim'); const me = person(p.d, level - 1.1), from = me.d; live(me, still, 8)
  assert.ok(me.swim && Math.abs(me.y - level + 1.15) < 0.3 && E.metres(from, me.d) > 3, `drifted ${E.metres(from, me.d)} m`)
  const deck = E.roads.flatMap((r) => r.points).filter((q) => E.deck(q.d, world) > -1e3); assert.ok(deck.length > 20)
  for (const q of deck) { assert.ok(E.deck(q.d, world) > E.water(q.d, world) + 1); const w = person(q.d, E.deck(q.d, world) + 0.05); live(w, still, 1); assert.ok(!w.swim && w.y > E.water(q.d, world) + 0.9, 'you stand on the bridge') }
})
test('no city is flooded by a river', () => { for (const c of E.CITIES) for (let i = 0; i < 40; i++) { const d = E.walk(c.d, i * 0.6, (i / 40) * c.r); assert.ok(E.water(d, world) < E.height(d, world), c.name) } })
test('you can walk up the stairs inside a house, floor by floor, to the roof', () => {
  let climbed = 0
  for (const name of ['New York', 'Paris', 'Kathmandu', 'Cairo', 'Tokyo']) {
    const c = E.CITIES.find((q) => q.name === name), b = E.plan(c).boxes.filter((q) => q.open && q.high >= 3 && q.high < 9)[2], s = b.stair, at = (u, v) => E.fromLocal(c, b.x + s.ux * u + s.vx * v, b.z + s.uz * u + s.vz * v), me = person(at(-E.RUN - 0.5, s.at - 0.65), c.base + 0.02)
    const go = (d) => { for (let t = 0; t < 14 && E.metres(me.d, d) > 0.25; t += 1 / 60) { me.yaw = E.bearingTo(me.d, d); movePerson(me, { ...still, go: 1 }, 1 / 60, world, [], quiet) } }
    for (let k = 0; k < b.high; k++) { const dir = k % 2 ? -1 : 1, v = s.at + (k % 2 ? 0.65 : -0.65); go(at(-dir * (E.RUN + 0.5), v)); go(at(dir * (E.RUN + 0.5), v)); near(me.y - c.base, (k + 1) * E.STOREY, 0.15); if (k < b.high - 1) assert.equal(E.inside(me.d, me.y)?.storey, k + 1, name) }
    assert.ok(E.onRoof(me.d, me.y), name + ' roof'); climbed++
  }
  assert.equal(climbed, 5)
})
test('cities differ: many styles, sizes and roofs, and every building has a way in', () => {
  const look = (n) => new Set(E.plan(E.CITIES.find((c) => c.name === n)).boxes.map((b) => b.style + b.roof)); assert.ok(look('New York').size > 4 && look('Paris').has('haussmannmansard') && look('Kathmandu').has('newaripagoda') && !look('Paris').has('newaripagoda'))
  for (const c of E.CITIES) for (const b of E.plan(c).boxes) { const d = E.doorOf(c, b, 0.6), hit = E.keepOut(d, c.base + 0.1, 0.3); assert.ok(!hit.hit || hit.hit.b === b || E.metres(hit.d, d) < 0.5, `${c.name}: a door is blocked`) }
})
test('vehicles differ in speed and thirst, and going fast burns more', () => {
  const top = (k) => { const c = vehicle(k, flat()); let m = 0; for (let i = 0; i < 2400; i++) { run(c, { gas: 1 }, 1 / 60); c.d = flat(); c.y = floorAt(c.d, -1e4, world); m = Math.max(m, c.v) } return m }
  assert.ok(top('sports') > 1.2 * 0.35 * 58 - 6 && top('bicycle') < 10 && top('scooter') < top('bike'))
  const litres = (k, v) => (burns(k, 1000, v) * VEHICLES[k].tank) / 100; assert.ok(litres('sports', 30) > 1.5 * litres('hatch', 30) && burns('car', 1000, 38) > 1.6 * burns('car', 1000, 12)); assert.equal(burns('bicycle', 5000, 8), 0); assert.ok(!ENGINE('horse') && ENGINE('bus'))
  assert.ok(fillCost('bus', 0) > fillCost('hatch', 0) * 3 && fillCost('car', 100) === 1); for (const l of Object.values(PARKED)) for (const k of l) assert.ok(VEHICLES[k], k)
})
test('a fuel station is never far away on the road', () => {
  assert.ok(E.CITIES.filter((c) => c.kind === 'city').every((c) => E.stations.some((s) => s.c === c)))
  for (const s of E.stations) near(E.height(s.d, world), s.h, 0.4)
  let worst = 0; for (const r of E.roads) for (const p of r.points) worst = Math.max(worst, E.metres(E.nextStation(p.d).d, p.d)); assert.ok(worst < 5000, `${worst} m`)
})
test('every bot has a trade, a temper and a language, and cities have something to tell', () => {
  assert.equal(Object.keys(TRADES).length, 12); assert.equal(Object.keys(TEMPERS).length, 5)
  for (const n of Object.keys(FACTS)) assert.ok(E.CITIES.some((c) => c.name === n), n); assert.ok(E.CITIES.filter((c) => c.kind === 'city').every((c) => FACTS[c.name]), 'every city has a fact')
  for (const c of E.CITIES) assert.ok(greet(tongueOf(c.name))); assert.equal(tongueOf('Paris'), 'fr'); assert.equal(tongueOf('Pokhara'), 'ne'); assert.equal(tongueOf('Chicago'), 'en')
  assert.ok(new Set(Object.values(ANIMALS).map((a) => a.voice)).size === Object.keys(ANIMALS).length, 'no two animals share a voice'); assert.ok(seaKinds(sea()).includes('whale'))
})
