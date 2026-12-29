// Every sound is made here from noise and simple tones, so nothing has to be downloaded.
// The path of a sound: source > distance (quieter, duller, later) > left or right > its bus > echo of the place > your ears.
let ac = null, out = null, muffle = null, noise = null, volume = 0.8, around = 0.8
let fx = null, amb = null, ambTone = null, hall = null, yard = null
let beds = {}, motors = [], away = 0
const recall = (k, d) => { try { return Number(localStorage.getItem(k) ?? d) } catch { return d } }, keep = (k, v) => { try { localStorage.setItem(k, v) } catch { /* private mode */ } }
volume = recall('earth2-volume', 0.8); around = recall('earth2-around', 0.8)
export const getVolume = () => volume, getAround = () => around
export function setVolume(v) { volume = v; if (out) out.gain.setTargetAtTime(v, ac.currentTime, 0.05); keep('earth2-volume', v) }
export function setAround(v) { around = v; if (amb) amb.gain.setTargetAtTime(v, ac.currentTime, 0.05); keep('earth2-around', v) }

export function startAudio() { // browsers allow sound only after the first press
  if (ac) return void (ac.state === 'suspended' && ac.resume())
  const AC = window.AudioContext ?? window.webkitAudioContext
  if (AC) build(new AC())
}
function echo(seconds, dull) { // the sound of a clap in an empty place
  const n = Math.floor(ac.sampleRate * seconds), b = ac.createBuffer(2, n, ac.sampleRate)
  for (let c = 0; c < 2; c++) { const x = b.getChannelData(c); let last = 0; for (let i = 0; i < n; i++) { last += (Math.random() * 2 - 1 - last) * dull; x[i] = last * (1 - i / n) ** 3 } }
  const v = ac.createConvolver(); v.buffer = b
  return v
}
const gainOf = (v) => { const g = ac.createGain(); g.gain.value = v; return g }
const toneOf = (type, f, q = 0.7) => { const x = ac.createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = q; return x }
const loop = () => { const s = ac.createBufferSource(); s.buffer = noise; s.loop = true; s.start(0, Math.random() * 2); return s }
function build(ctx) {
  ac = ctx; beds = {}; motors = []
  const limiter = ac.createDynamicsCompressor(); limiter.threshold.value = -14; limiter.ratio.value = 8
  out = gainOf(volume); muffle = toneOf('lowpass', 20000)
  muffle.connect(out).connect(limiter).connect(ac.destination)
  fx = gainOf(1); fx.connect(muffle)
  amb = gainOf(around); ambTone = toneOf('lowpass', 18000); ambTone.connect(amb).connect(muffle) // walls dull what is outside
  hall = gainOf(0); fx.connect(hall).connect(echo(0.5, 0.5)).connect(muffle)
  yard = gainOf(0.05); fx.connect(yard).connect(echo(2.2, 0.22)).connect(muffle)
  noise = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate)
  const x = noise.getChannelData(0)
  for (let i = 0; i < x.length; i++) x[i] = Math.random() * 2 - 1
  // Steady sounds that rise and fall with what is around you.
  for (const [k, type, f, q, inside] of [['wind', 'bandpass', 420, 0.5], ['whistle', 'bandpass', 900, 14], ['sea', 'lowpass', 620, 0.4], ['town', 'lowpass', 190, 0.7], ['leaves', 'highpass', 3200, 0.3], ['rain', 'highpass', 1500, 0.2], ['roof', 'bandpass', 700, 0.6, 1], ['rush', 'bandpass', 900, 0.4, 1], ['tyres', 'bandpass', 260, 0.6, 1], ['spray', 'highpass', 2600, 0.3, 1], ['fire', 'lowpass', 480, 0.5, 1], ['deep', 'lowpass', 180, 0.8, 1], ['slide', 'bandpass', 1100, 0.7, 1], ['murmur', 'bandpass', 420, 1.6, 1]]) {
    const filter = toneOf(type, f, q), g = gainOf(0), p = ac.createStereoPanner?.()
    loop().connect(filter).connect(g)
    if (p) g.connect(p).connect(inside ? fx : ambTone); else g.connect(inside ? fx : ambTone)
    beds[k] = { g: g.gain, f: filter.frequency, p: p?.pan }
  }
  for (let i = 0; i < 4; i++) motors.push(motor())
}
const ease = (p, v, t = 0.4) => p?.setTargetAtTime(v, ac.currentTime, t)

// Things far away are quieter, duller, and heard later. `far(m, make)` plays `make` from m metres away.
function far(m, make) { away = m ?? 0; try { make() } finally { away = 0 } }
const late = () => away / 343
function chain(vol, pan) {
  const g = gainOf(vol), p = ac.createStereoPanner?.()
  let end = g
  if (away > 8) end = end.connect(toneOf('lowpass', Math.max(500, 18000 / (1 + (away / 22) ** 1.4)), 0.4))
  if (p) { p.pan.value = Math.max(-1, Math.min(1, pan)); end = end.connect(p) }
  end.connect(fx)
  return g
}
// A burst of filtered noise. A filter throws away most of the noise, and a narrow one nearly all, so what is left is made up for.
const makeUp = (type, f, q) => (type === 'highpass' ? 0.7 : Math.min(7, Math.max(1, 0.75 * Math.sqrt(22050 / (type === 'bandpass' ? f / Math.max(0.5, q) : f)))))
function puff({ vol = 0.3, pan = 0, type = 'lowpass', from = 800, to = from, q = 0.8, time = 0.12, attack = 0.004, wait = 0 }) {
  if (!ac || vol < 0.002) return
  const t = ac.currentTime + wait + late(), s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain()
  s.buffer = noise; s.loop = true; f.type = type; f.Q.value = q
  f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + time)
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + attack); g.gain.setValueAtTime(1, t + attack + (time - attack) * 0.12); g.gain.exponentialRampToValueAtTime(0.06, t + attack + (time - attack) * 0.7); g.gain.linearRampToValueAtTime(0, t + time + 0.03)
  s.connect(f).connect(g).connect(chain(vol * makeUp(type, Math.sqrt(from * Math.max(30, to)), q), pan)); s.start(t, Math.random() * 2); s.stop(t + time + 0.05)
}
// A voice: a tone that glides through a list of pitches, with a throat-like filter.
function voice({ vol = 0.3, pan = 0, type = 'sawtooth', notes, time, mouth = 900, q = 2, shake = 0, shakeBy = 0, wait = 0, attack = 0.05 }) {
  if (!ac || vol < 0.003) return
  const t = ac.currentTime + wait + late(), o = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain()
  o.type = type; f.type = 'bandpass'; f.frequency.value = mouth; f.Q.value = q
  notes.forEach((n, i) => { const at = t + (time * i) / Math.max(1, notes.length - 1); i ? o.frequency.exponentialRampToValueAtTime(n, at) : o.frequency.setValueAtTime(n, at) })
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + attack); g.gain.setValueAtTime(1, t + Math.max(attack, time * 0.65)); g.gain.exponentialRampToValueAtTime(0.001, t + time)
  if (shake) { const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = shake; lg.gain.value = shakeBy; l.connect(lg).connect(o.frequency); l.start(t); l.stop(t + time) }
  o.connect(f).connect(g).connect(chain(vol, pan)); o.start(t); o.stop(t + time + 0.02)
}
// Something struck that rings: a bell, a pipe, a glass. Real things ring at several pitches that die at different speeds.
function ring({ vol = 0.2, pan = 0, note, parts = [1, 2.76, 5.4], time = 0.6, wait = 0 }) {
  if (!ac || vol < 0.003) return
  const to = chain(vol, pan), t = ac.currentTime + wait + late()
  parts.forEach((p, i) => { const o = ac.createOscillator(), g = ac.createGain(), end = time / (1 + i * 0.7); o.frequency.value = note * p; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1 / (i + 1.4), t + 0.003); g.gain.exponentialRampToValueAtTime(0.001, t + end); o.connect(g).connect(to); o.start(t); o.stop(t + end + 0.02) })
}

// ---------- walking ----------
const ground = {
  grass: (v, pan) => { puff({ vol: 0.17 * v, pan, type: 'bandpass', from: 1500, to: 700, q: 0.6, time: 0.13, attack: 0.02 }); puff({ vol: 0.09 * v, pan, from: 200, to: 90, time: 0.08 }) },
  sand: (v, pan) => puff({ vol: 0.19 * v, pan, type: 'bandpass', from: 2600, to: 1100, q: 0.4, time: 0.2, attack: 0.04 }),
  snow: (v, pan) => { for (let i = 0; i < 4; i++) puff({ vol: 0.13 * v, pan, type: 'bandpass', from: 2600 + Math.random() * 1500, to: 1700, q: 2.4, time: 0.045, wait: i * 0.028 + Math.random() * 0.012 }); puff({ vol: 0.14 * v, pan, from: 420, to: 160, time: 0.12 }) },
  stone: (v, pan) => { puff({ vol: 0.26 * v, pan, type: 'bandpass', from: 1900, to: 900, q: 1.6, time: 0.05 }); puff({ vol: 0.2 * v, pan, from: 260, to: 90, time: 0.08 }); puff({ vol: 0.1 * v, pan, type: 'bandpass', from: 2400, to: 1500, q: 1.2, time: 0.035, wait: 0.075 }) },
  wood: (v, pan) => { puff({ vol: 0.34 * v, pan, type: 'bandpass', from: 420, to: 190, q: 2.6, time: 0.1 }); puff({ vol: 0.1 * v, pan, type: 'bandpass', from: 1700, to: 1000, q: 1.5, time: 0.04, wait: 0.07 }) },
  metal: (v, pan) => { ring({ vol: 0.1 * v, pan, note: 480 + Math.random() * 60, parts: [1, 2.3, 4.1], time: 0.18 }); puff({ vol: 0.12 * v, pan, from: 500, to: 160, time: 0.06 }) },
  water: (v, pan) => { puff({ vol: 0.22 * v, pan, type: 'bandpass', from: 700, to: 1900, q: 0.8, time: 0.26, attack: 0.03 }); puff({ vol: 0.1 * v, pan, type: 'bandpass', from: 1600, to: 500, q: 3, time: 0.18, wait: 0.08 }) },
}
let foot = 1
// Shoes change a step: boots are heavy, running shoes soft, sandals slap. Rain adds a splash.
export function step(surface, loud = 1, { shoe = 'shoes', wet = 0, pan = null, m = 0 } = {}) {
  if (!ac) return
  const v = 1.6 * loud * (0.8 + Math.random() * 0.35) * ({ sneakers: 0.7, boots: 1.2 }[shoe] ?? 1), p = pan ?? (foot = -foot) * 0.07
  far(m, () => {
    ground[surface]?.(v, p)
    if (shoe === 'boots' && surface !== 'water') puff({ vol: 0.16 * loud, pan: p, from: 150, to: 60, time: 0.09 })
    if (shoe === 'sandals' && surface !== 'water') puff({ vol: 0.12 * loud, pan: p, type: 'bandpass', from: 1300, to: 900, q: 2, time: 0.04, wait: 0.1 })
    if (wet > 0.15 && surface !== 'water' && surface !== 'wood') puff({ vol: 0.12 * wet * loud, pan: p, type: 'bandpass', from: 900, to: 2300, q: 0.9, time: 0.14, attack: 0.02, wait: 0.02 })
  })
}
export function jump() { puff({ vol: 0.12, type: 'bandpass', from: 500, to: 1500, q: 0.7, time: 0.2, attack: 0.03 }); voice({ vol: 0.1, type: 'triangle', notes: [170, 230], time: 0.13, mouth: 700, q: 1 }) }
export function land(surface, hard) { ground[surface]?.(1.2 + hard, 0); puff({ vol: 0.15 + hard * 0.5, from: 180 + hard * 120, to: 50, time: 0.16 + hard * 0.12 }) }
export const splash = (v) => { puff({ vol: 0.2 + v * 0.4, type: 'bandpass', from: 1800, to: 400, q: 0.5, time: 0.7, attack: 0.01 }); puff({ vol: 0.2, type: 'bandpass', from: 500, to: 2400, q: 0.8, time: 0.5, wait: 0.12, attack: 0.1 }); drips(5, 0.35) }
const drips = (n, wait = 0) => { for (let i = 0; i < n; i++) { const f = 700 + Math.random() * 1100; voice({ vol: 0.05, pan: Math.random() - 0.5, type: 'sine', notes: [f, f * 1.7], time: 0.07, mouth: f, q: 0.5, wait: wait + Math.random() * 0.7, attack: 0.008 }) } }
export function hurt() { puff({ vol: 0.35, from: 350, to: 80, time: 0.12 }); voice({ vol: 0.22, notes: [210, 150], time: 0.24, mouth: 800, q: 1.5 }) }
export const pant = () => { puff({ vol: 0.1, type: 'bandpass', from: 1100, to: 1900, q: 1.2, time: 0.32, attack: 0.16 }); puff({ vol: 0.13, type: 'bandpass', from: 1500, to: 700, q: 1.1, time: 0.36, attack: 0.1, wait: 0.42 }) }
export const heartbeat = () => { puff({ vol: 0.5, from: 95, to: 45, time: 0.13 }); puff({ vol: 0.34, from: 80, to: 40, time: 0.15, wait: 0.2 }) }
export const shiver = () => { for (let i = 0; i < 7; i++) puff({ vol: 0.12, type: 'bandpass', from: 2700, to: 2300, q: 5, time: 0.02, wait: i * 0.06 + Math.random() * 0.015 }) }
export const bubbles = () => { for (let i = 0; i < 6; i++) { const f = 260 + Math.random() * 420; voice({ vol: 0.12, pan: Math.random() * 0.6 - 0.3, type: 'sine', notes: [f, f * 2.1], time: 0.09, mouth: f * 1.4, q: 0.5, wait: Math.random() * 0.6, attack: 0.01 }) } }

// ---------- hands and tools ----------
export function chop(kind, vol, pan, m) {
  far(m, () => {
    if (kind === 'tree') { puff({ vol: 0.55 * vol, pan, type: 'bandpass', from: 900, to: 300, q: 2.5, time: 0.1 }); puff({ vol: 0.3 * vol, pan, type: 'highpass', from: 2600, time: 0.04 }); puff({ vol: 0.12 * vol, pan, type: 'highpass', from: 3400, time: 0.4, attack: 0.1, wait: 0.08 }) } // and the leaves shake
    else if (kind === 'bush') puff({ vol: 0.3 * vol, pan, type: 'bandpass', from: 3000, to: 1800, q: 0.5, time: 0.25, attack: 0.05 })
    else { ring({ vol: 0.2 * vol, pan, note: kind === 'iron' ? 1650 : 2300, parts: [1, 1.52, 2.44], time: kind === 'iron' ? 0.5 : 0.12 }); puff({ vol: 0.42 * vol, pan, type: 'bandpass', from: 2600, to: 900, q: 1.5, time: 0.07 }); for (let i = 0; i < 3; i++) puff({ vol: 0.09 * vol, pan, type: 'bandpass', from: 1800 + Math.random() * 1600, q: 4, time: 0.03, wait: 0.12 + Math.random() * 0.25 }) }
  })
}
export const swing = () => puff({ vol: 0.14, type: 'bandpass', from: 500, to: 1700, q: 1.2, time: 0.14, attack: 0.05 })
export const gain = () => [660, 880].forEach((n, i) => ring({ vol: 0.11, note: n, parts: [1, 2], time: 0.28, wait: i * 0.08 }))
export const tick = () => puff({ vol: 0.2, type: 'bandpass', from: 2300, to: 1700, q: 3, time: 0.025 })
export const cloth = () => { puff({ vol: 0.13, type: 'bandpass', from: 1700, to: 3300, q: 0.7, time: 0.22, attack: 0.09 }); puff({ vol: 0.12, type: 'bandpass', from: 3100, to: 1500, q: 0.7, time: 0.2, attack: 0.06, wait: 0.24 }) }
export const zip = () => { for (let i = 0; i < 16; i++) puff({ vol: 0.07, type: 'bandpass', from: 1500 + i * 130, q: 6, time: 0.016, wait: i * 0.019 }); cloth() }
export const till = () => { ring({ vol: 0.16, note: 2350, parts: [1, 2.1], time: 0.7, wait: 0.12 }); puff({ vol: 0.2, from: 500, to: 170, time: 0.1 }) }
export const bell = () => { ring({ vol: 0.12, note: 1870, time: 0.8 }); ring({ vol: 0.1, note: 2210, time: 0.8, wait: 0.11 }) }
export function bang(v, vol = 1, pan = 0, m = 0) {
  const s = Math.min(1, v / 25)
  far(m, () => {
    puff({ vol: (0.3 + s * 0.45) * vol, pan, from: 900, to: 60, time: 0.25 + s * 0.4 }); puff({ vol: (0.2 + s * 0.5) * vol, pan, type: 'bandpass', from: 3500, to: 1200, q: 1.5, time: 0.2 + s * 0.3 })
    for (let i = 0; i < 2 + 3 * s; i++) ring({ vol: 0.1 * vol * (0.4 + s), pan, note: 240 + Math.random() * 500, parts: [1, 1.61, 2.93], time: 0.35, wait: Math.random() * 0.05 }) // bent metal
    if (v > 9) for (let i = 0; i < 9 * s; i++) ring({ vol: 0.05 * vol, pan, note: 2600 + Math.random() * 3400, parts: [1, 1.4], time: 0.16, wait: 0.06 + Math.random() * 0.6 }) // and glass
  })
}
export function boom(vol, pan, m) {
  far(m, () => {
    puff({ vol: 0.85 * vol, pan, from: 3200, to: 70, time: 0.5 }); puff({ vol: 1.0 * vol, pan, from: 130, to: 32, time: 1.9, attack: 0.02 }); puff({ vol: 0.5 * vol, pan, type: 'bandpass', from: 700, to: 160, q: 0.5, time: 2.6, attack: 0.25, wait: 0.1 })
    for (let i = 0; i < 12; i++) ring({ vol: 0.05 * vol, pan: pan + Math.random() * 0.6 - 0.3, note: 300 + Math.random() * 1600, parts: [1, 1.7], time: 0.25, wait: 0.5 + Math.random() * 1.5 }) // pieces come down
  })
}
let deafUntil = 0
export const deafen = () => { if (ac) deafUntil = ac.currentTime + 4; ring({ vol: 0.09, note: 3900, parts: [1], time: 3.5 }); if (ac) { muffle.frequency.setValueAtTime(700, ac.currentTime); muffle.frequency.setTargetAtTime(20000, ac.currentTime + 0.8, 0.9) } }
export function thunder(vol) { puff({ vol: 0.9 * vol, from: 2500, to: 90, time: 0.5 }); for (let i = 0; i < 5; i++) puff({ vol: (0.75 - i * 0.12) * vol, pan: Math.random() * 1.2 - 0.6, from: 170 - i * 14, to: 42, time: 1.3 + Math.random(), attack: 0.25, wait: 0.15 + i * (0.4 + Math.random() * 0.35) }) }
export const horn = (vol = 1, pan = 0, m = 0) => far(m, () => [392, 494].forEach((n) => voice({ vol: 0.2 * vol, pan, type: 'square', notes: [n, n], time: 0.4, mouth: 1200, q: 0.7, attack: 0.01 })))

const voices = {
  moo: (p) => voice({ ...p, notes: [130, 175, 160, 110], time: 1.3, mouth: 520, q: 2.2 }),
  baa: (p) => voice({ ...p, notes: [330, 360, 320], time: 0.8, mouth: 1300, q: 2, shake: 11, shakeBy: 45 }),
  neigh: (p) => voice({ ...p, notes: [500, 980, 820, 420], time: 1.1, mouth: 1500, q: 1.4, shake: 15, shakeBy: 90 }),
  bark: (p) => [0, 0.28].forEach((wait) => voice({ ...p, notes: [420, 300], time: 0.16, mouth: 900, q: 1.5, wait, attack: 0.01 })),
  groan: (p) => voice({ ...p, notes: [95, 125, 105, 85], time: 1.6, mouth: 430, q: 2, shake: 22, shakeBy: 14 }),
  trumpet: (p) => { voice({ ...p, notes: [330, 620, 740, 520], time: 1.2, mouth: 1300, q: 1, shake: 28, shakeBy: 45 }); puff({ vol: p.vol * 0.4, pan: p.pan, type: 'bandpass', from: 1100, q: 1, time: 1, attack: 0.15 }) },
  honk: (p) => [0, 0.22, 0.44].forEach((wait) => voice({ ...p, notes: [300, 420, 280], time: 0.2, mouth: 1100, q: 1.6, wait, shake: 30, shakeBy: 50 })),
  roar: (p) => { voice({ ...p, notes: [90, 135, 110, 62], time: 1.4, mouth: 480, q: 1, shake: 27, shakeBy: 26 }); puff({ vol: p.vol * 0.7, pan: p.pan, from: 700, to: 220, time: 1.3, attack: 0.2 }) },
  howl: (p) => voice({ ...p, vol: p.vol * 0.6, type: 'triangle', notes: [310, 560, 590, 570, 390], time: 2.2, mouth: 700, q: 1, shake: 5, shakeBy: 8 }),
}
const pain = { howl: (p) => [0, 0.2].forEach((wait) => voice({ ...p, notes: [900, 520], time: 0.18, mouth: 1300, q: 1.4, wait, attack: 0.01 })) }
export const cry = (kind, vol, pan, hurting, m) => ac && far(m, () => (hurting && pain[kind] ? pain[kind] : voices[kind])?.({ vol: vol * (hurting ? 0.55 : 0.34), pan }))
export const beast = (size, vol, pan, m) => far(m, () => { puff({ vol: Math.min(0.5, 0.1 * size * size) * vol, pan, from: 260 / size, to: 50, time: 0.08 + size * 0.05 }); if (size < 1.4) puff({ vol: 0.06 * vol, pan, type: 'bandpass', from: 1300, to: 700, q: 0.8, time: 0.07 }) })

// ---------- engines ----------
// An engine fires a few times every turn. That beat is the note you hear, and the load on it is the growl.
function motor() {
  const a = ac.createOscillator(), b = ac.createOscillator(), c = ac.createOscillator(), low = toneOf('lowpass', 500, 1.1), g = gainOf(0), far = toneOf('lowpass', 18000, 0.4), p = ac.createStereoPanner?.(), air = gainOf(0), breath = toneOf('bandpass', 500, 0.8), lope = ac.createOscillator(), rock = gainOf(0)
  a.type = 'sawtooth'; b.type = 'square'; c.type = 'triangle'; lope.type = 'sine'; lope.frequency.value = 11
  const drive = ac.createWaveShaper(), curve = new Float32Array(257); for (let i = 0; i < 257; i++) curve[i] = Math.tanh((i / 128 - 1) * 2.4); drive.curve = curve
  const mix = gainOf(0.34); for (const o of [a, b, c]) { o.connect(mix); o.start() } mix.connect(drive).connect(low).connect(g)
  loop().connect(breath).connect(air).connect(g); lope.connect(rock).connect(g.gain); lope.start()
  g.connect(far); if (p) far.connect(p).connect(fx); else far.connect(fx)
  return { id: null, g: g.gain, a: a.frequency, b: b.frequency, c: c.frequency, low: low.frequency, far: far.frequency, p: p?.pan, air: air.gain, breath: breath.frequency, rock: rock.gain, lope: lope.frequency, gear: 0, rpm: 900 }
}
const GEARS = { car: [0, 7, 13, 20, 28], pickup: [0, 6, 11, 17, 24], bike: [0, 9, 16, 24, 32] }
// `list` holds up to 4 vehicles you can hear: { id, k, v, on, vol, pan, m, closing }, closing in m/s.
function engines(list) {
  const heard = new Set(list.map((q) => q.id))
  for (const e of motors) if (e.id !== null && !heard.has(e.id)) { e.id = null; ease(e.g, 0, 0.12); ease(e.rock, 0, 0.1) }
  for (const q of list) {
    let e = motors.find((x) => x.id === q.id)
    if (!e) { e = motors.find((x) => x.id === null); if (!e) continue; e.id = q.id; e.gear = 0; e.rpm = 900 }
    const steps = GEARS[q.k] ?? GEARS.car, bike = q.k === 'bike'
    if (q.v > (steps[e.gear + 1] ?? 1e9) + 0.6) { e.gear++; e.dip = ac.currentTime + 0.16 } else if (e.gear && q.v < steps[e.gear] - 1.2) e.gear--
    const top = steps[e.gear + 1] ?? steps.at(-1) * 1.45, idle = bike ? 1300 : q.k === 'pickup' ? 700 : 850, want = idle + (q.v / top) * (bike ? 7200 : q.k === 'pickup' ? 3300 : 4600)
    e.rpm += (want - e.rpm) * 0.25
    const doppler = 343 / (343 - Math.max(-60, Math.min(60, q.closing ?? 0))), f = (e.rpm / 60) * (bike ? 1 : 2) * doppler, load = ac.currentTime < (e.dip ?? 0) ? 0.35 : q.on ? 1 : 0.5, loud = (0.09 + 0.08 * load + Math.min(0.09, q.v * 0.0035)) * q.vol
    ease(e.a, f, 0.05); ease(e.b, f / 2, 0.05); ease(e.c, f * (bike ? 1.5 : 1.01), 0.05)
    ease(e.low, 180 + e.rpm * (0.08 + load * 0.16) * (bike ? 1.3 : 1), 0.08); ease(e.breath, 300 + e.rpm * 0.16, 0.1); ease(e.air, 0.05 + load * 0.16, 0.1)
    ease(e.g, loud, 0.09); ease(e.rock, q.v < 1 ? loud * 0.25 : 0, 0.1); ease(e.lope, idle / 90, 0.1); ease(e.far, 18000 / (1 + (q.m / 22) ** 1.4), 0.1); ease(e.p, q.pan, 0.1)
  }
}
export const starter = (bike) => { for (let i = 0; i < 5; i++) puff({ vol: 0.2, type: 'bandpass', from: 300, to: 190, q: 3, time: 0.09, wait: i * 0.11 }); voice({ vol: 0.26, notes: bike ? [90, 230, 130] : [45, 120, 58], time: 0.5, mouth: 260, q: 0.8, wait: 0.56, attack: 0.03 }) }
export const slam = () => { puff({ vol: 0.8, from: 330, to: 70, time: 0.13 }); puff({ vol: 0.14, type: 'bandpass', from: 1500, to: 800, q: 2, time: 0.05 }) }

// ---------- the living world ----------
// Now and then something calls, somewhere around you. Which one depends on the place and the hour.
const bird = (p) => { const f = 1900 + Math.random() * 2300, n = 2 + Math.floor(Math.random() * 4); for (let i = 0; i < n; i++) voice({ vol: 0.055 * p.vol, pan: p.pan, type: 'sine', notes: [f, f * (1.2 + Math.random() * 0.3), f * 0.95], time: 0.11, mouth: f, q: 0.6, wait: i * 0.15, attack: 0.02 }) }
const calls = {
  bird, cricket: (p) => { for (let i = 0; i < 4; i++) voice({ vol: 0.024 * p.vol, pan: p.pan, type: 'sine', notes: [4300, 4250], time: 0.045, mouth: 4300, q: 3, wait: i * 0.075, attack: 0.008 }) },
  owl: (p) => [0, 0.55, 0.8].forEach((w, i) => voice({ vol: 0.09 * p.vol, pan: p.pan, type: 'sine', notes: [370, 395, 350], time: i === 1 ? 0.18 : 0.42, mouth: 380, q: 0.6, wait: w, attack: 0.06 })),
  frog: (p) => { for (let i = 0; i < 3; i++) voice({ vol: 0.07 * p.vol, pan: p.pan, notes: [210, 330], time: 0.13, mouth: 900, q: 2.5, shake: 44, shakeBy: 60, wait: i * 0.3, attack: 0.01 }) },
  gull: (p) => { for (let i = 0; i < 3; i++) voice({ vol: 0.08 * p.vol, pan: p.pan, notes: [980, 1420, 880], time: 0.34, mouth: 1700, q: 1.8, wait: i * 0.42, attack: 0.03 }) },
  crow: (p) => { for (let i = 0; i < 2; i++) voice({ vol: 0.09 * p.vol, pan: p.pan, notes: [520, 430], time: 0.26, mouth: 1300, q: 1.4, shake: 62, shakeBy: 130, wait: i * 0.4, attack: 0.02 }) },
  cicada: (p) => { for (let i = 0; i < 26; i++) puff({ vol: 0.035 * p.vol * Math.sin((i / 26) * 3.14), pan: p.pan, type: 'bandpass', from: 5200, q: 9, time: 0.035, wait: i * 0.05 }) },
  ape: (p) => { for (let i = 0; i < 6; i++) voice({ vol: 0.075 * p.vol, pan: p.pan, type: 'triangle', notes: [300 + i * 45, 560 + i * 60], time: 0.17, mouth: 800, q: 0.8, wait: i * 0.24, attack: 0.03 }) },
  rooster: (p) => voice({ vol: 0.11 * p.vol, pan: p.pan, notes: [520, 780, 760, 1050, 980, 620], time: 1.5, mouth: 1500, q: 1.5, attack: 0.03 }),
  dog: (p) => { const n = 1 + Math.floor(Math.random() * 3); for (let i = 0; i < n; i++) { voice({ vol: 0.13 * p.vol, pan: p.pan, notes: [390, 520, 260], time: 0.15, mouth: 900, q: 1.3, wait: i * 0.32, attack: 0.008 }); puff({ vol: 0.06 * p.vol, pan: p.pan, type: 'bandpass', from: 1500, to: 700, q: 1, time: 0.1, wait: i * 0.32 }) } },
  horn: (p) => { const f = 330 + Math.random() * 160, n = 1 + Math.floor(Math.random() * 2); for (let i = 0; i < n; i++) for (const k of [1, 1.26]) voice({ vol: 0.06 * p.vol, pan: p.pan, type: 'square', notes: [f * k, f * k], time: 0.24, mouth: 900, q: 0.7, wait: i * 0.32, attack: 0.01 }) },
  hammer: (p) => { for (let i = 0; i < 4; i++) ring({ vol: 0.06 * p.vol, pan: p.pan, note: 900, parts: [1, 1.7], time: 0.12, wait: i * 0.42 + Math.random() * 0.04 }) },
  bells: (p) => { for (let i = 0; i < 4; i++) ring({ vol: 0.12 * p.vol, pan: p.pan, note: 262, parts: [1, 2, 2.4, 3, 4.5], time: 3, wait: i * 1.5 }) },
  gust: (p) => puff({ vol: 0.1 * p.vol, pan: p.pan, type: 'bandpass', from: 300, to: 760, q: 1.4, time: 2.4, attack: 1.1 }),
}
export const PLACES_HEARD = {
  city: { day: { bird: 2, horn: 4, dog: 1, hammer: 2, crow: 1, bells: 0.25 }, night: { horn: 1.5, dog: 1, cricket: 1, bells: 0.15 } }, village: { day: { bird: 5, rooster: 1.5, dog: 1.5, hammer: 1 }, night: { cricket: 7, dog: 0.7, owl: 0.6 } },
  jungle: { day: { bird: 5, ape: 1.5, cicada: 4, frog: 1 }, night: { frog: 5, cricket: 5, ape: 0.4 } }, wood: { day: { bird: 7, crow: 1.2 }, night: { owl: 1.4, cricket: 3, gust: 1 } }, plain: { day: { bird: 3, crow: 0.5, cicada: 1 }, night: { cricket: 6 } },
  dry: { day: { cicada: 2, gust: 2, bird: 0.4 }, night: { cricket: 2, gust: 2 } }, cold: { day: { gust: 4, crow: 0.4 }, night: { gust: 4 } }, shore: { day: { gull: 5, bird: 1 }, night: { frog: 0.6, cricket: 1 } }, none: { day: {}, night: {} },
}
let callAt = 0, waveAt = 0, popAt = 0, noteAt = 0, tune = 0, lastBreath = 0
const pickCall = (table) => { let sum = Object.values(table).reduce((a, b) => a + b, 0) * Math.random(); for (const [k, w] of Object.entries(table)) if ((sum -= w) <= 0) return k; return null }

// Called many times a second with what surrounds the listener, each from 0 to 1 unless it says otherwise.
export function surroundings(o) {
  if (!ac) return
  const { wind = 0, high = 0, sea = 0, town = 0, trees = 0, night = 0, rain = 0, room = null, stoneCity = 0, under = false, falling = 0, road = 0, slide = 0, glide = 0, fire = null, place = 'none', hp = 100, air = 100, cars = [] } = o
  const t = ac.currentTime, b = beds, sway = Math.sin(t * 0.37) + Math.sin(t * 0.23 + 1)
  engines(under ? [] : cars)
  if (!(ac.currentTime < deafUntil)) ease(muffle.frequency, under ? 420 : 20000, 0.12)
  ease(ambTone.frequency, room ? 620 : 18000, 0.15); ease(hall.gain, room ? 0.4 : 0, 0.2); ease(yard.gain, under ? 0.3 : room ? 0 : stoneCity ? 0.2 : place === 'jungle' || place === 'wood' ? 0.09 : 0.05, 0.4)
  ease(b.wind.g, under ? 0 : 0.035 + wind * (0.4 + 0.09 * sway)); ease(b.wind.f, 330 + 90 * sway + wind * 260, 0.8)
  ease(b.whistle.g, under ? 0 : Math.max(0, wind - 0.35) * 0.3 * (0.5 + 0.25 * sway) + high * 0.05); ease(b.whistle.f, 700 + 160 * sway + wind * 500, 0.7)
  ease(b.rain.g, under ? 0 : rain * 0.15); ease(b.roof.g, room ? rain * 0.26 : 0)
  ease(b.sea.g, under ? 0 : sea * 0.13); ease(b.town.g, under ? 0 : town * (night > 0.5 ? 0.3 : 0.5)); ease(b.leaves.g, under ? 0 : trees * (0.01 + wind * 0.07) * (1 + 0.4 * sway)); ease(b.deep.g, under ? 0.5 : 0, 0.15)
  ease(b.rush.g, under ? 0 : Math.min(0.42, falling * falling * 0.0003) + glide * (0.1 + 0.05 * Math.sin(t * 9)), 0.12); ease(b.rush.f, 600 + falling * 14 + glide * 300, 0.2)
  ease(b.tyres.g, Math.min(0.4, road * 0.013), 0.12); ease(b.tyres.f, 170 + road * 8, 0.2); ease(b.spray.g, Math.min(0.2, road * 0.009) * rain, 0.12); ease(b.slide.g, slide * 0.3, 0.07)
  ease(b.murmur.g, room === 'cafe' ? 0.34 * (0.7 + 0.3 * Math.sin(t * 2.7) * Math.sin(t * 1.1)) : room === 'shop' || room === 'wear' ? 0.06 : 0); ease(b.fire.g, fire ? fire[0] * 0.3 : 0, 0.2); ease(b.fire.p, fire ? fire[1] : 0, 0.2)
  if (under) { if (t > callAt) { callAt = t + 1.2 + Math.random() * 2; bubbles() } return }
  if (sea > 0.2 && t > waveAt) { waveAt = t + 3.2 + Math.random() * 3.4; const pan = Math.random() * 1.2 - 0.6; if (!room) { puff({ vol: 0.5 * sea, pan, from: 260, to: 1500, q: 0.4, time: 1.7, attack: 1.2 }); puff({ vol: 0.42 * sea, pan, type: 'bandpass', from: 2300, to: 700, q: 0.4, time: 2.6, attack: 0.3, wait: 1.35 }) } } // a wave rises, breaks, and runs back
  if (fire && t > popAt) { popAt = t + 0.05 + Math.random() * 0.45; puff({ vol: 0.24 * fire[0] * Math.random(), pan: fire[1], type: 'bandpass', from: 1300 + Math.random() * 2600, q: 3, time: 0.018 }) }
  if (t > callAt) {
    callAt = t + (night > 0.5 ? 0.6 : 0.9) + Math.random() * 3
    const table = PLACES_HEARD[place]?.[night > 0.5 ? 'night' : 'day'] ?? {}, k = rain > 0.4 && Math.random() < 0.8 ? null : pickCall(table), m = 15 + Math.random() * 90
    if (k) far(m, () => calls[k]({ vol: around * (room ? 0.25 : 1) * (1.15 - m / 130), pan: Math.random() * 1.6 - 0.8 }))
  }
  if (room === 'cafe' && t > noteAt) { // a quiet tune, made up as it goes
    const chords = [[0, 4, 7, 11], [9, 12, 16, 19], [5, 9, 12, 16], [7, 11, 14, 17]], bar = Math.floor(tune / 8) % 4, c = chords[bar], n = (s) => 196 * 2 ** (s / 12)
    if (tune % 8 === 0) ring({ vol: 0.09, note: n(c[0]) / 2, parts: [1, 2, 3], time: 1.7 })
    if (Math.random() < 0.72) ring({ vol: 0.06, note: n(c[Math.floor(Math.random() * 4)] + (Math.random() < 0.35 ? 12 : 0)), parts: [1, 2, 4], time: 0.9 })
    tune++; noteAt = Math.max(t, noteAt + 0.27 * (tune % 2 ? 1.18 : 0.82))
  }
  if (hp < 30 && hp > 0 && t > lastBreath) { lastBreath = t + 0.65 + hp * 0.012; heartbeat() } else if (air < 38 && t > lastBreath) { lastBreath = t + 0.95; pant() }
}

// ---------- everything else ----------
export const sizzle = (vol) => { puff({ vol: 0.35 * vol, type: 'highpass', from: 3500, to: 5200, q: 0.5, time: 1.3, attack: 0.1 }); for (let i = 0; i < 8; i++) puff({ vol: 0.12 * vol, type: 'bandpass', from: 2500 + Math.random() * 2000, q: 3, time: 0.02, wait: Math.random() * 1.2 }) }
export const munch = () => [0, 0.17, 0.34].forEach((wait) => puff({ vol: 0.2, type: 'bandpass', from: 1500, to: 600, q: 1, time: 0.09, wait }))
export const coins = () => [0, 0.06, 0.13].forEach((wait, i) => ring({ vol: 0.1, note: 2100 + i * 420, parts: [1, 1.53, 2.7], time: 0.3, wait }))
export const skid = (wet) => { if (ac && ac.currentTime >= (skid.at ?? 0)) { skid.at = ac.currentTime + 0.14; if (wet > 0.3) puff({ vol: 0.2, type: 'highpass', from: 1800, to: 1500, q: 0.6, time: 0.26, attack: 0.05 }); else { voice({ vol: 0.09, notes: [880 + Math.random() * 90, 820], time: 0.24, mouth: 1500, q: 1.6, shake: 70, shakeBy: 90, attack: 0.05 }); puff({ vol: 0.15, type: 'bandpass', from: 1500, to: 1250, q: 4, time: 0.26, attack: 0.05 }) } } }
export const cough = () => [0, 0.14, 0.3].forEach((wait) => puff({ vol: 0.35, from: 260, to: 90, time: 0.1, wait }))
export const hoof = (hard, vol = 1, pan = 0, m = 0) => far(m, () => { puff({ vol: 0.3 * vol, pan, type: 'bandpass', from: hard ? 1300 : 420, to: hard ? 600 : 160, q: hard ? 3 : 1, time: 0.07 }); if (hard) ring({ vol: 0.05 * vol, pan, note: 1500 + Math.random() * 200, parts: [1, 1.7], time: 0.07 }) })
export const thud = (vol, pan = 0, m = 0) => far(m, () => { voice({ vol: 0.12 * vol, pan, notes: [170, 95, 210], time: 0.55, mouth: 500, q: 4, shake: 19, shakeBy: 40 }); puff({ vol: 0.75 * vol, pan, from: 240, to: 45, time: 0.5, wait: 0.05 }); puff({ vol: 0.35 * vol, pan, type: 'bandpass', from: 2600, to: 1200, q: 0.4, time: 0.9, attack: 0.03 }) })
export const kick = (vol, pan, m) => far(m, () => { puff({ vol: 0.5 * vol, pan, from: 420, to: 110, time: 0.1 }); voice({ vol: 0.14 * vol, pan, type: 'sine', notes: [190, 120], time: 0.12, mouth: 200, q: 0.5, attack: 0.004 }) })
export const fanfare = () => [523, 659, 784].forEach((n, i) => ring({ vol: 0.13, note: n, parts: [1, 2, 3], time: 0.55, wait: i * 0.11 }))
export const door = (shop) => { puff({ vol: 0.18, from: 500, to: 140, time: 0.14 }); voice({ vol: 0.05, notes: [240, 330, 280], time: 0.3, mouth: 1100, q: 4 }); if (shop) bell() }
export const plop = (vol = 1, pan = 0, m = 0) => far(m, () => { puff({ vol: 0.24 * vol, pan, type: 'bandpass', from: 500, to: 1500, q: 2, time: 0.2 }); voice({ vol: 0.16 * vol, pan, type: 'sine', notes: [260, 620], time: 0.12, mouth: 420, q: 0.5, attack: 0.008 }) })
export const skip = (n, vol, pan, m) => far(m, () => { voice({ vol: 0.16 * vol, pan, type: 'sine', notes: [700 + n * 90, 1100 + n * 90], time: 0.06, mouth: 900, q: 0.5, attack: 0.004 }); puff({ vol: 0.2 * vol, pan, type: 'bandpass', from: 2300, to: 1300, q: 1.4, time: 0.08 }) })
export const unfold = () => { puff({ vol: 0.4, type: 'bandpass', from: 300, to: 900, q: 0.7, time: 0.2, attack: 0.02 }); cloth() }

// Plays something into a recording instead of the speakers, so that tests can measure it.
export async function record(seconds, play) {
  const was = [ac, out, muffle, noise, fx, amb, ambTone, hall, yard, beds, motors], C = window.OfflineAudioContext
  callAt = waveAt = popAt = noteAt = lastBreath = 0; skid.at = 0
  const ctx = new C(2, Math.ceil(44100 * seconds), 44100)
  try { build(ctx); play() } finally { [ac, out, muffle, noise, fx, amb, ambTone, hall, yard, beds, motors] = was; callAt = waveAt = popAt = noteAt = lastBreath = 0; skid.at = 0 }
  return ctx.startRendering()
}

// ---------- speech ----------
let talking = true, list = []
try { talking = localStorage.getItem('earth2-voices') !== 'off' } catch { /* private mode */ }
export const voicesOn = () => talking
export function setVoices(on) { talking = on; if (!on) globalThis.speechSynthesis?.cancel(); try { localStorage.setItem('earth2-voices', on ? 'on' : 'off') } catch { /* private mode */ } }
const HER = /female|woman|samantha|victoria|karen|moira|tessa|fiona|zira|susan|hazel|catherine|allison|ava|serena|kate|jenny|aria|sonia|libby|google us english/i, HIM = /\bmale|\bman\b|daniel|alex|fred|david|mark|george|james|thomas|oliver|tom|aaron|rishi|guy|ryan|google uk english male/i
export function speak(text, woman, vol, pan, seed) { // the browser's own voices, or a mumble where there are none
  if (!talking || !ac || vol < 0.08) return
  const s = globalThis.speechSynthesis
  if (s) { list = list.length ? list : s.getVoices().filter((v) => /^en/i.test(v.lang)) }
  if (!s || !list.length) { const f = woman ? 215 : 118; text.split(/\s+/).slice(0, 12).forEach((w, i) => voice({ vol: 0.16 * vol, pan, notes: [f * (1 + ((seed + w.length * 7) % 9) / 30), f * (0.92 + (w.length % 4) / 22)], time: 0.08 + Math.min(8, w.length) * 0.022, mouth: 600 + ((w.charCodeAt(0) * 37) % 900), q: 1.4, wait: i * 0.23, attack: 0.02 })); return }
  if (s.speaking && s.pending) return // no queues of chatter
  const fits = list.filter((v) => (woman ? HER.test(v.name) && !/\bmale/i.test(v.name.replace(/female/i, '')) : HIM.test(v.name) && !/female/i.test(v.name))), u = new SpeechSynthesisUtterance(text)
  u.voice = (fits.length ? fits : list)[seed % (fits.length || list.length)]; u.lang = u.voice.lang
  u.pitch = (woman ? 1.15 : 0.85) + ((seed % 7) - 3) * 0.05; u.rate = 0.96 + (seed % 5) * 0.04; u.volume = Math.min(1, volume * vol)
  s.speak(u)
}
