import * as THREE from 'three'
import { RADIUS, PHYSICS, unit, dot, clamp, smooth, height, temperature, moisture, biome, angle } from '../shared/planet.js'
import { Globe, stand } from './globe.js'
import { makePerson, animatePerson } from './models.js'

const $ = (id) => document.getElementById(id)
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
const PLACES = [['tree', 'Plant a tree'], ['fire', 'Light a fire'], ['cairn', 'Stack stones'], ['flower', 'Sow flowers']]
const MOVES = [['wave', 'Wave'], ['dance', 'Dance'], ['sit', 'Sit']]
const TOOLS = [['look', 'Look around'], ['raise', 'Raise land'], ['lower', 'Lower land'], ['seed', 'Seed life'], ['bolt', 'Lightning']]
const SLIDERS = {
  gravity: ['Gravity', (v) => v.toFixed(2) + ' g'], sun: ['Sunlight', (v) => Math.round(v * 100) + '%'],
  sea: ['Sea level', (v) => (v > 0 ? '+' : '') + v + ' m'], day: ['Length of a day', (v) => (v < 60 ? v + ' s' : +(v / 60).toFixed(1) + ' min')],
}

// ---------- scene ----------
const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true })
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75))
renderer.shadowMap.enabled = true
const scene = new THREE.Scene()
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 2500)
const globe = new Globe()
scene.add(globe)
const sunlight = new THREE.DirectionalLight('#fff3dc', 2.7)
const fill = new THREE.HemisphereLight('#cfe6ff', '#8a7a9a', 0.7)
sunlight.castShadow = true
sunlight.shadow.mapSize.set(1024, 1024)
sunlight.shadow.bias = -0.002
sunlight.shadow.normalBias = 0.05
Object.assign(sunlight.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 10, far: 160 })
scene.add(sunlight, sunlight.target, fill)
const sunBall = new THREE.Mesh(new THREE.SphereGeometry(26, 24, 16), new THREE.MeshBasicMaterial({ color: '#fff2c4', fog: false }))
const moon = new THREE.Mesh(new THREE.IcosahedronGeometry(9, 2), new THREE.MeshLambertMaterial({ color: '#d8d4e2', flatShading: true, fog: false }))
const stars = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ color: '#ffffff', size: 2.2, sizeAttenuation: false, transparent: true, fog: false, depthWrite: false }))
stars.geometry.setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: 1400 }, () => new THREE.Vector3().randomDirection().multiplyScalar(1500).toArray()).flat(), 3))
scene.add(sunBall, moon, stars)
const SKY = { day: new THREE.Color('#8ccdf0'), dusk: new THREE.Color('#f0a07c'), night: new THREE.Color('#12123a'), space: new THREE.Color('#0b0a1a') }
scene.background = new THREE.Color()
scene.fog = new THREE.Fog('#fff', 60, 220)

function resize() {
  const w = innerWidth, h = innerHeight
  renderer.setSize(w, h, false)
  camera.aspect = w / h
  if (me?.god) camera.setViewOffset(w, h, w > 700 ? 155 : 0, w > 700 ? 0 : h * 0.2, w, h) // keep the planet clear of the panel
  else camera.clearViewOffset()
  camera.updateProjectionMatrix()
}
addEventListener('resize', resize)

// ---------- state ----------
let me = null, ws = null, world = null, phase = 0, retry = 0, login = '', ended = false
const people = new Map() // everyone else
const muted = new Set()
const self = { d: [1, 0, 0], look: [0, 1, 0], f: [0, 1, 0], alt: 0, vy: 0, ground: 0, moving: false, body: null, sent: '' }
const eye = { pitch: 0.32, dist: 8, start: 0 }
const orbit = { lon: 0.6, lat: 0.35, dist: 190 }
let tool = 'look'
const V = () => new THREE.Vector3()
const a = V(), b = V(), c = V(), q = new THREE.Quaternion(), sun = V()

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
$('coverButton').onclick = () => { cover('Finding the planet'); retry = 0; connect() }

const hear = {
  bye(m) { login = m.next; ended = true; ws.close(); if (m.why === 4401) cover('Log in on the portfolio to step onto the planet.', login); else cover('Earth 2 is full right now. Try again in a few minutes.', null, true) },
  welcome(m) {
    retry = 0; me = m.me; login = m.login; phase = m.phase
    setWorld(m.world)
    globe.setThings(m.things)
    hear.life({ ...m, phase: m.phase })
    for (const id of [...people.keys()]) drop(id)
    m.people.forEach(addPerson)
    document.body.classList.toggle('god', me.god)
    $('hud').hidden = false; $('human').hidden = me.god; $('god').hidden = !me.god; $('place').hidden = me.god; $('forget').hidden = me.god
    if (me.god) drawSliders()
    else { land(m.me.d); if (!self.body) { self.body = makePerson({ skin: m.me.skin, shirt: m.me.shirt }); scene.add(self.body) } eye.start = performance.now() }
    resize(); listPeople(); cover(null)
  },
  in(m) { addPerson(m.p); note(`${m.p.name} arrived`); listPeople() },
  out(m) { const p = people.get(m.id); if (p) { note(`${p.name} left`); drop(m.id); listPeople() } },
  pos(m) { for (const [id, x, y, z, fx, fy, fz, alt, walk] of m.p) { const p = people.get(id); if (p) Object.assign(p, { to: [x, y, z], toF: [fx, fy, fz], alt, walk, seen: performance.now() }) } },
  snap(m) { land(m.d) },
  life(m) {
    phase = m.phase
    globe.setCreatures(m.creatures)
    const l = m.life
    $('life').textContent = l.n ? `${l.n} creatures, generation ${l.gen}. On average they are ${l.size < 0.85 ? 'small' : l.size < 1.35 ? 'medium-sized' : 'huge'}, ${l.speed < 0.85 ? 'slow' : l.speed < 1.4 ? 'steady' : 'fast'} and ${l.fur < 0.33 ? 'bare-skinned' : l.fur < 0.6 ? 'short-haired' : 'thickly furred'}.` : 'Nothing is alive. Pick Seed life and touch some land.'
  },
  chat(m) {
    if (muted.has(m.id)) return
    note(`${m.name}: ${m.m}`)
    const p = m.id === me.id ? self : people.get(m.id)
    if (p) { p.says = m.m; p.saysUntil = performance.now() + 4000 + m.m.length * 60 }
  },
  emote(m) { const p = people.get(m.id); if (p) act(p.body, m.e) },
  thing(m) { const [id, kind, ...d] = m.p; globe.things.set(id, { kind, d, f: unit([d[1] + 0.01, -d[0], id % 3]) }); globe.arrange() },
  gone(m) { m.ids.forEach((id) => globe.things.delete(id)); globe.arrange() },
  physics(m) {
    world.physics = m.physics; globe.stale = true
    if (me.god) drawSliders()
    else note({ gravity: `God set gravity to ${m.physics.gravity.toFixed(2)} g`, sun: `God set the sun to ${Math.round(m.physics.sun * 100)}%`, sea: 'God moved the sea', day: 'God changed the length of the day' }[m.k])
  },
  edit(m) { globe.edit(m.e) },
  bolt(m) { strike(m.d) },
  sky(m) { $('sky').textContent = m.m; $('sky').hidden = false; clearTimeout(hear.t); hear.t = setTimeout(() => ($('sky').hidden = true), 5000 + m.m.length * 50) },
  note(m) { note(m.m) },
  remade(m) {
    setWorld(m.world); globe.setThings([]); globe.creatures.clear(); hear.life({ ...m, phase })
    for (const p of m.people) { if (p.id === me.id) land(p.d); else { const o = people.get(p.id); if (o) { o.at = p.d.slice(); o.to = p.d } } }
    note('God made a new world'); if (me.god) drawSliders()
  },
}
function setWorld(w) { world = w; globe.build(w) }
function addPerson(p) {
  drop(p.id)
  const body = makePerson(p), tag = document.createElement('div'), name = document.createElement('b'), says = document.createElement('q')
  tag.className = 'tag'; name.textContent = p.name; says.hidden = true
  tag.append(says, name); $('labels').append(tag); scene.add(body)
  people.set(p.id, { ...p, body, tag, saysEl: says, at: p.d.slice(), to: p.d, atF: p.f.slice(), toF: p.f, alt: 0, y: 0, walk: 0, seen: 0 })
}
function drop(id) { const p = people.get(id); if (!p) return; scene.remove(p.body); p.tag.remove(); people.delete(id) }
function act(body, e) { if (body) Object.assign(body.userData, { emote: e, until: performance.now() / 1000 + (e === 'wave' ? 3 : e === 'dance' ? 8 : 600) }) }
function note(text) {
  const li = document.createElement('li')
  li.textContent = text
  $('log').append(li)
  while ($('log').children.length > 6) $('log').firstChild.remove()
  setTimeout(() => li.remove(), 14000)
}

// ---------- the human ----------
const groundAt = (d) => { const h = globe.surface(d), s = world.physics.sea; return h > s ? h : temperature(d, s, world.physics) < -7 ? s : Math.max(h, s - 1.05) }
function tangent(v, d) { const k = dot(v, d); const t = v.map((x, i) => x - d[i] * k); return Math.hypot(...t) > 1e-3 ? unit(t) : unit([d[1], -d[0], 0.01]) }
function land(d) { self.d = unit(d); self.look = tangent(self.look, self.d); self.f = tangent(self.f, self.d); self.alt = 0; self.vy = 0; self.ground = groundAt(self.d) }

const keys = new Set(), stick = { x: 0, y: 0 }
const typing = () => /INPUT/.test(document.activeElement?.tagName) && document.activeElement.type !== 'range'
addEventListener('keydown', (e) => {
  if (!me || me.god || !$('cover').hidden) return
  if (e.key === 'Escape') return document.activeElement.blur()
  if (typing()) return
  if (e.key === 'Enter' && document.activeElement?.tagName !== 'BUTTON') { e.preventDefault(); return $('chatText').focus() }
  if (/^(Key[WASD]|Arrow.*|Space)$/.test(e.code) && !(e.code === 'Space' && document.activeElement?.tagName === 'BUTTON')) { e.preventDefault(); keys.add(e.code); if (e.code === 'Space') jump() }
})
addEventListener('keyup', (e) => keys.delete(e.code))
addEventListener('blur', () => keys.clear())
function jump() { if (self.alt < 0.05) self.vy = 6.2 }

function walk(dt) {
  const on = (...k) => k.some((x) => keys.has(x))
  let x = (on('KeyD', 'ArrowRight') ? 1 : 0) - (on('KeyA', 'ArrowLeft') ? 1 : 0) + stick.x
  let y = (on('KeyW', 'ArrowUp') ? 1 : 0) - (on('KeyS', 'ArrowDown') ? 1 : 0) + stick.y
  const len = Math.hypot(x, y)
  self.moving = len > 0.12
  if (self.moving) {
    const s = Math.min(1, len)
    a.fromArray(self.d); b.fromArray(self.look); c.crossVectors(b, a) // up, forward, right
    const go = b.clone().multiplyScalar(y / len).addScaledVector(c, x / len).normalize()
    const wet = self.ground < world.physics.sea - 0.3
    q.setFromAxisAngle(c.crossVectors(a, go).normalize(), ((wet ? 3.2 : 6.5) * s * dt) / RADIUS)
    self.d = unit(a.applyQuaternion(q).toArray())
    self.look = tangent(b.applyQuaternion(q).applyAxisAngle(a, -x * dt * 0.7).toArray(), self.d)
    const f = go.applyQuaternion(q).toArray(), k = Math.min(1, dt * 12)
    self.f = tangent(self.f.map((v, i) => v + (f[i] - v) * k + 1e-4 * i), self.d)
  }
  const g = groundAt(self.d), before = self.ground
  self.ground = g
  if (self.alt > 0) self.alt = Math.max(0, self.alt + before - g) // keep flying level when the land drops away
  self.vy -= 15 * world.physics.gravity * dt
  self.alt += self.vy * dt
  if (self.alt <= 0) { self.alt = 0; self.vy = 0 }
}
setInterval(() => {
  if (!me || me.god) return
  const m = { t: 'mv', d: self.d.map((v) => +v.toFixed(5)), f: self.f.map((v) => +v.toFixed(3)), a: +self.alt.toFixed(2), w: self.moving ? 1 : 0 }
  const s = JSON.stringify(m)
  if (s !== self.sent) { self.sent = s; send(m) }
}, 200)
setInterval(() => send({ t: 'ping' }), 20000)

// ---------- pointer: look, orbit, and god's hand ----------
const ray = new THREE.Raycaster(), fingers = new Map()
let painting = false, painted = 0, pinch = 0
const view = $('view')
function touchPoint(e) {
  ray.setFromCamera({ x: (e.clientX / innerWidth) * 2 - 1, y: 1 - (e.clientY / innerHeight) * 2 }, camera)
  const hit = ray.intersectObjects([globe.ground, globe.sea], false)[0]
  return hit && unit(hit.point.toArray())
}
function useTool(e, first) {
  const d = touchPoint(e)
  if (!d) return false
  const now = performance.now()
  if (!first && (now - painted < 140 || tool === 'seed' || tool === 'bolt')) return true
  painted = now
  if (tool === 'raise' || tool === 'lower') send({ t: 'edit', d, r: +$('brush').value, a: tool === 'raise' ? 0.7 : -0.7 })
  else send({ t: tool, d })
  return true
}
view.addEventListener('pointerdown', (e) => {
  document.activeElement?.blur()
  view.setPointerCapture(e.pointerId)
  fingers.set(e.pointerId, [e.clientX, e.clientY])
  painting = !!me?.god && tool !== 'look' && e.button === 0 && fingers.size === 1 && useTool(e, true)
  if (fingers.size > 1) painting = false
})
view.addEventListener('pointermove', (e) => {
  const was = fingers.get(e.pointerId)
  if (!was) return
  const dx = e.clientX - was[0], dy = e.clientY - was[1]
  fingers.set(e.pointerId, [e.clientX, e.clientY])
  if (fingers.size === 2) {
    const [p, r] = [...fingers.values()], gap = Math.hypot(p[0] - r[0], p[1] - r[1])
    if (pinch) zoom(pinch / gap)
    pinch = gap
    return
  }
  if (painting) return void useTool(e)
  if (me?.god) { const k = 0.0045 * (orbit.dist - RADIUS) / 130; orbit.lon += dx * k; orbit.lat = clamp(orbit.lat + dy * k, -1.5, 1.5) }
  else if (me) {
    self.look = tangent(a.fromArray(self.look).applyAxisAngle(b.fromArray(self.d), -dx * 0.006).toArray(), self.d)
    eye.pitch = clamp(eye.pitch + dy * 0.004, -0.1, 1.35)
  }
})
for (const k of ['pointerup', 'pointercancel']) view.addEventListener(k, (e) => { fingers.delete(e.pointerId); painting = false; pinch = 0 })
view.addEventListener('contextmenu', (e) => e.preventDefault())
function zoom(k) { orbit.dist = clamp(orbit.dist * k, 85, 330); eye.dist = clamp(eye.dist * k, 4, 26) }
view.addEventListener('wheel', (e) => { e.preventDefault(); zoom(Math.exp(e.deltaY * 0.001)) }, { passive: false })

const st = $('stick')
const steer = (e) => {
  const r = st.getBoundingClientRect()
  let x = (e.clientX - r.left - r.width / 2) / 44, y = (e.clientY - r.top - r.height / 2) / 44
  const l = Math.max(1, Math.hypot(x, y))
  stick.x = x / l; stick.y = -y / l
  st.firstChild.style.transform = `translate(${stick.x * 36}px, ${-stick.y * 36}px)`
}
st.onpointerdown = (e) => { st.setPointerCapture(e.pointerId); steer(e) }
st.onpointermove = (e) => st.hasPointerCapture(e.pointerId) && steer(e)
st.onpointerup = st.onpointercancel = () => { stick.x = stick.y = 0; st.firstChild.style.transform = '' }
$('jump').onpointerdown = jump

// ---------- buttons and panels ----------
function button(parent, text, click) { const el = document.createElement('button'); el.type = 'button'; el.textContent = text; el.onclick = () => click(el); parent.append(el); return el }
for (const [k, text] of MOVES) button($('deeds'), text, (el) => { act(self.body, k); send({ t: 'emote', e: k }); el.blur() })
for (const [k, text] of PLACES) button($('deeds'), text, (el) => { send({ t: 'place', k, d: unit(self.d.map((v, i) => v + self.f[i] * 0.03)) }); el.blur() })
for (const [k, text] of TOOLS) {
  const el = button($('tools'), text, () => { tool = k; for (const o of $('tools').children) o.setAttribute('aria-pressed', o === el); $('brushRow').hidden = !['raise', 'lower'].includes(k) })
  el.setAttribute('aria-pressed', k === tool)
}
$('brushRow').hidden = true
for (const [form, input, type] of [['chat', 'chatText', 'chat'], ['say', 'sayText', 'say']]) {
  $(form).onsubmit = (e) => { e.preventDefault(); const m = $(input).value.trim(); if (m) send({ t: type, m }); $(input).value = ''; $(input).blur() }
}
// Buttons that cannot be undone ask once more, in place.
function sure(el, ask, go) {
  const text = el.textContent
  let t
  el.onclick = () => {
    if (el.classList.contains('sure')) { clearTimeout(t); el.classList.remove('sure'); el.textContent = text; return go() }
    el.classList.add('sure'); el.textContent = ask
    t = setTimeout(() => { el.classList.remove('sure'); el.textContent = text }, 5000)
  }
}
sure($('remake'), 'Everything built here will be lost. Do it', () => send({ t: 'remake' }))
const goodbye = async (path) => { ended = true; const r = await post(path); ws.close(); location.href = r.next ?? login }
sure($('forget'), 'Delete for good', () => goodbye('/api/forget'))
$('logout').onclick = () => goodbye('/api/logout')

function drawSliders() {
  const box = $('sliders')
  for (const [k, [name, show]] of Object.entries(SLIDERS)) {
    let input = $('p-' + k)
    if (!input) {
      const label = document.createElement('label'), out = document.createElement('output')
      input = Object.assign(document.createElement('input'), { type: 'range', id: 'p-' + k, min: PHYSICS[k].min, max: PHYSICS[k].max, step: PHYSICS[k].step })
      input.oninput = () => (out.textContent = show(+input.value))
      input.onchange = () => send({ t: 'physics', k, v: +input.value })
      label.append(name, out, input); box.append(label)
    }
    input.value = world.physics[k]
    input.previousElementSibling.textContent = show(world.physics[k])
  }
}
$('companyToggle').onclick = (e) => { const open = $('companyBody').hidden; $('companyBody').hidden = !open; e.currentTarget.setAttribute('aria-expanded', open) }
function listPeople() {
  const n = people.size
  $('count').textContent = me.god ? (n === 1 ? '1 human here' : `${n} humans here`) : n ? `You and ${n} other${n > 1 ? 's' : ''}` : 'Just you'
  $('people').replaceChildren(...[...people.values()].map((p) => {
    const li = document.createElement('li'), name = document.createElement('span')
    name.textContent = p.name
    if (!me.god) { li.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1l5 13-5-3-5 3z"/></svg>'; p.arrow = li.firstChild }
    p.far = document.createElement('small')
    li.append(name, p.far)
    const el = button(li, me.god ? 'Remove' : muted.has(p.id) ? 'Unmute' : 'Mute', () => { muted.has(p.id) ? muted.delete(p.id) : muted.add(p.id); p.says = null; listPeople() })
    el.className = 'quiet'
    if (me.god) sure(el, 'Sure?', () => send({ t: 'remove', id: p.id }))
    return li
  }))
}
setInterval(() => {
  if (!me || !world || me.god) return
  const h = height(self.d, world), t = temperature(self.d, h, world.physics)
  $('biome').textContent = biome(h, t, moisture(self.d, world.seed), world.physics)
  $('weather').textContent = `${Math.round(t)} °C, gravity ${world.physics.gravity.toFixed(2)} g`
  for (const p of people.values()) {
    if (!p.arrow) continue
    p.far.textContent = Math.round(angle(self.d, p.at) * RADIUS) + ' m'
    const to = tangent(p.at, self.d), right = c.crossVectors(a.fromArray(self.look), b.fromArray(self.d)).toArray()
    p.arrow.style.transform = `rotate(${Math.atan2(dot(to, right), dot(to, self.look))}rad)`
  }
}, 250)

// ---------- lightning ----------
let bolt = null
function strike(d) {
  if (bolt) scene.remove(bolt)
  const up = new THREE.Vector3(...d), pts = []
  const base = RADIUS + Math.max(height(d, world), world.physics.sea)
  for (let i = 0; i <= 9; i++) pts.push(up.clone().multiplyScalar(base + i * 4).add(V().randomDirection().multiplyScalar(i ? 1.7 : 0)))
  bolt = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0), 60, 0.28, 5), new THREE.MeshBasicMaterial({ color: '#fdf6ff', fog: false }))
  bolt.until = performance.now() + 420
  scene.add(bolt)
  if (!me.god && !calm) $('flash').animate([{ opacity: angle(d, self.d) < 0.6 ? 0.55 : 0.12 }, { opacity: 0 }], 450)
}

// ---------- every frame ----------
const placeBody = (body, d, f, h) => { stand(d, f, h, 1, body.matrix); body.matrixAutoUpdate = false }
function label(p, d, h, t) {
  a.fromArray(d).multiplyScalar(RADIUS + h + 2.25)
  const horizon = b.copy(camera.position).sub(a).dot(c.fromArray(d)) > (me.god ? 20 : -1), far = a.distanceTo(camera.position)
  a.project(camera)
  const show = horizon && a.z < 1 && (me.god || far < 90)
  p.tag.hidden = !show
  if (!show) return
  p.tag.style.transform = `translate(${((a.x + 1) / 2) * innerWidth}px, ${((1 - a.y) / 2) * innerHeight}px) translate(-50%, -100%)`
  const talking = p.says && t < p.saysUntil
  p.saysEl.hidden = !talking
  if (talking && p.saysEl.textContent !== p.says) p.saysEl.textContent = p.says
}
self.tag = document.createElement('div'); self.tag.className = 'tag'; self.saysEl = document.createElement('q'); self.saysEl.hidden = true
self.tag.append(self.saysEl); $('labels').append(self.tag)

let last = performance.now(), painted2 = 0
function frame(t) {
  requestAnimationFrame(frame)
  const dt = Math.min(0.1, (t - last) / 1000), s = t / 1000
  last = t
  if (!world || !me) return
  phase = (phase + dt / world.physics.day) % 1
  if (globe.stale && t - painted2 > 350) { globe.stale = false; painted2 = t; globe.paint() }
  sun.set(Math.cos(phase * 6.2832), 0.22, Math.sin(phase * 6.2832)).normalize()
  sunBall.position.copy(sun).multiplyScalar(900)
  sunBall.scale.setScalar(0.7 + world.physics.sun * 0.5)
  moon.position.set(-Math.cos(phase * 6.2832 - 0.5), 0.35, -Math.sin(phase * 6.2832 - 0.5)).multiplyScalar(420)
  globe.air.material.uniforms.sun.value.copy(sun)
  sunlight.intensity = 1.6 + world.physics.sun * 1.3
  globe.moveCreatures(s, dt)

  const k = Math.min(1, dt * 7)
  for (const p of people.values()) {
    p.at = unit(p.at.map((v, i) => v + (p.to[i] - v) * k))
    p.atF = tangent(p.atF.map((v, i) => v + (p.toF[i] - v) * k + 1e-4 * i), p.at)
    p.y += (groundAt(p.at) + p.alt - p.y) * Math.min(1, dt * 12)
    placeBody(p.body, p.at, p.atF, p.y)
    animatePerson(p.body, s, dt, !!p.walk && t - p.seen < 700, p.alt > 0.15)
  }

  if (me.god) {
    const cl = Math.cos(orbit.lat)
    camera.up.set(0, 1, 0)
    camera.position.set(Math.sin(orbit.lon) * -cl, Math.sin(orbit.lat), Math.cos(orbit.lon) * cl).multiplyScalar(orbit.dist)
    camera.lookAt(0, 0, 0)
    sunlight.castShadow = false
    sunlight.position.copy(sun).multiplyScalar(200); sunlight.target.position.set(0, 0, 0)
    fill.position.copy(camera.position).normalize(); fill.intensity = 0.8
    scene.background.copy(SKY.space); scene.fog.near = 1e4; scene.fog.far = 2e4
    globe.air.visible = true; stars.material.opacity = 1
  } else {
    walk(dt)
    const u = a.fromArray(self.d).clone(), h = self.ground + self.alt
    placeBody(self.body, self.d, self.f, h)
    animatePerson(self.body, s, dt, self.moving, self.alt > 0.15)
    const head = u.clone().multiplyScalar(RADIUS + h + 1.7)
    const want = head.clone().addScaledVector(b.fromArray(self.look), -Math.cos(eye.pitch) * eye.dist).addScaledVector(u, Math.sin(eye.pitch) * eye.dist)
    const cd = unit(want.toArray()), floor = RADIUS + Math.max(height(cd, world), world.physics.sea) + 0.5
    if (want.length() < floor) want.setLength(floor)
    // Arrive from space, then follow.
    const fall = calm ? 1 : smooth(0, 2800, t - eye.start)
    if (fall < 1) want.lerp(u.clone().multiplyScalar(210).addScaledVector(b.fromArray(self.look), -60), (1 - fall) ** 2)
    if (fall < 1 || camera.position.distanceTo(want) > 30) camera.position.copy(want); else camera.position.lerp(want, Math.min(1, dt * 14))
    camera.up.copy(u); camera.lookAt(head)

    globe.window.value = fall < 1 ? 0 : camera.position.distanceTo(head) - 0.8

    const up = u.dot(sun), day = smooth(-0.22, 0.25, up), dusk = Math.max(0, 1 - Math.abs(up + 0.02) / 0.24) * 0.6
    const space = smooth(105, 150, camera.position.length())
    scene.background.copy(SKY.night).lerp(SKY.day, day).lerp(SKY.dusk, dusk).lerp(SKY.space, space)
    scene.fog.color.copy(scene.background); scene.fog.near = 26 + space * 1e4; scene.fog.far = 130 + space * 2e4
    globe.air.visible = space > 0.5
    stars.material.opacity = Math.max(space, 1 - day)
    fill.position.copy(u); fill.intensity = 0.95 + day * 0.9
    sunlight.castShadow = up > -0.1
    sunlight.target.position.copy(head); sunlight.position.copy(head).addScaledVector(sun, 85)
    self.tag.hidden = true
    if (self.says && t < self.saysUntil) label(self, self.d, h, t)
  }
  for (const p of people.values()) label(p, p.at, p.y, t)
  if (bolt && t > bolt.until) { scene.remove(bolt); bolt.geometry.dispose(); bolt = null }
  renderer.render(scene, camera)
}
requestAnimationFrame(frame)

// ---------- arrive ----------
// The portfolio sends people here with a one-time ticket after the #, which never reaches server logs.
const ticket = /^#t=([A-Z0-9]{32})$/.exec(location.hash)?.[1]
if (location.hash) history.replaceState(null, '', location.pathname)
if (ticket) post('/api/session', { ticket }).catch(() => {}).then(connect)
else connect()
