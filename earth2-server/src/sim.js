// Everything alive or moving that isn't a person: animals, bots and vehicles.
// Only the places near people are simulated. The rest of the planet waits until someone goes there.
import { botClothes } from '../shared/clothes.js'
import * as E from '../shared/earth.js'
import { ANIMALS, VEHICLES, PARKED, nativeTo, seaKinds, nameOf } from '../shared/species.js'
import { TRADES, TEMPERS, FACTS, tongueOf, accentOf, greet, thank } from '../shared/people.js'
import { weather } from '../shared/weather.js'
import { ITEMS, BAG, BIG_BAG, COOK, load, nameItem } from '../shared/items.js'
import { BALL, stepBall } from '../shared/ball.js'

const NEAR = 450        // things appear and live within this distance of a person
const FAR = 900         // and are put away beyond this one
const SEATS = 100       // people and bots together
const BOT_SHARE = 0.8   // bots fill up to 80% of the places, and make room for people
const LOCAL = 20        // places in any one neighbourhood
const NAMES = 'Aarav Maya Kofi Yuki Lena Mateo Amina Noah Sofia Tashi Ivan Zara Liam Priya Omar Ingrid Chen Rosa Kwame Freya Hassan Mei Luca Nia Arjun Elsa Diego Fatima Jonas Leila Tenzin Clara Ravi Astrid Samuel Hana Pablo Yara Finn Sita Emil Layla Hugo Anika Tomas Imani Felix Rina Oscar Dalia Bikash Greta Malik Vera Kiran Alma Idris Nora Suman Petra Juma Iris Rohan Stella Musa Olga Nabin Edith Karim Wren Dawa Lucia Tariq Signe Pema Bruno Asha Viggo Gita Marco'.split(' ')
const WOMEN = new Set('Maya Yuki Lena Amina Sofia Tashi Zara Priya Ingrid Rosa Freya Mei Nia Elsa Fatima Leila Clara Astrid Hana Yara Sita Layla Anika Imani Rina Dalia Greta Vera Alma Nora Suman Petra Iris Stella Olga Edith Wren Lucia Signe Asha Gita'.split(' '))
const GIVES = { wood: 'wood', stone: 'stone', iron: 'iron', hide: 'hides', berries: 'berries', meat: 'raw meat', steak: 'steak', fish: 'raw fish' }
const rnd = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a))
const pick = (a) => a[Math.floor(Math.random() * a.length)]
const turnTo = (a, b, most) => { const d = Math.atan2(Math.sin(b - a), Math.cos(b - a)); return a + E.clamp(d, -most, most) }
const compass = (b) => ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][Math.round((((b % 6.2832) + 6.2832) % 6.2832) / 0.7854) % 8]
export const count = (inv, k) => inv[k] ?? 0

export class Sim {
  constructor(host) {
    this.host = host // { world, people(), say(), eventNear(), isNight(d), addThing() }
    this.animals = new Map(); this.bots = new Map(); this.cars = new Map()
    this.gone = new Map()   // gathered things: id -> when they grow back
    this.hits = new Map()   // things being gathered: id -> hits so far
    this.blocks = new Map() // a small store of what grows where
    this.drops = new Map()  // things lying on the ground for anyone to pick up
    this.balls = new Map()
    this.next = 1
    this.spare = NAMES.map((name, i) => ({ name, sex: WOMEN.has(name) ? 1 : 0, skin: i % 4, shirt: (i * 5) % 6, bold: rnd(), kind: ['gatherer', 'hunter', 'social', 'wanderer'][i % 4], trade: Object.keys(TRADES)[(i * 7) % 12], temper: Object.keys(TEMPERS)[(i * 3) % 5], like: new Map(), met: new Map() }))
  }
  pick(l) { return pick(l) }
  get world() { return this.host.world }
  id(p) { return p + this.next++ }
  ground(d) { return E.height(d, this.world) }
  dry(d) { const near = E.nearOf(d, this.world); return E.heightIn(d, near) > E.waterIn(d, near, this.world.physics.sea) + 0.3 || E.deckIn(d, near) > -1e3 }
  deep(d) { return this.world.physics.sea - this.ground(d) }

  // ---------- filling the places near people ----------
  populate() {
    const people = this.host.people()
    if (!people.length) return
    const near = (d, m) => people.some((p) => E.metres(p.d, d) < m)
    for (const m of [this.animals, this.bots]) for (const x of [...m.values()]) if (!near(x.d, FAR)) { m.delete(x.id); if (x.who) { x.car && this.leaveCar(x); this.spare.push(x.who) } }
    for (const c of [...this.cars.values()]) if (!c.riders.length && !near(c.d, FAR * 1.6)) this.cars.delete(c.id)

    for (const p of people) {
      const here = E.cityAt(p.d, 30)
      const herd = [...this.animals.values()].filter((a) => E.metres(a.d, p.d) < NEAR * 1.3).length
      if (herd < (here?.kind === 'city' ? 5 : 16)) {
        const at = E.walk(p.d, rnd(6.283), rnd(herd ? 90 : 45, NEAR))
        if (this.deep(at) > 4 && rnd() < 0.5) { const k = pick(seaKinds(at)), big = k === 'whale'; if ((!big || this.deep(at) > 6) && [...this.animals.values()].filter((a) => a.k === k && E.metres(a.d, p.d) < 600).length < { whale: 1, shark: 2 }[k] || ['dolphin', 'turtle'].includes(k)) for (let i = 0, n = k === 'dolphin' ? 4 : 1; i < n; i++) this.addAnimal(k, E.walk(at, rnd(6.283), rnd(8))) }
        const kinds = nativeTo(at, E.climateAt(at))
        if (kinds.length && this.dry(at) && !E.cityAt(at, 15)) {
          const beasts = [...this.animals.values()].filter((a) => ANIMALS[a.k].bite && E.metres(a.d, p.d) < NEAR * 1.3).length, calm = kinds.filter((k) => !ANIMALS[k].bite)
          const k = pick(calm.length && (beasts > 2 || rnd() < 0.75) ? calm : kinds), n = ANIMALS[k].bite ? Math.ceil(rnd(k === 'wolf' ? 3 : 1)) : Math.ceil(rnd(1, 5))
          for (let i = 0; i < n; i++) { const d = E.walk(at, rnd(6.283), rnd(14)); if (this.dry(d)) this.addAnimal(k, d) }
        }
      }
      // Where there is a herd there is a hunter, though never right beside you.
      if (herd > 5 && !here && rnd() < 0.05 && ![...this.animals.values()].some((a) => ANIMALS[a.k].bite && !ANIMALS[a.k].sea && !a.dead && E.metres(a.d, p.d) < NEAR * 1.3)) { const at = E.walk(p.d, rnd(6.283), rnd(130, 300)), k = pick(nativeTo(at, E.climateAt(at)).filter((x) => ANIMALS[x].bite)); if (k && this.dry(at) && !E.cityAt(at, 40)) for (let i = 0; i < (k === 'wolf' ? 3 : 2); i++) this.addAnimal(k, E.walk(at, rnd(6.283), 6)) }
      const humans = this.host.humans().filter((h) => E.metres(h.d, p.d) < NEAR).length
      const bots = [...this.bots.values()].filter((b) => E.metres(b.d, p.d) < NEAR * 1.3).length
      const total = Math.min(Math.floor(SEATS * BOT_SHARE), SEATS - this.host.humans().length)
      const want = Math.min((here?.kind === 'village' ? 9 : Math.floor(LOCAL * BOT_SHARE)) - Math.max(0, humans - LOCAL * (1 - BOT_SHARE)), here ? 99 : 5)
      if (bots < want && this.bots.size < total && this.spare.length) {
        const at = here ? E.streetSpot(here) : E.walk(p.d, rnd(6.283), rnd(40, 200))
        if (this.dry(at)) this.addBot(at)
      } else if (bots > want + 1) { // someone real needs the place
        const b = [...this.bots.values()].find((x) => !people.some((q) => E.metres(q.d, x.d) < 40))
        if (b) { b.car && this.leaveCar(b); this.bots.delete(b.id); this.spare.push(b.who) }
      }
      if (here && ![...this.cars.values()].some((c) => c.home === here.id)) {
        const spots = E.plan(here).parking, n = here.kind === 'city' ? 14 : 2
        for (let i = 0; i < Math.min(n, spots.length); i++) {
          const s = spots[Math.floor((i * spots.length) / Math.min(n, spots.length))]
          this.addCar(here.kind === 'city' ? pick(PARKED.city) : i ? pick(['bike', 'scooter', 'bicycle']) : 'pickup', E.fromLocal(here, s.x, s.z), s.b, here.id)
        }
        const stable = here.kind === 'city' ? E.plan(here).parks[0] : { x: -12, z: 12 }
        if (stable) for (let i = 0; i < 3; i++) this.addCar('horse', E.fromLocal(here, stable.x - 6 + i * 3, stable.z + 9), 0, here.id)
        // Some of the town is already on the road.
        if (here.kind === 'city') for (const c of [...this.cars.values()].filter((x) => x.home === here.id && x.k !== 'horse').slice(0, 3)) {
          const b = this.spare.length && this.bots.size < total && this.addBot(c.d)
          if (b) { this.enterCar(b, c); b.tripEnd = Date.now() + rnd(90_000, 240_000) }
        }
        E.plan(here).balls.forEach((q) => { const d = E.fromLocal(here, q.x + 3, q.z - 3), id = this.id('f'); this.balls.set(id, { id, d, y: here.base + BALL, v: [0, 0, 0], vy: 0, home: here.id }); this.host.ballNews(this.balls.get(id)) })
      }
    }
    const now = Date.now()
    for (const [id, x] of this.drops) if (x.until < now) { this.drops.delete(id); this.host.dropNews(id) }
    for (const [id, b] of this.balls) if (!near(b.d, FAR * 1.6)) { this.balls.delete(id); this.host.ballNews({ id }) }
    for (const [id, t] of this.gone) if (t < now) { this.gone.delete(id); this.host.regrown(id) }
    if (this.hits.size > 300) this.hits.clear()
  }
  addAnimal(k, d) { const a = { id: this.id('a'), k, d, b: rnd(6.283), v: 0, hp: ANIMALS[k].hp, until: 0, mood: 'graze', s: 0, food: rnd(40, 90), young: 0, y: ANIMALS[k].sea ? this.world.physics.sea - 1 : null }; this.animals.set(a.id, a); return a }
  addBot(d) {
    const who = this.spare.splice(Math.floor(rnd(this.spare.length)), 1)[0]
    who.wear = botClothes(who, E.temperature(d, E.height(d, this.world), this.world.physics))
    const town = E.nearestCity(d).name; who.from ??= town; who.tongue ??= tongueOf(town); who.accent ??= accentOf(town)
    const b = { id: this.id('b'), who, d, b: rnd(6.283), v: 0, hp: 100, s: 0, food: rnd(45, 100), inv: { wood: 0, stone: 0, berries: 1, meat: 0, iron: 0 }, axe: false, goal: null, talked: 0, like: who.like, met: who.met }
    this.bots.set(b.id, b)
    return b
  }
  addCar(k, d, b, home) { const c = { id: this.id('v'), k, d, b, v: 0, y: null, hp: VEHICLES[k].hp, riders: [], home, color: Math.floor(rnd(7)), wreck: 0, fuel: k === 'horse' ? 100 : Math.round(rnd(35, 100)), flat: k !== 'horse' && rnd() < 0.08 }; this.cars.set(c.id, c); return c }

  // ---------- one step ----------
  // A wreck burns for a moment, then its tank goes up. Everything close by is thrown away from it.
  explode(c, now) {
    c.boom = 0
    this.host.eventNear(c.d, { t: 'boom', id: c.id, d: c.d.map((v) => +v.toFixed(8)) }, 1500)
    const force = (d, reach) => Math.max(0, 1 - E.metres(d, c.d) / reach)
    for (const p of [...this.host.humans(), ...this.bots.values()]) { const f = force(p.d, 10); if (!f || p.dead || (p.y ?? 0) > E.height(c.d, this.world) + 9) continue; this.hurt(p, 45 * f, 'Caught in an explosion'); if (p.who && !p.car && !p.dead) this.knock(p, E.bearingTo(c.d, p.d), 14 * f, now) }
    for (const a of [...this.animals.values()]) { const f = force(a.d, 10); if (f && !a.dead) this.hurt(a, 70 * f, ''); else if (E.metres(a.d, c.d) < 150) this.scare(a) }
    for (const o of this.cars.values()) { const f = o !== c && force(o.d, 11); if (f) { o.push = { b: E.bearingTo(c.d, o.d), v: (16 * f * 1200) / VEHICLES[o.k].mass, spin: rnd(-3, 3) * f }; if (f > 0.55 && o.k !== 'horse' && rnd() < 0.6) o.over = true; this.damageCar(o, 60 * f) } }
    for (const b of this.balls.values()) { const f = force(b.d, 14); if (f) { b.v = E.heading(b.d, E.bearingTo(c.d, b.d)).map((x) => x * 20 * f); b.vy = 9 * f; b.live = true; this.host.ballNews(b) } }
  }
  knock(b, way, speed, now) { b.fly = { b: way, v: Math.min(14, speed), until: now + 1500 }; b.goal = null; b.talked = 0 }

  step(dt) {
    const now = Date.now(), everyone = [...this.host.humans().filter((h) => !h.dead), ...[...this.bots.values()].filter((b) => !b.dead)]
    for (const a of this.animals.values()) this.stepAnimal(a, dt, now, everyone)
    for (const b of this.bots.values()) this.stepBot(b, dt, now, everyone)
    for (const c of this.cars.values()) {
      if (c.boom && now > c.boom) this.explode(c, now)
      if (Math.abs(c.v) > 5 && c.riders.length) for (const b of this.bots.values()) if (!b.car && !b.dead && !b.fly && E.metres(b.d, c.d) < 1.9) { this.knock(b, c.b + rnd(-0.5, 0.5), Math.abs(c.v) * 0.7, now); this.talk(b, pick(['Hey! Watch the road!', 'Ow! Look where you’re driving!']), true) }
      if (c.wreck && now > c.wreck) { this.cars.delete(c.id); continue }
      if (!c.riders.length && c.v) c.v = 0
      if (c.push) { // shoved by a crash: it slides until friction stops it
        const kept = E.keepOut(E.walk(c.d, c.push.b, c.push.v * dt), -999, 1, true)
        c.d = kept.d; c.b += c.push.spin * dt; c.push.v -= 7 * this.world.physics.gravity * dt; c.push.spin *= 1 - dt * 2
        for (const id of c.riders) { const p = this.host.find(id); if (p) p.d = c.d }
        if (c.push.v < 0.3 || kept.hit) c.push = null
      }
      if (c.k === 'horse' && c.hp < 80) c.hp = Math.min(80, c.hp + dt * 0.5)
    }
    for (const b of this.balls.values()) if (b.live) for (let t = 0; t < dt - 1e-6; t += 0.04) b.live = stepBall(b, 0.04, this.world)
  }
  move(x, dt, r = 0.4) {
    if (!x.v) return true
    const to = E.walk(x.d, x.b, x.v * dt), kept = E.keepOut(to, -999, r, true)
    if (!this.dry(kept.d)) return false
    x.d = kept.d
    return !kept.hit
  }

  // Life feeds on life: grass feeds the herds, herds feed the hunters, and the well fed have young.
  ecology(a, dt, now, kind) {
    a.food = Math.max(0, a.food - dt * (a.v > kind.walk * 1.5 ? 0.5 : 0.13))
    if (a.young && now > a.young) a.young = 0
    if (!a.food) { a.hp -= dt * 0.5; if (a.hp <= 0) { a.hp = 0; a.dead = now + 12000; a.v = 0; a.s = 6; return } } else if (a.hp < kind.hp && a.food > 30) a.hp = Math.min(kind.hp, a.hp + dt * 0.4)
    if (now < (a.thinkAt ?? 0)) return
    a.thinkAt = now + 1500 + rnd(1000)
    const close = [...this.animals.values()].filter((o) => o !== a && !o.dead && E.metres(o.d, a.d) < 110)
    if (kind.bite && a.mood !== 'hunt') {
      if (a.food < 60 && !a.prey) a.prey = close.filter((o) => !ANIMALS[o.k].bite && !!ANIMALS[o.k].sea === !!kind.sea && ANIMALS[o.k].size < kind.size * 1.35 && ANIMALS[o.k].size < 2).sort((p, q) => E.metres(p.d, a.d) - E.metres(q.d, a.d))[0] ?? null
    }
    if (a.food > 78 && !a.young && a.hp > kind.hp * 0.8 && now > (a.bredAt ?? 0)) { // a pair, and room for one more
      const own = close.filter((o) => o.k === a.k), mate = own.find((o) => !o.young && o.food > 70 && E.metres(o.d, a.d) < 14)
      if (mate && own.length < (kind.bite ? 2 : kind.size > 2 ? 4 : 8) && close.length < 24 && this.animals.size < 260 && rnd() < 0.12) { const c = this.addAnimal(a.k, E.walk(a.d, a.b + 3, 1.5)); c.young = now + 6 * 60_000; c.hp = Math.ceil(kind.hp * 0.4); a.bredAt = mate.bredAt = now + 5 * 60_000; a.food -= 35; mate.food -= 20 }
    }
  }
  chase(a, dt, now, kind) { // hunting for a meal
    const o = a.prey, m = o && E.metres(o.d, a.d)
    if (!o || !this.animals.has(o.id) || m > 150 || now > (a.giveUp ??= now + 25_000)) { a.prey = null; a.giveUp = null; a.thinkAt = now + 20_000; return false }
    if (o.dead) { a.v = m > 1.6 ? kind.walk * 1.4 : 0; a.b = turnTo(a.b, E.bearingTo(a.d, o.d), 4 * dt); if (m < 2) { a.food = Math.min(100, a.food + dt * 14); a.s = 3; if (a.food > 95) { a.prey = null; a.giveUp = null; a.dash = 0; a.full = now + 120_000 } } a.giveUp = now + 9000; return true }
    a.b = turnTo(a.b, E.bearingTo(a.d, o.d), 5 * dt); if (m < 17 && !a.dash) a.dash = now; const spent = a.dash && now - a.dash > 7000 // creep up, then one short sprint
    if (spent) { a.dash = 0; a.prey = null; a.giveUp = null; a.thinkAt = now + 25_000; return false }
    a.v = !a.dash ? kind.walk * 1.5 : m > 1.6 ? kind.run * 1.38 : 0
    if (m < 13 && o.mood !== 'flee') for (const x of this.animals.values()) if (!x.dead && !ANIMALS[x.k].bite && E.metres(x.d, o.d) < 26) { this.scare(x, now); x.from = a }
    if (m < 2 && now > (a.bitAt ?? 0)) { a.bitAt = now + 900; this.host.eventNear(a.d, { t: 'cry', id: a.id, k: a.k }); this.hurt(o, kind.bite * 1.6, '', a); if (o.dead) o.dead = now + 40_000; else o.from = a }
    return true
  }
  stepAnimal(a, dt, now, everyone) {
    const kind = ANIMALS[a.k]
    if (a.dead) { if (now > a.dead) this.animals.delete(a.id); return }
    this.ecology(a, dt, now, kind); if (a.dead) return
    if (kind.sea) everyone = everyone.filter((p) => p.s === 3) // the sea only meets those who swim
    let foe = null, far = 1e9
    for (const p of everyone) { const m = E.metres(p.d, a.d); if (m < far) { far = m; foe = p } }
    if (a.mood === 'flee') {
      const from = a.from && this.animals.has(a.from.id) && !a.from.dead ? a.from : foe
      if (now > a.until || !from) { a.mood = 'graze'; a.from = null }
      else { a.b = turnTo(a.b, E.bearingTo(from.d, a.d) + (a.sway ?? 0), 5 * dt); a.v = kind.run * (a.hp < kind.hp * 0.35 ? 0.65 : 1) }
    } else if (kind.bite && foe && far < (a.mood === 'hunt' ? 45 : 16) && a.hp > kind.hp * 0.5 && now > (a.full ?? 0) && !foe.car) {
      a.mood = 'hunt'
      a.b = turnTo(a.b, E.bearingTo(a.d, foe.d), 6 * dt)
      a.v = far > 1.7 ? kind.run * 0.82 : 0
      if (far < 2.1 && now > (a.bitAt ?? 0)) {
        a.bitAt = now + 1500
        this.host.eventNear(a.d, { t: 'cry', id: a.id, k: a.k })
        this.hurt(foe, kind.bite, `Attacked by a ${nameOf(a.k)}`, a)
        if (foe.ws) { this.host.knock(foe, E.bearingTo(a.d, foe.d), 3 + kind.size * 2); for (const b of this.bots.values()) if (!b.dead && !b.car && (b.like.get(foe.id) ?? 0) >= 2 && E.metres(b.d, foe.d) < 60) b.goal = { do: 'hunt', a, until: now + 25_000 } } // friends come to help
        if (foe.dead) { a.full = now + 60_000; a.mood = 'graze' }
      }
    } else if (a.prey && this.chase(a, dt, now, kind)) { /* busy */
    } else if (now > a.until) {
      const night = this.host.isNight(a.d), tired = night && !kind.sea && !kind.bite && rnd() < 0.8
      a.mood = tired ? 'sleep' : 'graze'; a.until = now + (tired ? rnd(15_000, 40_000) : rnd(2500, 9000)); a.v = tired || (!kind.sea && rnd() < 0.55) ? 0 : kind.walk; a.b += rnd(-1.6, 1.6)
      if (!kind.bite && !kind.sea) { const herd = [...this.animals.values()].find((o) => o.k === a.k && o !== a && !o.dead && E.metres(o.d, a.d) > 16 && E.metres(o.d, a.d) < 90); if (herd && rnd() < 0.6) a.b = E.bearingTo(a.d, herd.d) + rnd(-0.4, 0.4) } // herds keep together
      if (rnd() < 0.07 && !tired) this.host.eventNear(a.d, { t: 'cry', id: a.id, k: a.k })
    } else if (!kind.bite && far < 5 && foe.v > 5) this.scare(a, now)
    if (E.metres(E.nearestCity(a.d).d, a.d) < E.nearestCity(a.d).r + 6 && a.mood !== 'flee') a.b = turnTo(a.b, E.bearingTo(E.nearestCity(a.d).d, a.d), 3 * dt)
    if (kind.sea) { // swims where the water is deep enough
      const to = E.walk(a.d, a.b, a.v * dt), need = kind.size > 4 ? 5 : 2.2; if (this.deep(to) > need) a.d = to; else a.b += rnd(1.2, 2.4)
      const sea = this.world.physics.sea, want = a.mood === 'hunt' && foe ? (foe.y ?? sea) + 0.6 : sea - Math.min(this.deep(a.d) * 0.6, 1 + 4 * Math.abs(Math.sin(now / 9000 + (a.id.length * 7 + a.id.charCodeAt(1))))); a.y += E.clamp(Math.min(want, sea - 0.35 * kind.size * 0.5) - a.y, -1.5 * dt, 1.5 * dt); a.s = a.v > kind.walk * 1.5 ? 2 : 1; return
    }
    if (!this.move(a, dt, 0.6)) { a.b += rnd(1.2, 2.4); a.sway = rnd(-1, 1) }
    if (!a.v && !kind.bite && a.mood === 'graze' && !E.cityAt(a.d)) a.food = Math.min(100, a.food + dt * 1.6)
    a.s = a.v > kind.walk * 1.5 ? 2 : a.v ? 1 : a.mood === 'sleep' ? 4 : a.prey?.dead || (!kind.bite && a.mood === 'graze') ? 3 : 0
  }
  scare(a, now = Date.now()) { a.mood = 'flee'; a.until = now + rnd(6000, 11000); a.sway = rnd(-0.5, 0.5) }

  // Every hurt goes through here, whoever it happens to.
  hurt(x, n, why, by) {
    if (x.dead || !(n > 0)) return
    x.hp = Math.max(0, x.hp - n)
    if (x.food !== undefined && ANIMALS[x.k] && by?.k) x.from = by
    x.hurtAt = Date.now()
    if (x.ws) return this.host.hurtHuman(x, why)
    if (x.who) {
      if (!x.hp) { if (x.car) this.leaveCar(x); x.dead = Date.now() + 9000; x.v = 0; x.s = 6 } else if (by) { x.goal = { do: 'flee', from: by, until: Date.now() + 7000 } }
      return
    }
    this.host.eventNear(x.d, { t: 'cry', id: x.id, k: x.k, hurt: 1 }) // an animal
    if (!x.hp) { x.dead = Date.now() + 12000; x.v = 0; x.s = 6 } else this.scare(x)
  }
  // ---------- things on the ground, and bags ----------
  drop(k, n, d, near = 1.2) {
    if (n <= 0) return
    if (this.drops.size > 400) { const id = this.drops.keys().next().value; this.drops.delete(id); this.host.dropNews(id) }
    const at = E.keepOut(E.walk(d, rnd(6.283), rnd(0.3, near)), this.ground(d), 0.3).d, x = { id: this.id('d'), k, n: Math.round(n), d: at, at: Date.now(), until: Date.now() + 15 * 60_000 }
    this.drops.set(x.id, x)
    this.host.dropNews(x.id, x)
    return x
  }
  room(who) { return (who.big ? BIG_BAG : BAG) - load(who.inv) }
  // Puts what fits in the bag and leaves the rest on the ground. Returns how many fitted.
  give(who, k, n) {
    const fits = Math.min(n, Math.max(0, Math.floor(this.room(who) / ITEMS[k].w + 1e-6)))
    if (fits) who.inv[k] = count(who.inv, k) + fits
    this.drop(k, n - fits, who.d)
    return fits
  }
  pickUp(who, x) {
    const fits = Math.min(x.n, Math.floor(this.room(who) / ITEMS[x.k].w + 1e-6))
    if (fits <= 0) return 0
    who.inv[x.k] = count(who.inv, x.k) + fits
    x.n -= fits
    if (!x.n) this.drops.delete(x.id)
    this.host.dropNews(x.id, x.n ? x : undefined)
    return fits
  }
  fire(d) { return E.hearth(d) || this.host.fireNear(d) }

  // Hits an animal. A killed one leaves meat, and usually a hide, for whoever takes them. Returns true if it died.
  strike(who, a, n) {
    if (a.dead) return false
    this.hurt(a, n, '', who)
    if (!a.dead) return false
    this.drop('meat', ANIMALS[a.k].meat, a.d)
    if (a.k !== 'penguin') this.drop('hide', ANIMALS[a.k].size > 1.2 ? 2 : 1, a.d)
    return true
  }
  // Returns the thing if this was the hit that finished it.
  gather(who, id) {
    if (this.gone.has(id)) return null
    const n = E.findNode(id, this.world)
    if (!n || E.metres(n.d, who.d) > 4.5) return null
    const kind = E.NODES[n.kind], hit = (this.hits.get(id) ?? 0) + (who.axe ? 2 : 1)
    this.host.eventNear(n.d, { t: 'chop', id, k: n.kind, by: who.id })
    if (hit < kind.hits) { this.hits.set(id, hit); return null }
    this.hits.delete(id)
    const back = Date.now() + 12 * 60_000
    this.gone.set(id, back)
    this.host.gathered(id, back, E.bearingTo(who.d, n.d))
    return { ...kind, kind: n.kind, fits: this.give(who, kind.gives, kind.n) }
  }
  kick(who, id, power = 1) {
    const f = this.balls.get(id)
    if (!f || E.metres(f.d, who.d) > 3) return false
    const v = 5 + 9 * power, h = E.heading(f.d, E.bearingTo(who.d, f.d))
    f.v = h.map((x) => x * v); f.vy = 2 + 3.5 * power; f.live = true
    this.host.ballNews(f)
    return true
  }
  // A wild horse lets you on if you bring something to eat.
  tame(who, a) {
    if (a.k !== 'horse' || a.dead || count(who.inv, 'berries') < 3) return null
    who.inv.berries -= 3
    this.animals.delete(a.id)
    const c = this.addCar('horse', a.d, a.b, null)
    c.hp = 80
    return c
  }

  // ---------- bots ----------
  // A bot looks at its health, its bag, the time of day and who is around, then picks what matters most to it.
  nodesNear(d, reach) {
    const out = []
    for (const [key, b] of E.blocksNear(d, reach)) {
      if (!this.blocks.has(key)) { if (this.blocks.size > 160) this.blocks.delete(this.blocks.keys().next().value); this.blocks.set(key, E.nodesInBlock(...b, this.world)) }
      out.push(...this.blocks.get(key))
    }
    return out
  }
  choose(b, now, everyone) {
    const { who, inv } = b, home = E.cityAt(b.d, 40), options = []
    const add = (score, goal) => goal && options.push([score * rnd(0.75, 1.25), goal])
    const beast = [...this.animals.values()].filter((a) => !a.dead && E.metres(a.d, b.d) < 90)
    const others = everyone.filter((p) => p !== b && !p.car && E.metres(p.d, b.d) < 60)
    const hungry = b.food < 45 || b.hp < 70
    if (hungry && ['steak', 'grilled', 'bread', 'berries'].some((k) => count(inv, k))) add(6, { do: 'eat' })
    if (count(inv, 'meat') && this.fire(b.d)) add(5, { do: 'cook' })
    if (count(inv, 'meat') && !home && count(inv, 'wood') >= 3) add(3, { do: 'camp' })
    const lying = [...this.drops.values()].filter((x) => now - x.at > 20_000 && E.metres(x.d, b.d) < 40)[0] // people get a fair chance first
    if (lying && this.room(b) > 3) add(2.4, { do: 'pick', x: lying, until: now + 15_000 })
    const need = hungry ? ['bush'] : !b.axe ? ['tree', 'rock'] : who.kind === 'gatherer' ? ['tree', 'rock', 'iron', 'bush'] : ['tree', 'bush']
    if (rnd() < 0.7 && this.room(b) > 5) {
      const n = this.nodesNear(b.d, 130).filter((x) => need.includes(x.kind) && !this.gone.has(x.id)).sort((p, q) => E.metres(p.d, b.d) - E.metres(q.d, b.d))
      const n1 = n[Math.floor(rnd(Math.min(4, n.length)))]
      if (n1) add(who.kind === 'gatherer' ? 2.6 : 1.3, { do: 'gather', id: n1.id, to: n1.d, until: now + 60_000 })
    }
    const prey = beast.filter((a) => !ANIMALS[a.k].bite || (b.axe && b.hp > 80))
    if (prey.length && b.hp > 50) add((who.kind === 'hunter' ? 2.4 : 0.4) + (b.food < 45 ? 1.6 : 0), { do: 'hunt', a: pick(prey), until: now + 30_000 })
    const alone = others.filter((p) => [...this.bots.values()].filter((x) => x !== b && x.goal?.p === p).length < 1 && now - (b.met?.get(p.id) ?? 0) > 90_000)
    if (alone.length) add(who.kind === 'social' ? 2.2 : 0.9, { do: 'meet', p: pick(alone), until: now + 14_000 })
    if (!home && this.host.isNight(b.d) && count(inv, 'wood') >= 3) add(2.5, { do: 'camp' })
    const car = home && [...this.cars.values()].find((c) => !c.riders.length && !c.wreck && (home.kind === 'city' || c.k === 'horse') && E.metres(c.d, b.d) < 90)
    if (car && [...this.bots.values()].filter((x) => x.car && E.metres(x.d, b.d) < 500).length < 5) add(who.kind === 'wanderer' ? 2 : 0.8, { do: 'ride', c: car, until: now + 30_000 })
    add(who.kind === 'wanderer' ? 1.8 : 1, { do: 'stroll', to: home ? E.streetSpot(home) : E.walk(b.d, rnd(6.283), rnd(20, 90)), until: now + 40_000 })
    add(0.6, { do: 'rest', until: now + rnd(3000, 9000) })
    return options.sort((p, q) => q[0] - p[0])[0][1]
  }
  stepBot(b, dt, now, everyone) {
    if (b.dead) { // bots get up again too, back in the nearest settlement
      if (now > b.dead) { b.dead = 0; b.hp = 100; b.goal = null; b.s = 0; b.d = E.streetSpot(E.nearestCity(b.d)) }
      return
    }
    b.food = Math.max(0, b.food - dt * (0.04 + (b.v > 4 ? 0.1 : 0) + (b.act ? 0.12 : 0)))
    if (b.hp < 100 && b.food > 20 && now - (b.hurtAt ?? 0) > 10_000) b.hp = Math.min(100, b.hp + dt)
    if (b.car) return this.driveBot(b, dt, now)
    if (b.fly) { // knocked off its feet
      b.s = 14; b.v = b.fly.v; b.fly.v = Math.max(0, b.fly.v - 11 * this.world.physics.gravity * dt)
      const kept = E.keepOut(E.walk(b.d, b.fly.b, b.v * dt), -999, 0.4, true); if (this.dry(kept.d)) b.d = kept.d
      if (now > b.fly.until) { b.fly = null; b.v = 0; b.s = 0 }
      return
    }
    const threat = [...this.animals.values()].find((a) => a.mood === 'hunt' && !a.dead && E.metres(a.d, b.d) < 22)
    if (threat && b.goal?.do !== 'flee' && !(b.who.kind === 'hunter' && b.axe && b.hp > 60)) b.goal = { do: 'flee', from: threat, until: now + 6000 }
    if (!b.goal || now > (b.goal.until ?? Infinity)) b.goal = this.choose(b, now, everyone)
    const g = b.goal, done = () => { b.goal = null; b.v = 0 }
    const go = (d, close, pace = 2.2) => {
      const m = E.metres(b.d, d)
      if (m < close) { b.v = 0; return true }
      if (now > (b.dodge ?? 0)) b.b = turnTo(b.b, E.bearingTo(b.d, d), 6 * dt)
      b.v = Math.min(pace, m / dt)
      return false
    }
    b.act = 0
    if (g.do === 'flee') { b.b = turnTo(b.b, E.bearingTo(g.from.d, b.d), 8 * dt); b.v = 6.2 }
    else if (g.do === 'eat') { this.eat(b); done() }
    else if (g.do === 'cook') { b.act = 1; g.ready ??= now + 3000; if (now > g.ready) { b.inv.meat--; b.inv.steak = count(b.inv, 'steak') + 1; this.talk(b, pick(['Smells wonderful.', 'Steak is ready.'])); done() } }
    else if (g.do === 'pick') { if (!this.drops.has(g.x.id)) done(); else if (go(g.x.d, 1.2)) { this.pickUp(b, g.x); done() } }
    else if (g.do === 'gather') {
      if (this.gone.has(g.id)) done()
      else if (go(g.to, 1.6) && now > (b.hitAt ?? 0)) {
        b.hitAt = now + 900; b.act = 1
        if (this.gather(b, g.id)) done()
        if (!b.axe && count(b.inv, 'wood') >= 5 && count(b.inv, 'stone') >= 3) { b.inv.wood -= 5; b.inv.stone -= 3; b.axe = true; this.talk(b, pick(['Finally, an axe!', 'Made myself an axe.'])) }
      }
    } else if (g.do === 'hunt') {
      if (g.a.dead || E.metres(g.a.d, b.d) > 140) done()
      else if (go(g.a.d, 2, 6.6) && now > (b.hitAt ?? 0)) { b.hitAt = now + 800; b.act = 1; if (this.strike(b, g.a, b.axe ? 22 : 11)) { for (const x of [...this.drops.values()]) if (E.metres(x.d, b.d) < 4 && now - x.at < 500) this.pickUp(b, x); this.talk(b, pick(['Dinner is sorted.', `Got the ${nameOf(g.a.k)}.`])); done() } }
    } else if (g.do === 'meet' || g.do === 'follow') {
      if (g.p.dead || (g.p.ws && !this.host.humans().includes(g.p)) || E.metres(g.p.d, b.d) > 250) done()
      else if (go(g.p.d, g.do === 'follow' ? 4 : 2.6, g.do === 'follow' ? 7 : 2.4)) {
        b.b = E.bearingTo(b.d, g.p.d)
        if (g.do === 'meet' && !g.said) { g.said = true; (b.met ??= new Map()).set(g.p.id, now); b.wave = now + 2500; if (g.p.ws) this.talk(b, this.smallTalk(b, g.p)); else if (rnd() < 0.5) this.chatter(b, g.p); g.until = now + 5000 }
      }
    } else if (g.do === 'race') {
      const mine = go(g.to, 2, 6.5), theirs = E.metres(g.p.d, g.to) < 3
      if (mine || theirs) { b.talked = 0; if (theirs) { g.p.coins += 3; b.like.set(g.p.id, (b.like.get(g.p.id) ?? 0) + 1); this.host.bag(g.p); this.talk(b, 'You win! Here are 3 coins.', true) } else this.talk(b, 'Ha, I win! Again some time?', true); done() }
    } else if (g.do === 'camp') { b.inv.wood -= 3; this.host.addThing('fire', E.walk(b.d, b.b, 1.6), 'bot'); b.goal = count(b.inv, 'meat') ? { do: 'cook' } : { do: 'rest', until: now + 40_000 } }
    else if (g.do === 'ride') { if (g.c.riders.length || g.c.wreck) done(); else if (go(g.c.d, 2.4)) { this.enterCar(b, g.c); b.trip = null; b.tripEnd = now + rnd(40_000, 90_000) } }
    else if (g.do === 'stroll') { if (go(g.to, 1.5, 1.5)) done() }
    else if (g.do === 'dance') b.v = 0
    else b.v = 0
    for (const f of this.balls.values()) if (!f.live && E.metres(f.d, b.d) < 1.1 && b.v) this.kick(b, f.id, rnd(0.2, 0.9))
    for (const o of this.bots.values()) if (o !== b && !o.car && !b.car) { const m = E.metres(o.d, b.d); if (m < 0.9) { b.d = E.keepOut(E.walk(b.d, m > 0.01 ? E.bearingTo(o.d, b.d) : rnd(6.283), 0.6 * dt), -999, 0.4, true).d } } // personal space
    if (!b.v) { const eye = everyone.find((p) => p !== b && E.metres(p.d, b.d) < 5); if (eye && !b.act) b.b = turnTo(b.b, E.bearingTo(b.d, eye.d), 3 * dt); b.s = b.wave > now ? 8 : g.do === 'dance' ? 11 : b.act ? 9 : g.do === 'rest' && !E.cityAt(b.d) ? 10 : 0; return }
    if (!this.move(b, dt)) { b.b += rnd() < 0.5 ? 1.1 : -1.1; b.dodge = now + 900; if (rnd() < 0.05) done() }
    b.s = b.v > 4 ? 2 : 1
  }
  eat(x, k) { // returns what was eaten
    k = k && count(x.inv, k) ? k : ['steak', 'grilled', 'bread', 'berries', ...(x.food < 15 ? ['fish', 'meat'] : [])].find((i) => count(x.inv, i))
    const i = ITEMS[k]
    if (!i?.food) return null
    x.inv[k]--; x.food = Math.min(100, x.food + i.food); x.hp = E.clamp(x.hp + i.hp, 1, 100)
    return k
  }
  talk(b, text, reply) { const now = Date.now(); if (now - b.talked < 5000) return; b.talked = now; this.host.eventNear(b.d, { t: 'chat', id: b.id, name: b.who.name, m: text, bot: 1, sex: b.who.sex, l: b.who.accent, reply: reply ? 1 : 0 }, 45) }
  // What comes to mind: the weather, the hour, your clothes, the animals about, and their own life.
  smallTalk(b, p) {
    const c = E.cityAt(b.d, 60), night = this.host.isNight(b.d), wx = weather(b.d, Date.now() / 1000, this.world), t = E.temperature(b.d, this.ground(b.d), this.world.physics), beast = [...this.animals.values()].find((a) => !a.dead && ANIMALS[a.k].bite && !ANIMALS[a.k].sea && E.metres(a.d, b.d) < 200), w = p.wear ?? {}, w0 = b.who, say = []
    const name = p.name ?? p.who?.name, friend = (b.like.get(p.id) ?? 0) >= 4
    say.push(`${greet(w0.tongue)}, ${name}!`, `${greet(w0.tongue)}! ${TEMPERS[w0.temper][0]}`, TRADES[w0.trade][2], TEMPERS[w0.temper][Math.floor(rnd(3))])
    if (friend) say.push(`${name}, good to see you again!`, `${greet(w0.tongue)}, my friend. How have you been?`)
    if (c && FACTS[c.name]) say.push(FACTS[c.name])
    if (wx.rain > 0.4) say.push(wx.snow ? 'Look at that snow come down.' : 'What a downpour. Come under a roof.', wx.snow ? 'Good boots make all the difference today.' : 'I’m soaked to the skin.')
    else if (wx.speed > 9) say.push('Hold on to your hat in this wind.')
    if (t < 0) say.push('It’s bitterly cold. Is that all you’re wearing?'); if (t > 29) say.push('Too hot to work. Drink something.')
    if (night) say.push('It’s late. You should find a bed.', 'The stars are bright tonight.')
    if (w.head?.[0] === 'helmet' && !p.car) say.push('Expecting something to fall on you?'); if (w.top?.[0] === 'coat' && t < 5) say.push('That’s a proper coat. Sensible.'); if (w.eyes?.[0] === 'sunglasses') say.push('Nice sunglasses.')
    if (beast) say.push(`Careful, I saw a ${nameOf(beast.k)} around here.`); if (p.hp < 60) say.push('You look hurt. There’s a clinic in every city.'); if ((p.food ?? 100) < 35) say.push('When did you last eat? Get yourself a steak.')
    if (p.coins < 15) say.push('Short of coins? Any shop has work going.')
    return pick(say)
  }
  // Two bots who meet have a few words with each other.
  chatter(a, b) {
    const x = a.who, y = b.who, c = E.nearestCity(a.d).name, [q, r] = pick([[`How’s work, ${y.name}?`, TRADES[y.trade][1]], [`${greet(x.tongue)}, ${y.name}.`, `${greet(y.tongue)}, ${x.name}. ${TEMPERS[y.temper][0]}`], ['Did you hear that noise last night?', pick(['Just the wind, I think.', 'Wolves, maybe.', 'I slept through it.'])], [`What do you like about ${c}?`, FACTS[c] ?? 'The quiet.'], ['Coming for a coffee later?', pick(['Only if you’re paying.', 'I’d love to.', 'Not today, I’m working.'])], ['Fuel is up again.', 'Then walk! It’s good for you.']])
    this.talk(a, q); setTimeout(() => this.bots.has(b.id) && !b.dead && this.talk(b, r), 2600)
  }
  // ---------- dealing with bots face to face ----------
  // Everything a bot could do with this person right now, for the menu on their screen.
  card(b, p) {
    b.want ??= pick([['wood', 4, 7], ['stone', 3, 8], ['berries', 6, 7], ['iron', 2, 12], ['hide', 2, 12], ['steak', 1, 9], ['meat', 3, 8], ['fish', 1, 7]].filter(([k]) => count(b.inv, k) < 2)) ?? ['berries', 6, 7]
    if (!b.deal) { const has = Object.keys(b.inv).filter((k) => ITEMS[k] && count(b.inv, k) >= 2), k = pick(has.length ? has : ['wood']), n = E.clamp(count(b.inv, k), 2, 3); b.deal = { k, n, coins: Math.max(2, Math.round(ITEMS[k].sell * n * 1.4)) } }
    const like = b.like.get(p.id) ?? 0
    return { t: 'bot', id: b.id, name: b.who.name, sex: b.who.sex, like, want: b.want, deal: count(b.inv, b.deal.k) >= b.deal.n ? b.deal : null, follows: b.goal?.do === 'follow' && b.goal.p === p,
      about: b.food < 40 ? 'Looks hungry.' : b.hp < 50 ? 'Looks hurt.' : `Is ${TRADES[b.who.trade][0]} from ${b.who.from}, and ${b.who.temper}.` }
  }
  deal(b, p, m) {
    const now = Date.now(), like = b.like.get(p.id) ?? 0, grow = (n) => b.like.set(p.id, Math.min(10, like + n)), say = (t) => { b.talked = 0; this.talk(b, t, true) }
    b.b = E.bearingTo(b.d, p.d); b.v = 0
    if (m.do === 'hello') { b.wave = now + 2500; b.goal = { do: 'rest', until: now + 12_000 }; if (!b.greeted?.has(p.id)) { (b.greeted ??= new Set()).add(p.id); grow(1) } say(this.smallTalk(b, p)) }
    else if (m.do === 'about') { grow(like < 2 ? 1 : 0); say(`${TRADES[b.who.trade][1]} ${like >= 3 ? pick(['Between us, I’d rather be at sea.', 'One day I’ll drive all the way around the Earth.', 'I’m saving up for a sports car.', 'My sister lives on the other side of the planet. That’s two days’ drive.']) : ''}`.trim()) }
    else if (m.do === 'place') { const c = E.nearestCity(b.d), s = E.nextStation(b.d), far = Math.round(E.metres(s.d, b.d) / 10) * 10; say(pick([FACTS[c.name] ?? `${c.name} is small, but it’s home.`, `If you need fuel, the station is about ${far} metres ${compass(E.bearingTo(b.d, s.d))} of here.`, `Roads from here go to ${E.neighbours(c).map((n) => n.name).join(' and ') || 'nowhere, I’m afraid'}.`])) }
    else if (m.do === 'advice') say(TRADES[b.who.trade][2])
    else if (m.do === 'dance') { b.goal = { do: 'dance', until: now + 9000 }; grow(like < 5 ? 1 : 0); say(pick(['Now you’re talking!', 'Only because nobody’s watching.', 'Follow my feet!'])) }
    else if (m.do === 'follow') { b.goal = { do: 'follow', p, until: now + 300_000 }; say(pick(['Lead the way!', 'I’m right behind you.'])) }
    else if (m.do === 'stay') { b.goal = { do: 'rest', until: now + 60_000 }; say('I’ll wait here.') }
    else if (m.do === 'favour') {
      const [k, n, coins] = b.want ?? []
      if (!k) return
      if (count(p.inv, k) < n) return say(`I’m looking for ${n} ${GIVES[k]}. I’d pay ${coins} coins.`)
      p.inv[k] -= n; b.inv[k] = count(b.inv, k) + n; p.coins += coins; b.want = null; grow(2)
      this.host.did(p, 'help'); say(pick([`Exactly what I needed. ${thank(b.who.tongue)}!`, `You’re a star, ${p.name}!`]))
    } else if (m.do === 'buy') {
      const d = b.deal
      if (!d || count(b.inv, d.k) < d.n) return say('I just gave that away, sorry.')
      if (p.coins < d.coins) return say(`That’s ${d.coins} coins, and you have ${p.coins}.`)
      p.coins -= d.coins; b.inv[d.k] -= d.n; this.give(p, d.k, d.n); b.deal = null; grow(1); say('A pleasure doing business.')
    } else if (m.do === 'feed') {
      const k = ['steak', 'grilled', 'bread', 'berries'].find((i) => count(p.inv, i))
      if (!k) return say('You have nothing for me, but thank you.')
      p.inv[k]--; b.food = Math.min(100, b.food + ITEMS[k].food); b.hp = Math.min(100, b.hp + 15); grow(2); say(`${k === 'steak' ? 'A steak! ' : ''}${thank(b.who.tongue)}, that’s very kind.`)
    } else if (m.do === 'joke') { grow(like < 3 ? 1 : 0); say(pick(['Why did the cow cross the road? To get to the udder side.', 'I tried to catch some fog yesterday. Mist.', 'What do you call a bear with no teeth? A gummy bear.', 'Parallel lines have so much in common. Shame they’ll never meet.', 'I told a tree a joke. It was stumped.'])) }
    else if (m.do === 'race') { const to = E.walk(p.d, p.b, 80); b.goal = { do: 'race', to, p, until: now + 30_000 }; say('To that spot, 80 metres ahead. Go!'); return { race: to } }
    this.host.bag(p)
  }

  // Bots near a person listen to what they say.
  listen(p, text) {
    const near = [...this.bots.values()].filter((b) => !b.dead && !b.car && E.metres(b.d, p.d) < 30).sort((a, b) => E.metres(a.d, p.d) - E.metres(b.d, p.d))
    const named = near.find((b) => text.toLowerCase().includes(b.who.name.toLowerCase())), b = named ?? near[0]
    if (!b) return
    const has = (r) => r.test(text), now = Date.now(), give = /wood|stone|iron|berr|meat|food/i.exec(text)?.[0].toLowerCase()
    b.b = E.bearingTo(b.d, p.d); b.talked = now // no small talk while thinking of an answer
    let say
    if (has(/\b(stop|stay|wait)\b/i)) { b.goal = { do: 'rest', until: now + 15_000 }; say = 'All right, I’ll stay here.' }
    else if (has(/\b(follow|come|with me|join)\b/i)) { b.goal = { do: 'follow', p, until: now + 120_000 }; say = pick(['Lead the way!', 'Right behind you.']) }
    else if (give && has(/\b(give|need|have|share|got|some)\b/i)) {
      const k = /berr/.test(give) ? 'berries' : give === 'food' ? (count(b.inv, 'meat') ? 'meat' : 'berries') : give, n = Math.min(3, count(b.inv, k))
      if (n) { b.inv[k] -= n; p.inv[k] = count(p.inv, k) + n; this.host.bag(p); say = `Here, take ${n} ${k}.` } else say = `Sorry, I have no ${k} left.`
    } else if (has(/\bwhere\b/i)) { const c = E.nearestCity(b.d), m = E.metres(c.d, b.d); say = m < c.r ? `You’re in ${c.name}.` : `${c.name} is the closest place, about ${m < 950 ? Math.round(m / 50) * 50 + ' metres' : (m / 1000).toFixed(1) + ' km'} away.` }
    else if (has(/\b(hungry|eat|food)\b/i)) say = 'Cook raw meat or fish at a fire. It fills you up far better.'
    else if (has(/\b(who are you|your name|about you|your job|do you do)\b/i)) say = `I’m ${b.who.name}, ${TRADES[b.who.trade][0]} from ${b.who.from}. ${TRADES[b.who.trade][1]}`
    else if (has(/\b(fuel|gas|petrol)\b/i)) { const f = E.nextStation(b.d); say = `The closest fuel station is about ${Math.round(E.metres(f.d, b.d) / 10) * 10} metres ${compass(E.bearingTo(b.d, f.d))}.` }
    else if (has(/\b(work|job|earn)\b/i)) say = 'Ask in any shop. Deliveries, taxi rides, and they pay for photographs of animals.'
    else if (has(/\b(weather|rain|cold|hot)\b/i)) { const t = Math.round(E.temperature(b.d, this.ground(b.d), this.world.physics)); say = `${t} degrees, I’d say. ${t < 3 ? 'Wrap up warm.' : t > 28 ? 'Find some shade.' : 'Not bad at all.'}` }
    else if (has(/\b(dance)\b/i)) { b.goal = { do: 'dance', until: now + 9000 }; say = 'Now you’re talking!' }
    else if (has(/\b(horse|ride)\b/i)) say = 'Horses wait in the park, or feed a wild one 3 berries.'
    else if (has(/\b(shop|buy|sell|coins?|money)\b/i)) say = pick(['Look for a shop sign. They buy nearly everything.', 'Shops have work, too. Taxi rides pay best.'])
    else if (has(/\b(help|hurt)\b/i)) say = 'Eat berries or meat to heal, and rest a while.'
    else if (has(/\b(hi|hello|hey|namaste|hola)\b/i)) { say = `${greet(b.who.tongue)}, ${p.name}!`; b.wave = now + 2500 }
    else if (has(/\bthank/i)) say = pick(['Any time.', 'Don’t mention it.', 'My pleasure.'])
    else if (named) say = this.smallTalk(b, p)
    if (say) setTimeout(() => { if (this.bots.has(b.id)) { b.talked = 0; this.talk(b, say, true) } }, 700)
  }

  // ---------- vehicles ----------
  enterCar(x, c) { if (c.k === 'horse' && c.hp < 15) return false; if (c.wreck || c.riders.length >= VEHICLES[c.k].seats || x.car) return false; c.riders.push(x.id); x.car = c; x.s = 7; x.v = 0; return true }
  leaveCar(x) {
    const c = x.car
    if (!c) return
    c.riders = c.riders.filter((id) => id !== x.id)
    x.car = null; x.s = 0
    x.d = E.keepOut(E.walk(c.d, c.b - Math.PI / 2, 1.8), -999, 0.4, true).d
    if (!c.riders.length) { c.v = 0; c.y = null }
  }
  // Two vehicles meet: the lighter one gets most of the speed.
  shove(by, c, v) {
    const m = VEHICLES[by.k].mass, n = VEHICLES[c.k].mass, speed = (v * m * 1.3) / (m + n)
    if (speed > 1) c.push = { b: E.bearingTo(by.d, c.d), v: Math.min(22, speed), spin: rnd(-0.5, 0.5) * speed * 0.25 }
    if (speed > 11 && c.k === 'pickup' && rnd() < 0.5) c.over = true
  }
  damageCar(c, n) {
    if (c.wreck) return
    c.hp = Math.max(0, c.hp - n)
    if (n > 9 && c.k !== 'horse' && !c.flat && rnd() < 0.4) c.flat = true // a hard knock can burst a tyre
    if (c.hp) return
    c.wreck = Date.now() + 45_000; c.v = 0
    if (c.k !== 'horse' && c.fuel > 4) c.boom = Date.now() + 2600
    for (const id of [...c.riders]) { const x = this.host.find(id); if (x) { this.leaveCar(x); x.ws && this.host.rideNews(x) } }
    this.host.eventNear(c.d, { t: 'wreck', id: c.id })
  }
  // A long drive for a passenger: through the streets to the edge of town, then along the roads.
  tripTo(b, to) {
    const c = b.car, from = E.nearestCity(c.d), legs = E.route(from, to)
    if (!legs?.length || E.metres(from.d, c.d) > from.r + 60) return false
    const path = [], S = E.STREET
    legs.forEach((leg, n) => {
      const pts = leg.back ? [...leg.road.points].reverse() : leg.road.points, [ex, ez] = E.toLocal(leg.c, pts[0].d)
      const start = n ? E.toLocal(leg.c, path.at(-1).d) : E.toLocal(leg.c, c.d), snap = (v) => Math.round(v / S) * S
      if (leg.c.kind === 'city') {
        let gx = snap(ex * 0.9), gz = snap(ez * 0.9)
        while (Math.hypot(gx, gz) > leg.c.r - 6) { if (Math.abs(gx) > Math.abs(gz)) gx -= Math.sign(gx) * S; else gz -= Math.sign(gz) * S }
        const ax = snap(start[0]), az = snap(start[1])
        const corner = Math.hypot(gx, az) < leg.c.r ? [gx, az] : [ax, gz]
        for (const [x, z] of [[ax, az], corner, [gx, gz]]) path.push({ d: E.fromLocal(leg.c, x, z), town: true })
      }
      for (const p of pts) path.push({ d: p.d })
    })
    const [x, z] = E.toLocal(to, path.at(-1).d) // and on into town, to the first crossing
    if (to.kind === 'city') {
      let gx = Math.round((x * 0.85) / S) * S, gz = Math.round((z * 0.85) / S) * S
      while (Math.hypot(gx, gz) > to.r - 20) { if (Math.abs(gx) > Math.abs(gz)) gx -= Math.sign(gx) * S; else gz -= Math.sign(gz) * S }
      path.push({ d: E.fromLocal(to, gx, gz), town: true })
    } else { const k = (to.r * 0.85) / Math.hypot(x, z); path.push({ d: E.fromLocal(to, x * k, z * k), town: true }) }
    b.path = path; b.leg = 0; b.goingTo = to; b.stuck = 0
    return true
  }
  driveBot(b, dt, now) {
    if (b.goal?.do === 'guest' || b.car.riders[0] !== b.id) { b.d = b.car.d; b.v = 0; if (b.car.riders[0] === b.id && now > (b.alone ??= now + 15_000)) { b.alone = null; this.leaveCar(b); b.goal = null } return }
    b.alone = null
    if (b.car.push || b.car.over) { b.car.v = 0; if (b.car.over && !b.car.push) { const c = b.car; b.path = null; b.trip = null; this.leaveCar(b); b.goal = null; c.v = 0 } return }
    const c = b.car, guests = c.riders.length > 1
    const steer = (d, speed, most) => {
      const want = E.bearingTo(c.d, d), off = Math.abs(Math.atan2(Math.sin(want - c.b), Math.cos(want - c.b))), ahead = E.walk(c.d, c.b, 5 + c.v * 0.6)
      const blocked = [...this.host.humans(), ...this.bots.values()].some((p) => !p.car && !p.dead && E.metres(p.d, ahead) < 3.4) || [...this.cars.values()].some((o) => o !== c && E.metres(o.d, ahead) < 4)
      const aim = blocked ? 0 : off > 0.5 ? Math.min(speed, 3.5) : speed
      b.stuck = blocked || c.v < 0.5 ? (b.stuck ?? 0) + dt : 0
      c.v += E.clamp(aim - c.v, -14 * dt, 5 * dt)
      c.b = turnTo(c.b, want, (0.6 + c.v * 0.2) * dt)
      const to = E.walk(c.d, c.b, c.v * dt), kept = E.keepOut(to, -999, most, true)
      if (kept.hit) b.stuck += dt * 0.5
      c.d = kept.d; b.d = c.d; b.b = c.b
      for (const id of c.riders.slice(1)) { const p = this.host.find(id); if (p) p.d = c.d }
    }
    const stop = () => { b.path = null; b.trip = null; this.leaveCar(b); b.goal = null }
    if (b.path) {
      const p = b.path[b.leg]
      if (!p) { // arrived
        this.talk(b, `Here we are: ${b.goingTo.name}.`, true)
        c.home = b.goingTo.id; b.path = null; b.trip = null; c.v = 0; b.wait = now + 8000
        for (const id of c.riders.slice(1)) { const h = this.host.find(id); if (h?.ws) this.host.did(h, 'visit', b.goingTo.id) }
        return
      }
      const q = b.path[b.leg + 1] ?? p, way = E.bearingTo(p.d, q.d)
      const lane = E.walk(p.d, (q === p ? c.b : way) + Math.PI / 2, 2.1)
      if (E.metres(c.d, lane) < (p.town ? 5 : 13)) { b.leg++; return }
      steer(lane, p.town ? Math.min(9, VEHICLES[c.k].top * 0.7) : Math.min(23, VEHICLES[c.k].top * 0.7), 1)
      if (b.stuck > 7) { b.stuck = 0; c.d = lane; b.d = lane; b.leg++ } // never leave a passenger stranded behind a corner
      return
    }
    if (guests) { c.v = 0; if (now > (b.asked ?? 0)) { b.asked = now + 25_000; this.talk(b, 'Where would you like to go?', true) } return }
    if (now < (b.wait ?? 0)) { c.v = 0; return }
    const city = E.CITIES[c.home] ?? E.nearestCity(c.d)
    if (now > b.tripEnd) return stop()
    if (c.k === 'horse' || city.kind !== 'city' || E.metres(city.d, c.d) > city.r) { // out riding
      if (!b.trot || E.metres(c.d, b.trot) < 5 || b.stuck > 4) { b.stuck = 0; b.trot = city.kind === 'city' && E.metres(city.d, c.d) < city.r ? E.streetSpot(city) : E.walk(city.d, rnd(6.283), rnd(city.r * 0.4, city.r + 140)) }
      const was = c.d
      steer(b.trot, 6, 0.6)
      if (!this.dry(c.d)) { c.d = was; b.d = was; b.trot = city.d }
      return
    }
    const [x, z] = E.toLocal(city, c.d), S = E.STREET // in town: keep to the right along the streets
    if (!b.trip) b.trip = { i: Math.round(x / S), j: Math.round(z / S), from: null }
    const lane = (t) => { const di = t.i - (t.from?.i ?? t.i), dj = t.j - (t.from?.j ?? t.j); return [t.i * S + dj * 2.2, t.j * S - di * 2.2] }
    const [tx, tz] = lane(b.trip)
    if (Math.hypot(tx - x, tz - z) < 5) {
      const t = b.trip, ways = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([i, j]) => ({ i: t.i + i, j: t.j + j, from: { i: t.i, j: t.j } })).filter((w) => Math.hypot(w.i, w.j) * S < city.r - 14 && !(t.from && w.i === t.from.i && w.j === t.from.j))
      b.trip = pick(ways) ?? { i: t.from?.i ?? 0, j: t.from?.j ?? 0, from: { i: t.i, j: t.j } }
    }
    steer(E.fromLocal(city, ...lane(b.trip)), Math.min(9, VEHICLES[c.k].top * 0.6), 1)
    if (b.stuck > 14) stop()
  }
}
