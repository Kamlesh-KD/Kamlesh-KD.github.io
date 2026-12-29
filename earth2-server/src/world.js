import { DurableObject } from 'cloudflare:workers'
import { PHYSICS, SKINS, SHIRTS, startingPhysics, clamp, unit, dot, angle, height } from '../shared/planet.js'
import { MAX_CREATURES, makeCreature, landNear, randomLand, pleasantLand, step, summary, pack } from '../shared/life.js'

const TICKET_MS = 60_000            // time to get from the portfolio to the planet
const SESSION_MS = 7 * 86_400_000
const IDLE_MS = 15 * 60_000         // forgotten tabs would use up the free plan
const HOUR = 3_600_000
const CODE_MS = HOUR / 4
const MAIL_FULL = 'Earth 2 has sent all the email it can today. Try again tomorrow.'
const MAX_ONLINE = 100
const MAX_EDITS = 900
const MAX_THINGS = 1500
const MAX_THINGS_EACH = 40
const KINDS = ['tree', 'fire', 'cairn', 'flower']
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
const round = (v) => v.map((x) => +x.toFixed(4))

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
    const saved = get('world')
    this.world = saved ?? { seed: 20261, physics: startingPhysics(), edits: [] }
    this.phase = get('phase') ?? 0.1
    this.creatures = (get('creatures') ?? []).map((c) => ({ ...makeCreature(c.d), g: c.g, energy: c.energy, age: c.age, gen: c.gen }))
    this.things = new Map(this.sql.exec('SELECT * FROM things').toArray().map((t) => [t.id, { id: t.id, kind: t.kind, d: [t.x, t.y, t.z], player: t.player }]))
    if (!saved) { this.seedLife(36); this.saveWorld(); this.saveMoving() }
  }
  put(k, v) { this.sql.exec('INSERT OR REPLACE INTO state VALUES (?, ?)', k, JSON.stringify(v)) }
  saveWorld() { this.put('world', this.world) }
  saveMoving() {
    this.put('phase', this.phase)
    this.put('creatures', this.creatures.map(({ d, g, energy, age, gen }) => ({ d: round(d), g, energy: +energy.toFixed(2), age: Math.round(age), gen })))
  }
  seedLife(n) { for (let i = 0; i < n; i++) this.creatures.push(makeCreature(randomLand(this.world, 0.85))) }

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
    return p ? { hash, id: p.id, name: p.name, skin: p.skin, shirt: p.shirt, at: p.at && JSON.parse(p.at), god: false } : null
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
      const id = randomText(24), look = [pick(body.skin, SKINS), pick(body.shirt, SHIRTS)]
      const hold = (expires) => this.sql.exec("INSERT INTO pending VALUES (?, ?, ?, ?, ?, '', 0, ?)", id, name, who, ...look, expires)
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
      this.sql.exec('INSERT INTO players (id, name, lower, mail, key, skin, shirt, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', randomText(8), p.name, p.name.toLowerCase(), p.mail, keyHash, p.skin, p.shirt, Date.now())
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
    if (old) { this.online.delete(id); old.ws.close(4409, 'Opened somewhere else') }

    const d = me.at && isVec(me.at) ? unit(me.at) : this.arrival()
    const c = { ...me, id, ws, d, f: [0, 1, 0], alt: 0, walk: 0, moved: false, reach: 0.4, last: Date.now(), active: Date.now(), tokens: 12, tokenAt: Date.now(), placedAt: 0 }
    this.online.set(id, c)
    ws.addEventListener('message', (e) => { try { this.receive(c, e.data) } catch (err) { console.error('message failed', err) } })
    const left = () => this.leave(c)
    ws.addEventListener('close', left)
    ws.addEventListener('error', left)

    this.send(c, { t: 'welcome', me: { id, name: c.name, god: c.god, skin: c.skin, shirt: c.shirt, d: round(d) }, login: this.env.LOGIN_URL, world: this.world, phase: this.phase,
      people: [...this.online.values()].filter((o) => !o.god && o !== c).map((o) => this.card(o)),
      things: [...this.things.values()].map((t) => [t.id, t.kind, ...t.d]), ...this.lifeNews() })
    if (!c.god) this.tell({ t: 'in', p: this.card(c) }, c)
    this.wake()
    return new Response(null, { status: 101, webSocket: client })
  }

  // Newcomers start near someone who is already here, so they meet.
  arrival() {
    const someone = [...this.online.values()].find((o) => !o.god)
    return (someone && landNear(someone.d, 0.08, this.world)) || pleasantLand(this.world)
  }
  card(c) { return { id: c.id, name: c.name, skin: c.skin, shirt: c.shirt, d: round(c.d), f: round(c.f) } }
  send(c, m) { try { c.ws.send(typeof m === 'string' ? m : JSON.stringify(m)) } catch { this.leave(c) } }
  tell(m, except) { const s = JSON.stringify(m); for (const c of [...this.online.values()]) if (c !== except) this.send(c, s) }
  lifeNews() { return { creatures: this.creatures.map(pack), life: summary(this.creatures) } }

  leave(c) {
    if (this.online.get(c.id) !== c) return
    this.online.delete(c.id)
    if (!c.god) {
      this.sql.exec('UPDATE players SET at = ? WHERE id = ?', JSON.stringify(round(c.d)), c.id)
      this.tell({ t: 'out', id: c.id })
    }
    if (!this.online.size) this.sleep()
  }

  // Time only passes while someone is here. That keeps the free plan free.
  wake() {
    if (this.timer) return
    this.beats = 0
    this.beatAt = Date.now()
    this.timer = setInterval(() => this.beat(), 200)
  }
  sleep() { clearInterval(this.timer); this.timer = null; this.saveMoving() }

  beat() {
    const now = Date.now(), dt = Math.min(1, (now - this.beatAt) / 1000)
    this.beatAt = now
    this.phase = (this.phase + dt / this.world.physics.day) % 1
    const moves = []
    for (const c of this.online.values()) if (c.moved) { c.moved = false; moves.push([c.id, ...round(c.d), ...round(c.f), +c.alt.toFixed(2), c.walk]) }
    if (moves.length) this.tell({ t: 'pos', p: moves })
    if (++this.beats % 5 === 0) {
      this.creatures = step(this.creatures, this.world, 1)
      this.tell({ t: 'life', phase: +this.phase.toFixed(5), ...this.lifeNews() })
    }
    if (this.beats % 150 === 0) this.saveMoving()
    if (this.beats % 25 === 0) {
      for (const c of [...this.online.values()]) {
        const code = now - c.last > 60_000 ? 4408 : now - c.active > IDLE_MS ? 4410 : 0
        if (code) { c.ws.close(code, 'Fell asleep'); this.leave(c) }
      }
    }
  }

  spend(c, cost) { // a small allowance that refills, so nobody can flood the world
    const now = Date.now()
    c.tokens = Math.min(12, c.tokens + (now - c.tokenAt) / 700)
    c.tokenAt = now
    if (c.tokens < cost) { this.send(c, { t: 'note', m: 'Slow down a little.' }); return false }
    c.tokens -= cost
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

    if (m.t === 'mv') {
      if (!isVec(m.d) || !isVec(m.f)) return
      const d = unit(m.d)
      c.reach = Math.min(0.5, c.reach + (since / 1000) * 0.22)
      const far = angle(c.d, d)
      if (far > c.reach) return this.send(c, { t: 'snap', d: round(c.d) })
      c.reach -= far
      Object.assign(c, { d, f: unit(m.f), alt: clamp(Number(m.a) || 0, 0, 80), walk: m.w ? 1 : 0, moved: true })
    } else if (m.t === 'chat') {
      const text = cleanText(m.m, 160)
      if (text && this.spend(c, 2)) this.tell({ t: 'chat', id: c.id, name: c.name, m: text })
    } else if (m.t === 'emote') {
      if (EMOTES.includes(m.e) && this.spend(c, 1)) this.tell({ t: 'emote', id: c.id, e: m.e }, c)
    } else if (m.t === 'place') {
      if (!KINDS.includes(m.k) || !isVec(m.d) || !this.spend(c, 2)) return
      const d = unit(m.d)
      if (angle(d, c.d) > 0.08) return
      if (height(d, this.world) < this.world.physics.sea) return this.send(c, { t: 'note', m: 'Nothing can stand in the sea.' })
      const mine = [...this.things.values()].filter((t) => t.player === c.id)
      if (mine.length >= MAX_THINGS_EACH) this.dropThings((t) => t === mine[0])
      if (this.things.size >= MAX_THINGS) return this.send(c, { t: 'note', m: 'The planet has no room for more.' })
      const { id } = this.sql.exec('INSERT INTO things (kind, x, y, z, player) VALUES (?, ?, ?, ?, ?) RETURNING id', m.k, ...round(d), c.id).one()
      this.things.set(id, { id, kind: m.k, d: round(d), player: c.id })
      this.tell({ t: 'thing', p: [id, m.k, ...round(d)] })
    }
  }

  dropThings(match) {
    const ids = [...this.things.values()].filter(match).map((t) => t.id)
    for (const id of ids) { this.things.delete(id); this.sql.exec('DELETE FROM things WHERE id = ?', id) }
    if (ids.length) this.tell({ t: 'gone', ids })
  }

  // ---------- god ----------

  command(c, m) {
    const w = this.world
    if (m.t === 'physics') {
      if (!Object.hasOwn(PHYSICS, m.k) || !Number.isFinite(m.v)) return
      w.physics[m.k] = clamp(m.v, PHYSICS[m.k].min, PHYSICS[m.k].max)
      this.saveWorld()
      this.tell({ t: 'physics', k: m.k, physics: w.physics })
    } else if (m.t === 'edit') {
      if (!isVec(m.d) || !Number.isFinite(m.r) || !Number.isFinite(m.a)) return
      const e = { d: round(unit(m.d)), r: +clamp(m.r, 0.05, 0.5).toFixed(3), a: clamp(m.a, -2, 2) }
      const same = w.edits.find((o) => o.r === e.r && dot(o.d, e.d) > Math.cos(e.r * 0.25)) // stack strokes instead of piling up edits
      if (same) { e.d = same.d; const before = same.a; same.a = clamp(before + e.a, -16, 16); e.a = same.a - before }
      else if (w.edits.length >= MAX_EDITS) return this.send(c, { t: 'note', m: 'This land has been shaped as much as it can be. Make a new world to go on.' })
      else w.edits.push(e)
      this.worldDirty()
      this.tell({ t: 'edit', e })
    } else if (m.t === 'seed') {
      if (!isVec(m.d)) return
      let n = 0
      for (let i = 0; i < 8 && this.creatures.length < MAX_CREATURES; i++) {
        const d = landNear(unit(m.d), 0.07, w)
        if (d) { this.creatures.push(makeCreature(d)); n++ }
      }
      this.send(c, { t: 'note', m: n ? `${n} creatures are born.` : this.creatures.length >= MAX_CREATURES ? 'The planet is full of life already.' : 'Creatures need dry land.' })
      this.tell({ t: 'life', phase: this.phase, ...this.lifeNews() })
    } else if (m.t === 'bolt') {
      if (!isVec(m.d)) return
      const d = unit(m.d)
      this.creatures = this.creatures.filter((x) => angle(x.d, d) > 0.05)
      this.tell({ t: 'bolt', d: round(d) })
      this.dropThings((t) => angle(t.d, d) < 0.06)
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
    } else if (m.t === 'remake') {
      this.world = { seed: crypto.getRandomValues(new Uint32Array(1))[0] >>> 1, physics: startingPhysics(), edits: [] }
      this.sql.exec('DELETE FROM things')
      this.things.clear()
      this.creatures = []
      this.seedLife(36)
      this.saveWorld()
      this.saveMoving()
      for (const p of this.online.values()) if (!p.god) { p.d = pleasantLand(this.world); p.reach = 0.5 }
      this.tell({ t: 'remade', world: this.world, ...this.lifeNews(), people: [...this.online.values()].filter((o) => !o.god).map((o) => this.card(o)) })
    }
  }
  // Painting land sends many edits a second. Write them once the strokes pause.
  worldDirty() {
    if (this.saving) return
    this.saving = setTimeout(() => { this.saving = null; this.saveWorld() }, 1500)
  }
}
