// Everything alive or moving that isn't a person: animals, bots and vehicles.
// Only the places near people are simulated. The rest of the planet waits until someone goes there.
import * as E from '../shared/earth.js'
import { ANIMALS, VEHICLES, nativeTo, nameOf } from '../shared/species.js'

const NEAR = 450        // things appear and live within this distance of a person
const FAR = 900         // and are put away beyond this one
const SEATS = 100       // people and bots together
const BOT_SHARE = 0.8   // bots fill up to 80% of the places, and make room for people
const LOCAL = 20        // places in any one neighbourhood
const NAMES = 'Aarav Maya Kofi Yuki Lena Mateo Amina Noah Sofia Tashi Ivan Zara Liam Priya Omar Ingrid Chen Rosa Kwame Freya Hassan Mei Luca Nia Arjun Elsa Diego Fatima Jonas Leila Tenzin Clara Ravi Astrid Samuel Hana Pablo Yara Finn Sita Emil Layla Hugo Anika Tomas Imani Felix Rina Oscar Dalia Bikash Greta Malik Vera Kiran Alma Idris Nora Suman Petra Juma Iris Rohan Stella Musa Olga Nabin Edith Karim Wren Dawa Lucia Tariq Signe Pema Bruno Asha Viggo Gita Marco'.split(' ')
const rnd = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a))
const pick = (a) => a[Math.floor(Math.random() * a.length)]
const turnTo = (a, b, most) => { const d = Math.atan2(Math.sin(b - a), Math.cos(b - a)); return a + E.clamp(d, -most, most) }
export const count = (inv, k) => inv[k] ?? 0
export const FOOD = { berries: 8, meat: 25 }

export class Sim {
  constructor(host) {
    this.host = host // { world, people(), say(), eventNear(), isNight(d), addThing() }
    this.animals = new Map(); this.bots = new Map(); this.cars = new Map()
    this.gone = new Map()   // gathered things: id -> when they grow back
    this.hits = new Map()   // things being gathered: id -> hits so far
    this.blocks = new Map() // a small store of what grows where
    this.next = 1
    this.spare = NAMES.map((name, i) => ({ name, skin: i % 4, shirt: (i * 5) % 6, bold: rnd(), kind: ['gatherer', 'hunter', 'social', 'wanderer'][i % 4] }))
  }
  get world() { return this.host.world }
  id(p) { return p + this.next++ }
  ground(d) { return E.height(d, this.world) }
  dry(d) { return this.ground(d) > this.world.physics.sea + 0.3 }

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
        const at = E.walk(p.d, rnd(6.283), rnd(herd ? 90 : 45, NEAR)), kinds = nativeTo(at, E.climateAt(at))
        if (kinds.length && this.dry(at) && !E.cityAt(at, 15)) {
          const beasts = [...this.animals.values()].filter((a) => ANIMALS[a.k].bite && E.metres(a.d, p.d) < NEAR * 1.3).length, calm = kinds.filter((k) => !ANIMALS[k].bite)
          const k = pick(calm.length && (beasts > 2 || rnd() < 0.75) ? calm : kinds), n = ANIMALS[k].bite ? Math.ceil(rnd(k === 'wolf' ? 3 : 1)) : Math.ceil(rnd(1, 5))
          for (let i = 0; i < n; i++) { const d = E.walk(at, rnd(6.283), rnd(14)); if (this.dry(d)) this.addAnimal(k, d) }
        }
      }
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
        const spots = E.plan(here).parking, n = here.kind === 'city' ? 12 : 2
        for (let i = 0; i < Math.min(n, spots.length); i++) {
          const s = spots[Math.floor((i * spots.length) / Math.min(n, spots.length))]
          this.addCar(here.kind === 'city' ? pick(['car', 'car', 'pickup', 'bike']) : i ? 'bike' : 'pickup', E.fromLocal(here, s.x, s.z), s.b, here.id)
        }
      }
    }
    const now = Date.now()
    for (const [id, t] of this.gone) if (t < now) { this.gone.delete(id); this.host.regrown(id) }
    if (this.hits.size > 300) this.hits.clear()
  }
  addAnimal(k, d) { const a = { id: this.id('a'), k, d, b: rnd(6.283), v: 0, hp: ANIMALS[k].hp, until: 0, mood: 'graze', s: 0 }; this.animals.set(a.id, a); return a }
  addBot(d) {
    const who = this.spare.splice(Math.floor(rnd(this.spare.length)), 1)[0]
    const b = { id: this.id('b'), who, d, b: rnd(6.283), v: 0, hp: 100, s: 0, inv: { wood: 0, stone: 0, berries: 1, meat: 0, iron: 0 }, axe: false, goal: null, think: 0, talked: 0 }
    this.bots.set(b.id, b)
    return b
  }
  addCar(k, d, b, home) { const c = { id: this.id('v'), k, d, b, v: 0, y: null, hp: VEHICLES[k].hp, riders: [], home, color: Math.floor(rnd(7)), wreck: 0 }; this.cars.set(c.id, c); return c }

  // ---------- one step ----------
  step(dt) {
    const now = Date.now(), everyone = [...this.host.humans().filter((h) => !h.dead), ...[...this.bots.values()].filter((b) => !b.dead)]
    for (const a of this.animals.values()) this.stepAnimal(a, dt, now, everyone)
    for (const b of this.bots.values()) this.stepBot(b, dt, now, everyone)
    for (const c of this.cars.values()) {
      if (c.wreck && now > c.wreck) { this.cars.delete(c.id); continue }
      if (!c.riders.length && c.v) c.v = 0
    }
  }
  move(x, dt, r = 0.4) {
    if (!x.v) return true
    const to = E.walk(x.d, x.b, x.v * dt), kept = E.keepOut(to, this.near0(x.d), r)
    if (!this.dry(kept.d)) return false
    x.d = kept.d
    return !kept.hit
  }
  near0(d) { return E.nearestCity(d).base }

  stepAnimal(a, dt, now, everyone) {
    const kind = ANIMALS[a.k]
    if (a.dead) { if (now > a.dead) this.animals.delete(a.id); return }
    let foe = null, far = 1e9
    for (const p of everyone) { const m = E.metres(p.d, a.d); if (m < far) { far = m; foe = p } }
    if (a.mood === 'flee') {
      if (now > a.until || !foe) a.mood = 'graze'
      else { a.b = turnTo(a.b, E.bearingTo(foe.d, a.d) + (a.sway ?? 0), 5 * dt); a.v = kind.run * (a.hp < kind.hp * 0.35 ? 0.65 : 1) }
    } else if (kind.bite && foe && far < (a.mood === 'hunt' ? 45 : 16) && a.hp > kind.hp * 0.5 && now > (a.full ?? 0) && !foe.car) {
      a.mood = 'hunt'
      a.b = turnTo(a.b, E.bearingTo(a.d, foe.d), 6 * dt)
      a.v = far > 1.7 ? kind.run * 0.82 : 0
      if (far < 2.1 && now > (a.bitAt ?? 0)) {
        a.bitAt = now + 1500
        this.host.eventNear(a.d, { t: 'cry', id: a.id, k: a.k })
        this.hurt(foe, kind.bite, `Attacked by a ${nameOf(a.k)}`, a)
        if (foe.dead) { a.full = now + 60_000; a.mood = 'graze' }
      }
    } else if (now > a.until) {
      a.mood = 'graze'; a.until = now + rnd(2500, 9000); a.v = rnd() < 0.55 ? 0 : kind.walk; a.b += rnd(-1.6, 1.6)
      if (rnd() < 0.06) this.host.eventNear(a.d, { t: 'cry', id: a.id, k: a.k })
    } else if (!kind.bite && far < 5 && foe.v > 5) this.scare(a, now)
    if (E.metres(E.nearestCity(a.d).d, a.d) < E.nearestCity(a.d).r + 6 && a.mood !== 'flee') a.b = turnTo(a.b, E.bearingTo(E.nearestCity(a.d).d, a.d), 3 * dt)
    if (!this.move(a, dt, 0.6)) { a.b += rnd(1.2, 2.4); a.sway = rnd(-1, 1) }
    a.s = a.v > kind.walk * 1.5 ? 2 : a.v ? 1 : 0
  }
  scare(a, now = Date.now()) { a.mood = 'flee'; a.until = now + rnd(6000, 11000); a.sway = rnd(-0.5, 0.5) }

  // Every hurt goes through here, whoever it happens to.
  hurt(x, n, why, by) {
    if (x.dead || !(n > 0)) return
    x.hp = Math.max(0, x.hp - n)
    x.hurtAt = Date.now()
    if (x.ws) return this.host.hurtHuman(x, why)
    if (x.who) {
      if (!x.hp) { if (x.car) this.leaveCar(x); x.dead = Date.now() + 9000; x.v = 0; x.s = 6 } else if (by) { x.goal = { do: 'flee', from: by, until: Date.now() + 7000 } }
      return
    }
    this.host.eventNear(x.d, { t: 'cry', id: x.id, k: x.k, hurt: 1 }) // an animal
    if (!x.hp) { x.dead = Date.now() + 12000; x.v = 0; x.s = 6 } else this.scare(x)
  }
  // Returns what the animal leaves behind, if this blow killed it.
  strike(who, a, n) {
    if (a.dead) return 0
    this.hurt(a, n, '', who)
    if (!a.dead) return 0
    who.inv.meat = count(who.inv, 'meat') + ANIMALS[a.k].meat
    return ANIMALS[a.k].meat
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
    who.inv[kind.gives] = count(who.inv, kind.gives) + kind.n
    this.host.gathered(id, back)
    return kind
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
    if (b.hp < 70 && (count(inv, 'meat') || count(inv, 'berries'))) add(5, { do: 'eat' })
    const need = b.hp < 70 ? ['bush'] : !b.axe ? ['tree', 'rock'] : who.kind === 'gatherer' ? ['tree', 'rock', 'iron', 'bush'] : ['tree', 'bush']
    if (rnd() < 0.7) {
      const n = this.nodesNear(b.d, 130).filter((x) => need.includes(x.kind) && !this.gone.has(x.id)).sort((p, q) => E.metres(p.d, b.d) - E.metres(q.d, b.d))
      const n1 = n[Math.floor(rnd(Math.min(4, n.length)))]
      if (n1) add(who.kind === 'gatherer' ? 2.6 : 1.3, { do: 'gather', id: n1.id, to: n1.d, until: now + 60_000 })
    }
    const prey = beast.filter((a) => !ANIMALS[a.k].bite || (b.axe && b.hp > 80))
    if (prey.length && b.hp > 50) add(who.kind === 'hunter' ? 2.4 : 0.4, { do: 'hunt', a: pick(prey), until: now + 30_000 })
    const alone = others.filter((p) => [...this.bots.values()].filter((x) => x !== b && x.goal?.p === p).length < 1 && now - (b.met?.get(p.id) ?? 0) > 90_000)
    if (alone.length) add(who.kind === 'social' ? 2.2 : 0.9, { do: 'meet', p: pick(alone), until: now + 14_000 })
    if (!home && this.host.isNight(b.d) && count(inv, 'wood') >= 3) add(2.5, { do: 'camp' })
    const car = home?.kind === 'city' && [...this.cars.values()].find((c) => !c.riders.length && !c.wreck && c.home === home.id && E.metres(c.d, b.d) < 60)
    if (car && [...this.bots.values()].filter((x) => x.car).length < 4) add(who.kind === 'wanderer' ? 2 : 0.8, { do: 'ride', c: car, until: now + 30_000 })
    add(who.kind === 'wanderer' ? 1.8 : 1, { do: 'stroll', to: home ? E.streetSpot(home) : E.walk(b.d, rnd(6.283), rnd(20, 90)), until: now + 40_000 })
    add(0.6, { do: 'rest', until: now + rnd(3000, 9000) })
    return options.sort((p, q) => q[0] - p[0])[0][1]
  }
  stepBot(b, dt, now, everyone) {
    if (b.dead) { // bots get up again too, back in the nearest settlement
      if (now > b.dead) { b.dead = 0; b.hp = 100; b.goal = null; b.s = 0; b.d = E.streetSpot(E.nearestCity(b.d)) }
      return
    }
    if (b.hp < 100 && now - (b.hurtAt ?? 0) > 10_000) b.hp = Math.min(100, b.hp + dt)
    if (b.car) return this.driveBot(b, dt, now)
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
    else if (g.do === 'gather') {
      if (this.gone.has(g.id)) done()
      else if (go(g.to, 1.6) && now > (b.hitAt ?? 0)) {
        b.hitAt = now + 900; b.act = 1
        if (this.gather(b, g.id)) done()
        if (!b.axe && count(b.inv, 'wood') >= 5 && count(b.inv, 'stone') >= 3) { b.inv.wood -= 5; b.inv.stone -= 3; b.axe = true; this.talk(b, pick(['Finally, an axe!', 'Made myself an axe.'])) }
      }
    } else if (g.do === 'hunt') {
      if (g.a.dead || E.metres(g.a.d, b.d) > 140) done()
      else if (go(g.a.d, 2, 6.6) && now > (b.hitAt ?? 0)) { b.hitAt = now + 800; b.act = 1; if (this.strike(b, g.a, b.axe ? 22 : 11)) { this.talk(b, pick(['Dinner is sorted.', `Got the ${nameOf(g.a.k)}.`])); done() } }
    } else if (g.do === 'meet' || g.do === 'follow') {
      if (g.p.dead || (g.p.ws && !this.host.humans().includes(g.p)) || E.metres(g.p.d, b.d) > 250) done()
      else if (go(g.p.d, g.do === 'follow' ? 4 : 2.6, g.do === 'follow' ? 7 : 2.4)) {
        b.b = E.bearingTo(b.d, g.p.d)
        if (g.do === 'meet' && !g.said) { g.said = true; (b.met ??= new Map()).set(g.p.id, now); b.wave = now + 2500; if (g.p.ws || rnd() < 0.25) this.talk(b, this.smallTalk(b, g.p)); g.until = now + 5000 }
      }
    } else if (g.do === 'camp') { b.inv.wood -= 3; this.host.addThing('fire', E.walk(b.d, b.b, 1.6), 'bot'); b.goal = { do: 'rest', until: now + 40_000 } }
    else if (g.do === 'ride') { if (g.c.riders.length || g.c.wreck) done(); else if (go(g.c.d, 2.4)) { this.enterCar(b, g.c); b.trip = null; b.tripEnd = now + rnd(40_000, 90_000) } }
    else if (g.do === 'stroll') { if (go(g.to, 1.5, 1.7)) done() }
    else b.v = 0
    for (const o of this.bots.values()) if (o !== b && !o.car && !b.car) { const m = E.metres(o.d, b.d); if (m < 0.9) { b.d = E.keepOut(E.walk(b.d, m > 0.01 ? E.bearingTo(o.d, b.d) : rnd(6.283), 0.6 * dt), -999, 0.4).d } } // personal space
    if (!b.v) { b.s = b.wave > now ? 8 : b.act ? 9 : g.do === 'rest' && !E.cityAt(b.d) ? 10 : 0; return }
    if (!this.move(b, dt)) { b.b += rnd() < 0.5 ? 1.1 : -1.1; b.dodge = now + 900; if (rnd() < 0.05) done() }
    b.s = b.v > 4 ? 2 : 1
  }
  eat(x) { // best food first; returns what was eaten
    const k = count(x.inv, 'meat') && x.hp < 85 ? 'meat' : count(x.inv, 'berries') ? 'berries' : count(x.inv, 'meat') ? 'meat' : null
    if (!k || x.hp >= 100) return null
    x.inv[k]--; x.hp = Math.min(100, x.hp + FOOD[k])
    return k
  }
  talk(b, text, reply) { const now = Date.now(); if (now - b.talked < 5000) return; b.talked = now; this.host.eventNear(b.d, { t: 'chat', id: b.id, name: b.who.name, m: text, bot: 1, reply: reply ? 1 : 0 }, 45) }
  smallTalk(b, p) {
    const c = E.cityAt(b.d, 60), night = this.host.isNight(b.d), beast = [...this.animals.values()].find((a) => !a.dead && ANIMALS[a.k].bite && E.metres(a.d, b.d) < 200)
    const name = p.name ?? p.who?.name
    return pick([`Hello, ${name}!`, c ? `Welcome to ${c.name}.` : 'Long way from town, aren’t we?', night ? 'Dark already. I should find a fire.' : 'Good day for a walk.',
      beast ? `Careful, I saw a ${nameOf(beast.k)} around here.` : 'Quiet out here today.', b.axe ? 'This axe makes short work of a tree.' : 'I need wood and stone for an axe.', p.hp < 60 ? 'You look hurt. Eat something!' : 'Have you seen the coast?'])
  }
  // Bots near a person listen to what they say.
  listen(p, text) {
    const near = [...this.bots.values()].filter((b) => !b.dead && !b.car && E.metres(b.d, p.d) < 30).sort((a, b) => E.metres(a.d, p.d) - E.metres(b.d, p.d))
    const named = near.find((b) => text.toLowerCase().includes(b.who.name.toLowerCase())), b = named ?? near[0]
    if (!b) return
    const has = (r) => r.test(text), now = Date.now(), give = /wood|stone|iron|berr|meat|food/i.exec(text)?.[0].toLowerCase()
    b.b = E.bearingTo(b.d, p.d); b.talked = 0
    let say
    if (has(/\b(stop|stay|wait)\b/i)) { b.goal = { do: 'rest', until: now + 15_000 }; say = 'All right, I’ll stay here.' }
    else if (has(/\b(follow|come|with me|join)\b/i)) { b.goal = { do: 'follow', p, until: now + 120_000 }; say = pick(['Lead the way!', 'Right behind you.']) }
    else if (give && has(/\b(give|need|have|share|got|some)\b/i)) {
      const k = /berr/.test(give) ? 'berries' : give === 'food' ? (count(b.inv, 'meat') ? 'meat' : 'berries') : give, n = Math.min(3, count(b.inv, k))
      if (n) { b.inv[k] -= n; p.inv[k] = count(p.inv, k) + n; this.host.bag(p); say = `Here, take ${n} ${k}.` } else say = `Sorry, I have no ${k} left.`
    } else if (has(/\bwhere\b/i)) { const c = E.nearestCity(b.d), m = E.metres(c.d, b.d); say = m < c.r ? `You’re in ${c.name}.` : `${c.name} is the closest place, about ${m < 950 ? Math.round(m / 50) * 50 + ' metres' : (m / 1000).toFixed(1) + ' km'} away.` }
    else if (has(/\b(help|hurt)\b/i)) say = 'Eat berries or meat to heal, and rest a while.'
    else if (has(/\b(hi|hello|hey|namaste|hola)\b/i)) { say = `Hello, ${p.name}!`; b.wave = now + 2500 }
    else if (has(/\bthank/i)) say = 'Any time.'
    else if (named) say = this.smallTalk(b, p)
    if (say) setTimeout(() => this.bots.has(b.id) && this.talk(b, say, true), 700)
  }

  // ---------- vehicles ----------
  enterCar(x, c) { if (c.wreck || c.riders.length >= VEHICLES[c.k].seats || x.car) return false; c.riders.push(x.id); x.car = c; x.s = 7; x.v = 0; return true }
  leaveCar(x) {
    const c = x.car
    if (!c) return
    c.riders = c.riders.filter((id) => id !== x.id)
    x.car = null; x.s = 0
    x.d = E.keepOut(E.walk(c.d, c.b - Math.PI / 2, 1.8), -999, 0.4).d
    if (!c.riders.length) { c.v = 0; c.y = null }
  }
  damageCar(c, n) {
    if (c.wreck) return
    c.hp = Math.max(0, c.hp - n)
    if (c.hp) return
    c.wreck = Date.now() + 45_000; c.v = 0
    for (const id of [...c.riders]) { const x = this.host.find(id); if (x) { this.leaveCar(x); x.ws && this.host.rideNews(x) } }
    this.host.eventNear(c.d, { t: 'wreck', id: c.id })
  }
  driveBot(b, dt, now) { // keeps to the right along the streets, and brakes for whatever is ahead
    const c = b.car, city = E.CITIES[c.home]
    const [x, z] = E.toLocal(city, c.d), S = E.STREET
    if (!b.trip) { const i = Math.round(x / S), j = Math.round(z / S); b.trip = { i, j, from: null } }
    const lane = (t) => { const di = t.i - (t.from?.i ?? t.i), dj = t.j - (t.from?.j ?? t.j); return [t.i * S + dj * 2.2, t.j * S - di * 2.2] }
    const [tx, tz] = lane(b.trip)
    if (Math.hypot(tx - x, tz - z) < 5) {
      if (now > b.tripEnd) { this.leaveCar(b); b.goal = null; return }
      const t = b.trip, ways = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([i, j]) => ({ i: t.i + i, j: t.j + j, from: { i: t.i, j: t.j } })).filter((w) => Math.hypot(w.i, w.j) * S < city.r - 14 && !(t.from && w.i === t.from.i && w.j === t.from.j))
      b.trip = pick(ways) ?? { i: t.from?.i ?? 0, j: t.from?.j ?? 0, from: { i: t.i, j: t.j } }
    }
    const [gx, gz] = lane(b.trip), want = Math.atan2(gx - x, gz - z), off = Math.abs(Math.atan2(Math.sin(want - c.b), Math.cos(want - c.b)))
    const ahead = E.walk(c.d, c.b, 7), blocked = [...this.host.humans(), ...this.bots.values()].some((p) => !p.car && !p.dead && E.metres(p.d, ahead) < 3.6) || [...this.cars.values()].some((o) => o !== c && E.metres(o.d, ahead) < 4.2)
    const speed = blocked ? 0 : off > 0.5 ? 3.2 : 9
    if (blocked) { b.stuck = (b.stuck ?? 0) + dt; if (b.stuck > 14) { b.stuck = 0; this.leaveCar(b); b.goal = null; return } } else b.stuck = 0
    c.v += E.clamp(speed - c.v, -14 * dt, 4 * dt)
    c.b = turnTo(c.b, want, (0.5 + c.v * 0.22) * dt)
    c.d = E.keepOut(E.walk(c.d, c.b, c.v * dt), -999, 1).d
    b.d = c.d; b.b = c.b
  }
}
