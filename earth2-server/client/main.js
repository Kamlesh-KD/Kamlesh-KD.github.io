import * as THREE from 'three'
import * as E from '../shared/earth.js'
import { ANIMALS, VEHICLES, nameOf } from '../shared/species.js'
import { Terrain, upright } from './terrain.js'
import { hold, wing } from './models.js'
import { makePerson, ghost, flesh } from './human.js'
import { moveBody, swing, flinch, eyesOf, jointAt, HITS } from './motion.js'
import { makeAnimal, animateAnimal } from './creatures.js'
import { makeVehicle, rigOf, turnFork, helmOf, vehicleLights } from './vehicles.js'
import { drawPictures, air, atlas, T } from './gfx.js'
import { Life } from './life.js'
import { ITEMS, TOOLS, COOK, GOODS, PRICE, CARE, TASKS, nameItem } from '../shared/items.js'
import { stepBall, BALL } from '../shared/ball.js'
import { movePerson, moveCar, knock, surfaceAt, wetness, floorAt, turn, street } from './body.js'
import { nightLights, stationSolids } from './city.js'
import { weather, stepStone, CALM } from '../shared/weather.js'
import { ENGINE, fillCost } from '../shared/species.js'
import { WEAR, SLOTS, DYES, MUST, doesWhat, warmth, feels, HOT } from '../shared/clothes.js'
import * as sfx from './audio.js'

const { RADIUS: R, clamp, smooth, metres } = E
const $ = (id) => document.getElementById(id)
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
const PLACES = [['fire', 'Fire (3 wood)'], ['tent', 'Tent (6 wood, 2 hide)'], ['cairn', 'Cairn (3 stone)'], ['tree', 'Plant a tree'], ['flower', 'Sow flowers']]
const MOVES = [['Wave', 8], ['Dance', 11], ['Sit', 10]]
const HANDS = [['look', 'Move around'], ['raise', 'Raise land'], ['lower', 'Lower land'], ['seed', 'Add animals'], ['bolt', 'Lightning']]
const SLIDERS = {
  gravity: ['Gravity', (v) => v.toFixed(2) + ' g'], sun: ['Sunlight', (v) => Math.round(v * 100) + '%'],
  sea: ['Sea level', (v) => (v > 0 ? '+' : '') + v + ' m'], day: ['Length of a day', (v) => +(v / 60).toFixed(1) + ' min'],
}

// ---------- scene. The camera is always the centre, so positions stay exact on a planet this big ----------
const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, logarithmicDepthBuffer: true })
// The picture is drawn as sharp as this device can manage smoothly, and no sharper. That is most of the memory a game takes.
const SHARP = Math.min(devicePixelRatio, 1.75), SOFT = Math.min(SHARP, 0.75); let sharp = Math.min(SHARP, 1.35), slow = 0, quick = 0
renderer.setPixelRatio(sharp)
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap
renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.1
drawPictures()
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1, 0.15, 400_000)
const sunlight = new THREE.DirectionalLight('#fff3dc', 2.7), fill = new THREE.HemisphereLight('#cfe6ff', '#8a7a6a', 0.9)
sunlight.castShadow = true
sunlight.shadow.mapSize.set(1536, 1536); sunlight.shadow.bias = -0.0012; sunlight.shadow.normalBias = 0.09
Object.assign(sunlight.shadow.camera, { left: -46, right: 46, top: 46, bottom: -46, near: 10, far: 420 })
scene.add(sunlight, sunlight.target, fill)
scene.fog = new THREE.Fog('#fff', 60, 220)
const dome = new THREE.Mesh(new THREE.SphereGeometry(300_000, 32, 20), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, depthTest: false,
  uniforms: Object.fromEntries(['up', 'sun', 'low', 'high'].map((k) => [k, { value: k === 'low' || k === 'high' ? new THREE.Color() : new THREE.Vector3() }]).concat([['space', { value: 0 }], ['atlas', atlas], ['clock', air.clock], ['cover', { value: 0.4 }], ['drift', { value: new THREE.Vector2() }], ['sunlit', { value: new THREE.Color() }]])),
  vertexShader: 'varying vec3 v; void main(){ v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `precision highp sampler2DArray; uniform sampler2DArray atlas; uniform vec3 up, sun, low, high, sunlit; uniform float space, clock, cover; uniform vec2 drift; varying vec3 v;
    float puffs(vec2 p) { return texture(atlas, vec3(p, 0.)).a * .62 + texture(atlas, vec3(p * 2.7 + .3, 0.)).a * .27 + texture(atlas, vec3(p * 7.3 + .7, 0.)).a * .11; }
    void main(){ vec3 d = normalize(v); float tall = dot(d, up), h = max(0., tall); vec3 c = mix(low, high, pow(h, .5)); float s = max(0., dot(d, sun));
    c += sunlit * (pow(s, 1600.) * 9. + pow(s, 220.) * .5 + pow(s, 24.) * .16 + pow(s, 5.) * .1) * (1. - space * .7);
    if (tall > .015 && space < .9 && cover >= 0.) { // clouds: a layer overhead, lit from the side of the sun
      vec3 e = normalize(cross(up, vec3(.31, .93, .17))), n = cross(e, up); vec2 p = vec2(dot(d, e), dot(d, n)) / (tall + .09) * .075 + drift, to = vec2(dot(sun, e), dot(sun, n)) * .012;
      float k = puffs(p), edge = mix(.66, .3, cover), body = smoothstep(edge, edge + .16, k), lit = clamp(.55 + (k - puffs(p + to)) * 5., 0., 1.);
      vec3 cloud = mix(mix(low, high, .35) * .82, low * .55 + sunlit * .85 + .12 * low, lit) * mix(1., .62, smoothstep(.75, 1., cover));
      c = mix(c, cloud, body * smoothstep(.015, .16, tall) * (.92 - .25 * smoothstep(edge + .3, edge, k)) * (1. - space));
    }
    gl_FragColor = vec4(mix(c, vec3(.004, .004, .014) + vec3(1., .93, .8) * pow(s, 1800.) * 3., space), 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }`,
}))
dome.renderOrder = -3; dome.frustumCulled = false
const stars = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ color: '#fff', size: 2, sizeAttenuation: false, transparent: true, fog: false, depthWrite: false }))
stars.geometry.setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: 1500 }, () => new THREE.Vector3().randomDirection().multiplyScalar(250_000).toArray()).flat(), 3))
stars.renderOrder = -2; stars.frustumCulled = false
scene.add(dome, stars)
const COLORS = { day: ['#c4d9e6', '#3f7fc4'], dusk: ['#f0a070', '#56609a'], night: ['#141a34', '#070a1c'] }
for (const k in COLORS) COLORS[k] = COLORS[k].map((c) => new THREE.Color(c))

let reflecting = true
try { reflecting = localStorage.getItem('earth2-reflections') !== 'off' } catch { /* private mode */ }
air.shine.value = reflecting ? 1 : 0
const headlight = new THREE.SpotLight('#fff1d0', 0, 70, 0.5, 0.7, 1.1); scene.add(headlight, headlight.target)
let life = null

function resize() {
  const w = innerWidth, h = innerHeight
  renderer.setSize(w, h, false)
  camera.aspect = w / h
  if (me?.god) camera.setViewOffset(w, h, w > 700 ? 155 : 0, w > 700 ? 0 : h * 0.2, w, h); else camera.clearViewOffset()
  camera.updateProjectionMatrix()
}
addEventListener('resize', resize)

// ---------- state ----------
let me = null, ws = null, world = null, terrain = null, phase = 0, retry = 0, login = '', ended = false, tool = 'look', roster = [], botCount = 0
const beings = new Map(), cards = new Map(), muted = new Set() // everyone and everything near you
const self = { d: [1, 0, 0], y: 0, v: [0, 0, 0], vy: 0, b: 0, yaw: 0, doing: 0, speed: 0, hp: 100, food: 100, coins: 0, inv: {}, axe: false, rod: false, big: false, load: 0, body: null, look: null, did: {}, act: 0, actUntil: 0, dead: false }
let car = null, seat = 0 // the vehicle you are in
const balls = new Map()
const eye = { pitch: 0.24, dist: 6, start: 0, inside: false, tilt: 0.05, at: null }, god = { d: E.fromLatLon(25, 60), h: 150_000 }
const O = [0, 0, 0] // where the camera is, measured from the centre of the Earth
const sun = [1, 0, 0]
const spot = (d, y) => [d[0] * (R + y), d[1] * (R + y), d[2] * (R + y)]

// ---------- network ----------
const send = (m) => ws?.readyState === 1 && ws.send(JSON.stringify(m))
function cover(text, link, button) {
  $('cover').hidden = !text
  $('coverText').textContent = text ?? ''
  $('coverLink').hidden = !link
  if (link) { $('coverLink').href = link; $('coverLink').textContent = 'Go to the login page' }
  $('coverButton').hidden = !button
}
const post = (path, body = {}) => fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then(async (r) => ({ ok: r.ok, ...(await r.json()) }))
function connect() {
  ended = false
  ws = new WebSocket(location.origin.replace(/^http/, 'ws') + '/ws')
  ws.onmessage = (e) => { const m = JSON.parse(e.data); hear[m.t]?.(m) }
  ws.onclose = (e) => {
    if (ended) return
    if (e.code === 4401) return cover('Log in on the portfolio to step onto the planet.', login || null)
    if (e.code === 4403) return cover('You were removed from Earth 2.')
    if (e.code === 4409) return cover('You opened Earth 2 in another tab, so this one is resting.', null, true)
    if (e.code === 4408 || e.code === 4410) return cover('You fell asleep. The planet is still here.', null, true)
    if (e.code === 4429) return cover('Earth 2 is full right now. Try again in a few minutes.', null, true)
    if (me) note('Lost the connection. Reconnecting.')
    else if (retry > 3) return cover("Couldn't reach the planet. Check your connection and try again.", null, true)
    setTimeout(connect, Math.min(15000, 800 * 2 ** retry++))
  }
}
$('coverButton').onclick = () => { cover('Loading the Earth'); retry = 0; connect() }

// How loud something is from here, and from which side.
function hearing(d) {
  const at = me?.god ? god.d : self.d, m = metres(d, at) + (me?.god ? god.h * 0.5 : 0), side = Math.sin(E.bearingTo(at, d) - (me?.god ? 0 : self.yaw))
  return [clamp(1.15 - m / 130, 0, 1) ** 1.6, m < 2 ? 0 : side * 0.8, m]
}
const find = (id) => (id === me?.id ? { d: self.d } : beings.get(id))

const hear = {
  bye(m) { login = m.next; ended = true; ws.close(); if (m.why === 4401) cover('Log in on the portfolio to step onto the planet.', login); else cover('Earth 2 is full right now. Try again in a few minutes.', null, true) },
  welcome(m) {
    lag = m.now - Date.now(); retry = 0; job = null; $('job').hidden = true; me = m.me; login = m.login; phase = m.phase; world = m.world
    if (terrain) terrain.reset(world); else { terrain = new Terrain(scene, world, renderer); life = new Life(scene) }
    terrain.gone = new Set(m.gone); terrain.things = new Map(m.things.map(([id, kind, ...d]) => [id, { kind, d }])); terrain.drops = new Map(m.drops.map(([id, k, n, ...d]) => [id, { id, k, n, d }]))
    terrain.onThud = (x) => sfx.thud(...hearing(x.d))
    for (const id of [...balls.keys()]) hear.ball({ b: [id] }); m.balls.forEach((b) => hear.ball({ b }))
    for (const id of [...beings.keys()]) drop(id)
    car = null; self.dead = false; $('dead').hidden = true
    document.body.classList.toggle('god', me.god)
    $('hud').hidden = false; $('human').hidden = me.god; $('god').hidden = !me.god; $('place').hidden = me.god; $('forget').hidden = me.god
    if (me.god) { drawSliders(); god.d = E.fromLatLon(28, 70) }
    else { land(m.me.d); self.look = { name: m.me.name, skin: m.me.skin, shirt: m.me.shirt, sex: m.me.sex, wear: m.me.wear }; self.owns = m.me.owns ?? []; dressUp(); eye.start = performance.now() }
    resize(); cover(null)
  },
  who(m) { for (const [id, name, skin, shirt, bot, sex, wear] of m.p) {
      const old = cards.get(id), card = { name, skin, shirt, bot, sex, wear }, q = beings.get(id)
      cards.set(id, card)
      if (q && old && (old.sex !== sex || JSON.stringify(old.wear) !== JSON.stringify(wear))) { strip(q.obj); q.obj = makePerson(card); scene.add(q.obj) } // they changed: new body, same place
    }
  },
  wardrobe(m) { self.look.wear = m.wear; self.owns = m.owns; trying = null; dressUp(); redraw?.() },
  boom(m) {
    const [v, pan, far] = hearing(m.d), q = beings.get(m.id), P = spot(m.d, (q?.y ?? E.height(m.d, world)) + 0.8), at = me.god ? god.d : self.d
    sfx.boom(clamp(1.05 - far / 1300, 0, 1) ** 3, pan, far); blast(P)
    if (me.god || self.dead) return
    const near = metres(m.d, at)
    if (near < 60) shake = Math.max(shake, 1.6 * (1 - near / 60))
    if (near < 14) { sfx.deafen(); if (!calm) $('flash').animate([{ opacity: 0.7, background: '#ffe2a8' }, { opacity: 0, background: '#ffe2a8' }], 500) }
    if (near < 11 && !car && self.y < E.height(m.d, world) + 9) { const f = 1 - near / 11; knock(self, near > 0.1 ? E.bearingTo(m.d, self.d) : Math.random() * 6.28, 15 * f, 7.5 * f) }
  },
  s(m) { // what is near you: people and bots, animals, vehicles
    const now = performance.now()
    for (const [id, x, y, z, b, s, hp, ...more] of m.e) {
      const type = id[0] === 'v' ? 'car' : id[0] === 'a' ? 'animal' : 'person'
      let q = beings.get(id)
      if (!q) { q = arrive(id, type, more, [x, y, z], b); if (!q) continue }
      Object.assign(q, { to: [x, y, z], toB: b, s, seen: now }); { const last = q.path.at(-1); if (last && now - last.at > 420) q.path.push({ ...last, at: now - 200 }); q.path.push({ at: now, d: q.to, b, y: null }); if (q.path.length > 8) q.path.splice(0, q.path.length - 8) }
      if (hp < q.hp) q.hitAt = now
      q.hp = hp; q.dead = s === 6
      if (type === 'person') { q.toY = more[0] || null; q.path.at(-1).y = q.toY; q.car = more[1]; q.seat = more[2] } else if (type === 'animal') { q.toY = more[1] || null; q.path.at(-1).y = q.toY; q.young = more[2] } else if (type === 'car') { q.v = more[2]; q.toY = more[3] || null; q.path.at(-1).y = q.toY; q.driver = more[4]; if (!(q.tippedAt > performance.now() - 1500)) q.over = s === 5; q.fuel = more[5]; q.flat = !!more[6] }
    }
    if (m.all) for (const [id, q] of beings) if (now - q.seen > 3200 && q !== car) drop(id)
  },
  out(m) { note(`${m.name} left`); drop(m.id); cards.delete(m.id) },
  roster(m) { roster = m.p.filter((p) => p[0] !== me.id); botCount = m.bots; listPeople() },
  time(m) { if (m.now) lag = m.now - Date.now(); if (Math.abs(m.phase - phase) > 0.01) phase = m.phase },
  me(m) {
    if (m.hp < self.hp - 1.5) { sfx.hurt(); if (self.body) flinch(self.body, clamp((self.hp - m.hp) / 14, 0.4, 1.8), Math.random() < 0.5 ? 1 : -1); if (!calm) $('flash').animate([{ opacity: 0.35, background: '#c3202a' }, { opacity: 0, background: '#c3202a' }], 420) }
    Object.assign(self, { hp: m.hp, food: m.food, coins: m.coins, inv: m.inv, axe: m.axe, rod: m.rod, big: m.big, glider: m.glider, warm: m.warm, wet: m.wet, kg: m.load, most: m.most, load: m.load / m.most })
    if (self.body && !self.fishing) hold(self.body, m.axe ? 'axe' : null)
    drawBag(); redraw?.()
  },
  gain(m) { sfx.gain(); note(`+${m.n} ${nameItem(m.k)}`) },
  coins(m) { m.n < 0 ? sfx.till() : sfx.coins(); note(m.n > 0 ? `+${m.n} coins` : `${m.n} coins`) },
  tasks(m) { self.did = m.did; redraw?.() },
  done(m) { sfx.fanfare(); note(`Done: ${m.text}. +${m.coins} coins`) },
  ate() { sfx.munch() },
  sizzle(m) { sfx.sizzle(hearing(m.d)[0]) },
  fixed(m) { for (const t of [0, 250, 500]) setTimeout(() => sfx.chop('iron', hearing(m.d)[0], 0), t) },
  cast() { self.fishing = true; hold(self.body, 'rod'); sfx.plop(); note('Wait for a bite. Stay where you are.') },
  reel() { self.fishing = false; sfx.plop(); hold(self.body, self.axe ? 'axe' : null) },
  slept() { closeSheet(); $('flash').animate([{ opacity: 0, background: '#000' }, { opacity: 1, background: '#000', offset: 0.25 }, { opacity: 1, background: '#000', offset: 0.75 }, { opacity: 0, background: '#000' }], 3200); note('You slept well.') },
  knock(m) { const f = E.heading(self.d, m.b); if (!car) { self.v = self.v.map((v, i) => v + f[i] * m.v); self.vy = 2.2; self.stun = 0.6 } shake = 0.6 },
  drop(m) { if (m.x) terrain.drops.set(m.id, { id: m.id, k: m.x[0], n: m.x[1], d: m.x.slice(2) }); else terrain.drops.delete(m.id); terrain.scatter() },
  ball(m) {
    const [id, d, y, v, vy] = m.b
    let b = balls.get(id)
    if (!d) { if (b) { scene.remove(b.obj); balls.delete(id) } return }
    if (!b) { b = { id, obj: new THREE.Mesh(new THREE.IcosahedronGeometry(BALL, 2), ballMat) }; b.obj.castShadow = true; scene.add(b.obj); balls.set(id, b) } else if (Math.hypot(...v) > 1) sfx.kick(...hearing(d))
    Object.assign(b, { d, y, v, vy, live: true, id, ball: true })
  },
  bot(m) { talkTo(m) },
  toss(m) { stones.push(newStone(m)); const q = beings.get(m.by); if (q) swing(q.obj, 'throw') },
  shove(m) { if (car && !seat) { car.way = m.b; car.v = m.v * (Math.cos(m.b - car.b) >= 0 ? 1 : -1); shake = 0.8; sfx.bang(m.v, 0.8, 0) } },
  jobs(m) { board = m.l; openSheet(showJobs) },
  job(m) { job = m.j && { ...m.j, until: performance.now() + m.j.left * 1000 }; drawJob(); if (job) note(`${job.text}. Follow the light.`) },
  pump(m) { sfx.pump(...hearing(m.d)) },
  snapped() { sfx.shutter(); if (!calm) $('flash').animate([{ opacity: 0.8, background: '#fff' }, { opacity: 0, background: '#fff' }], 260) },
  race(m) { closeSheet(); flag = { P: spot(m.d, E.height(m.d, world)), until: performance.now() + 32_000 }; note('Run to the light!') },
  dead(m) { closeSheet(); self.glide = false; self.sink = false; self.fishing = false; self.dead = true; car = null; self.v = [0, 0, 0]; $('why').textContent = m.why; $('dead').hidden = false; $('respawn').focus() },
  go(m) { land(m.d); if (self.dead && !$('dead').hidden) { self.dead = false; $('dead').hidden = true } },
  ride(m) {
    if (m.id) { car = beings.get(m.id) ?? null; seat = m.seat; if (car) { if (ENGINE(car.k)) { sfx.slam(); if (!seat && (car.fuel ?? 1) > 0) sfx.starter(VEHICLES[car.k].two) } Object.assign(car, { vy: 0, steer: 0, pitch: car.pitch ?? 0, v: 0, y: floorAt(car.d, 1e4, world) }); car.y = E.height(car.d, world); self.yaw = car.b; car.way = car.b; note(seat ? 'You are a passenger. Ask the driver to take you somewhere.' : car.k === 'horse' ? 'W to ride, Shift to gallop, Space to jump, E to get off.' : 'W and S to drive, A and D to steer, Space to brake, H for the horn, E to get out.') } }
    else { if (car && ENGINE(car.k) && !VEHICLES[car.k].two) sfx.slam(); car = null; land(m.d) }
    closeSheet()
  },
  chat(m) {
    if (muted.has(m.id)) return
    if (!m.bot || m.reply) note(`${m.name}${m.bot ? ' (bot)' : ''}: ${m.m}`) // small talk stays in the bubbles
    const p = m.id === me.id ? self : beings.get(m.id)
    if (m.bot) { const [v, pan] = hearing(p?.d ?? self.d); sfx.speak(m.m, m.sex === 1, v, pan, [...m.name].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) % 9973, m.l) }
    if (p) { p.says = m.m; p.saysUntil = performance.now() + 4000 + m.m.length * 60 }
  },
  cry(m) { const q = beings.get(m.id); if (q) { const [v, pan, far] = hearing(q.d); sfx.cry(ANIMALS[m.k].voice, v, pan, m.hurt, far, E.hash(m.id.length, m.id.charCodeAt(1), m.id.charCodeAt(2) || 0, 5), q.young) } },
  chop(m) { const n = E.findNode(m.id, world), q = beings.get(m.by); if (n && m.by !== me.id) sfx.chop(m.k, ...hearing(n.d)); if (q) { if (m.k !== 'bush') { hold(q.obj, 'axe'); q.axeUntil = performance.now() + 9000 } swing(q.obj, m.k === 'bush' ? 'reach' : 'chop', m.k === 'tree' ? 1.05 : 0.5) } },
  bang(m) { const q = find(m.id); if (q && q !== car) sfx.bang(m.v, ...hearing(q.d)) },
  wreck(m) { const q = beings.get(m.id); if (q) { sfx.bang(40, ...hearing(q.d)); q.obj.userData.paint.color.set('#1d1a19') } },
  took(m) { const n = E.findNode(m.id, world); if (n?.kind === 'tree' && metres(n.d, me.god ? god.d : self.d) < 160) terrain.fell(n, m.b ?? 0); terrain.gone.add(m.id); terrain.dirty = true },
  back(m) { terrain.gone.delete(m.id); terrain.dirty = true },
  thing(m) { const [id, kind, ...d] = m.p; terrain.things.set(id, { kind, d }); terrain.arrange() },
  gone(m) { m.ids.forEach((id) => terrain.things.delete(id)); terrain.arrange() },
  physics(m) {
    world.physics = m.physics; if (m.k === 'sun' || m.k === 'sea') terrain.repaint()
    if (me.god) drawSliders()
    else note({ gravity: `God set gravity to ${m.physics.gravity.toFixed(2)} g`, sun: `God set the sun to ${Math.round(m.physics.sun * 100)}%`, sea: 'God moved the sea', day: 'God changed the length of the day' }[m.k])
  },
  edit(m) { const e = m.e, same = world.edits.find((o) => o.r === e.r && o.d.every((v, i) => v === e.d[i])); if (same) { same.a += e.a; world.edits = [...world.edits] } else world.edits = [...world.edits, { ...e }]; world = { ...world }; terrain.world = world; terrain.touch(e.d, e.r) },
  bolt(m) { strike(m.d) },
  sky(m) { $('sky').textContent = m.m; $('sky').hidden = false; clearTimeout(hear.t); hear.t = setTimeout(() => ($('sky').hidden = true), 5000 + m.m.length * 50) },
  note(m) { note(m.m) },
  remade(m) { world = m.world; terrain.gone.clear(); terrain.reset(world); terrain.arrange(); note('God restored the original Earth'); if (me.god) drawSliders() },
}
const ballMat = new THREE.MeshLambertMaterial({ map: (() => { const c = document.createElement('canvas'); c.width = 128; c.height = 64; const g = c.getContext('2d'); g.fillStyle = '#f6f5f0'; g.fillRect(0, 0, 128, 64); g.fillStyle = '#23222a'; for (let y = 0; y < 4; y++) for (let x = 0; x < 6; x++) { g.beginPath(); g.arc(x * 21 + (y % 2) * 10 + 5, y * 17 + 6, 4.6, 0, 7); g.fill() } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t })() })
let job = null, board = [] // work in hand, and the offers on the board
function drawJob() { $('job').hidden = !job; if (!job) return; const s = Math.max(0, Math.round((job.until - performance.now()) / 1000)); $('job').textContent = `${job.text}: ${far(metres(job.d, self.d))}, ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} left, ${job.pay} coins ` }
let trying = null // clothes held up in front of the mirror, not yours yet
function dressUp() { if (self.body) strip(self.body); self.body = makePerson(trying ? { ...self.look, wear: { ...self.look.wear, ...trying } } : self.look); scene.add(self.body); hold(self.body, self.axe ? 'axe' : null); $('sex').value = self.look.sex }
function arrive(id, type, more, d, b) {
  const card = cards.get(id)
  if (type === 'person' && !card) return null
  const obj = type === 'person' ? makePerson(card) : type === 'animal' ? makeAnimal(more[0]) : makeVehicle(more[0], more[1])
  const q = { id, type, k: type === 'person' ? null : more[0], obj, d: d.slice(), to: d, b, toB: b, y: null, hp: 100, max: type === 'animal' ? ANIMALS[more[0]].hp : 100, s: 0, v: 0, pitch: 0, young: type === 'animal' ? more[2] : 0, name: card?.name, bot: card?.bot, path: [], solid: type === 'car' ? 1.1 : 0 }
  scene.add(obj); beings.set(id, q)
  return q
}
const toss_ = (o) => { if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose(); if (o.isSkinnedMesh) o.skeleton.dispose() }
function strip(obj) { scene.remove(obj); obj.traverse(toss_) }
function drop(id) { const q = beings.get(id); if (!q) return; scene.remove(q.obj); q.obj.traverse(toss_); if (q.type === 'car') q.obj.userData.paint.dispose?.(); q.tag?.remove(); beings.delete(id) }
function note(text) {
  const li = document.createElement('li')
  li.textContent = text
  $('log').append(li)
  while ($('log').children.length > 6) $('log').firstChild.remove()
  setTimeout(() => li.remove(), 12000)
}
function land(d) { Object.assign(self, { glide: false, sink: false, air: 100, d: E.unit(d), v: [0, 0, 0], vy: 0, leap: false }); self.y = floorAt(self.d, -1e4, world); terrain.dirty = true }

// ---------- controls ----------
const keys = new Set(), stick = { x: 0, y: 0 }
const typing = () => /INPUT|SELECT/.test(document.activeElement?.tagName) && document.activeElement.type !== 'range'
addEventListener('keydown', (e) => {
  sfx.startAudio()
  if (!me || !$('cover').hidden) return
  if (e.key === 'Escape') { $('map').hidden = true; closeSheet(); return document.activeElement.blur() }
  if (typing()) return
  if (e.code === 'KeyM' && !e.repeat) return openMap()
  if (me.god || self.dead) return
  const onButton = document.activeElement?.tagName === 'BUTTON'
  if (e.key === 'Enter' && !onButton) { e.preventDefault(); if (locked()) document.exitPointerLock(); return $('chatText').focus() }
  if (/^(Key[WASDC]|Arrow.*|Space|Shift.*)$/.test(e.code) && !(e.code === 'Space' && onButton)) { if (e.code !== 'ShiftLeft') e.preventDefault(); keys.add(e.code) }
  if (e.repeat) return
  if (e.code === 'Space') wings(); if (e.code === 'KeyT') windUp = performance.now()
  if (e.code === 'KeyV') changeView(); if (e.code === 'KeyF') use(); if (e.code === 'KeyE') ride(); if (e.code === 'KeyQ') send({ t: 'eat' }); if (e.code === 'KeyH' && car && car.k !== 'horse') sfx.horn()
  if (e.code === 'KeyB') toggle(showBag); if (e.code === 'KeyJ') toggle(showTasks); if (e.code === 'KeyO') toggle(showWardrobe); if (e.code === 'KeyP') snap(); if (e.code === 'KeyR') offers.find((o) => o.key === 'R')?.go()
})
addEventListener('keyup', (e) => { keys.delete(e.code); if (e.code === 'KeyT' && windUp) { toss(clamp((performance.now() - windUp) / 900, 0.15, 1)); windUp = 0 } })
addEventListener('blur', () => keys.clear())
function wants() {
  const on = (...k) => k.some((x) => keys.has(x))
  const x = (on('KeyD', 'ArrowRight') ? 1 : 0) - (on('KeyA', 'ArrowLeft') ? 1 : 0) + stick.x, y = (on('KeyW', 'ArrowUp') ? 1 : 0) - (on('KeyS', 'ArrowDown') ? 1 : 0) + stick.y, l = Math.hypot(x, y)
  return { x: clamp(x, -1, 1), y: clamp(y, -1, 1), dive: on('KeyC') || self.sink, go: Math.min(1, l) * (l > 0.12), turn: Math.atan2(x, y), run: on('ShiftLeft', 'ShiftRight') || Math.hypot(stick.x, stick.y) > 0.92, jump: on('Space') || jumping, face: eye.inside }
}
let jumping = false, target = null, windUp = 0, lag = 0, sky = CALM

// ---------- throwing ----------
const stones = [], pebble = new THREE.IcosahedronGeometry(0.09, 0), pebbleMat = new THREE.MeshLambertMaterial({ color: '#8f8a94', flatShading: true })
function newStone(m, mine) { const obj = new THREE.Mesh(pebble, pebbleMat); scene.add(obj); return { d: E.unit(m.d), y: m.y, v: m.v.slice(), vy: m.u, obj, mine, age: 0 } }
function toss(power) { // the further you look up, the higher it goes; hold T longer to throw harder
  if (car || self.dead || me.god || self.swim || self.glide) return
  if (!has('stone')) return note('You have no stones to throw. Break a rock first.')
  const angle = clamp(eye.inside ? 0.12 - eye.tilt : 0.5 - eye.pitch * 0.9, -0.6, 1.2), speed = 9 + 15 * power, f = E.heading(self.d, self.yaw), m = { d: self.d, y: self.y + 1.55, v: f.map((x, i) => x * speed * Math.cos(angle) + self.v[i] * 0.7), u: speed * Math.sin(angle) }
  self.b = self.yaw; self.act = 9; self.actUntil = performance.now() + 500; swing(self.body, 'throw')
  setTimeout(() => { sfx.swing(); stones.push(newStone({ ...m, d: self.d, y: self.y + 1.6 }, true)); send({ t: 'throw', y: m.y, v: m.v, u: m.u }) }, HITS.throw * 1000) // it leaves the hand when the arm is there
}
function flyStones(dt) {
  for (let i = stones.length - 1; i >= 0; i--) {
    const s = stones[i]
    let alive = true, hit = null
    for (let t = 0; t < dt && alive; t += 0.012) {
      const skips = s.skips ?? 0
      alive = stepStone(s, Math.min(0.012, dt - t), world, sky); s.age += 0.012
      if ((s.skips ?? 0) > skips) sfx.skip(s.skips, ...hearing(s.d))
      if (s.mine && s.age > 0.06) for (const q of beings.values()) if ((q.type === 'animal' && !q.dead) || q.type === 'car') { const size = q.type === 'car' ? 1.3 : q.obj.userData.size; if (metres(q.d, s.d) < 0.25 + size * 0.55 && s.y < (q.y ?? 0) + size * 1.35 && s.y > (q.y ?? 0) - 0.2) { hit = q; alive = false; break } }
    }
    const p = spot(s.d, s.y); s.obj.position.set(p[0] - O[0], p[1] - O[1], p[2] - O[2]); s.obj.rotation.x += dt * 9
    if (alive && s.age < 12) continue
    const wet = E.height(s.d, world) < E.water(s.d, world)
    { const [v, pan, far] = hearing(s.d); if (wet) sfx.plop(v, pan, far); else sfx.chop('rock', v * 0.5, pan, far) }
    if (s.mine && s.skips) note(`${s.skips} skip${s.skips > 1 ? 's' : ''}!`)
    if (s.mine) send({ t: 'landed', d: s.d.map((v) => +v.toFixed(8)), v: +(s.speed ?? 0).toFixed(1), id: hit?.id, skips: s.skips })
    scene.remove(s.obj); stones.splice(i, 1)
  }
}
function wings() { if (car || !self.glider || self.dead) return; if (self.glide) self.glide = false; else if (!self.swim && self.y > floorAt(self.d, self.y, world) + 1.4) { self.glide = true; sfx.unfold() } }


// What is in front of you, ready to be hit, gathered or kicked.
function look() {
  if (me.god || self.dead || car) return null
  const ahead = (d, reach) => { const m = metres(d, self.d); return m < reach && (m < 1.3 || Math.abs(Math.atan2(Math.sin(E.bearingTo(self.d, d) - self.b), Math.cos(E.bearingTo(self.d, d) - self.b))) < 1) ? m : null }
  let best = null, near = 1e9
  const offer = (m, x) => { if (m !== null && m < near) { near = m; best = x } }
  for (const q of beings.values()) if (q.type === 'animal' && !q.dead) offer(ahead(q.d, 2.6 + q.obj.userData.size * 0.5), { do: 'hit', q, say: `Click: hit the ${nameOf(q.k)}${q.hp < q.max ? `, ${Math.max(1, Math.round((q.hp / q.max) * 100))}% health left` : ''}` })
  for (const n of terrain.solids(self.d, 3)) offer(ahead(n.d, 2.4), { do: 'take', n, say: `Click: ${E.NODES[n.kind].verb}` })
  for (const b of balls.values()) offer(ahead(b.d, 2), { do: 'kick', b, say: 'Click: shoot the ball' })
  return best
}
let swungAt = 0
function use() {
  const now = performance.now()
  if (car || self.dead || me.god || now - swungAt < 430) return
  swungAt = now
  // The body winds up first. What it does to the world happens when the blow lands.
  const aim = target, d = aim?.q?.d ?? aim?.n?.d ?? aim?.b?.d, tall = aim?.q ? aim.q.obj.userData.size * 0.75 : aim?.n ? (aim.n.kind === 'tree' ? 1.05 : 0.45) : 1.3, how = aim?.do === 'kick' ? 'kick' : aim?.do === 'take' && aim.n.kind === 'bush' ? 'reach' : self.axe && !self.swim ? 'chop' : aim?.do === 'take' ? 'reach' : 'punch'
  if (d && self.doing < 3) self.b = E.bearingTo(self.d, d)
  const lean = d && aim.q ? E.height(d, world) - E.height(self.d, world) : 0
  swing(self.body, how, clamp(tall + lean, 0.2, 1.7)); if (how !== 'kick') { self.act = 9; self.actUntil = now + 420 }
  setTimeout(() => {
    if (self.dead || car) return
    if (aim?.do === 'kick') send({ t: 'kick', id: aim.b.id, p: 1 }); else if (aim?.do === 'hit') { send({ t: 'hit', id: aim.q.id }); sfx.land('grass', 0.3); if (!calm) shake = Math.max(shake, 0.12) } else if (aim?.do === 'take') { send({ t: 'take', id: aim.n.id }); sfx.chop(aim.n.kind, 1, 0); if (!calm && how === 'chop') shake = Math.max(shake, 0.1) } else sfx.swing()
  }, HITS[how] * 1000)
}

// Everything else you could do right here. The first one is on the E key, and all of them are buttons.
let offers = [], room = null
const has = (k, n = 1) => (self.inv[k] ?? 0) >= n
const byFire = () => E.hearth(self.d) || [...terrain.things.values()].some((t) => t.kind === 'fire' && metres(t.d, self.d) < 4.4)
function survey() {
  const out = [], add = (say, go, key) => out.push({ say, go, key }), near = (d) => metres(d, self.d)
  if (me.god || self.dead) return out
  const mend = (v) => {
    if (v.k === 'horse' || v.s === 6) return
    if (v.over || v.s === 5) return add('Tip it back upright', () => { v.over = false; v.tippedAt = performance.now(); send({ t: 'upright', id: v.id }) }, 'R')
    if (ENGINE(v.k) && (v.fuel ?? 100) < 98 && E.stationNear(v.d, 13)) add(`Fill up (${Math.min(fillCost(v.k, v.fuel ?? 100), Math.max(1, self.coins))} coins)`, () => send({ t: 'fill', id: v.id }), 'R')
    else if (ENGINE(v.k) && (v.fuel ?? 100) < 35 && has('fuel')) add('Fill the tank', () => send({ t: 'refuel', id: v.id }), 'R')
    else if (v.flat || v.hp < 60) add(`Repair ${v.flat ? 'the flat tyre' : 'the ' + VEHICLES[v.k].name} (2 iron)`, () => send({ t: 'fix', id: v.id }), 'R')
  }
  if (car) {
    const bot = seat && cards.get(car.driver)?.bot
    if (bot) { add('Where to?', () => openSheet(showTrips)); add('Take the wheel', () => send({ t: 'wheel' })) }
    if (!seat) mend(car)
    add(car.k === 'horse' ? 'Get off' : 'Get out', () => send({ t: 'ride' }), bot ? '' : 'E')
    return out
  }
  room = E.inside(self.d, self.y)
  if (self.swim) add(self.sink ? 'Come up' : 'Dive', () => { self.sink = !self.sink }, 'C')
  if (self.glider && !self.glide && !self.swim && self.y > floorAt(self.d, self.y, world) + 4 ) add('Open the glider', wings, 'Space')
  const lying = [...terrain.drops.values()].filter((x) => near(x.d) < 2.4).sort((a, b) => near(a.d) - near(b.d))[0]
  if (lying) add(`Pick up ${lying.n} ${nameItem(lying.k)}`, () => send({ t: 'pick', id: lying.id }))
  if (room) add({ flat: 'Rest here', shop: 'Shop', cafe: 'Order food', clinic: `Get treated (${CARE} coins)`, wear: 'Look at clothes', home: 'Sleep' }[room.kind], () => (room.kind === 'home' || room.kind === 'flat' ? send({ t: 'shop', do: 'sleep' }) : room.kind === 'clinic' ? send({ t: 'shop', do: 'heal' }) : openSheet(room.kind === 'wear' ? showClothes : showShop)))
  if (room?.kind === 'shop' && E.cityAt(self.d)?.kind === 'village') add('Look at clothes', () => openSheet(showClothes))
  if (room && ['shop', 'cafe'].includes(room.kind) && !job) add('Find work', () => send({ t: 'jobs' }))
  if (life?.nearest && self.under) add('Catch the fish', () => { self.act = 9; self.actUntil = performance.now() + 350; send({ t: 'grab' }) }, 'E')
  const tame = [...beings.values()].find((q) => ['cow', 'yak', 'sheep'].includes(q.k) && !q.dead && !q.young && near(q.d) < 3.6)
  if (tame) add(tame.k === 'sheep' ? 'Shear the sheep' : `Milk the ${tame.k}`, () => send({ t: 'care', id: tame.id }))
  for (const k in COOK) if (has(k) && byFire()) add(k === 'meat' ? 'Make steak' : 'Grill the fish', () => { self.act = 9; self.actUntil = performance.now() + 900; send({ t: 'cook', k }) })
  const people = [...beings.values()].filter((q) => q.type === 'person' && q.bot && !q.car && !q.dead && near(q.d) < 3).sort((a, b) => near(a.d) - near(b.d))[0]
  if (people) add(`Talk to ${people.name} (bot)`, () => send({ t: 'talk', id: people.id }))
  const v = [...beings.values()].filter((q) => q.type === 'car' && q.s !== 6 && near(q.d) < 3.8).sort((a, b) => near(a.d) - near(b.d))[0]
  if (v && !(v.k === 'horse' && v.driver)) { add(v.driver ? `Ride with ${cards.get(v.driver)?.name ?? 'the driver'}` : v.k === 'horse' ? 'Ride the horse' : `Drive the ${VEHICLES[v.k].name}`, () => send({ t: 'ride', id: v.id })); mend(v) }
  const wild = [...beings.values()].find((q) => q.k === 'horse' && q.type === 'animal' && !q.dead && near(q.d) < 4)
  if (wild) add('Tame the horse (3 berries)', () => send({ t: 'tame', id: wild.id }))
  if ([...terrain.things.values()].some((t) => t.kind === 'tent' && near(t.d) < 3.6)) add('Sleep in the tent', () => send({ t: 'rest' }))
  if (self.rod && !self.fishing && !self.swim && ((q) => E.height(q, world) < E.water(q, world) - 0.4)(E.walk(self.d, self.b, 7))) add('Fish here', () => send({ t: 'fish' }))
  return out.map((o, i) => (i || o.key ? o : { ...o, key: 'E' }))
}
let offered = ''
function drawOffers() {
  offers = survey()
  const key = offers.map((o) => o.key + o.say).join('|')
  if (key === offered) return
  offered = key
  $('offers').replaceChildren(...offers.map((o, i) => h('button', { type: 'button', onclick: (e) => { offers[i]?.go(); e.currentTarget.blur() } }, o.key ? h('kbd', {}, o.key) : '', o.say)))
}
function ride() { offers.find((o) => o.key === 'E')?.go() }

// ---------- sheets: bag, talking, shop, tasks ----------
const h = (tag, props, ...kids) => { const el = Object.assign(document.createElement(tag), props); el.append(...kids.filter((k) => k !== '' && k != null)); return el }
let redraw = null
function openSheet(show) { if (locked()) document.exitPointerLock(); redraw = () => { const at = $('sheetBody').scrollTop; const [title, ...body] = show(); $('sheetTitle').textContent = title; $('sheetBody').replaceChildren(...body); $('sheetBody').scrollTop = at }; redraw.of = show; redraw(); $('sheet').hidden = false }
function closeSheet() { redraw = null; if (trying) { trying = null; dressUp() } $('sheet').hidden = true }
const dressing = () => !$('sheet').hidden && (redraw?.of === showWardrobe || redraw?.of === showClothes)
const toggle = (show) => (redraw?.of === show ? closeSheet() : openSheet(show))
$('sheetClose').onclick = closeSheet
const act = (text, m, off) => h('button', { type: 'button', className: 'small', disabled: !!off, onclick: () => (typeof m === 'function' ? m() : send(m)) }, text)
const costs = (c) => Object.entries(c).map(([k, n]) => `${n} ${nameItem(k)}`).join(', ')
function showBag() {
  const full = self.kg / self.most, items = Object.keys(ITEMS).filter((k) => has(k)), fire = byFire()
  return ['Your bag', h('p', {}, `${self.kg} of ${self.most} kg, ${self.coins} coins. ${full > 0.6 ? 'It is heavy, so you walk slower.' : ''}`), h('div', { className: 'bar big' + (full > 0.95 ? ' low' : full > 0.7 ? ' mid' : '') }, h('i', { style: `transform:scaleX(${Math.min(1, full)})` })),
    items.length ? h('ul', { className: 'rows' }, ...items.map((k) => h('li', {}, h('span', {}, h('b', {}, self.inv[k]), ' ' + nameItem(k), h('small', {}, ` ${+(ITEMS[k].w * self.inv[k]).toFixed(1)} kg`)),
      ITEMS[k].food ? act('Eat', { t: 'eat', k }) : '', COOK[k] ? act(k === 'meat' ? 'Make steak' : 'Grill', { t: 'cook', k }, !fire) : '', act('Drop 1', { t: 'drop', k, n: 1 }), self.inv[k] > 1 ? act('Drop all', { t: 'drop', k, n: self.inv[k] }) : ''))) : h('p', {}, 'It is empty. Chop trees, break rocks, pick berries or hunt.'),
    h('h2', {}, 'Things to make'), h('ul', { className: 'rows' }, ...Object.entries(TOOLS).map(([k, t]) => h('li', {}, h('span', {}, h('b', {}, t.name[0].toUpperCase() + t.name.slice(1)), h('small', {}, ` ${t.about}`)), self[k] ? h('small', {}, 'You have one') : act(`Make: ${costs(t.cost)}`, { t: 'make', k }, !Object.entries(t.cost).every(([i, n]) => has(i, n))))))]
}
// ---------- clothes ----------
const swatches = (slot, on) => h('div', { className: 'dyes', role: 'group', ariaLabel: `${SLOTS[slot]} colour` }, ...DYES.map((c, i) => h('button', { type: 'button', ariaLabel: `Colour ${i + 1}`, ariaPressed: String(i === on), style: `background:${c}`, onclick: () => { sfx.tick(); const now = trying?.[slot]; if (now) { trying = { ...trying, [slot]: [now[0], i] }; dressUp(); redraw() } else send({ t: 'wear', slot, k: self.look.wear[slot][0], c: i }) } })))
const wearing = () => { const w = warmth(self.look.wear), t = E.temperature(self.d, E.height(self.d, world), world.physics), f = feels({ t, wind: room ? 0 : sky.speed, wet: self.wet, wear: self.look.wear, sheltered: !!room }); return `It is ${Math.round(t)} °C here. Your clothes add ${w} °C${self.wet > 0.2 ? ', but they are wet' : ''}. ${f < 5 ? 'That is too cold for you.' : f > HOT ? 'That is too warm for you.' : 'You are comfortable.'}` }
function showWardrobe() {
  return ['Your clothes', h('p', {}, wearing()), ...Object.entries(SLOTS).flatMap(([slot, title]) => {
    const on = self.look.wear[slot], mine = Object.keys(WEAR).filter((k) => WEAR[k].slot === slot && (!WEAR[k].price || self.owns.includes(k)))
    if (!mine.length) return []
    return [h('h2', {}, title), h('div', { className: 'chips' }, ...(MUST.includes(slot) ? [] : [h('button', { type: 'button', className: 'small', ariaPressed: String(!on), onclick: () => { sfx.cloth(); send({ t: 'wear', slot }) } }, 'None')]),
      ...mine.map((k) => h('button', { type: 'button', className: 'small', ariaPressed: String(on?.[0] === k), title: doesWhat(k), onclick: () => { ['jacket', 'coat', 'hoodie', 'boots'].includes(k) ? sfx.zip() : sfx.cloth(); send({ t: 'wear', slot, k, c: on?.[1] ?? 7 }) } }, WEAR[k].name))), on ? swatches(slot, on[1]) : '']
  }), h('p', {}, 'Clothes shops in every city, and the shop in every village, sell more.')]
}
function showClothes() {
  if (!room) return ['Closed', h('p', {}, 'Go back inside to buy something.')]
  return ['Clothes', h('p', {}, `You have ${self.coins} coins. ${wearing()}`), ...Object.entries(SLOTS).flatMap(([slot, title]) => [h('h2', {}, title), h('ul', { className: 'rows' }, ...Object.keys(WEAR).filter((k) => WEAR[k].slot === slot && WEAR[k].price).map((k) => {
    const on = trying?.[slot]?.[0] === k, c = trying?.[slot]?.[1] ?? self.look.wear[slot]?.[1] ?? 7
    return h('li', { className: on ? 'on' : '' }, h('span', {}, h('b', {}, WEAR[k].name), h('small', {}, ` ${doesWhat(k)}`)), self.owns.includes(k) ? h('small', {}, 'Yours') : '',
      self.owns.includes(k) ? act('Wear', { t: 'wear', slot, k, c }) : act(on ? 'Take off' : 'Try on', () => { sfx.cloth(); trying = { ...trying }; if (on) delete trying[slot]; else trying[slot] = [k, c]; dressUp(); redraw() }), self.owns.includes(k) ? '' : act(`Buy: ${WEAR[k].price} coins`, { t: 'shop', do: 'wear', k, c }, self.coins < WEAR[k].price), on ? swatches(slot, c) : '')
  }))]), act('Change what you are wearing', () => openSheet(showWardrobe))]
}
function showJobs() {
  return ['Work', h('p', {}, job ? 'You already have a job.' : 'Take one. A tip waits for the quick and the careful.'), h('ul', { className: 'rows' }, ...board.map(([text, pay], i) => h('li', {}, h('span', {}, text), act(`Take it: ${pay} coins`, () => { send({ t: 'job', i }); closeSheet() }, !!job)))),
    h('p', {}, 'There are other ways to earn: sell gold, pearls, wool, milk, fish and hides in any shop, photograph animals with P, or help the people you meet.')]
}
$('job').onclick = () => {}
function snap() { // photograph the animal you are looking at
  if (me.god || self.dead || car && !seat) return
  const q = [...beings.values()].filter((x) => x.type === 'animal' && !x.dead && metres(x.d, self.d) < 45 && Math.abs(Math.atan2(Math.sin(E.bearingTo(self.d, x.d) - self.yaw), Math.cos(E.bearingTo(self.d, x.d) - self.yaw))) < 0.42).sort((a, b) => metres(a.d, self.d) - metres(b.d, self.d))[0]
  if (q) send({ t: 'snap', id: q.id }); else { sfx.shutter(); note('No animal in the picture. Get within 45 metres and look at it.') }
}
function showTasks() {
  return ['Things to do', h('p', {}, `Each one pays coins. You have ${self.coins}.`), h('ul', { className: 'rows' }, ...TASKS.map(([k, text, goal, coins]) => { const n = Math.min(goal, self.did[k] ?? 0); return h('li', { className: n >= goal ? 'done' : '' }, h('span', {}, text, h('div', { className: 'bar' }, h('i', { style: `transform:scaleX(${n / goal})` }))), h('small', {}, n >= goal ? 'Done' : goal >= 500 ? `${Math.round(n)} of ${goal} m` : `${n} of ${goal}`), h('b', {}, `${coins} coins`)) }))]
}
function showShop() {
  if (!room) return ['Closed', h('p', {}, 'Go back inside to buy something.')]
  const sell = Object.keys(ITEMS).filter((k) => has(k))
  return [room.kind === 'cafe' ? 'Café' : 'Shop', h('p', {}, `You have ${self.coins} coins and ${Math.max(0, self.most - self.kg).toFixed(1)} kg of room.`), h('ul', { className: 'rows' }, ...GOODS[room.kind].map((k) => h('li', {}, h('span', {}, h('b', {}, TOOLS[k]?.name ?? nameItem(k)), h('small', {}, ` ${TOOLS[k]?.about ?? (k === 'fuel' ? 'Fills a tank' : 'Fills you up')}`)), self[k] ? h('small', {}, 'You have one') : act(`Buy: ${PRICE[k]} coins`, { t: 'shop', do: 'buy', k }, self.coins < PRICE[k])))),
    ...(room.kind === 'shop' ? [h('h2', {}, 'Sell'), sell.length ? h('ul', { className: 'rows' }, ...sell.map((k) => h('li', {}, h('span', {}, h('b', {}, self.inv[k]), ' ' + nameItem(k), h('small', {}, ` ${ITEMS[k].sell} each`)), act('Sell 1', { t: 'shop', do: 'sell', k, n: 1 }), act('Sell all', { t: 'shop', do: 'sell', k, n: self.inv[k] })))) : h('p', {}, 'You have nothing to sell yet.')] : [])]
}
function showTrips() { const c = E.nearestCity(self.d); return ['Where to?', h('p', {}, `Roads lead from ${c.name} to these places.`), h('div', { className: 'choices' }, ...E.neighbours(c).map((n) => act(`${n.name}, ${far(metres(n.d, c.d))}`, () => { send({ t: 'taxi', id: n.id }); closeSheet() })))] }
let facing = null
function talkTo(m) {
  facing = m
  const deal = (what) => ({ t: 'deal', id: m.id, do: what })
  if (redraw?.of === showTalk) return redraw()
  function showTalk() {
    const b = facing, [k, n, coins] = b.want, say = (w) => ({ t: 'deal', id: b.id, do: w })
    return [b.name, h('p', {}, `${b.about} ${b.like >= 6 ? 'A close friend who will defend you.' : b.like >= 2 ? 'A friend who will defend you.' : b.like ? 'Knows you a little.' : 'Doesn’t know you yet.'}`),
      h('div', { className: 'choices' }, act('Say hello', say('hello')), act(b.follows ? 'Wait here' : 'Follow me', say(b.follows ? 'stay' : 'follow')), act(has(k, n) ? `Give ${n} ${nameItem(k)} for ${coins} coins` : `Do you need anything? (${n} ${nameItem(k)})`, say('favour')), b.deal ? act(`Buy ${b.deal.n} ${nameItem(b.deal.k)} for ${b.deal.coins} coins`, say('buy'), self.coins < b.deal.coins) : '', act('Share some food', say('feed'), !['steak', 'grilled', 'bread', 'berries'].some((i) => has(i))), act('What do you do?', say('about')), act('Tell me about this place', say('place')), act('Any advice?', say('advice')), act('Tell me a joke', say('joke')), act('Dance with me', say('dance')), act('Race me!', say('race')))]
  }
  openSheet(showTalk)
}

const fingers = new Map(), view = $('view')
let painting = false, painted = 0, pinch = 0, moved = 0
function pointOnEarth(e) { // where on the ground god is pointing
  const w = innerWidth, h = innerHeight, ray = new THREE.Vector3((e.clientX / w) * 2 - 1, 1 - (e.clientY / h) * 2, 0.5).unproject(camera).normalize().toArray()
  let r = R
  for (let i = 0; i < 5; i++) {
    const b = E.dot(O, ray), c = E.dot(O, O) - r * r, q = b * b - c
    if (q < 0) return null
    const t = -b - Math.sqrt(q)
    if (t < 0) return null
    const d = E.unit(O.map((v, k) => v + ray[k] * t))
    r = R + Math.max(E.height(d, world), E.water(d, world))
    if (i === 4) return d
  }
}
const brush = () => Math.round(15 * 200 ** +$('brush').value)
function useTool(e, first) {
  const d = pointOnEarth(e), now = performance.now()
  if (!d) return false
  if (!first && (now - painted < 140 || tool === 'seed' || tool === 'bolt')) return true
  painted = now
  if (tool === 'raise' || tool === 'lower') send({ t: 'edit', d, r: brush(), a: (tool === 'raise' ? 1 : -1) * clamp(brush() / 40, 0.6, 5) })
  else send({ t: tool, d })
  return true
}
view.addEventListener('pointerdown', (e) => {
  sfx.startAudio(); document.activeElement?.blur()
  if (locked()) return
  if (eye.inside && mouse && e.pointerType === 'mouse' && !me?.god) return grab()
  view.setPointerCapture(e.pointerId); fingers.set(e.pointerId, [e.clientX, e.clientY]); moved = 0
  painting = !!me?.god && tool !== 'look' && e.button === 0 && fingers.size === 1 && useTool(e, true)
})
view.addEventListener('pointermove', (e) => {
  const was = fingers.get(e.pointerId)
  if (!was) return
  const dx = e.clientX - was[0], dy = e.clientY - was[1]
  moved += Math.abs(dx) + Math.abs(dy)
  fingers.set(e.pointerId, [e.clientX, e.clientY])
  if (fingers.size === 2) { const [p, r] = [...fingers.values()], gap = Math.hypot(p[0] - r[0], p[1] - r[1]); if (pinch) zoom(pinch / gap); pinch = gap; painting = false; return }
  if (painting) return void useTool(e)
  if (me?.god) { const k = Math.min(god.h, 90_000) * 0.0016; god.d = E.walk(god.d, Math.atan2(-dx, dy), Math.hypot(dx, dy) * k); if (Math.abs(god.d[1]) > 0.985) god.d = E.unit([god.d[0], Math.sign(god.d[1]) * 0.985 * Math.hypot(god.d[0], god.d[2]) / 0.1725, god.d[2]]) }
  else if (me) turnView(dx, dy)
})
// First person or third person: on foot, in the water and in any vehicle.
function turnView(dx, dy) { self.yaw += dx * (eye.inside ? 0.0042 : 0.0058); if (eye.inside) eye.tilt = clamp(eye.tilt + dy * 0.0036, -1.25, 1.35); else eye.pitch = clamp(eye.pitch + dy * 0.004, -0.5, 1.4) }
const locked = () => document.pointerLockElement === view, mouse = matchMedia('(pointer: fine)').matches
const grab = () => { try { view.requestPointerLock?.()?.catch?.(() => {}) } catch { /* not allowed here */ } }
function changeView(to = !eye.inside) {
  eye.inside = to; eye.at = null; if (to) { self.yaw = car ? car.b : self.b; eye.tilt = 0.05; if (mouse) grab() } else if (locked()) document.exitPointerLock()
  for (const el of [$('viewOn'), $('viewKey')]) if (el) el.textContent = to ? 'Third person' : 'First person'
  try { localStorage.setItem('earth2-view', to ? 'inside' : 'behind') } catch { /* private mode */ }
}
document.addEventListener('mousemove', (e) => { if (locked()) turnView(clamp(e.movementX, -120, 120), clamp(e.movementY, -120, 120)) })
document.addEventListener('mousedown', (e) => { if (locked() && e.button === 0) use() })
for (const k of ['pointerup', 'pointercancel']) view.addEventListener(k, (e) => { if (k === 'pointerup' && moved < 7 && !me?.god && e.pointerType === 'mouse') use(); fingers.delete(e.pointerId); painting = false; pinch = 0 })
view.addEventListener('contextmenu', (e) => e.preventDefault())
function zoom(k) { if (me?.god) god.h = clamp(god.h * k, 12, 190_000); else eye.dist = clamp(eye.dist * k, 2.2, 22) }
view.addEventListener('wheel', (e) => { e.preventDefault(); zoom(Math.exp(e.deltaY * 0.0014)) }, { passive: false })

const st = $('stick')
const steer = (e) => {
  const r = st.getBoundingClientRect(), x = (e.clientX - r.left - r.width / 2) / 44, y = (e.clientY - r.top - r.height / 2) / 44, l = Math.max(1, Math.hypot(x, y))
  stick.x = x / l; stick.y = -y / l
  st.firstChild.style.transform = `translate(${stick.x * 36}px, ${-stick.y * 36}px)`
}
st.onpointerdown = (e) => { sfx.startAudio(); st.setPointerCapture(e.pointerId); steer(e) }
st.onpointermove = (e) => st.hasPointerCapture(e.pointerId) && steer(e)
st.onpointerup = st.onpointercancel = () => { stick.x = stick.y = 0; st.firstChild.style.transform = '' }
$('jump').onpointerdown = () => { jumping = true; wings() }; $('jump').onpointerup = $('jump').onpointercancel = () => (jumping = false)
$('use').onclick = () => use()

// ---------- buttons and panels ----------
function button(parent, text, click) { const el = document.createElement('button'); el.type = 'button'; el.textContent = text; el.onclick = () => click(el); parent.append(el); return el }
for (const [text, n] of MOVES) button($('deeds'), text, (el) => { self.act = n; self.actUntil = performance.now() + (n === 8 ? 3000 : n === 11 ? 8000 : 600_000); el.blur() })
$('viewOn').onclick = $('viewKey').onclick = (e) => { changeView(); e.currentTarget.blur() }
try { if (localStorage.getItem('earth2-view') === 'inside') setTimeout(() => { eye.inside = true; $('viewOn').textContent = $('viewKey').textContent = 'Third person' }) } catch { /* private mode */ }
button($('deeds'), 'Photo', (el) => { snap(); el.blur() })
button($('deeds'), 'Throw a stone', (el) => { toss(0.7); el.blur() })
for (const [k, text] of PLACES) button($('deeds'), text, (el) => { if (!car) send({ t: 'place', k, d: E.walk(self.d, self.b, 2) }); el.blur() })
$('eat').onclick = (e) => { send({ t: 'eat' }); e.currentTarget.blur() }; $('bagOpen').onclick = (e) => { toggle(showBag); e.currentTarget.blur() }; $('todo').onclick = (e) => { toggle(showTasks); e.currentTarget.blur() }
$('respawn').onclick = () => send({ t: 'respawn' })
function meter(id, v, word) { const el = $(id); el.className = 'bar big' + (v < 30 ? ' low' : v < 60 ? ' mid' : ''); el.firstChild.style.transform = `scaleX(${v / 100})`; el.lastChild.textContent = `${v} ${word}`; el.setAttribute('aria-valuenow', v) }
function drawBag() { meter('health', self.hp, 'health'); meter('hunger', self.food, self.food < 30 ? 'hungry' : 'food'); $('purse').textContent = `${self.coins} coins`; $('bagOpen').textContent = `Bag ${Math.round(self.kg)}/${self.most} kg` }
for (const [k, text] of HANDS) {
  const el = button($('tools'), text, () => { tool = k; for (const o of $('tools').children) o.setAttribute('aria-pressed', o === el); $('brushRow').hidden = !['raise', 'lower'].includes(k) })
  el.setAttribute('aria-pressed', k === tool)
}
$('brushRow').hidden = true
$('brush').oninput = () => ($('brushOut').textContent = brush() * 2 + ' m'); $('brush').oninput()
for (const [form, input, type] of [['chat', 'chatText', 'chat'], ['say', 'sayText', 'say']]) $(form).onsubmit = (e) => { e.preventDefault(); const m = $(input).value.trim(); if (m) send({ t: type, m }); $(input).value = ''; $(input).blur() }
$('voices').checked = sfx.voicesOn(); $('voices').onchange = (e) => sfx.setVoices(e.target.checked)
$('shiny').checked = reflecting; $('shiny').onchange = (e) => { reflecting = e.target.checked; air.shine.value = reflecting ? 1 : 0; try { localStorage.setItem('earth2-reflections', reflecting ? 'on' : 'off') } catch { /* private mode */ } }
$('sex').onchange = (e) => { self.look.sex = +e.target.value; dressUp(); send({ t: 'look', sex: self.look.sex }); e.target.blur() }
$('around').value = sfx.getAround(); $('around').oninput = (e) => sfx.setAround(+e.target.value)
addEventListener('click', (e) => { if (e.target.closest?.('button')) sfx.tick() })
$('wardrobe').onclick = (e) => { toggle(showWardrobe); e.currentTarget.blur() }
$('volume').value = sfx.getVolume(); $('volume').oninput = (e) => sfx.setVolume(+e.target.value)
function sure(el, ask, go) { // buttons that cannot be undone ask once more, in place
  const text = el.textContent
  let t
  el.onclick = () => {
    if (el.classList.contains('sure')) { clearTimeout(t); el.classList.remove('sure'); el.textContent = text; return go() }
    el.classList.add('sure'); el.textContent = ask
    t = setTimeout(() => { el.classList.remove('sure'); el.textContent = text }, 5000)
  }
}
sure($('remake'), 'Everything people built will be lost. Do it', () => send({ t: 'remake' }))
const goodbye = async (path) => { ended = true; const r = await post(path); ws.close(); location.href = r.next ?? login }
sure($('forget'), 'Delete for good', () => goodbye('/api/forget'))
$('logout').onclick = () => goodbye('/api/logout')
function drawSliders() {
  for (const [k, [name, show]] of Object.entries(SLIDERS)) {
    let input = $('p-' + k)
    if (!input) {
      const label = document.createElement('label'), out = document.createElement('output')
      input = Object.assign(document.createElement('input'), { type: 'range', id: 'p-' + k, min: E.PHYSICS[k].min, max: E.PHYSICS[k].max, step: E.PHYSICS[k].step })
      input.oninput = () => (out.textContent = show(+input.value)); input.onchange = () => send({ t: 'physics', k, v: +input.value })
      label.append(name, out, input); $('sliders').append(label)
    }
    input.value = world.physics[k]; input.previousElementSibling.textContent = show(world.physics[k])
  }
}
const far = (m) => (m < 1000 ? Math.round(m) + ' m' : (m / 1000).toFixed(m < 10_000 ? 1 : 0) + ' km')
$('companyToggle').onclick = (e) => { const open = $('companyBody').hidden; $('companyBody').hidden = !open; e.currentTarget.setAttribute('aria-expanded', open) }
let listed = ''
function listPeople() {
  const n = roster.length
  $('count').textContent = (me.god ? `${n} human${n === 1 ? '' : 's'}` : n ? `You and ${n} other${n > 1 ? 's' : ''}` : 'Just you') + (botCount ? `, ${botCount} bots` : '')
  const key = roster.map((p) => p[0] + muted.has(p[0])).join()
  if (key !== listed) {
    listed = key
    $('people').replaceChildren(...roster.map(([id, name]) => {
      const li = document.createElement('li'), who = document.createElement('span'), m = document.createElement('small')
      li.dataset.id = id; who.textContent = name
      li.append(who, m)
      if (me.god) { button(li, 'See', () => { god.d = E.unit(roster.find((p) => p[0] === id)?.slice(2) ?? god.d); god.h = 60 }).className = 'quiet'; const el = button(li, 'Remove', () => {}); el.className = 'quiet'; sure(el, 'Sure?', () => send({ t: 'remove', id })) }
      else button(li, muted.has(id) ? 'Unmute' : 'Mute', () => { muted.has(id) ? muted.delete(id) : muted.add(id); listPeople() }).className = 'quiet'
      return li
    }))
  }
  if (!me.god) for (const li of $('people').children) { const p = roster.find((q) => q[0] === li.dataset.id); if (p) li.children[1].textContent = far(metres(E.unit(p.slice(2)), self.d)) }
}

// ---------- the map ----------
const MAPC = [[47, 111, 178], [240, 245, 248], [170, 180, 145], [82, 128, 86], [102, 165, 84], [152, 192, 96], [226, 189, 124], [58, 138, 60], [196, 181, 98]]
let mapped = false, chosen = null
for (const c of [...E.CITIES].sort((a, b) => a.name.localeCompare(b.name))) $('mapList').append(new Option(c.kind === 'village' ? `${c.name} (village)` : c.name, c.id))
function choose(id) { chosen = id; $('mapList').value = id; for (const b of $('mapPins').querySelectorAll('button')) b.setAttribute('aria-pressed', +b.dataset.id === id) }
$('mapList').onchange = (e) => choose(+e.target.value)
function openMap() {
  if (locked()) document.exitPointerLock()
  $('map').hidden = !$('map').hidden
  if ($('map').hidden) return
  if (!mapped) {
    mapped = true
    const c = $('mapView'), g = c.getContext('2d'), img = g.createImageData(c.width, c.height)
    for (let y = 0, i = 0; y < c.height; y++) for (let x = 0; x < c.width; x++, i += 4) { const p = MAPC[E.mapPixel((x + 0.5) / c.width, (y + 0.5) / c.height)]; img.data[i] = p[0]; img.data[i + 1] = p[1]; img.data[i + 2] = p[2]; img.data[i + 3] = 255 }
    g.putImageData(img, 0, 0)
    const trace = (l) => { g.beginPath(); let was = null; l.forEach((p) => { const [la, lo] = E.toLatLon(p.d), x = ((lo + 180) / 360) * c.width; g[was !== null && Math.abs(x - was) < 90 ? 'lineTo' : 'moveTo'](x, ((90 - la) / 180) * c.height); was = x }); g.stroke() }
    g.strokeStyle = '#3f8fc0'; g.lineWidth = 1.6; for (const r of E.rivers) trace(r.points)
    g.strokeStyle = '#4b3b52'; g.lineWidth = 1.2
    for (const r of E.roads) { g.beginPath(); r.points.forEach((p, i) => { const [la, lo] = E.toLatLon(p.d); g[i ? 'lineTo' : 'moveTo'](((lo + 180) / 360) * c.width, ((90 - la) / 180) * c.height) }); g.stroke() }
  }
  const at = (d) => { const [la, lo] = E.toLatLon(d); return `left:${((lo + 180) / 360) * 100}%;top:${((90 - la) / 180) * 100}%` }
  $('mapPins').replaceChildren(...E.CITIES.map((c) => { const b = document.createElement('button'); b.type = 'button'; b.className = c.kind; b.title = c.name; b.dataset.id = c.id; b.setAttribute('aria-label', c.name); b.style.cssText = at(c.d); b.onclick = () => choose(c.id); b.ondblclick = goThere; return b }),
    ...roster.map((p) => { const i = document.createElement('i'); i.title = p[1]; i.style.cssText = at(E.unit(p.slice(2))); return i }), ...(me.god ? [] : [(() => { const i = document.createElement('i'); i.className = 'me'; i.title = 'You'; i.style.cssText = at(self.d); return i })()]))
  choose(chosen ?? E.nearestCity(me.god ? god.d : self.d).id)
}
function goThere() { $('map').hidden = true; if (me.god) { god.d = E.CITIES[chosen].d.slice(); god.h = 260 } else send({ t: 'travel', id: chosen }) }
$('mapOpen').onclick = $('godMap').onclick = openMap; $('mapClose').onclick = () => ($('map').hidden = true); $('mapGo').onclick = goThere

// ---------- telling the server where you are ----------
let lastSent = ''
setInterval(() => {
  if (!me || !world) return
  if (me.god) return send({ t: 'eye', d: god.d.map((v) => +v.toFixed(6)), h: Math.round(god.h) })
  if (self.dead || (car && seat)) return
  const x = car ?? self, doing = car ? 7 : self.act && performance.now() < self.actUntil && self.doing < 2 ? self.act : self.doing
  const m = { t: 'mv', d: x.d.map((v) => +v.toFixed(8)), b: +(x.b % 6.2832).toFixed(3), y: +x.y.toFixed(2), s: self.fishing && doing === 0 ? 12 : Math.min(14, doing), ...(car ? { v: +car.v.toFixed(1) } : {}) }
  const s = JSON.stringify(m)
  if (s !== lastSent) { lastSent = s; send(m) }
}, 200)
setInterval(() => send({ t: 'ping' }), 20000)

let wheelTick = 0, jobTick = 0, aside = 0, forced = null, glare = 0, wasIn = null, quarter = 0, surround = {}
setInterval(() => { // slow things, four times a second
  if (!me || !world || !terrain) return
  const d = me.god ? god.d : car?.d ?? self.d, low = !me.god || god.h < 400, h = E.height(d, world), t = E.temperature(d, h, world.physics), bio = E.climateAt(d), c = E.cityAt(d, 12), up = E.dot(d, sun)
  target = look(); drawOffers(); if (job && ++jobTick % 4 === 0) drawJob(); if (low) life?.look(d, world); if (low && !me.god) terrain.furnish(d, self.y); else if (me.god) terrain.furnish([0, 1, 0], 0)
  const say = self.dead || car ? '' : target?.say ?? ''
  $('hint').hidden = !say; $('hint').textContent = say; $('use').textContent = { take: 'Take', kick: 'Kick' }[target?.do] ?? 'Hit'
  if (!room !== !wasIn) { wasIn = room; sfx.door(room && room.kind !== 'home') }
  { const w = self.warm ?? 100, el = $('warmth'); el.hidden = me.god || w > 97; el.firstChild.style.transform = `scaleX(${w / 100})`; el.className = 'bar big warmth' + (w < 25 ? ' low' : ''); if (w < 45 && !me.god && !self.dead && Math.random() < 0.12) sfx.shiver() }
  { const a = Math.round(self.air ?? 100), el = $('breath'); el.hidden = me.god || !!car || a > 98; el.firstChild.style.transform = `scaleX(${a / 100})`; el.className = 'bar big breath' + (a < 25 ? ' low' : '') }
  $('speed').hidden = !(car || self.glide); document.body.classList.toggle('riding', !!car || !!self.glide)
  if (self.glide) { $('speed').textContent = Math.round(self.speed * 3.6); const s = document.createElement('small'); s.textContent = `km/h, ${Math.max(0, Math.round(self.y - Math.max(E.height(self.d, world), world.physics.sea)))} m up, ${self.vy > 0.2 ? 'rising' : 'sinking'}`; $('speed').append(s) }
  if (car) { $('speed').textContent = Math.round(Math.abs(car.v) * 3.6); const s = document.createElement('small'); s.textContent = !ENGINE(car.k) ? 'km/h' : `km/h, fuel ${car.fuel ?? 100}%${(car.fuel ?? 100) < 25 ? ` (station ${far(metres(E.nextStation(car.d).d, car.d))} ${compass(E.bearingTo(car.d, E.nextStation(car.d).d))})` : ''}${car.flat ? ', flat tyre' : ''}${car.hp < 45 ? ', engine trouble' : car.hp < 100 ? `, condition ${car.hp}%` : ''}`; $('speed').append(s) }
  if (!me.god) {
    $('biome').textContent = room && !car ? (room.storey ? `Floor ${room.storey + 1}` : { shop: 'Shop', cafe: 'Café', clinic: 'Clinic', wear: 'Clothes shop', home: 'Home' }[room.kind]) + ', ' + c?.name : c ? c.name : wetness(d, world) > 0.3 ? (E.water(d, world) > world.physics.sea + 0.02 ? 'River' : 'Sea') : t < -4 ? 'Snow' : E.BIOMES[bio]
    const [la, lo] = E.toLatLon(d)
    $('weather').textContent = `${Math.round(t)} °C${sky.rain > 0.15 ? (sky.snow ? ', snow' : sky.rain > 0.75 ? ', storm' : ', rain') : sky.speed > 8 ? ', windy' : ''}, ${Math.abs(la).toFixed(1)}° ${la < 0 ? 'S' : 'N'} ${Math.abs(lo).toFixed(1)}° ${lo < 0 ? 'W' : 'E'}${self.wet > 0.35 ? '. Your clothes are wet' : ''}`
  }
  sky = weather(d, (Date.now() + lag) / 1000, world); if (forced) sky = { ...sky, ...forced, v: E.heading(d, sky.dir).map((x) => x * (forced.speed ?? sky.speed)) }
  if (low && sky.rain > 0.8 && !sky.snow && Math.random() < 0.02) { const far = 300 + Math.random() * 1500; setTimeout(() => sfx.thunder(clamp(1 - far / 2000, 0.1, 0.7)), far * 2.9); if (!calm) glare = 1 }
  let sea = 0, river = 0
  if (low && ++quarter % 4 === 1) { for (let i = 0; i < 12; i++) { const m = i < 6 ? 25 : 80; const q = E.walk(d, i * 1.047, m), l = E.water(q, world); if (E.height(q, world) < l) { if (l > world.physics.sea + 0.02) river = Math.max(river, i < 6 ? 1 : 0.5); else sea = Math.max(sea, i < 6 ? 1 : 0.5) } } surround.sea = sea; surround.river = river }
  const coast = surround.sea > 0.4, place = c ? c.kind : coast ? 'shore' : t < -3 ? 'cold' : { [E.JUNGLE]: 'jungle', [E.FOREST]: 'wood', [E.TAIGA]: 'wood', [E.DESERT]: 'dry', [E.ICE]: 'cold', [E.TUNDRA]: 'cold', [E.OCEAN]: 'none' }[bio] ?? 'plain'
  const wooded = { [E.JUNGLE]: 1, [E.FOREST]: 0.8, [E.TAIGA]: 0.6 }[bio] ?? 0.12
  Object.assign(surround, { wind: low ? clamp(sky.speed / 22 + h / 60 + ({ [E.DESERT]: 0.35, [E.ICE]: 0.6, [E.TUNDRA]: 0.5 }[bio] ?? 0.1), 0, 1) : 0.4, town: c?.kind === 'city' && low ? 1 : 0, trees: c || !low ? 0 : wooded, rain: low && !sky.snow ? sky.rain : 0, room: me.god || car ? null : room?.kind ?? null, stoneCity: c?.kind === 'city' && low ? 1 : 0, place: low ? place : 'none', high: low ? smooth(35, 80, (me.god ? 0 : self.y)) : 0, under: !!self.under && !me.god, night: up < -0.05 ? 1 : 0 })
  if (!low) surround.sea = 0
}, 250)

// ---------- lightning ----------
let bolt = null
function strike(d) {
  if (bolt) scene.remove(bolt)
  const up = new THREE.Vector3(...d), pts = [], base = Math.max(E.height(d, world), world.physics.sea)
  for (let i = 0; i <= 10; i++) pts.push(up.clone().multiplyScalar(i * 14).add(new THREE.Vector3().randomDirection().multiplyScalar(i ? 4 : 0)))
  bolt = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0), 60, 0.5, 5), new THREE.MeshBasicMaterial({ color: '#fdf6ff', fog: false }))
  bolt.userData.P = spot(d, base); bolt.until = performance.now() + 420
  scene.add(bolt)
  const m = metres(d, me.god ? god.d : self.d)
  if (m < 2500) setTimeout(() => sfx.thunder(clamp(1 - m / 2500, 0.1, 1)), Math.min(4000, m * 2.9)) // sound takes its time
  if (!me.god && !calm && m < 600) $('flash').animate([{ opacity: 0.5, background: '#fff' }, { opacity: 0, background: '#fff' }], 450)
}

// ---------- names, health bars and speech above things ----------
const tmp = new THREE.Vector3()
function label(q, at, up, t) { // what someone is saying, above their head; names and health stay off the world
  const talking = q.says && t < q.saysUntil && !muted.has(q.id) && Math.hypot(at[0] - O[0], at[1] - O[1], at[2] - O[2]) < 90
  if (!talking) { if (q.tag) q.tag.hidden = true; return }
  if (!q.tag) { q.tag = document.createElement('div'); q.tag.className = 'tag'; q.saysEl = document.createElement('q'); q.tag.append(q.saysEl); $('labels').append(q.tag) }
  const d = E.unit(at)
  tmp.set(at[0] + d[0] * up - O[0], at[1] + d[1] * up - O[1], at[2] + d[2] * up - O[2]).project(camera)
  q.tag.hidden = tmp.z > 1 || Math.abs(tmp.x) > 1.2
  if (q.tag.hidden) return
  q.tag.style.transform = `translate(${((tmp.x + 1) / 2) * innerWidth}px, ${((1 - tmp.y) / 2) * innerHeight}px) translate(-50%, -100%)`
  if (q.saysEl.textContent !== q.says) q.saysEl.textContent = q.says
}

// ---------- every frame ----------
const mats = new THREE.Matrix4(), tilt = new THREE.Matrix4()
const HERE = [0, 0, 0]
function pose(obj, d, b, y, pitch = 0, roll = 0) { // place something, measured from the camera
  upright(d, b, 0, 1, HERE, mats)
  if (pitch) mats.multiply(tilt.makeRotationX(-pitch))
  if (roll) mats.multiply(tilt.makeRotationZ(roll))
  const p = spot(d, y)
  mats.setPosition(p[0] - O[0], p[1] - O[1], p[2] - O[2])
  obj.matrixAutoUpdate = false; obj.matrix.copy(mats)
  return p
}
// Where something stands, as a matrix measured from the centre of the Earth; `settle` shows it from the camera.
function stand(d, b, y, pitch = 0, roll = 0) { const M = new THREE.Matrix4(); upright(d, b, 0, 1, HERE, M); if (pitch) M.multiply(tilt.makeRotationX(-pitch)); if (roll) M.multiply(tilt.makeRotationZ(roll)); return M.setPosition(...spot(d, y)) }
function settle(obj, M) { const e = obj.matrix.copy(M).elements; e[12] -= O[0]; e[13] -= O[1]; e[14] -= O[2]; obj.matrixAutoUpdate = false; return [M.elements[12], M.elements[13], M.elements[14]] }
const big = new THREE.Matrix4(), PEDAL = 5.4
// A vehicle: how it turns, leans and rolls this frame.
function drivePose(q, dt, t) {
  const mine = q === car && !seat, v = VEHICLES[q.k], pace = mine ? q.v : q.pace ?? 0, turnRate = q.lastB === undefined ? 0 : clamp(Math.atan2(Math.sin(q.b - q.lastB), Math.cos(q.b - q.lastB)) / Math.max(dt, 0.004), -3, 3); q.lastB = q.b
  if (!mine) { q.rate = (q.rate ?? 0) + (turnRate - (q.rate ?? 0)) * Math.min(1, dt * 6); q.steer = clamp(Math.atan((q.rate * v.base) / Math.max(2, Math.abs(pace))), -0.6, 0.6); const to = v.two || q.k === 'horse' ? Math.atan((pace * q.rate) / 9.81) * (q.k === 'horse' ? 0.4 : 1) : 0; q.lean = (q.lean ?? 0) + (clamp(to, -0.9, 0.9) - (q.lean ?? 0)) * Math.min(1, dt * 6) }
  if (v.two) { const rest = Math.abs(pace) < 0.6 && !q.over ? (q.manned > t - 400 ? -0.075 : -0.14) : 0; q.prop = (q.prop ?? rest) + (rest - (q.prop ?? rest)) * Math.min(1, dt * 5) } // on a foot, or on its stand
  if (q.k === 'bicycle' && Math.abs(pace) > 0.2 && (!mine || wants().y > 0.1)) q.crank = ((q.crank ?? 0) + (pace * dt * 6.2832) / PEDAL) % 6.2832
  posing(q); q.turned = (q.turned ?? 0) + ((q.over ? Math.PI : 0) - (q.turned ?? 0)) * Math.min(1, dt * 5)
  if (q.k === 'horse') { const sp = Math.abs(pace); animateAnimal(q.obj.userData.animal, dt, q.s === 6 ? 6 : sp > 7 ? 2 : sp > 0.4 ? 1 : 0) }
  q.M = stand(q.d, q.b, (q.y ?? 0) + Math.sin(q.turned / 2) * 1.35, mine ? q.pitch : slopeAt(q), (v.two || q.k === 'horse' ? q.lean ?? 0 : 0) + (q.prop ?? 0) + q.turned)
}
const footing = (y) => (A) => { const d = E.unit(A), y0 = y + 0.35; return R + Math.max(floorAt(d, y0, world)) }
// A person: gathers what the body needs to know, moves it, and says where it is.
function personPose(q, obj, dt, t, doing, more = {}) {
  const u = obj.userData, y = q.y ?? 0, v = more.v, ride = v && v.obj ? v : null
  q.wait = (q.wait ?? 0) + dt; const far_ = q !== self && metres(q.d, me.god ? god.d : self.d); if (far_ > 70 && q.M && q.wait < (far_ > 160 ? 0.12 : 0.05)) { if (ride) q.M = big.multiplyMatrices(ride.M, ride.obj.userData.body.matrix).clone().scale(tmp.setScalar(u.size)); return q.M } // far away, fewer steps will do
  const dt_ = q.wait; q.wait = 0
  if ((doing === 13) !== !!u.wing) wing(obj, doing === 13)
  const d = ride ? ride.d : q.d, b = ride ? ride.b : q.b, ahead = E.heading(d, b), up = d, floor = ride ? null : floorAt(d, y + 0.05, world), base = { dt: dt_, t, doing, P: spot(d, ride ? ride.y ?? 0 : y), up, ahead, side: E.cross(up, ahead), b, floor: footing(y), gravity: world.physics.gravity, high: ride ? 0 : y - floor, axe: u.holds === 'axe', ...more, v: Array.isArray(v) ? v : undefined }
  if (ride) {
    const body = ride.obj.userData.body, two = VEHICLES[ride.k].two, mine = ride === car && !seat, rig = rigOf(ride.k, more.n, ride.steer ?? 0, ride.crank ?? 0, ride.obj.userData.animal); body.updateMatrix(); ride.manned = t
    base.ride = { ...rig, drive: !more.n, v: Math.abs(mine ? ride.v : ride.pace ?? 0), lean: ride.lean ?? 0, steer: ride.steer ?? 0, lift: ride.lift ?? 0, gas: mine ? wants().y : 0.35, beat: ride.obj.userData.animal?.userData.stride }; void two
    base.doing = 7; moveBody(obj, base); q.M = (ride.k === 'horse' ? ride.M.clone() : new THREE.Matrix4().multiplyMatrices(ride.M, body.matrix)).scale(tmp.setScalar(u.size)); return q.M
  }
  moveBody(obj, base); q.M = stand(d, b, y).scale(tmp.setScalar(u.size)); return q.M
}
function posing(q) { // wheels turn and steer, and the body rides on its springs
  const v = q.obj.userData, dt = q.dt ?? 0, speed = q === car && !seat ? q.v : q.pace ?? 0; if (v.fork) { q.bar = (q.bar ?? 0) + ((q.steer ?? 0) - (q.bar ?? 0)) * Math.min(1, dt * 14); turnFork(v.fork, q.k, q.bar) } if (v.crank) v.crank.rotation.x = q.crank ?? 0; if (v.helm) v.helm.rotation.z = helmOf(q.steer ?? 0)
  for (const w of v.wheels) { w.spin.rotation.x += (speed * dt) / w.r; if (w.front && !v.fork) w.j.rotation.y += (-(q.steer ?? 0) * 0.8 - w.j.rotation.y) * Math.min(1, dt * 12) }
  if (q.k === 'horse' || !dt) return
  q.lag = (q.lag ?? 0) + (q.y - (q.lastY ?? q.y)); q.lastY = q.y; if (Math.abs(q.lag) > 0.5) q.lag = Math.sign(q.lag) * 0.5
  q.sv = (q.sv ?? 0) + (-q.lag * 190 - (q.sv ?? 0) * 15) * Math.min(0.03, dt); q.lag += q.sv * Math.min(0.03, dt); q.lift = clamp(-q.lag, -0.09, 0.09); v.body.position.y = q.lift
  v.body.rotation.x = q === car && !seat ? -(q.nod ?? 0) : 0; v.body.rotation.z = q === car && !seat && !VEHICLES[q.k].two ? q.lean ?? 0 : 0
}

const kicked = (b, v, d) => { if (performance.now() > (b.wait ?? 0)) { b.wait = performance.now() + 420; send({ t: 'kick', id: b.id, p: clamp(v / 9, 0.1, 1) }) } }
const compass = (b) => ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][Math.round((((b % 6.2832) + 6.2832) % 6.2832) / 0.7854) % 8]
const io = {
  choke: () => { sfx.hurt(); send({ t: 'choke' }) },
  kick: kicked, bump: () => { sfx.land('stone', 0.2); note('Ouch, the ceiling!') },
  jump: () => sfx.jump(), splash: (v) => sfx.splash(v),
  land: (v) => sfx.land(underfoot(), clamp((v - 3) / 12, 0, 1)),
  fall: (v, w) => send({ t: 'fall', v: +v.toFixed(2), w }),
}
const carIo = {
  roll: () => { car.tippedAt = performance.now(); sfx.bang(24, 1, 0); shake = 1; send({ t: 'roll' }); note('You rolled over! Press R to tip it upright.') },
  kick: kicked, cough: () => { sfx.cough(); smoke(spot(car.d, car.y + 1.1), 5) }, skid: () => { sfx.skid(sky.rain); if (Math.random() < 0.3) smoke(spot(E.walk(car.d, car.b, -1.6), car.y + 0.2), 1, 0.8) }, leap: () => sfx.jump(),
  crash: (v, id) => { sfx.bang(v, 1, 0); shake = Math.min(1, v / 18); if (v > 5) send({ t: 'crash', v: +v.toFixed(1), id }) },
  ram: (a, v) => { sfx.bang(v * 0.6, 0.9, 0); shake = 0.3; send({ t: 'ram', id: a.id, v: +v.toFixed(1) }) },
  bump: (v) => { sfx.bang(v * 0.6, 0.5, 0); shake = clamp(v / 25, 0, 0.6) }, fall: (v) => send({ t: 'fall', v: +v.toFixed(2) }),
  drown: (dt) => { drowned += dt; if (drowned > 1) { drowned = 0; send({ t: 'crash', v: 14 }) } },
}
// ---------- smoke ----------
const PUFFS = 90, puffs = [], cloud = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.3, 1), new THREE.MeshLambertMaterial({ color: '#9b9aa0', transparent: true, opacity: 0.42, depthWrite: false }), PUFFS)
cloud.frustumCulled = false; cloud.count = 0; scene.add(cloud)
function smoke(P, n = 1, size = 1) { for (let i = 0; i < n && puffs.length < PUFFS; i++) puffs.push({ P: P.map((v) => v + (Math.random() - 0.5) * 0.4), up: E.unit(P), age: 0, size: size * (0.7 + Math.random() * 0.6) }) }
const grow = new THREE.Matrix4()
function drift(dt) {
  for (let i = puffs.length - 1; i >= 0; i--) { const p = puffs[i]; p.age += dt; if (p.age > 2.4) { puffs.splice(i, 1); continue } for (let k = 0; k < 3; k++) p.P[k] += p.up[k] * dt * (1.3 - p.age * 0.3) }
  puffs.forEach((p, i) => { const s = p.size * (0.5 + p.age) * smooth(2.4, 1.5, p.age); cloud.setMatrixAt(i, grow.makeScale(s, s, s).setPosition(p.P[0] - O[0], p.P[1] - O[1], p.P[2] - O[2])) })
  cloud.count = puffs.length; cloud.instanceMatrix.needsUpdate = true
}
// ---------- rain and snow: streaks around the camera, slanted by the wind ----------
const DROPS = 1600, grey = new THREE.Color(), white = new THREE.Color('#fff')
const rain = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, wind: { value: new THREE.Vector2() }, much: { value: 0 }, snow: { value: 0 }, tint: { value: new THREE.Color('#cfe0ea') } },
  vertexShader: `#include <common>
    #include <logdepthbuf_pars_vertex>
    attribute float tail; uniform float t, much, snow; uniform vec2 wind; varying float a;
    void main(){ float speed = mix(15., 1.7, snow), y = 14. - mod(position.y * 14. + t * speed, 18.); vec2 drift = wind / speed; float len = mix(.55, .07, snow) * tail;
    vec2 xz = mod(position.xz * 22. - drift * y, 22.) - 11. + drift * len * (1. - snow * .8) + (snow > .5 ? vec2(sin(t * 1.3 + position.y * 40.), cos(t * 1.1 + position.x * 40.)) * .4 : vec2(0.));
    a = step(fract(position.x * 91.7 + position.z * 37.3), much) * mix(.5, .95, snow); gl_Position = projectionMatrix * modelViewMatrix * vec4(xz.x, y - 4. + len, xz.y, 1.);
    #include <logdepthbuf_vertex>
    }`,
  fragmentShader: `#include <logdepthbuf_pars_fragment>
    uniform vec3 tint; varying float a; void main(){
    #include <logdepthbuf_fragment>
    if (a < .01) discard; gl_FragColor = vec4(tint, a); }`,
}))
{ const p = [], tail = []; for (let i = 0; i < DROPS; i++) { const q = [Math.random(), Math.random(), Math.random()]; p.push(...q, ...q); tail.push(0, 1) } rain.geometry.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); rain.geometry.setAttribute('tail', new THREE.Float32BufferAttribute(tail, 1)) }
rain.frustumCulled = false; rain.visible = false; rain.renderOrder = 5; scene.add(rain)
function pour(d, s, over) {
  rain.visible = sky.rain > 0.03 && over < 500 && !(room && !me.god) && !self.under
  if (!rain.visible) return
  upright(d, 0, 0, 1, HERE, mats); mats.setPosition(0, 0, 0); rain.matrixAutoUpdate = false; rain.matrix.copy(mats)
  const u = rain.material.uniforms; u.t.value = s; u.much.value = sky.rain; u.snow.value = sky.snow ? 1 : 0; u.wind.value.set(-E.dot(sky.v, E.eastOf(d)), E.dot(sky.v, E.northOf(d)))
}
// A pillar of light marks the end of a race.
let flag = null
const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 60, 20, 1, true), new THREE.MeshBasicMaterial({ color: '#ffd34d', transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false }))
beam.visible = false; scene.add(beam)

let frames = 0, drowned = 0, shake = 0, stride = 0, last = performance.now(), solids = [], solidAt = 0, camGround = 0
const slope = new THREE.Vector3()

function frame(t) {
  requestAnimationFrame(frame)
  const dt = Math.min(0.1, (t - last) / 1000), s = t / 1000
  last = t
  if (!world || !me || !terrain) return
  phase = (phase + dt / world.physics.day) % 1
  Object.assign(sun, E.unit([Math.cos(phase * 6.2832), 0.2, Math.sin(phase * 6.2832)]))

  // everyone else
  for (const q of beings.values()) {
    if (q === car && seat === 0) continue
    // Positions arrive five times a second. Everything is shown a quarter of a second late, on the line between two of them,
    // so that it moves evenly instead of lurching from one message to the next.
    const was = q.d, jump = metres(q.d, q.to) > 60, at = t - 260, n = q.path.length; let i = n - 1
    while (i > 0 && q.path[i].at > at) i--
    const a = q.path[i], b = q.path[i + 1]
    if (jump) { q.d = q.to.slice(); q.b = q.toB; q.path = [{ at: t, d: q.to, b: q.toB, y: q.toY }] }
    else if (a && b) { const k = clamp((at - a.at) / Math.max(1, b.at - a.at), 0, 1); q.d = E.unit([0, 1, 2].map((j) => a.d[j] + (b.d[j] - a.d[j]) * k)); q.b = a.b + Math.atan2(Math.sin(b.b - a.b), Math.cos(b.b - a.b)) * k; if (a.y != null && b.y != null) q.flyY = a.y + (b.y - a.y) * k; else q.flyY = null }
    else if (a) { q.d = a.d; q.b = turn(q.b, a.b, dt * 8); q.flyY = a.y }
    const m = metres(was, q.d)
    q.pace = q.pace === undefined ? 0 : q.pace + (m / Math.max(dt, 0.001) - q.pace) * Math.min(1, dt * 5)
    if (q.type !== 'person' || !q.car) { const g = q.flyY ?? q.toY ?? E.surface(q.d, world) + street(q.d); q.y = q.y === null || jump ? g : q.y + (g - q.y) * Math.min(1, dt * 11) }
    q.dt = dt
  }
  if (t > solidAt) { solidAt = t + 150; const at = car?.d ?? self.d; solids = me.god ? [] : [...terrain.solids(at, 45).map((n) => ({ id: n.id, d: n.d, solid: E.NODES[n.kind].r * n.size, top: n.h + (n.kind === 'tree' ? 6 : 1.1) })), ...E.stations.filter((q) => metres(q.d, at) < 45).flatMap(stationSolids)] }
  for (const b of balls.values()) if (b.live) { const was = b.d; b.live = stepBall(b, Math.min(dt, 0.05), world); b.roll = (b.roll ?? 0) + metres(was, b.d) / BALL; b.way = E.bearing(b.d, b.v) }
  const bumpers = me.god ? [] : [...solids, ...balls.values(), ...[...beings.values()].filter((q) => q.type === 'car' && q !== car && metres(q.d, car?.d ?? self.d) < 14).map((q) => Object.assign(q, { mass: VEHICLES[q.k].mass }))]

  // you
  if (!me.god && !self.dead) {
    const w = wants()
    if (car && seat === 0) {
      const n = Math.max(1, Math.ceil(dt / 0.012)), beasts = [...beings.values()].filter((q) => q.type === 'animal' && metres(q.d, car.d) < 14)
      for (let i = 0; i < n; i++) moveCar(car, { gas: w.y, turn: w.x, run: w.run, stop: keys.has('Space') || jumping }, dt / n, world, bumpers, beasts, carIo, sky)
      car.dt = dt; self.d = car.d; self.y = car.y; self.yaw = turn(self.yaw, car.b, fingers.size ? 0 : dt * (Math.abs(car.v) > 2 ? 2.4 : 0))
    } else if (car) { self.d = car.d; self.y = car.y; self.yaw = turn(self.yaw, car.b, fingers.size ? 0 : dt * 2.4) }
    else {
      const n = Math.max(1, Math.ceil(dt / 0.017))
      if (w.go > 0.1) { self.act = 0; if (self.fishing) { self.fishing = false; hold(self.body, self.axe ? 'axe' : null) } }
      for (let i = 0; i < n; i++) movePerson(self, w, dt / n, world, bumpers, io, room ? CALM : sky)
      for (const q of beings.values()) if (q.type === 'car' && q.s !== 6 && q.pace > 4.5 && !(self.hitBy > t) && metres(q.d, self.d) < 1.9 && Math.abs((q.y ?? 0) - self.y) < 1.6) {
        self.hitBy = t + 1800; sfx.bang(q.pace, 0.7, 0); sfx.hurt(); shake = 0.7
        knock(self, q.b + (Math.random() - 0.5) * 0.7, Math.min(16, q.pace * 0.75), 1.8 + Math.min(4, q.pace * 0.16))
      }
      if (self.doing === 3 || self.doing === 5) { // steps on land are heard when a foot comes down
        stride += self.doing === 5 ? dt * 2.6 : self.speed * dt / 1.5
        if (stride > 1) { stride = 0; sfx.step(self.doing === 3 ? 'water' : 'metal', 0.9, { shoe: self.look.wear?.feet?.[0], wet: room ? 0 : sky.rain }) }
      }
    }
  }

  // Vehicles and your own body move first, because in first person the camera sits in its head.
  for (const q of beings.values()) if (q.type === 'car') drivePose(q, dt, t)
  const inside = eye.inside && !me.god && !self.dead && !(self.tumble > 0) && !dressing() && t - eye.start > 3600
  if (self.body && !me.god) {
    const doing = self.dead ? 6 : self.fishing && self.doing === 0 ? 12 : self.act && t < self.actUntil && self.doing < 2 && self.act !== 9 ? self.act : self.doing, turnTo = Math.atan2(Math.sin(self.yaw - (car ?? self).b), Math.cos(self.yaw - (car ?? self).b)), seen = inside || (Math.abs(turnTo) < 1.3 && (self.speed < 0.5 || car) && !dressing())
    personPose(self, self.body, dt, t, doing, { v: car ?? self.v, n: seat, vy: self.vy, air: !car && (self.leap || self.doing === 4), thrown: self.tumble > 0, under: self.under, bank: self.bank, crouch: self.wind > 0 ? 1 : 0, inside, puffed: self.spent || self.air < 45, load: clamp(self.load ?? 0, 0, 1), deep: car ? 0 : wetness(self.d, world), look: seen && doing !== 6 ? [-turnTo, inside ? eye.tilt : clamp((eye.pitch - 0.3) * 0.5, -0.4, 0.4)] : null })
    const m = self.body.userData.m; if (m.steps !== self.trod) { self.trod = m.steps; if (self.doing < 3 && !car) sfx.step(underfoot(), m.run > 0.5 ? 1.35 : 0.85, { shoe: self.look.wear?.feet?.[0], wet: room ? 0 : sky.rain }) }
    self.body.userData.headMesh.material = inside ? ghost : flesh
  }
  { const n = inside ? 0.035 : 0.15, f = inside ? 72 : 60; if (camera.near !== n || camera.fov !== f) { camera.near = n; camera.fov = f; camera.updateProjectionMatrix() } }

  // the camera
  let up, alt, look3
  const ground = E.water(me.god ? god.d : self.d, world)
  if (me.god) {
    up = god.d
    const g0 = Math.max(E.height(god.d, world), ground)
    camGround += (g0 - camGround) * Math.min(1, dt * 6)
    const lean = 1.05 * (1 - smooth(400, 40_000, god.h)) + 0.02, back = E.heading(up, Math.PI), at = spot(up, camGround + 1)
    for (let i = 0; i < 3; i++) O[i] = at[i] + up[i] * god.h * Math.cos(lean) + back[i] * god.h * Math.sin(lean)
    const cd = E.unit(O), floor = R + Math.max(E.height(cd, world), ground) + 3
    if (Math.hypot(...O) < floor) for (let i = 0; i < 3; i++) O[i] = cd[i] * floor
    look3 = at
    camera.up.fromArray(E.heading(up, 0)).lerp(slope.fromArray(up), lean > 0.3 ? 1 : 0)
  } else if (inside) { // through your own eyes, steadied a little, as the brain does
    up = self.d; const e = eyesOf(self.body); eye.at = eye.at && !calm ? eye.at.map((v, i) => v + (e[i] - v) * Math.min(1, dt * (car ? 30 : 16))) : calm && eye.at ? eye.at.map((v, i) => v + (e[i] - v) * Math.min(1, dt * 5)) : e
    const p = tmp.fromArray(eye.at).applyMatrix4(self.M).toArray(), f = E.heading(up, self.yaw), cp = Math.cos(eye.tilt), sp = Math.sin(eye.tilt)
    if (room && !car) { const l = Math.hypot(...p), most = R + room.c.base + (room.storey ?? 0) * E.STOREY + E.ROOM - 0.08; if (l > most) for (let i = 0; i < 3; i++) p[i] *= most / l }
    for (let i = 0; i < 3; i++) O[i] = p[i] + (shake ? (Math.random() - 0.5) * shake * 0.08 : 0)
    shake = Math.max(0, shake - dt * 2); look3 = p.map((v, i) => v + f[i] * cp * 4 - up[i] * sp * 4); terrain.window.value = 0
    const bend = car && VEHICLES[car.k].two ? (car.lean ?? 0) * 0.45 : self.glide ? (self.bank ?? 0) * 0.6 : 0, side = E.cross(up, f); camera.up.set(...up.map((v, i) => v * Math.cos(bend) - side[i] * Math.sin(bend)))
  } else {
    up = self.d
    const back = E.heading(up, self.yaw + (dressing() ? 0.45 : Math.PI)), high = self.dead ? 0.7 : car ? (car.k === 'horse' ? 2.1 : 1.7) : self.swim ? 1.35 : 1.55, dist = car ? eye.dist * 0.7 + (car.k === 'horse' ? 2.5 : 4.5) : room || dressing() ? Math.min(eye.dist, 2.7) : self.glide ? eye.dist + 3 : eye.dist, head = spot(up, self.y + high), cp = Math.cos(eye.pitch), sp = Math.sin(eye.pitch)
    const want = head.map((v, i) => v + back[i] * cp * dist + up[i] * sp * dist)
    // keep the camera out of the ground and out of buildings
    for (let k = 1; k > 0.12; k -= 0.12) { const p = head.map((v, i) => v + (want[i] - v) * k), d = E.unit(p), y = Math.hypot(...p) - R; if (!E.keepOut(d, y, 0.35).hit || k < 0.25) { for (let i = 0; i < 3; i++) want[i] = p[i]; break } }
    if (room && !car) { const l = Math.hypot(...want), most = R + room.c.base + (room.storey ?? 0) * E.STOREY + E.ROOM - 0.2; if (l > most) for (let i = 0; i < 3; i++) want[i] *= most / l } // stay under the ceiling
    const cd = E.unit(want), floor = R + (self.under ? E.height(cd, world) : Math.max(E.height(cd, world), ground)) + 0.45
    if (Math.hypot(...want) < floor) for (let i = 0; i < 3; i++) want[i] = cd[i] * floor
    const drop = calm ? 1 : smooth(0, 3600, t - eye.start) // arrive from space, then follow
    for (let i = 0; i < 3; i++) O[i] = want[i] + up[i] * 90_000 * (1 - drop) ** 4 + (shake ? (Math.random() - 0.5) * shake * 0.4 : 0)
    shake = Math.max(0, shake - dt * 2)
    look3 = head; camera.up.fromArray(up)
    terrain.window.value = drop < 1 ? 0 : Math.hypot(O[0] - head[0], O[1] - head[1], O[2] - head[2]) - 0.9
  }
  { // make room for the wardrobe: slide the picture so that you stand beside it, or above it on a phone
    const on = !me.god && dressing(), narrow = innerWidth <= 760
    aside += ((on ? 1 : 0) - aside) * Math.min(1, dt * 7); document.body.classList.toggle('dressing', on)
    if (aside > 0.01) camera.setViewOffset(innerWidth, innerHeight, narrow ? 0 : -innerWidth * 0.24 * aside, narrow ? innerHeight * 0.2 * aside : innerHeight * 0.06 * aside, innerWidth, innerHeight); else if (camera.view?.enabled) camera.clearViewOffset()
  }
  camera.position.set(0, 0, 0)
  camera.lookAt(look3[0] - O[0], look3[1] - O[1], look3[2] - O[2])
  camera.updateMatrixWorld()
  const cd = E.unit(O); alt = Math.hypot(...O) - R
  const over = Math.max(1, alt - Math.max(0, E.height(cd, world)))
  terrain.update(O, cd, over, terrain.waiting > 60 ? 18 : 6)
  if (over < 3500) terrain.fill(me.god ? god.d : self.d, over < 700 ? 420 : 300)

  // place everything around the camera
  for (const o of scene.children) if (o.userData.P) o.position.set(o.userData.P[0] - O[0], o.userData.P[1] - O[1], o.userData.P[2] - O[2])
  for (const q of beings.values()) {
    let at
    if (q.type === 'car') { at = settle(q.obj, q.M ?? stand(q.d, q.b, q.y ?? 0)); const pace = Math.abs(q === car && !seat ? q.v : q.pace ?? 0)
      if (q.k === 'horse') { if (pace > 0.6 && !q.air) { q.beat = (q.beat ?? 0) + dt * (1.6 + pace * 0.42); if (q.beat > 1) { q.beat = 0; const at = q === car ? [0.9, 0, 0] : hearing(q.d); if (at[0] > 0.15) sfx.hoof(!!E.cityAt(q.d), ...at) } } }
      else if ((q.hp < 45 || q.s === 6) && Math.random() < dt * 5 && metres(q.d, me.god ? god.d : self.d) < 120) smoke(spot(E.walk(q.d, q.b, 1.4), (q.y ?? 0) + 0.9))
    }
    else if (q.type === 'animal') { at = pose(q.obj, q.d, q.b, q.y ?? 0); trot(q, dt); animateAnimal(q.obj, dt, q.dead ? 6 : q.pace > ANIMALS[q.k].walk * 1.7 ? 2 : q.pace > 0.25 ? 1 : q.s === 3 || q.s === 4 ? q.s : 0); if (q.young) q.obj.children[0].scale.setScalar(0.55); else if (q.obj.children[0].scale.x < 1) q.obj.children[0].scale.setScalar(Math.min(1, q.obj.children[0].scale.x + dt * 0.1)) }
    else {
      const v = q.car && beings.get(q.car)
      q.obj.visible = true
      if (q.axeUntil && t > q.axeUntil) { q.axeUntil = 0; hold(q.obj, null) }
      if (q.s === 9 && !v && !q.obj.userData.m?.swing && t > (q.swung ?? 0)) { q.swung = t + 700; swing(q.obj, q.obj.userData.holds === 'axe' ? 'chop' : 'punch', 0.8) } // a blow we were only told about
      if (q.hp < (q.hpWas ?? q.hp) - 1 && !q.dead) flinch(q.obj, clamp((q.hpWas - q.hp) / 14, 0.4, 1.8), Math.random() < 0.5 ? 1 : -1); q.hpWas = q.hp
      const near_ = v ?? floorAt(q.d, (q.y ?? 0) + 0.05, world); q.climbs = v || q.wasY === undefined ? 0 : (q.climbs ?? 0) + (((q.y ?? 0) - q.wasY) / Math.max(dt, 0.004) - (q.climbs ?? 0)) * Math.min(1, dt * 10); q.wasY = q.y ?? 0; void near_
      if (q.s === 12 !== (q.obj.userData.holds === 'rod')) hold(q.obj, q.s === 12 ? 'rod' : null)
      if (v && !v.M) { q.obj.visible = false; continue }
      at = settle(q.obj, personPose(q, q.obj, dt, t, q.dead ? 6 : q.s === 9 ? 0 : q.s > 2 && q.s !== 7 ? q.s : 0, { v, n: q.seat, vy: q.climbs, air: q.s === 4, thrown: q.s === 14, under: q.s === 3 && (q.y ?? 0) + 1.7 < E.water(q.d, world), talk: q.says && t < q.saysUntil }))
      const steps = q.obj.userData.m?.steps; if (steps !== q.trod) { q.trod = steps; if (!v) heard(q) }
      label(q, at, 2.1, t)
    }
  }
  if (self.body && !me.god) {
    self.body.visible = true
    const at = settle(self.body, self.M)
    label(self, at, 2, t)
  }

  for (const b of balls.values()) { const p = pose(b.obj, b.d, b.way ?? 0, b.y); if (b.roll) b.obj.matrix.multiply(tilt.makeRotationX(b.roll)); void p }
  flyStones(dt); burn(dt); pour(cd, s, over)
  terrain.topple(dt, O, world.physics.gravity); drift(dt); terrain.clock.value = s; terrain.offset.value.set(O[0] % 4096, O[1] % 4096, O[2] % 4096)
  if (over < 900) life.swim((Date.now() + lag) / 1000 % 86400, O, me.god ? god.d : self.d, self.y, !me.god && self.swim, sky.rain)
  if (flag && t > flag.until) flag = null
  if (job && !flag) flag = { P: spot(job.d, E.surface(job.d, world)), until: t + 900, job: true }; else if (flag?.job && (!job || metres(E.unit(flag.P), job.d) > 1)) flag = null
  beam.visible = !!flag
  if (flag) { const d = E.unit(flag.P); upright(d, 0, 0, 1, HERE, mats); mats.setPosition(flag.P[0] + d[0] * 30 - O[0], flag.P[1] + d[1] * 30 - O[1], flag.P[2] + d[2] * 30 - O[2]); beam.matrixAutoUpdate = false; beam.matrix.copy(mats) }

  // light and sky
  const lit = E.dot(up, sun), day = smooth(-0.18, 0.2, lit), dusk = Math.max(0, 1 - Math.abs(lit) / 0.2) * 0.75, space = smooth(9000, 70_000, over), u = dome.material.uniforms
  for (const [k, i] of [['low', 0], ['high', 1]]) u[k].value.copy(COLORS.night[i]).lerp(COLORS.day[i], day).lerp(COLORS.dusk[i], dusk * (i ? 0.5 : 0.8))
  u.up.value.fromArray(cd); u.sun.value.fromArray(sun); u.space.value = space
  u.cover.value = Math.max(0, u.cover.value); u.cover.value += (clamp(0.3 + 0.32 * E.noise(s / 260, cd[0] * 9, cd[2] * 9, 91) + sky.rain * 0.8, 0, 1) - u.cover.value) * Math.min(1, dt * 0.5); u.drift.value.set(s * 0.0011 % 1, s * 0.0006 % 1)
  u.sunlit.value.set('#ffd9a0').lerp(white, day * 0.75).multiplyScalar(smooth(-0.12, 0.08, lit) * (1 - sky.rain * 0.85))
  stars.material.opacity = Math.max(space, (1 - day) * (1 - sky.rain))
  scene.fog.color.copy(u.low.value).lerp(slope.set(0, 0, 0) && u.high.value, 0.12)
  const cloud = sky.rain * (1 - space), deepIn = !me.god && self.under && Math.hypot(...O) < R + E.water(cd, world)
  grey.set('#8f9aa6').multiplyScalar(0.12 + day * 0.88); u.low.value.lerp(grey, cloud * 0.85); u.high.value.lerp(grey, cloud * 0.9)
  if (glare > 0) { u.low.value.lerp(white, glare * 0.6); u.high.value.lerp(white, glare * 0.6); glare = Math.max(0, glare - dt * 4) }
  if (deepIn) { u.cover.value = -1; grey.set('#1a6b84').multiplyScalar(0.2 + day * 0.8); u.low.value.copy(grey); u.high.value.copy(grey) }
  scene.fog.color.copy(u.low.value)
  air.skyUp.value.fromArray(cd); air.skyLow.value.copy(u.low.value); air.skyHigh.value.copy(u.high.value); air.sunAt.value.fromArray(sun); air.sunGlow.value.copy(u.sunlit.value).multiplyScalar(0.9)
  air.wet.value += ((sky.snow ? 0 : E.smooth(0.05, 0.6, sky.rain)) - air.wet.value) * Math.min(1, dt * 0.6); air.gust.value = clamp(sky.speed / 9, 0.15, 1.6); air.town.value += ((surround.stoneCity ?? 0) - air.town.value) * Math.min(1, dt * 2)
  const dark = 1 - smooth(-0.08, 0.12, lit); air.night.value = dark; vehicleLights(dark)
  if (car && car.k !== 'horse' && VEHICLES[car.k].use && (dark > 0.2 || sky.rain > 0.5)) { const f = spot(E.walk(car.d, car.b, VEHICLES[car.k].long / 2 + 0.2), (car.y ?? 0) + 0.85), g2 = spot(E.walk(car.d, car.b, 24), (car.y ?? 0) - 0.4); headlight.position.set(f[0] - O[0], f[1] - O[1], f[2] - O[2]); headlight.target.position.set(g2[0] - O[0], g2[1] - O[1], g2[2] - O[2]); headlight.intensity = 90 } else headlight.intensity = 0
  scene.fog.near = 120 + over * 3; scene.fog.far = 3400 + over * 22; if (space > 0.4) scene.fog.near = scene.fog.far = 1e7
  if (deepIn) { scene.fog.near = 0.5; scene.fog.far = 30 } else if (cloud > 0.05) { scene.fog.near *= 1 - cloud * 0.93; scene.fog.far *= 1 - cloud * 0.8 }
  sunlight.intensity = (1 - cloud * 0.72) * (0.7 + world.physics.sun * 2.7) * smooth(-0.12, 0.1, me.god && over > 4000 ? 1 : lit)
  sunlight.castShadow = over < 260 && lit > 0.02
  const focus = new THREE.Vector3(look3[0] - O[0], look3[1] - O[1], look3[2] - O[2])
  sunlight.target.position.copy(focus); sunlight.position.fromArray(sun).multiplyScalar(190).add(focus)
  fill.position.fromArray(up); fill.intensity = 0.95 + day * 0.8 + space * 0.3; fill.color.copy(u.high.value).lerp(white, 0.45); fill.groundColor.set('#7d705c')
  nightLights(1 - smooth(-0.08, 0.12, lit))
  if (bolt) { if (t > bolt.until) { scene.remove(bolt); bolt.geometry.dispose(); bolt = null } }
  if (fires(t)) { /* flicker is handled there */ }

  const ear = me.god ? god.d : self.d, motors = [...beings.values()].filter((q) => q.type === 'car' && ENGINE(q.k) && q !== car && q.driver && !q.over && q.s !== 6).map((q) => { const [vol, pan, m] = hearing(q.d); const closing = q.earM === undefined ? 0 : (q.earM - m) / Math.max(dt, 0.001); q.earM = m; q.closing = (q.closing ?? 0) + (closing - (q.closing ?? 0)) * Math.min(1, dt * 6); return { id: q.id, k: q.k, v: q.pace ?? 0, on: (q.pace ?? 0) > 1, vol: vol * 0.9, pan, m, closing: q.closing } }).filter((q) => q.m < 110).sort((x, y) => x.m - y.m).slice(0, car ? 3 : 4)
  if (car?.k === 'bicycle' && Math.abs(car.v) > 1 && Math.abs(wants().y) < 0.1) { wheelTick += dt * Math.abs(car.v) * 3; if (wheelTick > 1) { wheelTick = 0; sfx.freewheel() } }
  if (car && ENGINE(car.k) && !car.over && (seat || (car.fuel ?? 1) > 0)) motors.unshift({ id: car.id, k: car.k, v: Math.abs(seat ? car.pace ?? 0 : car.v), on: seat ? true : Math.abs(wants().y) > 0, vol: 1, pan: 0, m: 0 })
  sfx.surroundings({ ...surround, cars: motors, road: car && car.k !== 'horse' && !car.air ? Math.abs(seat ? car.pace ?? 0 : car.v) : 0, falling: !me.god && !car && self.doing === 4 ? Math.abs(self.vy) : 0, glide: self.glide ? clamp(self.speed / 12, 0.4, 1.6) : 0, slide: self.slide ? clamp(self.speed / 9, 0.3, 1) : 0, fire: blaze(ear), hp: me.god || self.dead ? 100 : self.hp, air: me.god ? 100 : self.air })
  // Sharper when there is time to spare, softer when there isn't.
  if (dt > 0.03) { slow++; quick = 0 } else if (dt < 0.0185) { quick++; slow = Math.max(0, slow - 1) }
  if (slow > 40 && sharp > SOFT) { sharp = Math.max(SOFT, sharp - 0.15); renderer.setPixelRatio(sharp); slow = 0 } else if (quick > 600 && sharp < SHARP) { sharp = Math.min(SHARP, sharp + 0.1); renderer.setPixelRatio(sharp); quick = 0 }
  renderer.render(scene, camera)
}
// The feet of everyone else. Only those close by are worth hearing.
function heard(q) { const [v, pan, m] = hearing(q.d); if (m < 24) sfx.step(surfaceAt(q.d, world), 0.8 * clamp(1.1 - m / 24, 0, 1), { shoe: cards.get(q.id)?.wear?.feet?.[0], wet: sky.rain, pan, m }) }
function trot(q, dt) {
  if (q.dead || !(q.pace > 0.5) || q.s === 3) return
  const size = q.obj.userData.size
  q.tread = (q.tread ?? Math.random()) + (dt * q.pace) / (0.75 * size)
  if (q.tread < 1) return
  q.tread %= 1
  const [v, pan, m] = hearing(q.d)
  if (m > 14 + size * 10) return
  sfx.beast(size, clamp(1.2 - m / (14 + size * 10), 0, 1), pan, m)
}
const underfoot = () => (room ? 'wood' : surfaceAt(self.d, world))
const slopeAt = (q) => { const n = VEHICLES[q.k].base / 2; if (metres(q.d, me.god ? god.d : self.d) > 150) return 0; return Math.atan2(E.surface(E.walk(q.d, q.b, n), world) - E.surface(E.walk(q.d, q.b, -n), world), n * 2) }

// The closest fire, as loudness and side.
function blaze(at) {
  let m = 16, pan = 0
  const look = (d) => { const x = metres(d, at); if (x < m) { m = x; pan = hearing(d)[1] } }
  for (const x of terrain.things.values()) if (x.kind === 'fire') look(x.d)
  const c = E.cityAt(at); if (c?.kind === 'village') look(c.d)
  for (const q of beings.values()) if (q.type === 'car' && q.s === 6 && q.k !== 'horse') look(q.d)
  return m < 16 ? [(1 - m / 16) ** 1.3, pan] : null
}
// An explosion: a ball of fire that swells and fades, sparks, and a lot of smoke.
const bursts = [], hot = new THREE.IcosahedronGeometry(1, 2)
function blast(P) {
  const obj = new THREE.Mesh(hot, new THREE.MeshBasicMaterial({ color: '#ffd070', transparent: true, depthWrite: false, fog: false }))
  obj.userData.P = P; scene.add(obj); bursts.push({ obj, age: 0 })
  obj.renderOrder = 4
  const up = E.unit(P)
  for (let i = 0; i < 26; i++) setTimeout(() => smoke(P.map((v, k) => v + (Math.random() - 0.5) * 6 + up[k] * Math.random() * 4), 1, 2.6), 260 + i * 45)
}
function burn(dt) {
  for (let i = bursts.length - 1; i >= 0; i--) {
    const b = bursts[i], a = (b.age += dt) / 0.7
    if (a >= 1) { scene.remove(b.obj); b.obj.material.dispose(); bursts.splice(i, 1); continue }
    b.obj.scale.setScalar(1 + 6 * Math.sqrt(a)); b.obj.material.opacity = (1 - a) ** 1.4; b.obj.material.color.set('#ffe9a8').lerp(new THREE.Color('#d8431a'), a)
  }
}
// Fires light up what is around them.
const lamp = new THREE.PointLight('#ff9a4a', 0, 26, 1.6)
scene.add(lamp)
function fires(t) {
  const at = me.god ? god.d : self.d
  let best = null, near = 60
  if (room && !me.god && !car) { lamp.color.set('#ffe2b8'); lamp.userData.P = spot(E.fromLocal(room.c, room.b.x, room.b.z), room.c.base + 1.95); lamp.intensity = 11; return true }
  lamp.color.set('#ff9a4a')
  for (const x of terrain.things.values()) if (x.kind === 'fire') { const m = metres(x.d, at); if (m < near) { near = m; best = x } }
  const c = E.cityAt(at)
  if (!best && c?.kind === 'village') best = c
  if (!best && c?.kind === 'city' && air.night.value > 0.3) { // the closest street lamp
    const [x, z] = E.toLocal(c, at); let l = null, m = 900; for (const q of E.plan(c).lamps) { const w = (q.x - 1.3 - x) ** 2 + (q.z - z) ** 2; if (w < m) { m = w; l = q } }
    if (l) { lamp.color.set('#ffc983'); lamp.userData.P = spot(E.fromLocal(c, l.x - 1.3, l.z), c.base + 5.4); lamp.intensity = 95 * air.night.value; return false }
  }
  if (!best) { lamp.intensity = 0; return false }
  if (Math.random() < 0.12) smoke(spot(best.d, E.height(best.d, world) + 1.2), 1, 0.8)
  lamp.userData.P = spot(best.d, E.height(best.d, world) + 1.1); lamp.intensity = 26 + Math.sin(t * 0.013) * 5 + Math.sin(t * 0.031) * 4
  return true
}

// ---------- arrive ----------
// The portfolio sends people here with a one-time ticket after the #, which never reaches server logs.
const ticket = /^#t=([A-Z0-9]{32})$/.exec(location.hash)?.[1]
if (location.hash) history.replaceState(null, '', location.pathname)
const session = ticket ? post('/api/session', { ticket }).catch(() => {}) : Promise.resolve()
fetch('earth.bin.gz').then((r) => { if (!r.ok) throw new Error(); return E.loadEarth(r) }).then(() => session).then(() => { connect(); requestAnimationFrame(frame) })
  .catch(() => cover("Couldn't load the Earth. Check your connection and reload the page."))
if (location.hostname === 'localhost' || location.hostname === '127.0.0.1') globalThis.earth2 = { THREE, moveBody, swing, flinch, jointAt, changeView, personPose, drivePose, settle, hold, floorAt, makePerson, makeVehicle, makeAnimal, animateAnimal, O, spot, pose, blast, knock, scene, sfx, renderer, self, eye, god, beings, E, send, get car() { return car }, get world() { return world }, set weather(v) { forced = v }, get weather() { return sky }, stones, toss, wings, set phase(v) { phase = v; hear.time = () => {} }, get terrain() { return terrain }, get target() { return target }, land, use, ride, balls, get offers() { return offers }, get room() { return room }, get draws() { return renderer.info.render } } // for tests on this computer
