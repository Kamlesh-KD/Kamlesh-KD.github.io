import { WEAR, SLOTS, DYES, MUST, firstClothes, feels, HOT, keepsDry, toughness } from '../shared/clothes.js'
import { weather } from '../shared/weather.js'
import { DurableObject } from 'cloudflare:workers'
import * as E from '../shared/earth.js'
import { ANIMALS, VEHICLES, ENGINE, burns, fillCost, fallHurt, crashHurt, nameOf } from '../shared/species.js'
import { Sim, count } from './sim.js'
import { ITEMS, TOOLS, COOK, GOODS, PRICE, CARE, COSTS, TASKS, BAG, BIG_BAG, load, nameItem } from '../shared/items.js'

const { PHYSICS, SKINS, SHIRTS, startingPhysics, clamp, unit, metres } = E
const TICKET_MS = 60_000            // time to get from the portfolio to the planet
const SESSION_MS = 7 * 86_400_000
const IDLE_MS = 15 * 60_000         // forgotten tabs would use up the free plan
const HOUR = 3_600_000
const CODE_MS = HOUR / 4
const MAIL_FULL = 'Earth 2 has sent all the email it can today. Try again tomorrow.'
const MAX_ONLINE = 100
const MAX_EDITS = 400
const MAX_THINGS = 1500
const MAX_THINGS_EACH = 40
const SIGHT = 600       // metres; nobody is told about what they could not see
const EMOTES = ['wave', 'dance', 'sit']
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // 32 symbols, no look-alikes

const json = (body, status = 200, headers = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } })
const sha = async (text) =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].map((b) => b.toString(16).padStart(2, '0')).join('')
const randomText = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => ALPHABET[b & 31]).join('')
const newKey = () => 'E2-' + randomText(20).match(/.{5}/g).join('-') // 100 random bits
const cleanText = (v, max) => String(v ?? '').normalize('NFKC').replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').replace(/\s+/g, ' ').trim().slice(0, max)
// Gmail ignores dots and anything after a +, so those all count as one person.
function gmail(v) {
  const m = /^([a-z0-9.]{1,64})(?:\+[a-z0-9._-]{1,40})?@(?:gmail|googlemail)\.com$/.exec(String(v ?? '').trim().toLowerCase())
  const same = m?.[1].replaceAll('.', '')
  return same ? { to: `${m[1]}@gmail.com`, same } : null
}
const isVec = (v) => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite) && Math.hypot(...v) > 0.01
const pick = (v, list) => (Number.isInteger(v) && v >= 0 && v < list.length ? v : 0)
const round = (v) => v.map((x) => +x.toFixed(7)) // about 6 mm

export class World extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env)
    this.sql = ctx.storage.sql
    this.online = new Map() // player id -> connection
    this.timer = null
    ctx.blockConcurrencyWhile(async () => this.load())
  }

  load() {
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS players (id TEXT PRIMARY KEY, name TEXT, lower TEXT UNIQUE, mail TEXT UNIQUE, key TEXT UNIQUE, next TEXT UNIQUE, next_expires INT, skin INT, shirt INT, at TEXT, created INT, removed INT DEFAULT 0);
      CREATE TABLE IF NOT EXISTS pending (id TEXT PRIMARY KEY, name TEXT, mail TEXT, skin INT, shirt INT, code TEXT, tries INT, expires INT);
      CREATE TABLE IF NOT EXISTS codes (mail TEXT PRIMARY KEY, hash TEXT, tries INT, expires INT);
      CREATE TABLE IF NOT EXISTS passes (hash TEXT PRIMARY KEY, kind TEXT, player TEXT, expires INT);
      CREATE TABLE IF NOT EXISTS things (id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT, x REAL, y REAL, z REAL, player TEXT);
      CREATE TABLE IF NOT EXISTS state (k TEXT PRIMARY KEY, v TEXT);
      CREATE TABLE IF NOT EXISTS limits (k TEXT PRIMARY KEY, n INT, resets INT);`)
    const get = (k) => { const r = this.sql.exec('SELECT v FROM state WHERE k = ?', k).toArray()[0]; return r && JSON.parse(r.v) }
    this.salt = get('salt')
    if (!this.salt) this.put('salt', (this.salt = randomText(32)))
    try { this.sql.exec('ALTER TABLE players ADD COLUMN bag TEXT') } catch { /* already there */ }
    for (const t of ['players', 'pending']) try { this.sql.exec(`ALTER TABLE ${t} ADD COLUMN sex INT DEFAULT 0`) } catch { /* already there */ }
    this.sql.exec('CREATE TABLE IF NOT EXISTS gone (id TEXT PRIMARY KEY, back INT)')
    const saved = get('earth')
    this.world = saved ?? { physics: startingPhysics(), edits: [] }
    this.phase = get('phase') ?? 0.1
    if (!saved) { // the first small planet became the Earth: places on it no longer mean anything
      this.sql.exec('DELETE FROM things'); this.sql.exec('UPDATE players SET at = NULL')
      this.saveWorld()
    }
    this.things = new Map(this.sql.exec('SELECT * FROM things').toArray().map((t) => [t.id, { id: t.id, kind: t.kind, d: [t.x, t.y, t.z], player: t.player }]))
    this.sim = new Sim(this)
    this.sql.exec('DELETE FROM gone WHERE back < ?', Date.now())
    for (const g of this.sql.exec('SELECT * FROM gone').toArray()) this.sim.gone.set(g.id, g.back)
  }
  put(k, v) { this.sql.exec('INSERT OR REPLACE INTO state VALUES (?, ?)', k, JSON.stringify(v)) }
  saveWorld() { this.put('earth', this.world) }
  saveMoving() {
    this.put('phase', this.phase)
    for (const c of this.online.values()) if (!c.god) this.savePerson(c)
  }
  savePerson(c) { this.sql.exec('UPDATE players SET at = ?, bag = ? WHERE id = ?', JSON.stringify(round(c.d)), JSON.stringify({ inv: c.inv, axe: c.axe, rod: c.rod, big: c.big, glider: c.glider, coins: c.coins, food: Math.round(c.food), did: c.did, seen: c.seen, home: c.home, wear: c.wear, owns: c.owns, album: c.album, warm: Math.round(c.warm), hp: c.dead ? 100 : Math.round(c.hp) }), c.id) }

  // ---------- registration, login and sessions ----------

  async visitor(request, what) { return what + ':' + (await sha(this.salt + (request.headers.get('cf-connecting-ip') ?? 'local'))).slice(0, 24) }
  async limited(request, what, max, ms) { return this.count(await this.visitor(request, what), ms) > max }
  count(k, ms) {
    const now = Date.now()
    this.sql.exec('DELETE FROM limits WHERE resets < ?', now)
    this.sql.exec('INSERT INTO limits VALUES (?, 1, ?) ON CONFLICT(k) DO UPDATE SET n = n + 1', k, now + ms)
    return this.sql.exec('SELECT n FROM limits WHERE k = ?', k).one().n
  }
  async waitText(request, who) { // the real wait, not a guess
    const ip = await this.visitor(request, 'register')
    const at = this.sql.exec("SELECT MAX(resets) t FROM limits WHERE (k = ? AND n > 10) OR (k = ? AND n > 4)", ip, 'mail:' + who).one().t ?? Date.now()
    const min = Math.max(1, Math.ceil((at - Date.now()) / 60_000))
    return `Try again in ${min} minute${min === 1 ? '' : 's'}.`
  }
  nameTaken(name) { return this.sql.exec('SELECT 1 FROM players WHERE lower = ?', name.toLowerCase()).toArray().length > 0 }
  // Addresses are never stored, only this fingerprint. People type their address again to recover a key.
  mailHash(address) { return sha(this.salt + address) }
  // A personal Gmail may send to 100 people a day. New registrations stop first, so recovery keeps working.
  mailFull(max) { return (this.sql.exec("SELECT n FROM limits WHERE k = 'mail' AND resets > ?", Date.now()).toArray()[0]?.n ?? 0) >= max }
  // Returns '' when sent, or a short reason that is safe to show: it never holds an address, a secret or Google's own words.
  async mail(to, subject, text) {
    const setting = (k) => String(this.env[k] ?? '').trim().replace(/^["']|["']$/g, '').trim() // forgive stray quotes and spaces
    const url = setting('MAIL_URL'), secret = setting('MAIL_SECRET')
    const failed = (why, detail = '') => { console.error('Email not sent:', why, detail); return why }
    if (!url) {
      if (this.env.MAIL_TO_LOG) { console.log(`EMAIL to ${to}\n${subject}\n${text}`); return '' }
      return failed('MAIL_URL is missing on the server')
    }
    if (!secret) return failed('MAIL_SECRET is missing on the server')
    if (!/^https?:\/\/\S+$/.test(url)) return failed('MAIL_URL is not a web address')
    let r, body
    try {
      r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ secret, to, subject, text }), signal: AbortSignal.timeout(20_000) })
      body = await r.text()
    } catch (err) { return failed('the mail script did not answer', err.message) }
    let answer
    try { answer = JSON.parse(body) } catch { return failed(`the mail script answered with a page (${r.status})`, body.replace(/<style[\s\S]*?<\/style>|<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 300)) }
    if (answer.ok) { this.count('mail', 24 * HOUR); return '' }
    const e = String(answer.error)
    return failed(/Wrong secret/.test(e) ? 'the two mail secrets do not match'
      : /Fill in SECRET/.test(e) ? 'SECRET is empty or too short in the published mail script'
      : /permission|authoriz/i.test(e) ? 'the mail script has no permission to send yet'
      : /too many times|quota|limit/i.test(e) ? 'Google\'s daily email limit is used up'
      : 'the mail script reported an error', e)
  }
  async givePass(kind, player, ms) {
    const pass = randomText(32)
    const hash = await sha(pass)
    this.sql.exec('DELETE FROM passes WHERE expires < ?', Date.now())
    this.sql.exec('INSERT INTO passes VALUES (?, ?, ?, ?)', hash, kind, player, Date.now() + ms)
    return pass
  }
  cookie(request, value, seconds) {
    const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : ''
    return `e2=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${seconds}${secure}`
  }
  async session(request) {
    const pass = /(?:^|; )e2=([A-Z0-9]{32})/.exec(request.headers.get('cookie') ?? '')?.[1]
    if (!pass) return null
    const hash = await sha(pass)
    const row = this.sql.exec("SELECT player FROM passes WHERE hash = ? AND kind = 'session' AND expires > ?", hash, Date.now()).toArray()[0]
    if (!row) return null
    if (row.player === 'god') return { hash, id: 'god', name: 'God', god: true }
    const p = this.sql.exec('SELECT * FROM players WHERE id = ? AND removed = 0', row.player).toArray()[0]
    return p ? { hash, id: p.id, name: p.name, skin: p.skin, shirt: p.shirt, sex: p.sex ?? 0, at: p.at && JSON.parse(p.at), bag: p.bag && JSON.parse(p.bag), god: false } : null
  }

  async fetch(request) {
    const { pathname } = new URL(request.url)
    if (pathname === '/ws') return this.connect(request)
    if (pathname === '/api/status' && request.method === 'GET') {
      return json({ online: [...this.online.values()].filter((c) => !c.god).length, people: this.sql.exec('SELECT COUNT(*) n FROM players WHERE removed = 0').one().n })
    }
    if (request.method !== 'POST') return json({ error: 'Not found.' }, 404)
    let body
    try { body = JSON.parse((await request.text()).slice(0, 2000)) } catch { return json({ error: 'Send JSON.' }, 400) }
    if (!body || typeof body !== 'object') return json({ error: 'Send JSON.' }, 400)

    if (pathname === '/api/register') { // step 1: check the details and email a code
      const name = cleanText(body.name, 40), mail = gmail(body.email)
      if (!/^[\p{L}\p{M}\p{N} _-]{2,18}$/u.test(name)) return json({ error: 'Use 2 to 18 letters, numbers, spaces, _ or -.' }, 400)
      if (['god', 'admin', 'server', 'earth 2'].includes(name.toLowerCase())) return json({ error: 'That name is reserved.' }, 400)
      if (!mail) return json({ error: 'Enter a Gmail address, ending in @gmail.com.' }, 400)
      if (this.nameTaken(name)) return json({ error: 'Someone already has that name.' }, 409)
      const who = await this.mailHash(mail.same)
      const id = randomText(24), look = [pick(body.skin, SKINS), pick(body.shirt, SHIRTS)], sex = body.sex === 1 ? 1 : 0
      const hold = (expires) => this.sql.exec("INSERT INTO pending (id, name, mail, skin, shirt, code, tries, expires, sex) VALUES (?, ?, ?, ?, ?, '', 0, ?, ?)", id, name, who, ...look, expires, sex)
      this.sql.exec('DELETE FROM pending WHERE expires < ?', Date.now())
      this.sql.exec('DELETE FROM codes WHERE expires < ?', Date.now())

      // A code that is already in their inbox still counts, so go straight to entering it.
      const live = () => this.sql.exec('SELECT expires FROM codes WHERE mail = ? AND expires > ? AND tries < 5', who, Date.now() + 30_000).toArray()[0]
      const resume = async (note) => {
        if (await this.limited(request, 'resume', 40, HOUR)) return json({ error: 'Too many tries from here. Try again in an hour.' }, 429)
        const c = live()
        if (!c) return null
        hold(c.expires)
        return json({ id, until: c.expires, resumed: true, note })
      }
      if (live() && !body.fresh) { const r = await resume('We already sent you a code, and it still works.'); if (r) return r }

      const tooMany = (await this.limited(request, 'register', 10, HOUR)) || this.count('mail:' + who, HOUR) > 4
      if (tooMany || this.mailFull(70)) {
        const r = live() && (await resume("We can't send another code yet, but the last one still works."))
        return r || (tooMany ? json({ error: `Too many codes requested. ${await this.waitText(request, who)}` }, 429) : json({ error: MAIL_FULL }, 503))
      }

      const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1e6).padStart(6, '0'), hash = await sha(this.salt + who + code)
      const expires = Date.now() + CODE_MS
      // The page answers the same either way, so nobody can test which addresses are registered.
      const known = this.sql.exec('SELECT 1 FROM players WHERE mail = ?', who).toArray().length > 0
      const problem = await (known
        ? this.mail(mail.to, 'You already have a human on Earth 2', `Someone tried to register on Earth 2 with this address, but it already has a human.\n\nIf you lost your access key, choose "Lost access key" here:\n${this.env.LOGIN_URL}\n\nIf this wasn't you, you can ignore this email.`)
        : this.mail(mail.to, `${code} is your Earth 2 code`, `Your code for Earth 2 is ${code}\n\nIt works for 15 minutes. If you closed the page, open it again to enter the code:\n${this.env.LOGIN_URL}\n\nIf you didn't ask for it, you can ignore this email.`))
      if (problem) {
        this.sql.exec("UPDATE limits SET n = n - 1 WHERE k = ? OR k LIKE 'register:%'", 'mail:' + who) // our fault, so it doesn't use up a try
        return json({ error: `The email couldn't be sent: ${problem}.` }, 502)
      }
      this.sql.exec('INSERT OR REPLACE INTO codes VALUES (?, ?, 0, ?)', who, hash, expires)
      hold(expires)
      return json({ id, until: expires }, 201)
    }

    if (pathname === '/api/verify') { // step 2: the code proves the address, so the human is born
      if (await this.limited(request, 'verify', 40, HOUR)) return json({ error: 'Too many tries. Wait an hour.' }, 429)
      const expired = () => json({ error: 'That code no longer works. Send a new one.' }, 410)
      const id = String(body.id ?? '').slice(0, 40)
      const p = this.sql.exec('SELECT * FROM pending WHERE id = ? AND expires > ?', id, Date.now()).toArray()[0]
      if (!p) return expired()
      const hash = await sha(this.salt + p.mail + String(body.code ?? '').replace(/\D/g, ''))
      const key = newKey(), keyHash = await sha(key)
      // Wrong tries count against the code itself, however many pages it is entered on.
      const c = this.sql.exec('UPDATE codes SET tries = tries + 1 WHERE mail = ? AND expires > ? AND tries < 5 RETURNING hash', p.mail, Date.now()).toArray()[0]
      if (!c) return expired()
      if (c.hash !== hash) return json({ error: "That code isn't right. Check the newest email." }, 401)
      if (this.sql.exec('SELECT 1 FROM players WHERE mail = ?', p.mail).toArray().length) return json({ error: 'That Gmail already has a human. Use Lost access key instead.' }, 409)
      if (this.nameTaken(p.name)) return json({ error: 'Someone just took that name. Go back and pick another.' }, 409)
      this.sql.exec('DELETE FROM pending WHERE mail = ?', p.mail)
      this.sql.exec('DELETE FROM codes WHERE mail = ?', p.mail)
      this.sql.exec('INSERT INTO players (id, name, lower, mail, key, skin, shirt, sex, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', randomText(8), p.name, p.name.toLowerCase(), p.mail, keyHash, p.skin, p.shirt, p.sex ?? 0, Date.now())
      return json({ name: p.name, key }, 201)
    }

    if (pathname === '/api/recover') { // email a new key; the old one keeps working until the new one is used
      const mail = gmail(body.email)
      if (!mail) return json({ error: 'Enter a Gmail address, ending in @gmail.com.' }, 400)
      const who = await this.mailHash(mail.same)
      if (await this.limited(request, 'recover', 5, HOUR)) return json({ error: 'Too many tries from here. Try again in an hour.' }, 429)
      if (this.mailFull(95)) return json({ error: MAIL_FULL }, 503)
      const p = this.sql.exec('SELECT id, name FROM players WHERE mail = ? AND removed = 0', who).toArray()[0]
      if (p && this.count('mail:' + who, HOUR) <= 4) {
        const key = newKey()
        this.sql.exec('UPDATE players SET next = ?, next_expires = ? WHERE id = ?', await sha(key), Date.now() + 86_400_000, p.id)
        this.ctx.waitUntil(this.mail(mail.to, 'Your new Earth 2 access key', `Hello ${p.name},\n\nHere is a new access key for Earth 2:\n\n${key}\n\nLog in with it within 24 hours:\n${this.env.LOGIN_URL}\n\nYour old key stops working when you first use this one. If you didn't ask for this, ignore this email and nothing changes.`))
      }
      return json({ ok: true })
    }

    if (pathname === '/api/login') {
      const key = String(body.key ?? '').trim().slice(0, 200)
      if (await this.limited(request, 'login', 30, HOUR / 4)) return json({ error: 'Too many tries. Wait 15 minutes.' }, 429)
      const god = this.env.GOD_KEY?.length >= 16 && (await sha(key)) === (await sha(this.env.GOD_KEY))
      const hash = await sha(key.toUpperCase())
      const find = () => this.sql.exec('SELECT id, name, removed FROM players WHERE key = ?', hash).toArray()[0]
      let player = god ? { id: 'god', name: 'God' } : find()
      if (!player) { // a recovered key takes over on first use, and everything opened with the old one closes
        const r = this.sql.exec('UPDATE players SET key = next, next = NULL WHERE next = ? AND next_expires > ? RETURNING id', hash, Date.now()).toArray()[0]
        if (r) {
          this.sql.exec('DELETE FROM passes WHERE player = ?', r.id)
          this.online.get(r.id)?.ws.close(4401, 'New key')
          player = find()
        }
      }
      if (!player) return json({ error: "That key doesn't open anything. Check it and try again." }, 401)
      if (player.removed) return json({ error: 'This human was removed from Earth 2.' }, 403)
      return json({ name: player.name, ticket: await this.givePass('ticket', player.id, TICKET_MS) })
    }

    if (pathname === '/api/session') { // swap the one-time ticket for a session cookie
      const hash = await sha(String(body.ticket ?? ''))
      const row = this.sql.exec("DELETE FROM passes WHERE hash = ? AND kind = 'ticket' RETURNING player, expires", hash).toArray()[0]
      if (!row || row.expires < Date.now()) return json({ error: 'That way in has expired. Log in again.' }, 401)
      return json({ ok: true }, 200, { 'set-cookie': this.cookie(request, await this.givePass('session', row.player, SESSION_MS), SESSION_MS / 1000) })
    }

    if (pathname === '/api/logout') {
      const me = await this.session(request)
      if (me) this.sql.exec('DELETE FROM passes WHERE hash = ?', me.hash)
      return json({ next: this.env.LOGIN_URL }, 200, { 'set-cookie': this.cookie(request, '', 0) })
    }

    if (pathname === '/api/forget') { // people can delete their own human
      const me = await this.session(request)
      if (!me || me.god) return json({ error: 'Log in first.' }, 401)
      this.dropThings((t) => t.player === me.id)
      this.sql.exec('DELETE FROM passes WHERE player = ?', me.id)
      this.sql.exec('DELETE FROM players WHERE id = ?', me.id)
      this.online.get(me.id)?.ws.close(4401, 'Deleted')
      return json({ next: this.env.LOGIN_URL }, 200, { 'set-cookie': this.cookie(request, '', 0) })
    }
    return json({ error: 'Not found.' }, 404)
  }

  // ---------- the live world ----------

  async connect(request) {
    const me = await this.session(request)
    if (!E.loaded()) { // the map is only needed once somebody is actually playing
      this.map ??= this.env.ASSETS.fetch('https://earth/earth.bin.gz').then((r) => E.loadEarth(r)).catch((e) => { this.map = null; throw e })
      await this.map
    }
    const [client, ws] = Object.values(new WebSocketPair())
    ws.accept()
    const refuse = (code, why) => {
      ws.send(JSON.stringify({ t: 'bye', why: code, next: this.env.LOGIN_URL }))
      ws.close(code, why)
      return new Response(null, { status: 101, webSocket: client })
    }
    if (!me) return refuse(4401, 'Log in first')
    if (!me.god && this.online.size >= MAX_ONLINE && !this.online.has(me.id)) return refuse(4429, 'Earth 2 is full')
    const id = me.god ? 'god-' + randomText(5) : me.id // several gods may share the key
    const old = this.online.get(id)
    if (old) { this.leave(old); old.ws.close(4409, 'Opened somewhere else') }

    const d = me.at && isVec(me.at) ? unit(me.at) : this.arrival()
    const now = Date.now(), bag = me.bag ?? {}
    const c = { ...me, id, ws, d, b: 0, y: null, s: 0, v: 0, hp: bag.hp || 100, inv: { berries: 3, ...bag.inv }, axe: !!bag.axe, rod: !!bag.rod, big: !!bag.big, glider: !!bag.glider, coins: bag.coins ?? 10, food: bag.food ?? 90, did: bag.did ?? {}, seen: bag.seen ?? [], home: bag.home ?? null, wear: bag.wear ?? firstClothes(me), owns: bag.owns ?? [], album: bag.album ?? [], job: null, board: null, warm: bag.warm ?? 100, wet: 0, car: null, dead: 0,
      reach: 5, last: now, active: now, tokens: 12, tokenAt: now, hitAt: 0, known: new Set(), low: !me.god }
    this.online.set(id, c)
    ws.addEventListener('message', (e) => { try { this.receive(c, e.data) } catch (err) { console.error('message failed', err) } })
    const left = () => this.leave(c)
    ws.addEventListener('close', left)
    ws.addEventListener('error', left)

    this.send(c, { t: 'welcome', me: { id, name: c.name, god: c.god, skin: c.skin, shirt: c.shirt, sex: c.sex, wear: c.wear, owns: c.owns, d: round(d) }, login: this.env.LOGIN_URL, world: this.world, phase: this.phase, now: Date.now(),
      things: [...this.things.values()].map((t) => [t.id, t.kind, ...t.d]), gone: [...this.sim.gone.keys()], drops: [...this.sim.drops.values()].map((x) => [x.id, x.k, x.n, ...round(x.d)]), balls: [...this.sim.balls.values()].map((b) => this.ballOf(b)) })
    if (!c.god) { this.bag(c); this.tasks(c); this.tell({ t: 'note', m: `${c.name} arrived` }, c) }
    this.wake()
    this.sim.populate()
    this.roster()
    return new Response(null, { status: 101, webSocket: client })
  }

  // Newcomers start near someone who is already here, so they meet.
  arrival() {
    const someone = this.humans()[0]
    const city = someone ? E.nearestCity(someone.d) : E.CITIES.filter((c) => c.kind === 'city')[Math.floor(Math.random() * 61)] ?? E.CITIES[0]
    return E.streetSpot(city)
  }
  send(c, m) { try { c.ws.send(typeof m === 'string' ? m : JSON.stringify(m)) } catch { this.leave(c) } }
  tell(m, except) { const s = JSON.stringify(m); for (const c of [...this.online.values()]) if (c !== except) this.send(c, s) }
  eventNear(d, m, reach = SIGHT) { const s = JSON.stringify(m); for (const c of [...this.online.values()]) if (c.low && metres(c.d, d) < reach) this.send(c, s) }
  humans() { return [...this.online.values()].filter((c) => !c.god) }
  people() { return [...this.online.values()].filter((c) => c.low) } // whoever is close enough to the ground to see things
  find(id) { return this.online.get(id) ?? this.sim.bots.get(id) }
  isNight(d) { const a = this.phase * 2 * Math.PI, sun = unit([Math.cos(a), 0.2, Math.sin(a)]); return E.dot(d, sun) < -0.05 }
  bag(c) { this.send(c, { t: 'me', hp: Math.round(c.hp), food: Math.round(c.food), coins: c.coins, inv: c.inv, axe: c.axe, rod: c.rod, big: c.big, glider: c.glider, warm: Math.round(c.warm), wet: +c.wet.toFixed(1), load: +load(c.inv).toFixed(1), most: c.big ? BIG_BAG : BAG }) }
  tasks(c) { this.send(c, { t: 'tasks', did: c.did }) }
  // Counts something towards the list of things to do, and pays when one is finished.
  did(c, k, what = 1) {
    if (!c.ws || c.god) return
    if (k === 'visit' || k === 'enter') { const id = k[0] + what; if (c.seen.includes(id)) return; if (c.seen.length < 400) c.seen.push(id); what = 1 }
    const [, text, goal, coins] = TASKS.find((t) => t[0] === k), was = c.did[k] ?? 0
    if (was >= goal) return
    c.did[k] = Math.min(goal, was + what)
    if (c.did[k] >= goal) { c.coins += coins; this.send(c, { t: 'done', text, coins }); this.bag(c) }
    if (Math.floor(was / goal * 20) !== Math.floor(c.did[k] / goal * 20)) this.tasks(c)
  }
  dropNews(id, x) { this.tell({ t: 'drop', id, x: x ? [x.k, x.n, ...round(x.d)] : null }) }
  ballOf(b) { return [b.id, b.d ? round(b.d) : null, b.y, b.v, b.vy] }
  ballNews(b) { this.tell({ t: 'ball', b: this.ballOf(b) }) }
  fireNear(d) { for (const t of this.things.values()) if (t.kind === 'fire' && metres(t.d, d) < 4.5) return true; return false }
  knock(c, b, v) { this.send(c, { t: 'knock', b: +b.toFixed(2), v: +v.toFixed(1) }) }
  gathered(id, back, b) { this.sql.exec('INSERT OR REPLACE INTO gone VALUES (?, ?)', id, back); this.tell({ t: 'took', id, b: +b.toFixed(2) }) }
  regrown(id) { this.sql.exec('DELETE FROM gone WHERE id = ?', id); this.tell({ t: 'back', id }) }
  rideNews(c) { this.send(c, { t: 'ride', id: c.car?.id ?? null, seat: c.car ? c.car.riders.indexOf(c.id) : 0, d: round(c.d) }) }
  hurtHuman(c, why) {
    if (!c.hp) {
      if (c.car) { this.sim.leaveCar(c); this.rideNews(c) }
      c.dead = 1; c.s = 6
      this.send(c, { t: 'dead', why })
    }
    this.bag(c)
  }
  go(c, d) { if (c.car) { this.sim.leaveCar(c); this.rideNews(c) } c.d = d; c.y = null; c.reach = 5; c.known.clear(); this.send(c, { t: 'go', d: round(d) }); this.sim.populate() }

  leave(c) {
    if (this.online.get(c.id) !== c) return
    if (c.car) this.sim.leaveCar(c)
    this.online.delete(c.id)
    if (!c.god) { if (c.job) { const b = c.job.guest && this.sim.bots.get(c.job.guest); if (b) { if (b.car) this.sim.leaveCar(b); b.goal = null } } this.savePerson(c); this.tell({ t: 'out', id: c.id, name: c.name }) }
    this.roster()
    if (!this.online.size) this.sleep()
  }
  roster() { this.tell({ t: 'roster', p: this.humans().map((c) => [c.id, c.name, ...c.d.map((v) => +v.toFixed(5))]), bots: this.sim.bots.size }) }

  // Time only passes while someone is here. That keeps the free plan free.
  wake() {
    if (this.timer) return
    this.beats = 0
    this.beatAt = Date.now()
    this.timer = setInterval(() => { try { this.beat() } catch (e) { console.error('beat failed', e) } }, 200)
  }
  sleep() { clearInterval(this.timer); this.timer = null; this.saveMoving() }

  beat() {
    const now = Date.now(), dt = Math.min(1, (now - this.beatAt) / 1000), n = ++this.beats
    this.beatAt = now
    this.phase = (this.phase + dt / this.world.physics.day) % 1
    if (this.people().length) this.sim.step(dt)
    if (n % 4 === 0) this.sim.populate()
    for (const c of this.people()) this.show(c, n % 10 === 0)
    if (n % 15 === 0) { this.roster(); this.tell({ t: 'time', phase: +this.phase.toFixed(5), now: Date.now() }) }
    if (n % 5 === 0) for (const c of this.humans()) if (!c.dead) this.live(c, now)
    if (n % 300 === 0) this.saveMoving()
    if (n % 25 === 0) {
      for (const c of [...this.online.values()]) {
        const code = now - c.last > 60_000 ? 4408 : now - c.active > IDLE_MS ? 4410 : 0
        if (code) { c.ws.close(code, 'Fell asleep'); this.leave(c) }
      }
    }
  }

  // Once a second: the body uses up food, faster the harder it works, and heals when it is fed.
  live(c, now) {
    const was = [Math.round(c.food), Math.round(c.hp), Math.round(c.warm)], moving = !c.car && now - c.last < 1500
    c.food = Math.max(0, c.food - (0.03 + (moving && c.s === 2 ? 0.13 : moving && c.s === 3 ? 0.1 : moving && c.s === 1 ? 0.03 : 0) * (1 + load(c.inv) / 60)))
    if (c.food > 25 && c.hp < 100 && now - (c.hurtAt ?? 0) > 10_000) { c.hp = Math.min(100, c.hp + 1); c.food -= 0.05 }
    if (!c.food) this.sim.hurt(c, 1, 'Starved')
    if (!c.dead) this.keepWarm(c, now, moving)
    for (const [at, m] of [[30, 'You are getting hungry.'], [10, 'You are starving. Eat something soon.']]) if (c.food < at && was[0] >= at) this.send(c, { t: 'note', m })
    if (c.dead) return
    const city = E.cityAt(c.d), room = !c.car && E.inside(c.d, c.y)
    if (city) this.did(c, 'visit', city.id)
    if (room) this.did(c, 'enter', `${room.c.id}.${Math.round(room.b.x)}.${Math.round(room.b.z)}`)
    if (room?.storey) c.upAt = now
    if (!c.car && E.onRoof(c.d, c.y)) { this.did(c, 'roof'); if (now - (c.upAt ?? 0) < 12_000) this.did(c, 'stairs') }
    if (c.job) this.workOn(c, now)
    if (c.catch && now > c.catch.at) {
      const got = metres(c.catch.d, c.d) < 3 && Math.random() < 0.75
      c.catch = null
      if (got) { this.sim.give(c, 'fish', 1); this.did(c, 'fish'); this.send(c, { t: 'gain', k: 'fish', n: 1 }) } else this.send(c, { t: 'note', m: 'It got away.' })
      this.send(c, { t: 'reel' })
    }
    if (was[0] !== Math.round(c.food) || was[1] !== Math.round(c.hp) || was[2] !== Math.round(c.warm)) this.bag(c)
  }
  // Body heat: cold air, wind and wet clothes take it away. Clothes, moving, walls and fires keep it.
  keepWarm(c, now, moving) {
    const h = E.height(c.d, this.world), t = E.temperature(c.d, h, this.world.physics), wx = weather(c.d, now / 1000, this.world)
    const inside = !c.car && !!E.inside(c.d, c.y), fire = !inside && this.sim.fire(c.d), cabin = c.car && c.car.k !== 'horse' && !VEHICLES[c.car.k].two, sheltered = inside || !!fire || !!cabin
    if (moving && c.s === 3) c.wet = 1
    else c.wet = clamp(c.wet + (!inside && !cabin && !wx.snow ? wx.rain * 0.035 * Math.max(0.1, 1 - keepsDry(c.wear)) : 0) - (sheltered ? 0.05 : wx.rain > 0.1 ? 0 : 0.012), 0, 1)
    const air = feels({ t, wind: sheltered ? 0 : wx.speed, wet: c.wet, wear: c.wear, busy: moving && c.s === 2 ? 1 : 0, sheltered }), before = c.warm
    c.warm = clamp(c.warm + (air < 5 ? (air - 5) * 0.045 : 2.5), 0, 100)
    for (const [at, m] of [[60, 'You are getting cold. Put on something warm, go inside or find a fire.'], [20, 'You are freezing!']]) if (c.warm < at && before >= at) this.send(c, { t: 'note', m })
    if (c.warm < 50 || air > HOT) c.food = Math.max(0, c.food - 0.05) // shivering and sweating both cost energy
    if (air > HOT && now > (c.hotAt ?? 0)) { c.hotAt = now + 180_000; this.send(c, { t: 'note', m: 'You are far too warm. Take something off.' }) }
    if (!c.warm) this.sim.hurt(c, 2, 'Froze')
  }
  dressed(c) { this.send(c, { t: 'wardrobe', wear: c.wear, owns: c.owns }); for (const o of this.online.values()) o.known.delete(c.id) }

  // Each person is told only about what is near them. Things that stand still are repeated every 2 seconds.
  show(c, all) {
    const near = (x) => x !== c && metres(x.d, c.d) < SIGHT, out = [], who = []
    const r = (x, extra) => out.push([x.id, ...round(x.d), +((x.b ?? 0) % 6.2832).toFixed(2), x.s, Math.round(x.hp), ...extra])
    for (const p of [...this.humans(), ...this.sim.bots.values()]) {
      if (!near(p)) continue
      const card = p.who ?? p
      if (!c.known.has(p.id)) { c.known.add(p.id); who.push([p.id, card.name, card.skin, card.shirt, p.who ? 1 : 0, card.sex ?? 0, card.wear ?? null]) }
      if (all || p.v || p.ws || p.act || p.s !== p.sent) r(p, [p.y == null ? 0 : +p.y.toFixed(2), p.car?.id ?? 0, p.car ? p.car.riders.indexOf(p.id) : 0])
    }
    for (const a of this.sim.animals.values()) if (near(a) && (all || a.v || a.s !== a.sent)) r(a, [a.k, a.y == null ? 0 : +a.y.toFixed(1), a.young ? 1 : 0])
    for (const v of this.sim.cars.values()) if (near(v) && (all || v.riders.length || v.push)) out.push([v.id, ...round(v.d), +(v.b % 6.2832).toFixed(3), v.wreck ? 6 : v.over ? 5 : 0, Math.round((v.hp / VEHICLES[v.k].hp) * 100), v.k, v.color, +v.v.toFixed(1), v.y == null ? 0 : +v.y.toFixed(2), v.riders[0] ?? 0, Math.round(v.fuel), v.flat ? 1 : 0])
    if (who.length) this.send(c, { t: 'who', p: who })
    if (out.length || all) this.send(c, { t: 's', e: out, all: all ? 1 : 0 })
  }

  spend(c, cost) { // a small allowance that refills, so nobody can flood the world
    const now = Date.now()
    c.tokens = Math.min(12, c.tokens + (now - c.tokenAt) / 700)
    c.tokenAt = now
    if (c.tokens < cost) { this.send(c, { t: 'note', m: 'Slow down a little.' }); return false }
    c.tokens -= cost
    return true
  }
  pay(c, cost) {
    const short = Object.entries(cost).filter(([k, n]) => count(c.inv, k) < n)
    if (short.length) { this.send(c, { t: 'note', m: `You need ${Object.entries(cost).map(([k, n]) => `${n} ${nameItem(k)}`).join(' and ')}.` }); return false }
    for (const [k, n] of Object.entries(cost)) c.inv[k] -= n
    this.bag(c)
    return true
  }

  receive(c, raw) {
    if (this.online.get(c.id) !== c || typeof raw !== 'string' || raw.length > 1000) return
    const now = Date.now()
    const m = JSON.parse(raw)
    if (!m || typeof m !== 'object') return
    const since = now - c.last
    c.last = now
    if (m.t === 'ping') return
    c.active = now
    if (c.god) return this.command(c, m)
    if (m.t === 'respawn') {
      if (!c.dead) return
      c.dead = 0; c.hp = 100; c.s = 0; c.warm = 100; c.wet = 0
      c.food = Math.max(c.food, 50)
      const tent = c.home && [...this.things.values()].find((t) => t.id === c.home && t.kind === 'tent') // your tent is where you wake up
      this.go(c, tent ? E.walk(tent.d, 0, 2.5) : E.streetSpot(E.nearestCity(c.d)))
      return this.bag(c)
    }
    if (c.dead) return

    if (m.t === 'cheat' && this.env.LOCAL_TESTS) { for (const [k, n] of Object.entries(m.inv ?? {})) c.inv[k] = n; Object.assign(c, m.set); return this.bag(c) }
    if (m.t === 'warp' && this.env.LOCAL_TESTS && isVec(m.d)) { c.d = unit(m.d); c.y = null; c.reach = 20; c.known.clear(); return this.sim.populate() } // only in .dev.vars and tests
    if (m.t === 'mv') {
      if (!isVec(m.d) || !Number.isFinite(m.b)) return
      const d = unit(m.d), driving = c.car && c.car.riders[0] === c.id
      if (c.car && !driving) return
      const top = driving ? VEHICLES[c.car.k].top * 1.35 : c.glider && m.s === 13 ? 32 : m.s === 14 ? 22 : 13
      c.reach = Math.min(top * 1.5 + 3, c.reach + (since / 1000) * top)
      const far = metres(c.d, d)
      if (far > c.reach) return this.send(c, { t: 'go', d: round(c.d) })
      c.reach -= far
      c.v = since > 0 ? far / Math.max(0.1, since / 1000) : 0
      Object.assign(c, { d, b: m.b, y: Number.isFinite(m.y) ? clamp(m.y, -30, 900) : null, s: driving ? 7 : Number.isInteger(m.s) && m.s >= 0 && (m.s <= 12 || m.s === 14 || (m.s === 13 && c.glider)) && m.s <= 14 && m.s !== 6 ? m.s : 0 })
      if (c.s === 13) this.did(c, 'glide', far)
      if (c.s === 3 && c.y !== null && c.y < E.water(c.d, this.world) - 4.2) this.did(c, 'dive')
      if (driving) {
        const v = c.car
        if (v.push) return
        if (ENGINE(v.k)) v.fuel = Math.max(0, v.fuel - burns(v.k, far, c.v)) // small engines sip, big and fast ones gulp
        this.did(c, 'drive', far)
        Object.assign(c.car, { d, b: m.b, y: c.y, v: clamp(Number(m.v) || 0, -20, 75) })
        for (const id of c.car.riders.slice(1)) { const p = this.find(id); if (p) p.d = d }
      }
    } else if (m.t === 'chat') {
      const text = cleanText(m.m, 160)
      if (text && this.spend(c, 2)) { this.tell({ t: 'chat', id: c.id, name: c.name, m: text }); this.sim.listen(c, text) }
    } else if (m.t === 'hit') { // an animal, by hand or axe
      const a = this.sim.animals.get(m.id)
      if (!a || a.dead || c.car || now < c.hitAt || metres(a.d, c.d) > 5) return
      c.hitAt = now + 420
      c.food = Math.max(0, c.food - 0.25)
      if (this.sim.strike(c, a, c.axe ? 26 : 12)) { this.did(c, 'hunt'); this.bag(c) }
    } else if (m.t === 'take') { // a tree, rock, iron or bush
      if (c.car || now < c.hitAt || typeof m.id !== 'string') return
      c.hitAt = now + 420
      c.food = Math.max(0, c.food - 0.25)
      const got = this.sim.gather(c, m.id)
      if (!got) return
      if (got.kind !== 'bush') this.did(c, got.kind === 'tree' ? 'chop' : 'mine')
      if (got.fits) this.send(c, { t: 'gain', k: got.gives, n: got.fits })
      if (got.fits < got.n) this.send(c, { t: 'note', m: 'Your bag is full. The rest is on the ground.' })
      this.bag(c)
    } else if (m.t === 'pick') { // something lying on the ground
      const x = this.sim.drops.get(m.id)
      if (!x || c.car || metres(x.d, c.d) > 4) return
      const n = this.sim.pickUp(c, x)
      this.send(c, n ? { t: 'gain', k: x.k, n } : { t: 'note', m: 'Your bag is full. Drop something first.' })
      this.bag(c)
    } else if (m.t === 'drop') {
      const n = Math.min(count(c.inv, m.k), Math.floor(Number(m.n)) || 0)
      if (!Object.hasOwn(ITEMS, m.k) || n < 1 || c.car || !this.spend(c, 0.5)) return
      c.inv[m.k] -= n
      this.sim.drop(m.k, n, E.walk(c.d, c.b, 1.2), 0.5)
      this.bag(c)
    } else if (m.t === 'eat') {
      const k = this.sim.eat(c, Object.hasOwn(ITEMS, m.k ?? '') ? m.k : undefined)
      this.send(c, { t: 'note', m: k ? `You ate ${k === 'berries' ? 'a handful of berries' : nameItem(k)}.${ITEMS[k].hp < 0 ? ' Raw food upsets your stomach.' : ''}` : 'You have nothing good to eat. Pick berries, or cook over a fire.' })
      if (k) this.send(c, { t: 'ate' })
      this.bag(c)
    } else if (m.t === 'cook') {
      const to = Object.hasOwn(COOK, m.k ?? '') && COOK[m.k]
      if (!to || !this.sim.fire(c.d)) return this.send(c, { t: 'note', m: 'You need a fire for that.' })
      if (!count(c.inv, m.k) || now < (c.cookAt ?? 0)) return
      c.cookAt = now + 1200
      c.inv[m.k]--; c.inv[to] = count(c.inv, to) + 1
      this.did(c, 'cook'); this.send(c, { t: 'gain', k: to, n: 1 }); this.eventNear(c.d, { t: 'sizzle', d: round(c.d) }, 40); this.bag(c)
    } else if (m.t === 'make') {
      const tool = Object.hasOwn(TOOLS, m.k ?? '') && TOOLS[m.k]
      if (!tool || c[m.k] || !this.pay(c, tool.cost)) return
      c[m.k] = true
      this.bag(c); this.send(c, { t: 'note', m: `You made ${m.k === 'axe' ? 'an axe' : `a ${tool.name}`}. ${tool.about}.` })
    } else if (m.t === 'fish') {
      if (!c.rod || c.car || c.catch) return
      const wet = [0, 0.7, -0.7].some((a) => { const q = E.walk(c.d, c.b + a, 7); return E.height(q, this.world) < E.water(q, this.world) - 0.4 })
      if (!wet) return this.send(c, { t: 'note', m: 'Face the water to fish.' })
      c.catch = { at: now + 4000 + Math.random() * 6000, d: c.d }
      this.send(c, { t: 'cast' })
    } else if (m.t === 'shop') {
      const room = E.inside(c.d, c.y), kind = room?.kind
      if (!room || c.car) return
      if (m.do === 'sell' && kind === 'shop' && ITEMS[m.k]?.sell) {
        const n = Math.min(count(c.inv, m.k), Math.floor(Number(m.n)) || 0)
        if (n > 0) { c.inv[m.k] -= n; c.coins += n * ITEMS[m.k].sell; this.send(c, { t: 'coins', n: n * ITEMS[m.k].sell }) }
      } else if (m.do === 'wear' && (kind === 'wear' || (kind === 'shop' && E.cityAt(c.d)?.kind === 'village'))) { // new clothes, worn at once
        const w = Object.hasOwn(WEAR, m.k ?? '') && WEAR[m.k]
        if (!w || !w.price || c.owns.includes(m.k)) return
        if (c.coins < w.price) return this.send(c, { t: 'note', m: `That costs ${w.price} coins. You have ${c.coins}.` })
        c.coins -= w.price; c.owns.push(m.k); c.wear[w.slot] = [m.k, clamp(Math.floor(Number(m.c)) || 0, 0, DYES.length - 1)]
        this.send(c, { t: 'coins', n: -w.price }); this.dressed(c); this.did(c, 'dress')
      } else if (m.do === 'buy' && GOODS[kind]?.includes(m.k)) {
        const price = PRICE[m.k]
        if (c.coins < price) return this.send(c, { t: 'note', m: `That costs ${price} coins. You have ${c.coins}.` })
        if (TOOLS[m.k]) { if (c[m.k]) return this.send(c, { t: 'note', m: 'You already have one.' }); c[m.k] = true } else if (this.sim.room(c) < ITEMS[m.k].w) return this.send(c, { t: 'note', m: 'Your bag is full.' }); else c.inv[m.k] = count(c.inv, m.k) + 1
        c.coins -= price; this.send(c, { t: 'coins', n: -price })
      } else if (m.do === 'heal' && kind === 'clinic') {
        if (c.hp >= 100) return this.send(c, { t: 'note', m: 'You are perfectly healthy.' })
        if (c.coins < CARE) return this.send(c, { t: 'note', m: `Treatment costs ${CARE} coins.` })
        c.coins -= CARE; c.hp = 100; this.send(c, { t: 'coins', n: -CARE })
      } else if (m.do === 'sleep' && (kind === 'home' || kind === 'flat')) this.sleepWell(c, now)
      this.bag(c)
    } else if (m.t === 'rest') { // in a tent
      if ([...this.things.values()].some((t) => t.kind === 'tent' && metres(t.d, c.d) < 4)) this.sleepWell(c, now)
      this.bag(c)
    } else if (m.t === 'talk' || m.t === 'deal') {
      const b = this.sim.bots.get(m.id)
      if (!b || b.dead || metres(b.d, c.d) > 9 || !this.spend(c, 0.4)) return
      if (m.t === 'talk' && !b.car) b.goal = { do: 'rest', until: now + 20_000 }
      const more = m.t === 'deal' && !b.car && this.sim.deal(b, c, m)
      if (more?.race) this.send(c, { t: 'race', d: round(more.race) }); else this.send(c, this.sim.card(b, c))
    } else if (m.t === 'taxi') { // ask the bot at the wheel to drive somewhere
      const b = c.car && this.sim.bots.get(c.car.riders[0]), to = E.CITIES[m.id]
      if (!b || !to) return
      b.talked = 0
      this.sim.talk(b, this.sim.tripTo(b, to) ? `${to.name}? Hold on!` : `I don’t know the road to ${to.name} from here.`, true)
    } else if (m.t === 'wheel') { // take over the driving
      const v = c.car, b = v && this.sim.bots.get(v.riders[0])
      if (!b) return
      b.path = null; this.sim.leaveCar(b); b.goal = null
      v.riders = [c.id, ...v.riders.filter((id) => id !== c.id)]; v.v = 0
      this.rideNews(c)
    } else if (m.t === 'fix' || m.t === 'refuel') {
      const v = c.car ?? this.sim.cars.get(m.id)
      if (!v || metres(v.d, c.d) > 6 || v.wreck || v.k === 'horse' || (m.t === 'refuel' && !ENGINE(v.k))) return
      if (m.t === 'refuel') { if (this.pay(c, { fuel: 1 })) { v.fuel = 100; this.send(c, { t: 'note', m: 'The tank is full.' }) } return }
      if (!v.flat && v.hp >= VEHICLES[v.k].hp) return this.send(c, { t: 'note', m: 'Nothing is broken.' })
      if (this.pay(c, { iron: 2 })) { v.hp = VEHICLES[v.k].hp; v.flat = false; this.did(c, 'fix'); this.eventNear(v.d, { t: 'fixed', d: round(v.d) }, 60); this.send(c, { t: 'note', m: 'Good as new.' }) }
    } else if (m.t === 'fill') { // at the pump
      const v = c.car ?? this.sim.cars.get(m.id)
      if (!v || metres(v.d, c.d) > 8 || v.wreck || !ENGINE(v.k) || !E.stationNear(v.d, 13)) return
      if (v.fuel > 98) return this.send(c, { t: 'note', m: 'The tank is already full.' })
      const cost = fillCost(v.k, v.fuel), pay = Math.min(cost, c.coins)
      if (pay < 1) return this.send(c, { t: 'note', m: 'You have no coins for fuel. Shops have work.' })
      v.fuel = pay === cost ? 100 : v.fuel + (100 - v.fuel) * (pay / cost); c.coins -= pay
      this.eventNear(v.d, { t: 'pump', d: round(v.d) }, 60); this.send(c, { t: 'coins', n: -pay }); this.send(c, { t: 'note', m: pay === cost ? `Filled up the ${VEHICLES[v.k].name}.` : 'That is all the fuel your coins would buy.' }); this.bag(c)
    } else if (m.t === 'jobs') { // the board in every shop
      if (!['shop', 'cafe'].includes(E.inside(c.d, c.y)?.kind)) return
      c.board = this.findWork(c); this.send(c, { t: 'jobs', l: c.board.map((j) => [j.text, j.pay]) })
    } else if (m.t === 'job') {
      if (m.drop) { this.endJob(c); return this.send(c, { t: 'note', m: 'You gave up the job.' }) }
      const j = c.board?.[m.i]
      if (!j || c.job) return
      c.board = null; c.job = { ...j, until: now + j.time * 1000 }; this.jobNews(c)
    } else if (m.t === 'snap') { // a photograph
      const a = this.sim.animals.get(m.id)
      if (!a || a.dead || metres(a.d, c.d) > 48 || now < (c.snapAt ?? 0)) return
      c.snapAt = now + 900; this.send(c, { t: 'snapped' })
      if (c.album.includes(a.k)) return this.send(c, { t: 'note', m: `You have already sold a picture of a ${nameOf(a.k)}.` })
      const pay = 4 + (ANIMALS[a.k].bite ? 6 : 0) + (ANIMALS[a.k].sea ? 5 : 0) + (ANIMALS[a.k].size > 2 ? 3 : 0)
      c.album.push(a.k); c.coins += pay; this.did(c, 'photo'); this.send(c, { t: 'coins', n: pay }); this.send(c, { t: 'note', m: `A fine picture of a ${nameOf(a.k)}. That makes ${c.album.length} kinds.` }); this.bag(c)
    } else if (m.t === 'care') { // milk a cow, shear a sheep
      const a = this.sim.animals.get(m.id), gives = { cow: 'milk', yak: 'milk', sheep: 'wool' }[a?.k]
      if (!gives || a.dead || a.young || metres(a.d, c.d) > 4.5) return
      if (now < (a.givenAt ?? 0)) return this.send(c, { t: 'note', m: gives === 'milk' ? 'She has no more milk just now.' : 'Its wool has to grow back first.' })
      a.givenAt = now + 5 * 60_000; a.v = 0; a.until = now + 4000
      const n = this.sim.give(c, gives, 2); this.send(c, { t: 'gain', k: gives, n }); this.bag(c)
    } else if (m.t === 'grab') { // a fish, with bare hands
      const top = E.water(c.d, this.world)
      if (c.car || c.s !== 3 || c.y > top - 1 || top - E.height(c.d, this.world) < 1 || now < (c.grabAt ?? 0)) return
      c.grabAt = now + 1600
      if (Math.random() < 0.3) return this.send(c, { t: 'note', m: 'It slipped away.' })
      const pearl = Math.random() < 0.08, n = this.sim.give(c, pearl ? 'pearl' : 'fish', 1)
      if (!pearl) this.did(c, 'grab'); this.send(c, { t: 'gain', k: pearl ? 'pearl' : 'fish', n }); this.bag(c)
    } else if (m.t === 'tame') {
      const a = this.sim.animals.get(m.id)
      if (!a || a.k !== 'horse' || metres(a.d, c.d) > 5) return
      const v = this.sim.tame(c, a)
      if (!v) return this.send(c, { t: 'note', m: 'Bring 3 berries, and it will let you ride.' })
      this.bag(c); this.sim.enterCar(c, v); c.d = v.d; c.reach = 8; this.show(c, true); this.rideNews(c)
    } else if (m.t === 'kick') {
      if (now > (c.kickAt ?? 0) && this.sim.kick(c, m.id, clamp(Number(m.p) || 0.5, 0, 1))) { c.kickAt = now + 350; this.did(c, 'kick') }
    } else if (m.t === 'wear') { // put on, take off or dye
      if (!Object.hasOwn(SLOTS, m.slot ?? '') || !this.spend(c, 0.15)) return
      if (m.k == null) { if (MUST.includes(m.slot)) return; delete c.wear[m.slot]; return this.dressed(c) }
      const w = Object.hasOwn(WEAR, m.k) && WEAR[m.k]
      if (!w || w.slot !== m.slot || (w.price && !c.owns.includes(m.k))) return
      c.wear[m.slot] = [m.k, clamp(Math.floor(Number(m.c)) || 0, 0, DYES.length - 1)]
      this.dressed(c)
    } else if (m.t === 'look') { // man or woman
      c.sex = m.sex === 1 ? 1 : 0
      this.sql.exec('UPDATE players SET sex = ? WHERE id = ?', c.sex, c.id)
      for (const o of this.online.values()) o.known.delete(c.id)
    } else if (m.t === 'ride') {
      if (c.car) { this.sim.leaveCar(c); c.y = null; return this.rideNews(c) }
      const v = this.sim.cars.get(m.id)
      if (!v || metres(v.d, c.d) > 6) return
      if (v.k === 'horse' && v.riders.length) return this.send(c, { t: 'note', m: 'Someone is already riding it.' })
      if (this.sim.enterCar(c, v)) { c.d = v.d; c.reach = 8; this.rideNews(c) } else this.send(c, { t: 'note', m: v.wreck ? 'This one is a wreck.' : 'No free seat.' })
    } else if (m.t === 'crash') { // people drive on their own computer, which reports what they hit
      const v = clamp(Number(m.v) || 0, 0, 60)
      if (!c.car || c.car.riders[0] !== c.id || now < (c.crashAt ?? 0)) return
      c.crashAt = now + 350
      this.eventNear(c.d, { t: 'bang', id: c.car.id, v: Math.round(v) })
      const other = this.sim.cars.get(m.id)
      if (other && other !== c.car && metres(other.d, c.d) < 9) { const n = crashHurt(v); this.sim.shove(c.car, other, v); const hit = this.online.get(other.riders[0]); if (hit && other.push) this.send(hit, { t: 'shove', b: +other.push.b.toFixed(2), v: +other.push.v.toFixed(1) }); this.sim.damageCar(other, n); for (const id of [...other.riders]) { const p = this.find(id); if (p) this.sim.hurt(p, n * 0.4, 'Hit by a vehicle') } }
      const riders = c.car.riders.map((id) => this.find(id)).filter(Boolean), n = crashHurt(v)
      this.sim.damageCar(c.car, n * (c.car.k === 'horse' ? 0.6 : 1.2))
      for (const p of riders) this.sim.hurt(p, n * (1 - toughness(p.wear ?? p.who?.wear)) * (VEHICLES[c.car?.k]?.two ? 0.9 : c.car?.k === 'horse' ? 0.7 : 0.5), 'Crashed')
    } else if (m.t === 'roll') { // tipped over in a bend
      if (!c.car || c.car.riders[0] !== c.id || c.car.over || c.car.k === 'horse') return
      c.car.over = true; c.car.v = 0
      this.eventNear(c.d, { t: 'bang', id: c.car.id, v: 16 })
      const riders = c.car.riders.map((id) => this.find(id)).filter(Boolean)
      this.sim.damageCar(c.car, 22); for (const p of riders) this.sim.hurt(p, 12 * (1 - toughness(p.wear ?? p.who?.wear)), 'Rolled over')
    } else if (m.t === 'upright') {
      const v = c.car ?? this.sim.cars.get(m.id)
      if (v?.over && metres(v.d, c.d) < 6) { v.over = false; this.eventNear(v.d, { t: 'bang', id: v.id, v: 5 }) }
    } else if (m.t === 'choke') {
      if (now > (c.chokeAt ?? 0)) { c.chokeAt = now + 800; this.sim.hurt(c, 14, 'Drowned') }
    } else if (m.t === 'throw') { // a stone leaves the hand; everyone nearby sees the same flight
      if (c.car || now < (c.throwAt ?? 0) || !isVec(m.v) || !Number.isFinite(m.y) || !Number.isFinite(m.u) || Math.hypot(...m.v, m.u) > 27) return
      if (count(c.inv, 'stone') < 1) return this.send(c, { t: 'note', m: 'You have no stones to throw.' })
      c.throwAt = now + 450; c.inv.stone--; c.flying = Math.min(4, (c.flying ?? 0) + 1); c.food = Math.max(0, c.food - 0.2)
      const s = JSON.stringify({ t: 'toss', by: c.id, d: round(c.d), y: +m.y.toFixed(2), v: m.v.map((x) => +x.toFixed(2)), u: +m.u.toFixed(2) })
      for (const o of this.people()) if (o !== c && metres(o.d, c.d) < SIGHT) this.send(o, s)
      this.bag(c)
    } else if (m.t === 'landed') { // and comes down somewhere, perhaps on something
      if (!c.flying || !isVec(m.d) || metres(unit(m.d), c.d) > 110) return
      c.flying--
      if (Number(m.skips) >= 3) this.did(c, 'skip')
      const d = unit(m.d), v = clamp(Number(m.v) || 0, 0, 40), a = this.sim.animals.get(m.id), car = this.sim.cars.get(m.id)
      if (a && !a.dead && metres(a.d, d) < 5) { this.did(c, 'throw'); if (this.sim.strike(c, a, Math.round(v * 1.5))) this.did(c, 'hunt') }
      else if (car && metres(car.d, d) < 6 && car.k !== 'horse') { this.sim.damageCar(car, v * 0.25); this.eventNear(d, { t: 'bang', id: car.id, v: 4 }) }
      if (E.height(d, this.world) > E.water(d, this.world)) this.sim.drop('stone', 1, d, 0.4)
    } else if (m.t === 'ram') { // running into an animal
      const a = this.sim.animals.get(m.id), v = clamp(Number(m.v) || 0, 0, 60)
      if (!c.car || c.car.riders[0] !== c.id || !a || a.dead || metres(a.d, c.d) > 8 || now < (a.ramAt ?? 0)) return
      a.ramAt = now + 700
      this.eventNear(c.d, { t: 'bang', id: c.car.id, v: Math.round(v * 0.5) })
      this.sim.hurt(a, Math.round(v * 5), '', c)
      this.sim.damageCar(c.car, crashHurt(v) * 0.4 * ANIMALS[a.k].size)
    } else if (m.t === 'fall') {
      const v = clamp(Number(m.v) || 0, 0, 120), n = fallHurt(v, !!m.w) * (1 - toughness(c.wear))
      if (c.car) { this.sim.damageCar(c.car, n * 0.7); this.sim.hurt(c, n * 0.3, 'Drove off an edge') } else this.sim.hurt(c, n, `Fell and hit the ground at ${Math.round(v * 3.6)} km/h`)
    } else if (m.t === 'travel') {
      const city = E.CITIES[m.id]
      if (!Number.isInteger(m.id) || !city || !this.spend(c, 5)) return
      this.go(c, E.streetSpot(city))
      this.send(c, { t: 'note', m: `Welcome to ${city.name}` })
    } else if (m.t === 'place') {
      if (!Object.hasOwn(COSTS, m.k) || !isVec(m.d)) return
      const d = unit(m.d)
      if (metres(d, c.d) > 6) return
      if (E.height(d, this.world) < E.water(d, this.world)) return this.send(c, { t: 'note', m: 'Nothing can stand in the water.' })
      if (!this.spend(c, 2) || !this.pay(c, COSTS[m.k])) return
      const id = this.addThing(m.k, d, c.id)
      if (m.k === 'tent' && id) { c.home = id; this.did(c, 'camp'); this.send(c, { t: 'note', m: 'Your tent is up. Sleep here, and wake up here if you die.' }) }
    }
  }

  // ---------- work ----------
  findWork(c) {
    const city = E.nearestCity(c.d), out = [], doors = city.kind === 'city' ? E.plan(city).boxes : E.plan(city).huts
    const door = (k, from) => { const list = doors.filter((b) => b.kind === 'home' && metres(E.doorOf(city, b), c.d) > from); const b = list[Math.floor(Math.random() * list.length)] ?? doors[0]; return E.doorOf(city, b) }
    for (const [what, from] of [['a parcel', 90], ['a hot dinner', 50]]) { const d = door(0, from), m = metres(d, c.d); out.push({ k: 'deliver', text: `Take ${what} to a house ${Math.round(m / 10) * 10} m away`, go: `Deliver ${what}`, d, pay: Math.round(4 + m / 32), time: what === 'a parcel' ? 60 + m / 1.6 : 35 + m / 3 }) }
    const next = E.neighbours(city); if (next.length) { const to = next[Math.floor(Math.random() * next.length)], km = metres(to.d, city.d) / 1000; out.push({ k: 'deliver', text: `Drive a crate to ${to.name}, ${km.toFixed(1)} km by road`, go: `Take the crate to ${to.name}`, d: E.streetSpot(to), pay: Math.round(10 + km * 5), time: 240 + km * 110 }) }
    const guests = [...this.sim.bots.values()].filter((b) => !b.car && !b.dead && metres(b.d, c.d) < 260); if (guests.length && city.kind === 'city') { const b = guests[Math.floor(Math.random() * guests.length)], d = E.streetSpot(city), m = metres(d, b.d); out.push({ k: 'taxi', text: `Drive ${b.who.name} across town (you need a car)`, go: `Pick up ${b.who.name}`, guest: b.id, d: b.d, to: d, pay: Math.round(8 + m / 22), time: 260 }) }
    return out
  }
  jobNews(c) { const j = c.job; this.send(c, { t: 'job', j: j && { text: j.go, d: round(j.d), left: Math.round((j.until - Date.now()) / 1000), pay: j.pay } }) }
  endJob(c) { const b = c.job?.guest && this.sim.bots.get(c.job.guest); if (b) { if (b.car) this.sim.leaveCar(b); b.goal = null } c.job = null; this.jobNews(c) }
  workOn(c, now) {
    const j = c.job, b = j.guest && this.sim.bots.get(j.guest)
    if (now > j.until || (j.guest && (!b || b.dead))) { this.send(c, { t: 'note', m: j.guest && !b ? 'Your passenger has gone.' : 'Too late. The job is gone.' }); return this.endJob(c) }
    if (j.k === 'taxi' && !j.aboard) { // wait for the passenger to get in
      if (metres(b.d, j.d) > 6) { j.d = b.d; this.jobNews(c) }
      b.goal = { do: 'rest', until: now + 5000 }; b.wave = now + 1500
      const v = c.car; if (!v || v.riders[0] !== c.id || !ENGINE(v.k) || VEHICLES[v.k].seats < 2 || metres(b.d, c.d) > 8 || c.v > 2.5) return
      if (this.sim.enterCar(b, v)) { Object.assign(j, { aboard: true, d: j.to, go: `Take ${b.who.name} to the light`, hp: v.hp, until: now + j.time * 1000 }); b.goal = { do: 'guest' }; b.talked = 0; this.sim.talk(b, this.sim.pick(['Good day! To the light, please.', 'Not too fast, I’ve just had lunch.', 'Follow the light, I’m late!']), true); this.jobNews(c) }
      return
    }
    if (j.aboard && b.car !== c.car) { this.send(c, { t: 'note', m: 'Your passenger got out.' }); return this.endJob(c) }
    if (metres(c.d, j.d) > (c.car ? 15 : 6) || (j.aboard && c.v > 3)) return
    const tip = j.aboard ? (c.car.hp >= j.hp ? 3 : 0) : j.until - now > j.time * 500 ? 2 : 0; c.coins += j.pay + tip
    if (j.aboard) { b.talked = 0; this.sim.talk(b, tip ? 'A lovely drive. Keep the change!' : 'Well, we’re alive. Goodbye.', true) }
    this.send(c, { t: 'coins', n: j.pay + tip }); this.send(c, { t: 'note', m: `Job done${tip ? `, with a tip of ${tip}` : ''}.` }); this.did(c, 'work'); this.endJob(c); this.bag(c)
  }

  sleepWell(c, now) {
    if (now < (c.sleptAt ?? 0)) return this.send(c, { t: 'note', m: 'You are not tired yet.' })
    c.sleptAt = now + 90_000; c.hp = Math.min(100, c.hp + 60); c.food = Math.max(5, c.food - 8)
    this.send(c, { t: 'slept' })
  }
  addThing(kind, d, player) {
    const mine = [...this.things.values()].filter((t) => t.player === player)
    if (mine.length >= MAX_THINGS_EACH) this.dropThings((t) => t === mine[0])
    if (this.things.size >= MAX_THINGS) return
    const at = round(d), { id } = this.sql.exec('INSERT INTO things (kind, x, y, z, player) VALUES (?, ?, ?, ?, ?) RETURNING id', kind, ...at, player).one()
    this.things.set(id, { id, kind, d: at, player })
    this.tell({ t: 'thing', p: [id, kind, ...at] })
    return id
  }
  dropThings(match) {
    const ids = [...this.things.values()].filter(match).map((t) => t.id)
    for (const id of ids) { this.things.delete(id); this.sql.exec('DELETE FROM things WHERE id = ?', id) }
    if (ids.length) this.tell({ t: 'gone', ids })
  }

  // ---------- god ----------

  command(c, m) {
    const w = this.world
    if (m.t === 'eye') { // where god is looking, and from how high
      if (!isVec(m.d)) return
      c.d = unit(m.d); c.low = Number(m.h) < 3000
    } else if (m.t === 'physics') {
      if (!Object.hasOwn(PHYSICS, m.k) || !Number.isFinite(m.v)) return
      w.physics[m.k] = clamp(m.v, PHYSICS[m.k].min, PHYSICS[m.k].max)
      this.sim.blocks.clear()
      this.saveWorld()
      this.tell({ t: 'physics', k: m.k, physics: w.physics })
    } else if (m.t === 'edit') {
      if (!isVec(m.d) || !Number.isFinite(m.r) || !Number.isFinite(m.a)) return
      const e = { d: round(unit(m.d)), r: Math.round(clamp(m.r, 15, 3000)), a: clamp(m.a, -6, 6) }
      const same = w.edits.find((o) => o.r === e.r && metres(o.d, e.d) < e.r * 0.3) // stack strokes instead of piling up edits
      if (same) { e.d = same.d; const before = same.a; same.a = clamp(before + e.a, -120, 120); e.a = same.a - before }
      else if (w.edits.length >= MAX_EDITS) return this.send(c, { t: 'note', m: 'You have reshaped as much land as Earth can hold. Restore it to go on.' })
      else w.edits.push({ ...e })
      this.sim.blocks.clear()
      this.worldDirty()
      this.tell({ t: 'edit', e })
    } else if (m.t === 'seed') {
      if (!isVec(m.d)) return
      const d = unit(m.d), kinds = E.loaded() ? Object.keys(ANIMALS).filter((k) => ANIMALS[k].in.includes(E.climateAt(d))) : []
      if (!kinds.length || !this.sim.dry(d)) return this.send(c, { t: 'note', m: 'Animals need dry land.' })
      const k = kinds[Math.floor(Math.random() * kinds.length)]
      for (let i = 0; i < 6 && this.sim.animals.size < 300; i++) this.sim.addAnimal(k, E.walk(d, Math.random() * 6.28, Math.random() * 15))
      this.send(c, { t: 'note', m: `A herd: ${k === 'polarbear' ? 'polar bear' : k}` })
    } else if (m.t === 'bolt') {
      if (!isVec(m.d)) return
      const d = unit(m.d)
      this.tell({ t: 'bolt', d: round(d) })
      this.dropThings((t) => metres(t.d, d) < 12)
      for (const a of [...this.sim.animals.values()]) { const far = metres(a.d, d); if (far < 10) this.sim.hurt(a, 999, '', c); else if (far < 120) this.sim.scare(a) }
      for (const p of [...this.humans(), ...this.sim.bots.values()]) if (metres(p.d, d) < 7) this.sim.hurt(p, 60, 'Struck by lightning')
      for (const v of this.sim.cars.values()) if (metres(v.d, d) < 7) this.sim.damageCar(v, 70)
    } else if (m.t === 'say') {
      const text = cleanText(m.m, 160)
      if (text) this.tell({ t: 'sky', m: text })
    } else if (m.t === 'remove') {
      const p = this.online.get(m.id)
      if (!p || p.god) return
      this.sql.exec('UPDATE players SET removed = 1 WHERE id = ?', p.id)
      this.sql.exec('DELETE FROM passes WHERE player = ?', p.id)
      this.dropThings((t) => t.player === p.id)
      p.ws.close(4403, 'Removed')
      this.leave(p)
    } else if (m.t === 'remake') { // back to the real Earth
      this.world = { physics: startingPhysics(), edits: [] }
      this.dropThings(() => true)
      this.sql.exec('DELETE FROM gone')
      this.sim.gone.clear(); this.sim.blocks.clear(); this.sim.animals.clear()
      this.saveWorld()
      this.tell({ t: 'remade', world: this.world })
    }
  }
  // Painting land sends many edits a second. Write them once the strokes pause.
  worldDirty() {
    if (this.saving) return
    this.saving = setTimeout(() => { this.saving = null; this.saveWorld() }, 1500)
  }
}
