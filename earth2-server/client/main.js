import * as THREE from 'three'
import * as E from '../shared/earth.js'
import { ANIMALS, VEHICLES, nameOf } from '../shared/species.js'
import { Terrain, upright } from './terrain.js'
import { makePerson, animatePerson, giveAxe, makeAnimal, animateAnimal, makeVehicle, SEATS } from './models.js'
import { movePerson, moveCar, surfaceAt, wetness, floorAt, turn } from './body.js'
import { nightLights } from './city.js'
import * as sfx from './audio.js'

const { RADIUS: R, clamp, smooth, metres } = E
const $ = (id) => document.getElementById(id)
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
const PLACES = [['fire', 'Fire (3 wood)'], ['cairn', 'Cairn (3 stone)'], ['tree', 'Plant a tree'], ['flower', 'Sow flowers']]
const MOVES = [['Wave', 8], ['Dance', 11], ['Sit', 10]]
const TOOLS = [['look', 'Move around'], ['raise', 'Raise land'], ['lower', 'Lower land'], ['seed', 'Add animals'], ['bolt', 'Lightning']]
const SLIDERS = {
  gravity: ['Gravity', (v) => v.toFixed(2) + ' g'], sun: ['Sunlight', (v) => Math.round(v * 100) + '%'],
  sea: ['Sea level', (v) => (v > 0 ? '+' : '') + v + ' m'], day: ['Length of a day', (v) => +(v / 60).toFixed(1) + ' min'],
}

// ---------- scene. The camera is always the centre, so positions stay exact on a planet this big ----------
const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, logarithmicDepthBuffer: true })
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6))
renderer.shadowMap.enabled = true
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1, 0.15, 400_000)
const sunlight = new THREE.DirectionalLight('#fff3dc', 2.7), fill = new THREE.HemisphereLight('#cfe6ff', '#8a7a6a', 0.9)
sunlight.castShadow = true
sunlight.shadow.mapSize.set(2048, 2048); sunlight.shadow.bias = -0.0006; sunlight.shadow.normalBias = 0.06
Object.assign(sunlight.shadow.camera, { left: -55, right: 55, top: 55, bottom: -55, near: 10, far: 420 })
scene.add(sunlight, sunlight.target, fill)
scene.fog = new THREE.Fog('#fff', 60, 220)
const dome = new THREE.Mesh(new THREE.SphereGeometry(300_000, 32, 20), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, depthTest: false,
  uniforms: Object.fromEntries(['up', 'sun', 'low', 'high'].map((k) => [k, { value: k === 'low' || k === 'high' ? new THREE.Color() : new THREE.Vector3() }]).concat([['space', { value: 0 }]])),
  vertexShader: 'varying vec3 v; void main(){ v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `uniform vec3 up, sun, low, high; uniform float space; varying vec3 v;
    void main(){ vec3 d = normalize(v); float h = max(0., dot(d, up)); vec3 c = mix(low, high, pow(h, .55)); float s = max(0., dot(d, sun));
    c += vec3(1., .82, .55) * (pow(s, 1400.) * 3. + pow(s, 60.) * .28 + pow(s, 6.) * .1) * (1. - space * .7); gl_FragColor = vec4(mix(c, vec3(.004, .004, .014) + vec3(1., .93, .8) * pow(s, 1800.) * 3., space), 1.);
    #include <colorspace_fragment>
    }`,
}))
dome.renderOrder = -3; dome.frustumCulled = false
const stars = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ color: '#fff', size: 2, sizeAttenuation: false, transparent: true, fog: false, depthWrite: false }))
stars.geometry.setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: 1500 }, () => new THREE.Vector3().randomDirection().multiplyScalar(250_000).toArray()).flat(), 3))
stars.renderOrder = -2; stars.frustumCulled = false
scene.add(dome, stars)
const COLORS = { day: ['#bfe0ee', '#4b9bdc'], dusk: ['#f2a47c', '#5a5f9e'], night: ['#1b2145', '#0a0c24'] }
for (const k in COLORS) COLORS[k] = COLORS[k].map((c) => new THREE.Color(c))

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
const self = { d: [1, 0, 0], y: 0, v: [0, 0, 0], vy: 0, b: 0, yaw: 0, doing: 0, speed: 0, hp: 100, inv: {}, axe: false, body: null, act: 0, actUntil: 0, dead: false }
let car = null, seat = 0 // the vehicle you are in
const eye = { pitch: 0.24, dist: 6, start: 0 }, god = { d: E.fromLatLon(25, 60), h: 150_000 }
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
  return [clamp(1.15 - m / 130, 0, 1) ** 1.6, m < 2 ? 0 : side * 0.8]
}
const find = (id) => (id === me?.id ? { d: self.d } : beings.get(id))

const hear = {
  bye(m) { login = m.next; ended = true; ws.close(); if (m.why === 4401) cover('Log in on the portfolio to step onto the planet.', login); else cover('Earth 2 is full right now. Try again in a few minutes.', null, true) },
  welcome(m) {
    retry = 0; me = m.me; login = m.login; phase = m.phase; world = m.world
    if (terrain) terrain.reset(world); else terrain = new Terrain(scene, world)
    terrain.gone = new Set(m.gone); terrain.things = new Map(m.things.map(([id, kind, ...d]) => [id, { kind, d }]))
    for (const id of [...beings.keys()]) drop(id)
    car = null; self.dead = false; $('dead').hidden = true
    document.body.classList.toggle('god', me.god)
    $('hud').hidden = false; $('human').hidden = me.god; $('god').hidden = !me.god; $('place').hidden = me.god; $('forget').hidden = me.god
    if (me.god) { drawSliders(); god.d = E.fromLatLon(28, 70) }
    else { land(m.me.d); if (!self.body) { self.body = makePerson({ skin: m.me.skin, shirt: m.me.shirt }); scene.add(self.body) } eye.start = performance.now() }
    resize(); cover(null)
  },
  who(m) { for (const [id, name, skin, shirt, bot] of m.p) cards.set(id, { name, skin, shirt, bot }) },
  s(m) { // what is near you: people and bots, animals, vehicles
    const now = performance.now()
    for (const [id, x, y, z, b, s, hp, ...more] of m.e) {
      const type = id[0] === 'v' && more.length === 5 ? 'car' : id[0] === 'a' && more.length === 1 ? 'animal' : 'person'
      let q = beings.get(id)
      if (!q) { q = arrive(id, type, more, [x, y, z], b); if (!q) continue }
      Object.assign(q, { to: [x, y, z], toB: b, s, seen: now })
      if (hp < q.hp) q.hitAt = now
      q.hp = hp; q.dead = s === 6
      if (type === 'person') { q.toY = more[0] || null; q.car = more[1]; q.seat = more[2] } else if (type === 'car') { q.v = more[2]; q.toY = more[3] || null; q.driver = more[4] }
    }
    if (m.all) for (const [id, q] of beings) if (now - q.seen > 3200 && q !== car) drop(id)
  },
  out(m) { note(`${m.name} left`); drop(m.id); cards.delete(m.id) },
  roster(m) { roster = m.p.filter((p) => p[0] !== me.id); botCount = m.bots; listPeople() },
  time(m) { if (Math.abs(m.phase - phase) > 0.01) phase = m.phase },
  me(m) {
    if (m.hp < self.hp - 1.5) { sfx.hurt(); if (!calm) $('flash').animate([{ opacity: 0.35, background: '#c3202a' }, { opacity: 0, background: '#c3202a' }], 420) }
    Object.assign(self, { hp: m.hp, inv: m.inv, axe: m.axe })
    if (m.axe && self.body) giveAxe(self.body)
    drawBag()
  },
  gain(m) { sfx.gain(); note(`+${m.n} ${m.k}`) },
  dead(m) { self.dead = true; car = null; self.v = [0, 0, 0]; $('why').textContent = m.why; $('dead').hidden = false; $('respawn').focus() },
  go(m) { land(m.d); if (self.dead && !$('dead').hidden) { self.dead = false; $('dead').hidden = true } },
  ride(m) {
    if (m.id) { car = beings.get(m.id) ?? null; seat = m.seat; if (car) { Object.assign(car, { vy: 0, steer: 0, pitch: car.pitch ?? 0, v: 0, y: floorAt(car.d, 1e4, world) }); car.y = E.height(car.d, world); self.yaw = car.b; note(seat ? 'You are a passenger. Press E to get out.' : 'W and S to drive, A and D to steer, Space to brake, H for the horn, E to get out.') } }
    else { car = null; land(m.d) }
  },
  chat(m) {
    if (muted.has(m.id)) return
    if (!m.bot || m.reply) note(`${m.name}${m.bot ? ' (bot)' : ''}: ${m.m}`) // small talk stays in the bubbles
    const p = m.id === me.id ? self : beings.get(m.id)
    if (p) { p.says = m.m; p.saysUntil = performance.now() + 4000 + m.m.length * 60 }
  },
  cry(m) { const q = beings.get(m.id); if (q) sfx.cry(ANIMALS[m.k].voice, ...hearing(q.d), m.hurt) },
  chop(m) { const n = E.findNode(m.id, world), q = beings.get(m.by); if (n && m.by !== me.id) sfx.chop(m.k, ...hearing(n.d)); if (q) q.strike = performance.now() + 500 },
  bang(m) { const q = find(m.id); if (q && q !== car) sfx.bang(m.v, ...hearing(q.d)) },
  wreck(m) { const q = beings.get(m.id); if (q) { sfx.bang(40, ...hearing(q.d)); q.obj.userData.paint.color.set('#2a2727') } },
  took(m) { terrain.gone.add(m.id); terrain.dirty = true },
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
function arrive(id, type, more, d, b) {
  const card = cards.get(id)
  if (type === 'person' && !card) return null
  const obj = type === 'person' ? makePerson(card) : type === 'animal' ? makeAnimal(more[0]) : makeVehicle(more[0], more[1])
  const q = { id, type, k: type === 'person' ? null : more[0], obj, d: d.slice(), to: d, b, toB: b, y: null, hp: 100, max: type === 'animal' ? ANIMALS[more[0]].hp : 100, s: 0, v: 0, pitch: 0, name: card?.name, bot: card?.bot, solid: type === 'car' ? 1.1 : 0 }
  scene.add(obj); beings.set(id, q)
  return q
}
function drop(id) { const q = beings.get(id); if (!q) return; scene.remove(q.obj); q.obj.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.() }); q.tag?.remove(); beings.delete(id) }
function note(text) {
  const li = document.createElement('li')
  li.textContent = text
  $('log').append(li)
  while ($('log').children.length > 6) $('log').firstChild.remove()
  setTimeout(() => li.remove(), 12000)
}
function land(d) { Object.assign(self, { d: E.unit(d), v: [0, 0, 0], vy: 0, leap: false }); self.y = floorAt(self.d, -1e4, world); terrain.dirty = true }

// ---------- controls ----------
const keys = new Set(), stick = { x: 0, y: 0 }
const typing = () => /INPUT|SELECT/.test(document.activeElement?.tagName) && document.activeElement.type !== 'range'
addEventListener('keydown', (e) => {
  sfx.startAudio()
  if (!me || !$('cover').hidden) return
  if (e.key === 'Escape') { $('map').hidden = true; return document.activeElement.blur() }
  if (typing()) return
  if (e.code === 'KeyM' && !e.repeat) return openMap()
  if (me.god || self.dead) return
  const onButton = document.activeElement?.tagName === 'BUTTON'
  if (e.key === 'Enter' && !onButton) { e.preventDefault(); return $('chatText').focus() }
  if (/^(Key[WASD]|Arrow.*|Space|Shift.*)$/.test(e.code) && !(e.code === 'Space' && onButton)) { if (e.code !== 'ShiftLeft') e.preventDefault(); keys.add(e.code) }
  if (e.repeat) return
  if (e.code === 'KeyF') use(); if (e.code === 'KeyE') ride(); if (e.code === 'KeyQ') send({ t: 'eat' }); if (e.code === 'KeyH' && car) sfx.horn()
})
addEventListener('keyup', (e) => keys.delete(e.code))
addEventListener('blur', () => keys.clear())
function wants() {
  const on = (...k) => k.some((x) => keys.has(x))
  const x = (on('KeyD', 'ArrowRight') ? 1 : 0) - (on('KeyA', 'ArrowLeft') ? 1 : 0) + stick.x, y = (on('KeyW', 'ArrowUp') ? 1 : 0) - (on('KeyS', 'ArrowDown') ? 1 : 0) + stick.y, l = Math.hypot(x, y)
  return { x: clamp(x, -1, 1), y: clamp(y, -1, 1), go: Math.min(1, l) * (l > 0.12), turn: Math.atan2(x, y), run: on('ShiftLeft', 'ShiftRight') || Math.hypot(stick.x, stick.y) > 0.92, jump: on('Space') || jumping }
}
let jumping = false, target = null

// What is in front of you, ready to be hit, gathered or ridden.
function look() {
  if (me.god || self.dead) return null
  if (car) return null
  const ahead = (d, reach) => { const m = metres(d, self.d); return m < reach && (m < 1.3 || Math.abs(Math.atan2(Math.sin(E.bearingTo(self.d, d) - self.b), Math.cos(E.bearingTo(self.d, d) - self.b))) < 1) ? m : null }
  let best = null, near = 1e9
  const offer = (m, x) => { if (m !== null && m < near) { near = m; best = x } }
  for (const q of beings.values()) if (q.type === 'animal' && !q.dead) offer(ahead(q.d, 2.6 + q.obj.userData.size * 0.5), { do: 'hit', q, say: `Click to hit the ${nameOf(q.k)}` })
  for (const n of terrain.solids(self.d, 3)) offer(ahead(n.d, 2.4), { do: 'take', n, say: `Click to ${E.NODES[n.kind].verb}` })
  for (const q of beings.values()) if (q.type === 'car' && q.s !== 6) { const m = metres(q.d, self.d); if (m < 4 && m < near + 1) { best = { ...(best ?? {}), car: q, say: (best ? best.say + ', ' : '') + (best ? '' : '') + `E to ${q.driver ? 'ride along' : 'drive the ' + VEHICLES[q.k].name}` }; near = Math.min(near, m) } }
  return best
}
let swungAt = 0
function use() {
  const now = performance.now()
  if (car || self.dead || me.god || now - swungAt < 430) return
  swungAt = now; self.act = 9; self.actUntil = now + 420
  if (target?.do === 'hit') { send({ t: 'hit', id: target.q.id }); sfx.land('grass', 0.15) } else if (target?.do === 'take') { send({ t: 'take', id: target.n.id }); sfx.chop(target.n.kind, 1, 0) } else sfx.swing()
}
function ride() { if (car) send({ t: 'ride' }); else if (target?.car) send({ t: 'ride', id: target.car.id }) }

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
    r = R + Math.max(E.height(d, world), world.physics.sea)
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
  else if (me) { self.yaw += dx * 0.0058; eye.pitch = clamp(eye.pitch + dy * 0.004, -0.5, 1.4) }
})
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
$('jump').onpointerdown = () => (jumping = true); $('jump').onpointerup = $('jump').onpointercancel = () => (jumping = false)
$('use').onclick = () => use(); $('ride').onclick = () => ride()

// ---------- buttons and panels ----------
function button(parent, text, click) { const el = document.createElement('button'); el.type = 'button'; el.textContent = text; el.onclick = () => click(el); parent.append(el); return el }
for (const [text, n] of MOVES) button($('deeds'), text, (el) => { self.act = n; self.actUntil = performance.now() + (n === 8 ? 3000 : n === 11 ? 8000 : 600_000); el.blur() })
for (const [k, text] of PLACES) button($('deeds'), text, (el) => { if (!car) send({ t: 'place', k, d: E.walk(self.d, self.b, 2) }); el.blur() })
$('eat').onclick = (e) => { send({ t: 'eat' }); e.currentTarget.blur() }; $('axe').onclick = (e) => { send({ t: 'axe' }); e.currentTarget.blur() }
$('respawn').onclick = () => send({ t: 'respawn' })
function drawBag() {
  const h = $('health'), v = self.hp
  h.className = 'bar big' + (v < 30 ? ' low' : v < 60 ? ' mid' : ''); h.firstChild.style.transform = `scaleX(${v / 100})`; h.lastChild.textContent = `${v} health`; h.setAttribute('aria-valuenow', v)
  $('bag').replaceChildren(...['wood', 'stone', 'iron', 'berries', 'meat'].filter((k) => self.inv[k]).map((k) => { const li = document.createElement('li'), b = document.createElement('b'); b.textContent = self.inv[k]; li.append(b, ' ' + k); return li }))
  $('axe').disabled = self.axe; $('axe').textContent = self.axe ? 'You have an axe' : 'Make an axe'
}
for (const [k, text] of TOOLS) {
  const el = button($('tools'), text, () => { tool = k; for (const o of $('tools').children) o.setAttribute('aria-pressed', o === el); $('brushRow').hidden = !['raise', 'lower'].includes(k) })
  el.setAttribute('aria-pressed', k === tool)
}
$('brushRow').hidden = true
$('brush').oninput = () => ($('brushOut').textContent = brush() * 2 + ' m'); $('brush').oninput()
for (const [form, input, type] of [['chat', 'chatText', 'chat'], ['say', 'sayText', 'say']]) $(form).onsubmit = (e) => { e.preventDefault(); const m = $(input).value.trim(); if (m) send({ t: type, m }); $(input).value = ''; $(input).blur() }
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
  $('map').hidden = !$('map').hidden
  if ($('map').hidden) return
  if (!mapped) {
    mapped = true
    const c = $('mapView'), g = c.getContext('2d'), img = g.createImageData(c.width, c.height)
    for (let y = 0, i = 0; y < c.height; y++) for (let x = 0; x < c.width; x++, i += 4) { const p = MAPC[E.mapPixel((x + 0.5) / c.width, (y + 0.5) / c.height)]; img.data[i] = p[0]; img.data[i + 1] = p[1]; img.data[i + 2] = p[2]; img.data[i + 3] = 255 }
    g.putImageData(img, 0, 0)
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
  const m = { t: 'mv', d: x.d.map((v) => +v.toFixed(8)), b: +(x.b % 6.2832).toFixed(3), y: +x.y.toFixed(2), s: Math.min(10, doing), ...(car ? { v: +car.v.toFixed(1) } : {}) }
  const s = JSON.stringify(m)
  if (s !== lastSent) { lastSent = s; send(m) }
}, 200)
setInterval(() => send({ t: 'ping' }), 20000)

let quarter = 0, surround = {}
setInterval(() => { // slow things, four times a second
  if (!me || !world || !terrain) return
  const d = me.god ? god.d : car?.d ?? self.d, low = !me.god || god.h < 400, h = E.height(d, world), t = E.temperature(d, h, world.physics), bio = E.climateAt(d), c = E.cityAt(d, 12), up = E.dot(d, sun)
  target = look()
  const say = self.dead ? '' : car ? '' : target?.say ?? ''
  $('hint').hidden = !say; $('hint').textContent = say; $('use').textContent = target?.do === 'take' ? 'Take' : 'Hit'; $('ride').textContent = car ? 'Get out' : 'Ride'
  $('speed').hidden = !car; document.body.classList.toggle('riding', !!car)
  if (car) { $('speed').textContent = Math.round(Math.abs(car.v) * 3.6); const s = document.createElement('small'); s.textContent = `km/h, vehicle ${car.hp}%`; $('speed').append(s) }
  if (!me.god) {
    $('biome').textContent = c ? c.name : wetness(d, world) > 0.3 ? 'Sea' : t < -4 ? 'Snow' : E.BIOMES[bio]
    const [la, lo] = E.toLatLon(d)
    $('weather').textContent = `${Math.round(t)} °C, ${Math.abs(la).toFixed(1)}° ${la < 0 ? 'S' : 'N'} ${Math.abs(lo).toFixed(1)}° ${lo < 0 ? 'W' : 'E'}`
  }
  let sea = 0
  if (low && ++quarter % 4 === 1) { for (let i = 0; i < 12; i++) { const m = i < 6 ? 25 : 80; if (E.height(E.walk(d, i * 1.047, m), world) < world.physics.sea) sea = Math.max(sea, i < 6 ? 1 : 0.5) } surround.sea = sea }
  const wooded = { [E.JUNGLE]: 1, [E.FOREST]: 0.8, [E.TAIGA]: 0.6 }[bio] ?? 0.12
  Object.assign(surround, { wind: low ? clamp(h / 45 + ({ [E.DESERT]: 0.35, [E.ICE]: 0.6, [E.TUNDRA]: 0.5 }[bio] ?? 0.1), 0, 1) : 0.4, town: c?.kind === 'city' && low ? 1 : 0, trees: c || !low ? 0 : wooded, birds: low && t > 2 ? (c ? 0.25 : wooded) : 0, night: up < -0.05 ? 1 : 0 })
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
function label(q, at, up, t, isSelf) {
  const m = Math.hypot(at[0] - O[0], at[1] - O[1], at[2] - O[2]), talking = q.says && t < q.saysUntil && !muted.has(q.id)
  const show = isSelf ? talking : m < (q.type === 'person' ? 70 : q.type === 'car' ? 14 : 32) || (q.hitAt > t - 6000 && m < 80) || (talking && m < 90)
  if (!show) { if (q.tag) q.tag.hidden = true; return }
  if (!q.tag) {
    q.tag = document.createElement('div'); q.tag.className = 'tag'
    q.saysEl = document.createElement('q'); q.nameEl = document.createElement('b'); q.barEl = document.createElement('div'); q.barEl.className = 'bar'; q.barEl.append(document.createElement('i'))
    q.nameEl.textContent = isSelf ? '' : q.type === 'person' ? q.name : q.type === 'animal' ? '' : ''
    if (q.bot) { const s = document.createElement('small'); s.textContent = ' bot'; q.nameEl.append(s) }
    q.tag.append(q.saysEl, q.nameEl, q.barEl); $('labels').append(q.tag)
    if (isSelf) q.barEl.hidden = true
  }
  const d = E.unit(at)
  tmp.set(at[0] + d[0] * up - O[0], at[1] + d[1] * up - O[1], at[2] + d[2] * up - O[2]).project(camera)
  q.tag.hidden = tmp.z > 1 || Math.abs(tmp.x) > 1.2
  if (q.tag.hidden) return
  q.tag.style.transform = `translate(${((tmp.x + 1) / 2) * innerWidth}px, ${((1 - tmp.y) / 2) * innerHeight}px) translate(-50%, -100%)`
  q.saysEl.hidden = !talking
  if (talking && q.saysEl.textContent !== q.says) q.saysEl.textContent = q.says
  if (!isSelf) { const v = clamp(q.hp / q.max, 0, 1); q.barEl.hidden = q.dead || (q.type === 'car' && v === 1); q.barEl.className = 'bar' + (v < 0.3 ? ' low' : v < 0.6 ? ' mid' : ''); q.barEl.firstChild.style.transform = `scaleX(${v})` }
}

// ---------- every frame ----------
const mats = new THREE.Matrix4(), tilt = new THREE.Matrix4()
const HERE = [0, 0, 0]
function pose(obj, d, b, y, pitch = 0) { // place something, measured from the camera
  upright(d, b, 0, 1, HERE, mats)
  if (pitch) mats.multiply(tilt.makeRotationX(-pitch))
  const p = spot(d, y)
  mats.setPosition(p[0] - O[0], p[1] - O[1], p[2] - O[2])
  obj.matrixAutoUpdate = false; obj.matrix.copy(mats)
  return p
}
function seated(obj, v, n) { const s = SEATS[v.k][n] ?? SEATS[v.k][0], f = E.heading(v.d, v.b), up = v.d, side = E.cross(up, f), p = spot(v.d, v.y ?? 0).map((x, i) => x + side[i] * s[0] + up[i] * (s[1] - 0.25) + f[i] * s[2]); const d = E.unit(p); return pose(obj, d, v.b, Math.hypot(...p) - R) }
function posing(q) { const v = q.obj.userData, r = (q.v * (q.dt ?? 0)); for (const w of v.wheels) { w.spin.rotation.x += r / w.r; if (w.front) w.j.rotation.y = -(q.steer ?? 0) * 0.8 } }

const io = {
  jump: () => sfx.jump(), splash: (v) => sfx.splash(v),
  land: (v) => sfx.land(surfaceAt(self.d, world), clamp((v - 3) / 12, 0, 1)),
  fall: (v, w) => send({ t: 'fall', v: +v.toFixed(2), w }),
}
const carIo = {
  crash: (v, id) => { sfx.bang(v, 1, 0); shake = Math.min(1, v / 18); if (v > 5) send({ t: 'crash', v: +v.toFixed(1), id }) },
  ram: (a, v) => { sfx.bang(v * 0.6, 0.9, 0); shake = 0.3; send({ t: 'ram', id: a.id, v: +v.toFixed(1) }) },
  bump: (v) => { sfx.bang(v * 0.6, 0.5, 0); shake = clamp(v / 25, 0, 0.6) }, fall: (v) => send({ t: 'fall', v: +v.toFixed(2) }),
  drown: (dt) => { drowned += dt; if (drowned > 1) { drowned = 0; send({ t: 'crash', v: 14 }) } },
}
let drowned = 0, shake = 0, stride = 0, last = performance.now(), solids = [], solidAt = 0, camGround = 0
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
    const k = Math.min(1, dt * 6), jump = metres(q.d, q.to) > 60, was = q.d
    q.d = jump ? q.to.slice() : E.unit(q.d.map((v, i) => v + (q.to[i] - v) * k)); q.b = turn(q.b, q.toB, dt * 8)
    const m = metres(was, q.d)
    q.pace = q.pace === undefined ? 0 : q.pace + (m / Math.max(dt, 0.001) - q.pace) * Math.min(1, dt * 5)
    if (q.type !== 'person' || !q.car) { const g = q.toY ?? E.height(q.d, world); q.y = q.y === null || jump ? g : q.y + (g - q.y) * Math.min(1, dt * 11) }
    q.dt = dt
  }
  if (t > solidAt) { solidAt = t + 150; const at = car?.d ?? self.d; solids = me.god ? [] : [...terrain.solids(at, 45).map((n) => ({ id: n.id, d: n.d, solid: E.NODES[n.kind].r * n.size, top: n.h + (n.kind === 'tree' ? 6 : 1.1) }))] }
  const bumpers = me.god ? [] : [...solids, ...[...beings.values()].filter((q) => q.type === 'car' && q !== car && metres(q.d, car?.d ?? self.d) < 14)]

  // you
  if (!me.god && !self.dead) {
    const w = wants()
    if (car && seat === 0) {
      const n = Math.max(1, Math.ceil(dt / 0.012)), beasts = [...beings.values()].filter((q) => q.type === 'animal' && metres(q.d, car.d) < 14)
      for (let i = 0; i < n; i++) moveCar(car, { gas: w.y, turn: w.x, stop: keys.has('Space') || jumping }, dt / n, world, bumpers, beasts, carIo)
      car.dt = dt; self.d = car.d; self.y = car.y; self.yaw = turn(self.yaw, car.b, fingers.size ? 0 : dt * (Math.abs(car.v) > 2 ? 2.4 : 0))
    } else if (car) { self.d = car.d; self.y = car.y; self.yaw = turn(self.yaw, car.b, fingers.size ? 0 : dt * 2.4) }
    else {
      const n = Math.max(1, Math.ceil(dt / 0.017))
      if (w.go > 0.1) self.act = 0
      for (let i = 0; i < n; i++) movePerson(self, w, dt / n, world, bumpers, io)
      if (self.doing === 1 || self.doing === 2 || self.doing === 3 || self.doing === 5) {
        stride += self.doing === 5 ? dt * 2.6 : self.speed * dt / (self.doing === 2 ? 1.75 : self.doing === 3 ? 1.5 : 1.1)
        if (stride > 1) { stride = 0; sfx.step(self.doing === 3 ? 'water' : self.doing === 5 ? 'stone' : surfaceAt(self.d, world), self.doing === 2 ? 1.35 : 0.9) }
      }
    }
  }

  // the camera
  let up, alt, look3
  const ground = world.physics.sea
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
  } else {
    up = self.d
    const back = E.heading(up, self.yaw + Math.PI), high = self.dead ? 0.7 : car ? 1.7 : self.swim ? 1.35 : 1.55, dist = (car ? eye.dist * 0.7 + 4.5 : eye.dist), head = spot(up, self.y + high), cp = Math.cos(eye.pitch), sp = Math.sin(eye.pitch)
    const want = head.map((v, i) => v + back[i] * cp * dist + up[i] * sp * dist)
    // keep the camera out of the ground and out of buildings
    for (let k = 1; k > 0.12; k -= 0.12) { const p = head.map((v, i) => v + (want[i] - v) * k), d = E.unit(p), y = Math.hypot(...p) - R; if (!E.keepOut(d, y, 0.35).hit || k < 0.25) { for (let i = 0; i < 3; i++) want[i] = p[i]; break } }
    const cd = E.unit(want), floor = R + Math.max(E.height(cd, world), ground) + 0.45
    if (Math.hypot(...want) < floor) for (let i = 0; i < 3; i++) want[i] = cd[i] * floor
    const drop = calm ? 1 : smooth(0, 3600, t - eye.start) // arrive from space, then follow
    for (let i = 0; i < 3; i++) O[i] = want[i] + up[i] * 90_000 * (1 - drop) ** 4 + (shake ? (Math.random() - 0.5) * shake * 0.4 : 0)
    shake = Math.max(0, shake - dt * 2)
    look3 = head; camera.up.fromArray(up)
    terrain.window.value = drop < 1 ? 0 : Math.hypot(O[0] - head[0], O[1] - head[1], O[2] - head[2]) - 0.9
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
    if (q.type === 'car') { posing(q); at = pose(q.obj, q.d, q.b, q.y ?? 0, q === car && !seat ? q.pitch : slopeAt(q)); label(q, at, 2.1, t) }
    else if (q.type === 'animal') { at = pose(q.obj, q.d, q.b, q.y ?? 0); animateAnimal(q.obj, dt, q.dead ? 6 : q.pace > ANIMALS[q.k].walk * 1.7 ? 2 : q.pace > 0.25 ? 1 : 0); label(q, at, q.obj.userData.size * 1.55 + 0.3, t) }
    else {
      const v = q.car && beings.get(q.car)
      if (v) { at = seated(q.obj, v, q.seat); animatePerson(q.obj, s, dt, 7) }
      else { at = pose(q.obj, q.d, q.b, q.y ?? 0); animatePerson(q.obj, s, dt, q.dead ? 6 : q.strike > t ? 9 : q.s > 2 ? q.s : q.pace > 4 ? 2 : q.pace > 0.3 ? 1 : q.s > 2 ? q.s : 0) }
      label(q, at, 2.1, t)
    }
  }
  if (self.body && !me.god) {
    const at = car ? seated(self.body, car, seat) : pose(self.body, self.d, self.b, self.y)
    animatePerson(self.body, s, dt, self.dead ? 6 : car ? 7 : self.act && t < self.actUntil && (self.doing < 2 || self.act === 9) ? self.act : self.doing)
    label(self, at, 2, t, true)
  }

  // light and sky
  const lit = E.dot(up, sun), day = smooth(-0.18, 0.2, lit), dusk = Math.max(0, 1 - Math.abs(lit) / 0.2) * 0.75, space = smooth(9000, 70_000, over), u = dome.material.uniforms
  for (const [k, i] of [['low', 0], ['high', 1]]) u[k].value.copy(COLORS.night[i]).lerp(COLORS.day[i], day).lerp(COLORS.dusk[i], dusk * (i ? 0.5 : 0.8))
  u.up.value.fromArray(cd); u.sun.value.fromArray(sun); u.space.value = space
  stars.material.opacity = Math.max(space, 1 - day)
  scene.fog.color.copy(u.low.value).lerp(slope.set(0, 0, 0) && u.high.value, 0.12)
  scene.fog.near = 500 + over * 3; scene.fog.far = 5200 + over * 22; if (space > 0.4) scene.fog.near = scene.fog.far = 1e7
  sunlight.intensity = (0.5 + world.physics.sun * 2.2) * smooth(-0.12, 0.1, me.god && over > 4000 ? 1 : lit)
  sunlight.castShadow = over < 260 && lit > 0.02
  const focus = new THREE.Vector3(look3[0] - O[0], look3[1] - O[1], look3[2] - O[2])
  sunlight.target.position.copy(focus); sunlight.position.fromArray(sun).multiplyScalar(190).add(focus)
  fill.position.fromArray(up); fill.intensity = 0.8 + day * 0.95 + space * 0.3
  nightLights(1 - smooth(-0.08, 0.12, lit))
  if (bolt) { if (t > bolt.until) { scene.remove(bolt); bolt.geometry.dispose(); bolt = null } }
  if (fires(t)) { /* flicker is handled there */ }

  const loudCar = car ?? [...beings.values()].filter((q) => q.type === 'car' && q.driver && metres(q.d, me.god ? god.d : self.d) < 45)[0]
  sfx.surroundings({ ...surround, speed: car ? Math.abs(car.v) : self.doing === 4 ? Math.abs(self.vy) * 0.8 : 0, engine: loudCar ? { v: Math.abs(loudCar.v), on: car ? Math.abs(wants().y) > 0 : false, bike: loudCar.k === 'bike' } : null })
  renderer.render(scene, camera)
}
const slopeAt = (q) => { const n = VEHICLES[q.k].base / 2; if (metres(q.d, me.god ? god.d : self.d) > 150) return 0; return Math.atan2(E.height(E.walk(q.d, q.b, n), world) - E.height(E.walk(q.d, q.b, -n), world), n * 2) }

// Fires light up what is around them.
const lamp = new THREE.PointLight('#ff9a4a', 0, 26, 1.6)
scene.add(lamp)
function fires(t) {
  const at = me.god ? god.d : self.d
  let best = null, near = 60
  for (const x of terrain.things.values()) if (x.kind === 'fire') { const m = metres(x.d, at); if (m < near) { near = m; best = x } }
  const c = E.cityAt(at)
  if (!best && c?.kind === 'village') best = c
  if (!best) { lamp.intensity = 0; return false }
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
if (location.hostname === 'localhost' || location.hostname === '127.0.0.1') globalThis.earth2 = { sfx, renderer, self, eye, god, beings, E, send, get car() { return car }, get world() { return world }, set phase(v) { phase = v; hear.time = () => {} }, get terrain() { return terrain }, get target() { return target }, land, use, ride } // for tests on this computer
