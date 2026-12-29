// Every sound is made here from noise and simple tones, so nothing has to be downloaded.
let ac = null, out = null, noise = null, volume = 0.8
const beds = {}
try { volume = Number(localStorage.getItem('earth2-volume') ?? 0.8) } catch { /* private mode */ }
export const getVolume = () => volume
export function setVolume(v) { volume = v; if (out) out.gain.setTargetAtTime(v, ac.currentTime, 0.05); try { localStorage.setItem('earth2-volume', v) } catch { /* private mode */ } }

export function startAudio() { // browsers allow sound only after the first press
  if (ac) return void (ac.state === 'suspended' && ac.resume())
  const AC = window.AudioContext ?? window.webkitAudioContext
  if (!AC) return
  ac = new AC()
  const limiter = ac.createDynamicsCompressor()
  out = ac.createGain(); out.gain.value = volume; out.connect(limiter).connect(ac.destination)
  noise = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate)
  const x = noise.getChannelData(0)
  for (let i = 0; i < x.length; i++) x[i] = Math.random() * 2 - 1
  for (const [k, type, f, q] of [['wind', 'bandpass', 420, 0.5], ['sea', 'lowpass', 620, 0.4], ['town', 'lowpass', 190, 0.7], ['leaves', 'highpass', 3200, 0.3], ['rush', 'bandpass', 900, 0.4], ['rain', 'highpass', 1500, 0.2]]) {
    const s = ac.createBufferSource(), filter = ac.createBiquadFilter(), g = ac.createGain()
    s.buffer = noise; s.loop = true; s.loopStart = Math.random(); filter.type = type; filter.frequency.value = f; filter.Q.value = q; g.gain.value = 0
    s.connect(filter).connect(g).connect(out); s.start()
    beds[k] = { g: g.gain, f: filter.frequency }
  }
  const a = ac.createOscillator(), b = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain()
  a.type = 'sawtooth'; b.type = 'square'; f.type = 'lowpass'; f.frequency.value = 500; g.gain.value = 0
  a.connect(f); b.connect(f); f.connect(g).connect(out); a.start(); b.start()
  beds.engine = { g: g.gain, a: a.frequency, b: b.frequency, f: f.frequency }
}
const ease = (p, v, t = 0.4) => p.setTargetAtTime(v, ac.currentTime, t)
const chain = (vol, pan) => { const g = ac.createGain(), p = ac.createStereoPanner?.(); g.gain.value = vol; if (p) { p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p).connect(out) } else g.connect(out); return g }

// A burst of filtered noise.
function puff({ vol = 0.3, pan = 0, type = 'lowpass', from = 800, to = from, q = 0.8, time = 0.12, attack = 0.004, wait = 0 }) {
  if (!ac || vol < 0.003) return
  const t = ac.currentTime + wait, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain()
  s.buffer = noise; f.type = type; f.Q.value = q
  f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + time)
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + attack); g.gain.exponentialRampToValueAtTime(0.001, t + time)
  s.connect(f).connect(g).connect(chain(vol, pan)); s.start(t, Math.random() * 2, time + 0.05)
}
// A voice: a tone that glides through a list of pitches, with a throat-like filter.
function voice({ vol = 0.3, pan = 0, type = 'sawtooth', notes, time, mouth = 900, q = 2, shake = 0, shakeBy = 0, wait = 0, attack = 0.05 }) {
  if (!ac || vol < 0.003) return
  const t = ac.currentTime + wait, o = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain()
  o.type = type; f.type = 'bandpass'; f.frequency.value = mouth; f.Q.value = q
  notes.forEach((n, i) => { const at = t + (time * i) / Math.max(1, notes.length - 1); i ? o.frequency.exponentialRampToValueAtTime(n, at) : o.frequency.setValueAtTime(n, at) })
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + attack); g.gain.setValueAtTime(1, t + time * 0.65); g.gain.exponentialRampToValueAtTime(0.001, t + time)
  if (shake) { const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = shake; lg.gain.value = shakeBy; l.connect(lg).connect(o.frequency); l.start(t); l.stop(t + time) }
  o.connect(f).connect(g).connect(chain(vol, pan)); o.start(t); o.stop(t + time + 0.02)
}

const ground = {
  grass: (v) => puff({ vol: 0.16 * v, type: 'bandpass', from: 1500, to: 700, q: 0.6, time: 0.13, attack: 0.02 }),
  sand: (v) => puff({ vol: 0.17 * v, type: 'bandpass', from: 2600, to: 1100, q: 0.4, time: 0.2, attack: 0.04 }),
  snow: (v) => { puff({ vol: 0.2 * v, type: 'bandpass', from: 3400, to: 1700, q: 1.6, time: 0.16, attack: 0.03 }); puff({ vol: 0.12 * v, from: 420, to: 160, time: 0.1 }) },
  stone: (v) => { puff({ vol: 0.26 * v, type: 'bandpass', from: 1900, to: 900, q: 1.6, time: 0.05 }); puff({ vol: 0.2 * v, from: 260, to: 90, time: 0.08 }) },
  water: (v) => { puff({ vol: 0.22 * v, type: 'bandpass', from: 700, to: 1900, q: 0.8, time: 0.26, attack: 0.03 }); puff({ vol: 0.1 * v, type: 'bandpass', from: 1600, to: 500, q: 3, time: 0.18, wait: 0.08 }) },
}
export const step = (surface, loud = 1) => ac && ground[surface]?.(loud * (0.8 + Math.random() * 0.4))
export function jump() { puff({ vol: 0.12, type: 'bandpass', from: 500, to: 1500, q: 0.7, time: 0.2, attack: 0.03 }); voice({ vol: 0.1, type: 'triangle', notes: [170, 230], time: 0.13, mouth: 700, q: 1 }) }
export function land(surface, hard) { ground[surface]?.(1.2 + hard); puff({ vol: 0.15 + hard * 0.5, from: 180 + hard * 120, to: 50, time: 0.16 + hard * 0.12 }) }
export const splash = (v) => { puff({ vol: 0.2 + v * 0.4, type: 'bandpass', from: 1800, to: 400, q: 0.5, time: 0.7, attack: 0.01 }); puff({ vol: 0.2, type: 'bandpass', from: 500, to: 2400, q: 0.8, time: 0.5, wait: 0.12, attack: 0.1 }) }
export function hurt() { puff({ vol: 0.35, from: 350, to: 80, time: 0.12 }); voice({ vol: 0.22, notes: [210, 150], time: 0.24, mouth: 800, q: 1.5 }) }
export function chop(kind, vol, pan) {
  if (kind === 'tree') { puff({ vol: 0.5 * vol, pan, type: 'bandpass', from: 900, to: 300, q: 2.5, time: 0.1 }); puff({ vol: 0.3 * vol, pan, type: 'highpass', from: 2600, time: 0.04 }) }
  else if (kind === 'bush') puff({ vol: 0.3 * vol, pan, type: 'bandpass', from: 3000, to: 1800, q: 0.5, time: 0.25, attack: 0.05 })
  else { voice({ vol: 0.25 * vol, pan, type: 'square', notes: [2300, 1900], time: 0.09, mouth: 2400, q: 6, attack: 0.002 }); puff({ vol: 0.4 * vol, pan, type: 'bandpass', from: 2600, to: 900, q: 1.5, time: 0.07 }) }
}
export const swing = () => puff({ vol: 0.14, type: 'bandpass', from: 500, to: 1700, q: 1.2, time: 0.14, attack: 0.05 })
export const gain = () => [660, 880].forEach((n, i) => voice({ vol: 0.12, type: 'sine', notes: [n, n], time: 0.16, mouth: n, q: 0.5, wait: i * 0.08, attack: 0.01 }))
export function bang(v, vol, pan) { const s = Math.min(1, v / 25); puff({ vol: (0.4 + s * 0.6) * vol, pan, from: 900, to: 60, time: 0.25 + s * 0.4 }); puff({ vol: (0.2 + s * 0.5) * vol, pan, type: 'bandpass', from: 3500, to: 1200, q: 1.5, time: 0.2 + s * 0.3 }); for (let i = 0; i < 5 * s; i++) voice({ vol: 0.12 * vol, pan, type: 'square', notes: [900 + Math.random() * 2600, 700], time: 0.1, mouth: 2600, q: 5, wait: 0.05 + Math.random() * 0.45, attack: 0.002 }) }
export function thunder(vol) { puff({ vol: 0.9 * vol, from: 2500, to: 90, time: 0.5 }); puff({ vol: 0.9 * vol, from: 160, to: 40, time: 3.2, attack: 0.2, wait: 0.15 }) }
export const horn = (vol = 1, pan = 0) => [392, 494].forEach((n) => voice({ vol: 0.2 * vol, pan, type: 'square', notes: [n, n], time: 0.4, mouth: 1200, q: 0.7, attack: 0.01 }))

const voices = {
  moo: (p) => voice({ ...p, notes: [130, 175, 160, 110], time: 1.3, mouth: 520, q: 2.2 }),
  baa: (p) => voice({ ...p, notes: [330, 360, 320], time: 0.8, mouth: 1300, q: 2, shake: 11, shakeBy: 45 }),
  neigh: (p) => voice({ ...p, notes: [500, 980, 820, 420], time: 1.1, mouth: 1500, q: 1.4, shake: 15, shakeBy: 90 }),
  bark: (p) => [0, 0.28].forEach((wait) => voice({ ...p, notes: [420, 300], time: 0.16, mouth: 900, q: 1.5, wait, attack: 0.01 })),
  groan: (p) => voice({ ...p, notes: [95, 125, 105, 85], time: 1.6, mouth: 430, q: 2, shake: 22, shakeBy: 14 }),
  trumpet: (p) => { voice({ ...p, notes: [330, 620, 740, 520], time: 1.2, mouth: 1300, q: 1, shake: 28, shakeBy: 45 }); puff({ vol: p.vol * 0.4, pan: p.pan, type: 'bandpass', from: 1100, q: 1, time: 1, attack: 0.15 }) },
  honk: (p) => [0, 0.22, 0.44].forEach((wait) => voice({ ...p, notes: [300, 420, 280], time: 0.2, mouth: 1100, q: 1.6, wait, shake: 30, shakeBy: 50 })),
  roar: (p) => { voice({ ...p, notes: [90, 135, 110, 62], time: 1.4, mouth: 480, q: 1, shake: 27, shakeBy: 26 }); puff({ vol: p.vol * 0.7, pan: p.pan, from: 700, to: 220, time: 1.3, attack: 0.2 }) },
  howl: (p) => voice({ ...p, type: 'triangle', notes: [310, 560, 590, 570, 390], time: 2.2, mouth: 700, q: 1, shake: 5, shakeBy: 8 }),
}
const pain = { howl: (p) => [0, 0.2].forEach((wait) => voice({ ...p, notes: [900, 520], time: 0.18, mouth: 1300, q: 1.4, wait, attack: 0.01 })) }
export const cry = (kind, vol, pan, hurting) => ac && (hurting && pain[kind] ? pain[kind] : voices[kind])?.({ vol: vol * (hurting ? 0.55 : 0.34), pan })

let chirpAt = 0
// Called many times a second with what surrounds the listener, each from 0 to 1.
export function surroundings({ wind = 0, sea = 0, town = 0, trees = 0, night = 0, rain = 0, under = false, speed = 0, engine = null, birds = 0 }) {
  if (!ac) return
  const t = ac.currentTime
  ease(beds.wind.g, 0.02 + wind * 0.16); beds.wind.f.setTargetAtTime(330 + 170 * Math.sin(t * 0.37) + wind * 200, t, 0.8)
  ease(beds.rain.g, under ? 0 : rain * 0.2)
  if (under) { ease(beds.wind.g, 0); ease(beds.sea.g, 0.3); ease(beds.town.g, 0); ease(beds.leaves.g, 0); ease(beds.rush.g, 0); return }
  ease(beds.sea.g, sea * (0.16 + 0.1 * Math.sin(t * 0.75)))
  ease(beds.town.g, town * 0.3); ease(beds.leaves.g, trees * (0.012 + 0.01 * Math.sin(t * 0.5)))
  ease(beds.rush.g, Math.min(0.3, speed * speed * 0.00022), 0.15)
  const e = beds.engine
  if (engine) { const gear = (engine.v % 11) / 11, f = 42 + gear * 55 + engine.v * 0.9 + (engine.bike ? 55 : 0); ease(e.g, 0.05 + (engine.on ? 0.05 : 0), 0.1); ease(e.a, f, 0.06); ease(e.b, f * 0.5, 0.06); ease(e.f, 260 + engine.v * 22 + (engine.on ? 260 : 0), 0.1) } else ease(e.g, 0, 0.15)
  if (t > chirpAt) {
    chirpAt = t + 0.5 + Math.random() * (night > 0.5 ? 0.9 : 3.5)
    const pan = Math.random() * 1.6 - 0.8
    if (night > 0.5) { if (trees > 0.1 || birds > 0.1) for (let i = 0; i < 4; i++) voice({ vol: 0.022, pan, type: 'sine', notes: [4300, 4250], time: 0.045, mouth: 4300, q: 3, wait: i * 0.075, attack: 0.008 }) }
    else if (Math.random() < birds) { const f = 1900 + Math.random() * 2300, n = 2 + Math.floor(Math.random() * 4); for (let i = 0; i < n; i++) voice({ vol: 0.05, pan, type: 'sine', notes: [f, f * (1.2 + Math.random() * 0.3), f * 0.95], time: 0.11, mouth: f, q: 0.6, wait: i * 0.15, attack: 0.02 }) }
  }
}

// ---------- newer sounds ----------
export const sizzle = (vol) => puff({ vol: 0.35 * vol, type: 'highpass', from: 3500, to: 5200, q: 0.5, time: 1.3, attack: 0.1 })
export const munch = () => [0, 0.17, 0.34].forEach((wait) => puff({ vol: 0.2, type: 'bandpass', from: 1500, to: 600, q: 1, time: 0.09, wait }))
export const coins = () => [0, 0.06, 0.13].forEach((wait, i) => voice({ vol: 0.12, type: 'triangle', notes: [2100 + i * 420, 2000 + i * 420], time: 0.16, mouth: 2600, q: 1, wait, attack: 0.003 }))
export const skid = () => { if (ac && ac.currentTime > (skid.at ?? 0)) { skid.at = ac.currentTime + 0.16; puff({ vol: 0.2, type: 'bandpass', from: 1500, to: 1250, q: 4, time: 0.26, attack: 0.05 }) } }
export const cough = () => [0, 0.14, 0.3].forEach((wait) => puff({ vol: 0.35, from: 260, to: 90, time: 0.1, wait }))
export const hoof = (hard) => { puff({ vol: 0.3, type: 'bandpass', from: hard ? 1300 : 420, to: hard ? 600 : 160, q: hard ? 3 : 1, time: 0.07 }) }
export const thud = (vol) => { puff({ vol: 0.6 * vol, from: 240, to: 50, time: 0.4 }); puff({ vol: 0.35 * vol, type: 'bandpass', from: 2600, to: 1200, q: 0.4, time: 0.6, attack: 0.03 }) }
export const kick = (vol, pan) => puff({ vol: 0.45 * vol, pan, from: 420, to: 110, time: 0.1 })
export const fanfare = () => [523, 659, 784].forEach((n, i) => voice({ vol: 0.13, type: 'triangle', notes: [n, n], time: 0.26, mouth: n, q: 0.5, wait: i * 0.11, attack: 0.01 }))
export const door = () => { puff({ vol: 0.16, from: 500, to: 140, time: 0.14 }); voice({ vol: 0.05, notes: [240, 330, 280], time: 0.3, mouth: 1100, q: 4 }) }
export const plop = () => puff({ vol: 0.3, type: 'bandpass', from: 500, to: 1500, q: 2, time: 0.2 })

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
