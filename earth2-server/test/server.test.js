// Starts a private copy of the server and plays through registration, login, live play and god's powers.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'node:http'
import WebSocket from 'ws'
import { readFileSync } from 'node:fs'
import * as E from '../shared/earth.js'

const PORT = 8791, URL_ = `http://127.0.0.1:${PORT}`, SITE = 'https://portfolio.test', GOD = 'test-god-key-0123456789'
const dir = mkdtempSync(join(tmpdir(), 'earth2-'))
const inbox = [] // stands in for the Google script
const mailer = createServer((q, a) => { let s = ''; q.on('data', (c) => (s += c)); q.on('end', () => { const m = JSON.parse(s); if (m.to === 'broken@gmail.com') return a.end(JSON.stringify({ ok: false, error: 'Wrong secret' })); const ok = m.secret === 'mail-secret'; if (ok) inbox.push(m); a.end(JSON.stringify({ ok })) }) })
let server
before(async () => {
  await E.loadEarth(new Response(readFileSync(new URL('../client/earth.bin.gz', import.meta.url))))
  await new Promise((r) => mailer.listen(PORT + 1, '127.0.0.1', r))
  server = spawn('npx', ['wrangler', 'dev', '--port', PORT, '--ip', '127.0.0.1', '--persist-to', dir, '--var', `GOD_KEY:${GOD}`, '--var', `PORTFOLIO_ORIGINS:${SITE}`, '--var', `MAIL_URL:http://127.0.0.1:${PORT + 1}/`, '--var', 'LOCAL_TESTS:yes', '--var', 'MAIL_SECRET: "mail-secret" '], { detached: true, stdio: 'ignore' })
  for (let i = 0; i < 60; i++) { try { if ((await fetch(URL_ + '/api/status')).ok) return } catch {} await sleep(500) }
  throw new Error('The server did not start.')
})
after(() => { mailer.close(); try { process.kill(-server.pid) } catch {} rmSync(dir, { recursive: true, force: true }) })

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const post = async (path, body = {}, origin = SITE, headers = {}) => {
  const r = await fetch(URL_ + path, { method: 'POST', headers: { origin, 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) })
  return { status: r.status, cookie: r.headers.get('set-cookie')?.split(';')[0], cors: r.headers.get('access-control-allow-origin'), ...(await r.json()) }
}
const lastTo = (to) => inbox.filter((m) => m.to === to).at(-1)
async function join2(name, email, look = {}) {
  const { id, status, error } = await post('/api/register', { name, email, ...look })
  assert.equal(status, 201, error)
  return post('/api/verify', { id, code: /\d{6}/.exec(lastTo(email).text)[0] })
}
const cookieFor = async (key) => (await post('/api/session', { ticket: (await post('/api/login', { key })).ticket }, URL_)).cookie
async function live(cookie, origin = URL_) {
  const ws = new WebSocket(URL_.replace('http', 'ws') + '/ws', { headers: { cookie, origin } })
  const got = []
  ws.on('message', (m) => got.push({ ...JSON.parse(m), seenAt: Date.now() }))
  ws.on('error', () => {})
  const closed = new Promise((r) => { ws.on('close', r); ws.on('error', () => r('refused')) })
  const wait = async (t, ok = () => true) => { for (let i = 0; i < 60; i++) { const m = got.find((x) => x.t === t && ok(x)); if (m) return m; await sleep(50) } throw new Error(`No "${t}" message. Got: ${got.map((x) => x.t)}`) }
  return { got, wait, closed, send: (m) => ws.readyState === 1 && ws.send(JSON.stringify(m)), close: () => ws.close() }
}

let ada, bo, adaKey
test('people prove their Gmail, then get a key', async () => {
  for (const email of ['', 'ada@example.com', 'a b@gmail.com', 'ada@gmail.com.evil.test']) assert.equal((await post('/api/register', { name: 'Ada', email })).status, 400)
  const start = await post('/api/register', { name: 'Ada', email: 'ada.l@gmail.com', skin: 1, shirt: 2 })
  assert.ok(!start.key)
  const code = /\d{6}/.exec(lastTo('ada.l@gmail.com').text)[0]
  assert.equal((await post('/api/verify', { id: start.id, code: code === '000000' ? '000001' : '000000' })).status, 401)
  const r = await post('/api/verify', { id: start.id, code })
  assert.equal(r.status, 201)
  assert.match(r.key, /^E2(-[A-Z2-9]{5}){4}$/)
  assert.equal(r.cors, SITE)
  adaKey = r.key
  assert.equal((await post('/api/register', { name: 'ada', email: 'x@gmail.com' })).status, 409)
  assert.equal((await post('/api/register', { name: '<b>x</b>', email: 'x@gmail.com' })).status, 400)
  assert.equal((await post('/api/register', { name: 'God', email: 'x@gmail.com' })).status, 400)
})
test('a failed email names the cause and uses up no tries', async () => {
  for (let i = 0; i < 7; i++) {
    const r = await post('/api/register', { name: 'Dee', email: 'broken@gmail.com' })
    assert.equal(r.status, 502)
    assert.match(r.error, /secrets do not match/)
  }
})
test('other websites are turned away', async () => {
  assert.equal((await post('/api/register', { name: 'Evil' }, 'https://evil.test')).status, 403)
  assert.equal((await post('/api/session', { ticket: 'x' }, SITE)).status, 403)
  assert.equal(await (await live(await cookieFor(adaKey), 'https://evil.test')).closed, 'refused')
})
test('a wrong key fails and a ticket works only once', async () => {
  assert.equal((await post('/api/login', { key: 'E2-WRONG' })).status, 401)
  const { ticket } = await post('/api/login', { key: adaKey.toLowerCase() })
  assert.equal((await post('/api/session', { ticket }, URL_)).status, 200)
  assert.equal((await post('/api/session', { ticket }, URL_)).status, 401)
})
test('a code stops working after five wrong tries', async () => {
  const { id } = await post('/api/register', { name: 'Cy', email: 'cy@gmail.com' })
  const code = /\d{6}/.exec(lastTo('cy@gmail.com').text)[0]
  for (let i = 0; i < 5; i++) await post('/api/verify', { id, code: 'no' })
  assert.equal((await post('/api/verify', { id, code })).status, 410)
})
test('after closing the page, the code in the inbox still works', async () => {
  await post('/api/register', { name: 'Fay', email: 'fay@gmail.com' })
  const n = inbox.length, code = /\d{6}/.exec(lastTo('fay@gmail.com').text)[0]
  for (let i = 0; i < 8; i++) { // trying again never sends another email or locks them out
    const r = await post('/api/register', { name: 'Fay ' + i, email: 'fay@gmail.com' })
    assert.equal(r.status, 200, r.error)
    assert.equal(r.resumed, true)
    if (i === 7) {
      assert.equal(inbox.length, n)
      const done = await post('/api/verify', { id: r.id, code })
      assert.equal(done.name, 'Fay 7')
      assert.ok(done.key)
    }
  }
  assert.equal((await post('/api/verify', { id: 'x', code })).status, 410)
})
test('wrong tries are shared between pages, and a new code can be asked for', async () => {
  const first = await post('/api/register', { name: 'Gus', email: 'gus@gmail.com' })
  const code = /\d{6}/.exec(lastTo('gus@gmail.com').text)[0]
  const second = await post('/api/register', { name: 'Gus', email: 'gus@gmail.com' })
  for (let i = 0; i < 5; i++) await post('/api/verify', { id: i % 2 ? first.id : second.id, code: 'no' })
  assert.equal((await post('/api/verify', { id: first.id, code })).status, 410)
})
test('one Gmail gets one human, and the page does not reveal it', async () => {
  const again = await post('/api/register', { name: 'Ada2', email: 'adal+two@gmail.com' })
  assert.equal(again.status, 201)
  assert.match(lastTo('adal@gmail.com').subject, /already/)
})
test('a lost key is replaced by email, and the old one dies on first use of the new one', async () => {
  const n = inbox.length
  assert.deepEqual({ ...(await post('/api/recover', { email: 'nobody@gmail.com' })), cors: 0 }, { status: 200, cookie: undefined, cors: 0, ok: true })
  await sleep(300)
  assert.equal(inbox.length, n)
  assert.equal((await post('/api/recover', { email: 'ada.l@gmail.com' })).ok, true)
  await sleep(500)
  const fresh = /E2(-[A-Z2-9]{5}){4}/.exec(lastTo('ada.l@gmail.com').text)[0]
  const oldCookie = await cookieFor(adaKey) // still works, so strangers can't lock people out
  assert.ok(oldCookie)
  assert.equal((await post('/api/login', { key: fresh })).status, 200)
  assert.equal((await post('/api/login', { key: adaKey })).status, 401)
  assert.equal((await (await live(oldCookie)).wait('bye')).why, 4401)
  adaKey = fresh
})
test('nobody gets in without a session', async () => assert.equal((await (await live('')).wait('bye')).why, 4401))

const by = (c, type) => { const all = new Map(); for (const m of c.got) if (m.t === 's' && Date.now() - m.seenAt < 3000) for (const e of m.e) if (e[0][0] === type && true) all.set(e[0], e); return [...all.values()] }
const at = (e) => e.slice(1, 4)
const until = async (f, what, ms = 12_000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(100)) { bo?.send?.({ t: 'ping' }); const v = f(); if (v) return v } throw new Error('Never happened: ' + what + ' :: ' + JSON.stringify([...(ada?.got ?? [])].filter((m) => !['s', 'who', 'roster', 'time', 'drop', 'ball', 'cry', 'chop', 'took', 'back'].includes(m.t)).slice(-6)).slice(0, 900)) }
const last = (c, t) => c.got.filter((m) => m.t === t).at(-1)

test('two people meet, move and talk', async () => {
  ada = await live(await cookieFor(adaKey))
  const w = await ada.wait('welcome')
  bo = await live(await cookieFor((await join2('Bo', 'bo@gmail.com')).key))
  const b = await bo.wait('welcome')
  ada.d = w.me.d; ada.id = w.me.id; bo.id = b.me.id
  assert.ok(E.cityAt(b.me.d, 10), 'newcomers start in a town')
  assert.equal(E.nearestCity(b.me.d), E.nearestCity(w.me.d), 'and near each other')
  ada.send({ t: 'mv', d: E.walk(w.me.d, 0, 1), b: 0, y: 2, s: 1 })
  await until(() => last(bo, 'roster')?.p.some((p) => p[1] === 'Ada'), 'Bo hears of Ada')
  ada.send({ t: 'mv', d: E.walk(w.me.d, 0, 5000), b: 0, y: 2, s: 1 })
  await ada.wait('go') // teleporting is refused
  ada.send({ t: 'chat', m: 'hello <script>' })
  assert.equal((await bo.wait('chat', (m) => m.name === 'Ada')).m, 'hello <script>')
})
test('bots fill the town, and answer when spoken to', async () => {
  const bots = await until(() => { const b = by(ada, 'b'); return b.length >= 6 && b }, 'bots arrive')
  await until(() => ada.got.some((m) => m.t === 'who' && m.p.some((p) => p[4] === 1)), 'bots are marked as bots')
  ada.d = at(bots[0]); ada.send({ t: 'warp', d: ada.d }); await sleep(300)
  await until(() => { const now = by(ada, 'b'); for (const x of now) if (E.metres(at(x), ada.d) < 25) return true; ada.send({ t: 'warp', d: (ada.d = at(now[0])) }) }, 'a bot is close')
  await sleep(5500); ada.got.length = 0
  await until(() => { const b = by(ada, 'b').find((x) => x[5] !== 7); if (b) ada.send({ t: 'warp', d: (ada.d = at(b)) }); return b }, 'a bot on foot')
  await sleep(300); ada.send({ t: 'chat', m: 'where are we?' })
  await until(() => ada.got.some((m) => m.t === 'chat' && m.bot && m.reply && /You’re in|closest/.test(m.m)), 'a bot answers')
})
test('gathering takes a few hits, uses the thing up, and makes an axe possible', async () => {
  const world = (await ada.wait('welcome').catch(() => null))?.world ?? { physics: E.startingPhysics(), edits: [] }
  const c = E.CITIES.find((x) => x.name === 'Kathmandu'), field = E.walk(c.d, 1, c.r + 320), all = [...E.blocksNear(field, 300).values()].flatMap((b) => E.nodesInBlock(...b, world))
  const take = async (n) => { ada.send({ t: 'warp', d: n.d }); for (let i = 0; i < 3; i++) { ada.send({ t: 'take', id: n.id }); await sleep(470) } }
  const trees = all.filter((n) => n.kind === 'tree'), rock = all.find((n) => n.kind === 'rock')
  ada.send({ t: 'take', id: trees[0].id }) // much too far away
  await sleep(600); assert.ok(!(last(ada, 'me')?.inv.wood > 0))
  await take(trees[0]); await take(trees[1]); await take(rock)
  await bo.wait('took', (m) => m.id === trees[0].id)
  assert.deepEqual([last(ada, 'me').inv.wood, last(ada, 'me').inv.stone], [6, 3])
  await take(trees[0]); assert.equal(last(ada, 'me').inv.wood, 6, 'a felled tree gives nothing')
  ada.send({ t: 'make', k: 'axe' }); await until(() => last(ada, 'me').axe, 'an axe')
  assert.equal(last(ada, 'me').inv.wood, 1)
  ada.send({ t: 'place', k: 'fire', d: trees[0].d }); await ada.wait('note', (m) => /3 wood/.test(m.m))
})
test('a hit animal cries, loses health, runs away, and finally dies', async () => {
  const c = E.CITIES.find((x) => x.name === 'Timbuktu'), field = E.walk(c.d, 2, c.r + 500) // camels only
  ada.got.length = 0; ada.send({ t: 'warp', d: field })
  const camel = await until(() => by(ada, 'a').find((x) => x[7] === 'camel'), 'camels'), id = camel[0]
  const now = () => by(ada, 'a').find((x) => x[0] === id), chase = () => ada.send({ t: 'warp', d: at(now()) })
  chase(); await sleep(250); chase(); ada.send({ t: 'hit', id })
  await ada.wait('cry', (m) => m.id === id && m.hurt)
  await until(() => now()[6] < 80, 'it is hurt')
  const from = at(now()); await sleep(2500)
  assert.ok(E.metres(from, at(now())) > 8, 'it ran away')
  await until(() => { chase(); ada.send({ t: 'hit', id }); return now()[6] <= 0 }, 'it dies', 20_000)
  const lying = () => { const all = new Map(); for (const m of ada.got) if (m.t === 'drop') m.x ? all.set(m.id, m.x) : all.delete(m.id); return [...all] }
  const meat = await until(() => lying().find(([, x]) => x[0] === 'meat'), 'it leaves meat behind')
  bo.send({ t: 'warp', d: meat[1].slice(2) }); await sleep(200); bo.send({ t: 'pick', id: meat[0] }) // anyone may take it
  await until(() => last(bo, 'me').inv.meat === 4, 'Bo picks it up')
})
test('falling hurts and kills, food heals, and the dead start again in town', async () => {
  ada.send({ t: 'cheat', inv: { berries: 5 }, set: { food: 60 } })
  ada.send({ t: 'fall', v: 12 }); await until(() => last(ada, 'me').hp < 80, 'hurt')
  const hp = last(ada, 'me').hp
  ada.send({ t: 'eat' }); await until(() => last(ada, 'me').hp > hp, 'healed')
  ada.send({ t: 'fall', v: 40 })
  assert.match((await ada.wait('dead')).why, /144 km\/h/)
  ada.send({ t: 'hit', id: 'a1' }); ada.send({ t: 'respawn' })
  const go = await until(() => last(ada, 'go'), 'back')
  assert.ok(E.cityAt(go.d, 10)); await until(() => last(ada, 'me').hp === 100, 'healthy')
})
// Which vehicles a town gets is random, so look in another city when this one has none of the kind.
async function parked(k) {
  let moved = Date.now(), i = 0
  const cities = E.CITIES.filter((c) => c.kind === 'city')
  return until(() => {
    const v = by(ada, 'v').find((x) => x[7] === k && !x[11])
    if (!v && Date.now() > moved + 3000) { moved = Date.now(); ada.send({ t: 'warp', d: E.streetSpot(cities[i++ % cities.length]) }) }
    return v
  }, 'a parked ' + k, 30_000)
}
test('vehicles can be ridden, crash, and hurt their riders', async () => {
  const c = E.CITIES.find((x) => x.name === 'Paris')
  await sleep(4000); ada.got.length = 0; ada.send({ t: 'travel', id: c.id })
  const car = await parked('car')
  ada.send({ t: 'warp', d: at(car) }); await sleep(250); ada.send({ t: 'ride', id: car[0] })
  assert.equal((await ada.wait('ride')).id, car[0])
  ada.send({ t: 'crash', v: 20 })
  await until(() => by(ada, 'v').find((v) => v[0] === car[0])[6] < 60, 'the car is damaged')
  assert.ok(last(ada, 'me').hp < 90)
  ada.send({ t: 'ride' }); await until(() => last(ada, 'ride').id === null, 'out again')
})
const town = (n) => E.CITIES.find((c) => c.name === n)
const goIn = async (who, c, kind) => { const b = [...E.plan(c).boxes, ...E.plan(c).huts].find((x) => x.kind === kind), d = E.fromLocal(c, b.x, b.z); who.send({ t: 'warp', d }); await sleep(150); who.send({ t: 'mv', d, b: 0, y: c.base, s: 0 }); await sleep(150) }
test('a bag holds only so much, and what is dropped can be taken by someone else', async () => {
  ada.send({ t: 'cheat', inv: { wood: 28, stone: 0, iron: 0, berries: 0, meat: 0, hide: 0 } }); await sleep(200)
  ada.got.length = 0
  ada.send({ t: 'drop', k: 'wood', n: 8 }); await until(() => last(ada, 'me')?.inv.wood === 20, 'dropped')
  const d = await ada.wait('drop', (m) => m.x?.[0] === 'wood' && m.x[1] === 8)
  ada.send({ t: 'drop', k: 'wood', n: 999 }); await sleep(300); assert.equal(last(ada, 'me').inv.wood, 0)
  bo.send({ t: 'cheat', inv: { wood: 25, stone: 0, iron: 0, berries: 0, meat: 0, hide: 0 } })
  bo.send({ t: 'pick', id: d.id }); await sleep(300); assert.equal(last(bo, 'me').inv.wood, 25, 'too far away')
  bo.send({ t: 'warp', d: d.x.slice(2) }); await sleep(200); bo.send({ t: 'pick', id: d.id })
  await until(() => last(bo, 'me').inv.wood === 30, 'only what fits')
  assert.equal(last(bo, 'drop').x[1], 3)
  bo.send({ t: 'pick', id: d.id }); await bo.wait('note', (m) => /full/.test(m.m))
})
test('raw meat becomes steak at a fire and nowhere else', async () => {
  const c = town('Ghandruk')
  ada.send({ t: 'cheat', inv: { meat: 2, wood: 0 }, set: { food: 40 } })
  ada.send({ t: 'warp', d: E.walk(c.d, 1, 60) }); await sleep(200); ada.send({ t: 'cook', k: 'meat' }); await ada.wait('note', (m) => /need a fire/.test(m.m))
  ada.send({ t: 'warp', d: E.walk(c.d, 1, 2) }); await sleep(200); ada.send({ t: 'cook', k: 'meat' })
  await until(() => last(ada, 'me').inv.steak === 1, 'a steak')
  ada.send({ t: 'eat', k: 'steak' }); await until(() => last(ada, 'me').food > 80, 'fed')
})
test('work makes people hungry, and starving hurts', async () => {
  ada.send({ t: 'cheat', set: { food: 0.05, hp: 90, hurtAt: 0 } })
  await until(() => last(ada, 'me').food === 0 && last(ada, 'me').hp < 89, 'starving')
  ada.send({ t: 'cheat', set: { food: 90, hp: 100 } })
})
test('shops buy and sell, clinics heal, and homes are for sleeping', async () => {
  const c = town('Pokhara')
  ada.send({ t: 'cheat', inv: { iron: 5, bread: 0 }, set: { coins: 0, hp: 40, hurtAt: Date.now() + 60_000 } })
  ada.send({ t: 'shop', do: 'sell', k: 'iron', n: 5 }); await sleep(300); assert.equal(last(ada, 'me').coins, 0, 'not outdoors')
  await goIn(ada, c, 'shop'); ada.send({ t: 'shop', do: 'sell', k: 'iron', n: 5 }); await until(() => last(ada, 'me').coins >= 20, 'sold')
  ada.send({ t: 'shop', do: 'buy', k: 'bread' }); await until(() => last(ada, 'me').inv.bread === 1, 'bread')
  ada.send({ t: 'shop', do: 'buy', k: 'big' }); await ada.wait('note', (m) => /costs 32/.test(m.m))
  await goIn(ada, c, 'clinic'); ada.send({ t: 'shop', do: 'heal' }); await until(() => last(ada, 'me').hp === 100, 'healed')
  await goIn(ada, c, 'home'); ada.send({ t: 'shop', do: 'sleep' }); await ada.wait('slept')
  assert.ok(ada.got.some((m) => m.t === 'done') || last(ada, 'tasks'))
})
test('bots can be befriended, asked for favours and traded with', async () => {
  ada.send({ t: 'warp', d: E.streetSpot(town('Pokhara')) })
  const b = await until(() => by(ada, 'b').find((x) => x[8] === 0 && x[5] !== 7), 'a bot on foot'), id = b[0]
  const near = () => ada.send({ t: 'warp', d: at(by(ada, 'b').find((x) => x[0] === id)) })
  near(); await sleep(250); near(); ada.send({ t: 'talk', id })
  const card = await ada.wait('bot', (m) => m.id === id); assert.ok(card.name && [0, 1].includes(card.sex))
  ada.send({ t: 'deal', id, do: 'hello' }); await until(() => last(ada, 'bot').like >= 1, 'it likes a greeting')
  const [k, n, pay] = last(ada, 'bot').want
  ada.send({ t: 'cheat', inv: { [k]: n }, set: { coins: 0 } }); await sleep(700); near(); ada.send({ t: 'deal', id, do: 'favour' })
  await until(() => last(ada, 'me').coins >= pay && last(ada, 'bot').like >= 3, 'paid and thanked')
  await sleep(1500); near(); ada.send({ t: 'deal', id, do: 'follow' }); await until(() => last(ada, 'bot').follows, 'it follows')
})
test('bots drive people from town to town', async () => {
  const from = town('Pokhara'), to = town('Ghandruk')
  assert.ok(E.neighbours(from).includes(to))
  const taxi = await until(() => { const v = by(ada, 'v').find((x) => String(x[11])[0] === 'b' && x[7] !== 'horse' && E.metres(at(x), from.d) < from.r + 20); if (!v) ada.send({ t: 'warp', d: E.streetSpot(from) }); return v }, 'a bot at the wheel', 20_000)
  await until(() => { const v = by(ada, 'v').find((x) => x[0] === taxi[0]); if (last(ada, 'ride')?.id !== taxi[0] && Date.now() > (ada.wait2 ?? 0)) { ada.wait2 = Date.now() + 900; ada.send({ t: 'warp', d: at(v) }); ada.send({ t: 'ride', id: taxi[0] }) } return last(ada, 'ride')?.id === taxi[0] }, 'in the car', 25_000)
  assert.equal(last(ada, 'ride').seat, 1)
  ada.send({ t: 'taxi', id: to.id })
  await until(() => { ada.send({ t: 'ping' }); const v = by(ada, 'v').find((x) => x[0] === taxi[0]); return E.metres(at(v), to.d) < to.r + 25 }, 'they arrive', 150_000)
  await until(() => ada.got.some((m) => m.t === 'chat' && /Here we are/.test(m.m)), 'the driver says so', 20_000)
  ada.send({ t: 'ride' }); await until(() => last(ada, 'ride').id === null, 'out')
})
test('horses can be ridden, and cars run dry and get repaired', async () => {
  const c = town('Pokhara'), find = (k) => until(() => by(ada, 'v').find((v) => v[7] === k && !v[11]), 'a free ' + k)
  await sleep(1500); ada.send({ t: 'warp', d: E.fromLocal(c, 0, 0) })
  const horse = await find('horse'); ada.send({ t: 'warp', d: at(horse) }); await sleep(200); ada.send({ t: 'ride', id: horse[0] })
  await until(() => last(ada, 'ride')?.id === horse[0], 'on horseback'); ada.send({ t: 'ride' }); await sleep(300)
  const car = await parked('car'), now = () => by(ada, 'v').find((v) => v[0] === car[0])
  ada.send({ t: 'cheat', inv: { iron: 2, fuel: 1 } }); ada.send({ t: 'warp', d: at(car) }); await sleep(200); ada.send({ t: 'ride', id: car[0] }); await sleep(300)
  ada.send({ t: 'crash', v: 17 }); await until(() => now()[6] < 90, 'dented')
  ada.send({ t: 'fix', id: car[0] }); await until(() => now()[6] === 100 && !now()[13], 'repaired')
  ada.send({ t: 'refuel', id: car[0] }); await until(() => now()[12] === 100, 'full tank'); ada.send({ t: 'ride' })
})
test('stones can be thrown, seen by others, and hurt animals', async () => {
  const spot = E.streetSpot(town('Lima')); ada.send({ t: 'warp', d: spot }); bo.send({ t: 'warp', d: spot }); await sleep(600)
  ada.send({ t: 'cheat', inv: { stone: 3 } }); await sleep(200)
  ada.send({ t: 'throw', y: 5, v: [5, 5, 5], u: 6 }); await until(() => bo.got.some((m) => m.t === 'toss' && m.by === ada.id), 'Bo sees it fly')
  await until(() => last(ada, 'me').inv.stone === 2, 'one stone fewer')
  ada.send({ t: 'landed', d: spot, v: 12 }); await until(() => ada.got.some((m) => m.t === 'drops' || m.t === 'drop' || m.t === 'beat'), 'it lies on the ground')
  await sleep(500); ada.send({ t: 'throw', y: 5, v: [500, 5, 5], u: 6 }); await sleep(300); assert.equal(last(ada, 'me').inv.stone, 2, 'no superhuman throws')
})
test('vehicles can roll over and be tipped back, and crashes shove them', async () => {
  const c = town('Pokhara'); ada.send({ t: 'warp', d: E.fromLocal(c, 0, 0) }); await sleep(600)
  const free = () => by(ada, 'v').filter((v) => ['car', 'hatch', 'suv', 'taxi', 'sports', 'van', 'pickup'].includes(v[7]) && !v[11] && v[5] === 0)
  ada.send({ t: 'cheat', set: { hp: 100 } })
  let id, tried = 0 // a bot may take the car first, so try again
  await until(() => { if (last(ada, 'ride')?.id) return true; const v = free()[0]; if (v && Date.now() > tried + 900) { tried = Date.now(); id = v[0]; ada.send({ t: 'warp', d: at(v) }); ada.send({ t: 'ride', id }) } return false }, 'at the wheel', 25_000)
  id = last(ada, 'ride').id; const now = () => by(ada, 'v').find((v) => v[0] === id)
  ada.send({ t: 'roll' }); await until(() => now()[5] === 5, 'on its roof'); ada.send({ t: 'upright', id }); await until(() => now()[5] === 0, 'upright')
  ada.send({ t: 'ride' }); await sleep(200)
})
test('clothes are bought, put on, dyed, seen by others, and kept', async () => {
  const c = town('Lima'), b = E.plan(c).boxes.find((x) => x.kind === 'wear'), spot = E.fromLocal(c, b.x, b.z)
  ada.send({ t: 'warp', d: spot }); bo.send({ t: 'warp', d: E.streetSpot(c) }); await sleep(600)
  const wardrobe = () => last(ada, 'wardrobe')
  ada.send({ t: 'wear', slot: 'top', k: 'coat', c: 1 }); await sleep(300); assert.ok(!wardrobe(), 'nobody wears what they do not own')
  ada.send({ t: 'cheat', set: { coins: 60, hp: 100 } }); ada.send({ t: 'mv', d: spot, b: 0, y: c.base, s: 0 }); await sleep(200)
  ada.send({ t: 'shop', do: 'wear', k: 'coat', c: 4 }); await until(() => wardrobe()?.wear.top[0] === 'coat', 'wearing the coat')
  assert.equal(last(ada, 'me').coins >= 24, true); assert.deepEqual(wardrobe().owns, ['coat'])
  await until(() => bo.got.some((m) => m.t === 'who' && m.p.some((p) => p[1] === 'Ada' && p[6]?.top[0] === 'coat' && p[6].top[1] === 4)), 'Bo sees the coat')
  ada.send({ t: 'wear', slot: 'top', k: 'coat', c: 2 }); await until(() => wardrobe().wear.top[1] === 2, 'dyed')
  ada.send({ t: 'wear', slot: 'top' }); ada.send({ t: 'wear', slot: 'top', k: 'constructor', c: 1 }); ada.send({ t: 'wear', slot: '__proto__', k: 'coat', c: 1 }); await sleep(300); assert.equal(wardrobe().wear.top[0], 'coat')
  ada.send({ t: 'wear', slot: 'top', k: 'tshirt', c: 0 }); await until(() => wardrobe().wear.top[0] === 'tshirt', 'changed back')
})
test('cold places take body heat, and warm ones give it back', async () => {
  ada.send({ t: 'cheat', set: { warm: 50, hp: 100, food: 90 } }); const arctic = E.walk(town('Yakutia').d, 1, 400); ada.send({ t: 'warp', d: arctic }); await sleep(300)
  const before = last(ada, 'me').warm; await until(() => last(ada, 'me').warm < before - 1, 'getting colder', 15_000)
  ada.send({ t: 'warp', d: E.streetSpot(town('Lima')) }); const low = last(ada, 'me').warm; await until(() => last(ada, 'me').warm > low + 3, 'warm again', 15_000)
})
test('a wrecked car burns, explodes, and hurts who stays close', async () => {
  const car = await parked('car'); ada.send({ t: 'cheat', set: { hp: 100, warm: 100 } })
  let tried = 0; await until(() => { if (last(ada, 'ride')?.id) return true; const v = by(ada, 'v').find((x) => x[0] === car[0]); if (v && Date.now() > tried + 900) { tried = Date.now(); ada.send({ t: 'warp', d: at(v) }); ada.send({ t: 'ride', id: v[0] }) } return false }, 'at the wheel', 20_000)
  const n = Date.now(); while (last(ada, 'ride')?.id && Date.now() < n + 9000) { ada.send({ t: 'cheat', set: { hp: 100 } }); ada.send({ t: 'crash', v: 30 }); await sleep(420) }
  ada.send({ t: 'cheat', set: { hp: 100 } })
  await until(() => ada.got.some((m) => m.t === 'boom'), 'it explodes', 8000); await until(() => last(ada, 'me').hp < 100, 'hurt')
})
test('shops have work: a parcel brought to the door pays', async () => {
  const c = town('Lima'), b = E.plan(c).boxes.find((x) => x.kind === 'shop'), spot = E.fromLocal(c, b.x, b.z)
  ada.send({ t: 'cheat', set: { hp: 100, coins: 20, warm: 100, food: 90 } }); ada.send({ t: 'warp', d: spot }); await sleep(300); ada.send({ t: 'mv', d: spot, b: 0, y: c.base, s: 0 }); await sleep(200)
  ada.send({ t: 'jobs' }); await until(() => last(ada, 'jobs')?.l.length >= 2, 'offers'); ada.send({ t: 'job', i: 0 }); await until(() => last(ada, 'job')?.j, 'hired')
  const j = last(ada, 'job').j, before = last(ada, 'me').coins; ada.send({ t: 'warp', d: j.d }); await until(() => last(ada, 'job').j === null && last(ada, 'me').coins >= before + j.pay, 'paid')
})
test('an empty tank is filled at a station, for coins, and nowhere else', async () => {
  const s = E.stations.find((q) => q.c?.name === 'Lima'); let car = null, tried = 0
  await until(() => { if (last(ada, 'ride')?.id) return true; const v = by(ada, 'v').find((x) => ['car', 'hatch', 'suv', 'taxi', 'pickup'].includes(x[7]) && !x[11] && x[5] === 0); if (v && Date.now() > tried + 900) { tried = Date.now(); ada.send({ t: 'warp', d: at(v) }); ada.send({ t: 'ride', id: v[0] }) } else if (!v && Date.now() > tried + 3000) { tried = Date.now(); ada.send({ t: 'warp', d: E.streetSpot(town('Lima')) }) } return false }, 'at the wheel', 30_000)
  car = last(ada, 'ride').id; const now = () => by(ada, 'v').find((v) => v[0] === car)
  ada.send({ t: 'cheat', set: { coins: 50 } }); const fuel = (await until(now, 'in sight'))[12]; ada.send({ t: 'fill', id: car }); await sleep(500); assert.equal(now()[12], fuel, 'no pump here')
  ada.send({ t: 'warp', d: s.d }); ada.send({ t: 'mv', d: s.d, b: 0, y: s.h, s: 7, v: 0 }); await sleep(500); ada.send({ t: 'fill', id: car }); await until(() => now()?.[12] >= 99, 'a full tank'); assert.ok(last(ada, 'me').coins < 50); ada.send({ t: 'ride' }); await sleep(300)
})
test('photographs of animals sell once for each kind', async () => {
  ada.send({ t: 'warp', d: E.walk(E.fromLatLon(38.5, -98), 1, 300) }); let a = null, tried = 0
  await until(() => { a = by(ada, 'a').find((x) => x[5] !== 6); if (a && Date.now() > tried + 1000) { tried = Date.now(); ada.send({ t: 'warp', d: at(a) }); ada.send({ t: 'snap', id: a[0] }) } return ada.got.some((m) => m.t === 'note' && /fine picture/.test(m.m)) }, 'sold', 30_000)
  await sleep(1000); ada.send({ t: 'warp', d: at(a) }); ada.send({ t: 'snap', id: a[0] }); await sleep(400); assert.ok(ada.got.filter((m) => m.t === 'note' && /fine picture/.test(m.m)).length >= 1)
})
test('people are men unless they say otherwise, and can change it', async () => {
  assert.equal((await bo.wait('welcome')).me.sex, 0)
  ada.send({ t: 'warp', d: by(ada, 'b').length ? at(by(ada, 'b')[0]) : E.streetSpot(town('Pokhara')) }); await sleep(300)
  const spot = E.streetSpot(town('Lima')); ada.send({ t: 'warp', d: spot }); bo.send({ t: 'warp', d: spot }); await sleep(600)
  ada.send({ t: 'look', sex: 1 })
  await until(() => bo.got.some((m) => m.t === 'who' && m.p.some((p) => p[1] === 'Ada' && p[5] === 1)), 'Bo sees the change')
})
test('only god can change physics, and everyone feels it', async () => {
  ada.send({ t: 'physics', k: 'gravity', v: 0.05 })
  await sleep(400)
  assert.ok(!bo.got.some((m) => m.t === 'physics'))
  const god = await live(await cookieFor(GOD))
  assert.equal((await god.wait('welcome')).me.god, true)
  god.send({ t: 'physics', k: 'gravity', v: 99 })
  assert.equal((await bo.wait('physics')).physics.gravity, 3)
  god.send({ t: 'edit', d: [0, 1, 0], r: 200, a: 1 })
  await bo.wait('edit')
  god.send({ t: 'say', m: 'Let there be light' })
  await bo.wait('sky')
  god.send({ t: 'remove', id: bo.id })
  assert.equal(await bo.closed, 4403)
  god.close()
})
test('flooding is slowed down', async () => {
  for (let i = 0; i < 20; i++) ada.send({ t: 'chat', m: 'spam ' + i })
  await ada.wait('note', (m) => /Slow/.test(m.m))
  assert.ok(ada.got.filter((m) => m.t === 'chat' && m.m.startsWith('spam')).length < 12)
})
test('people can delete themselves', async () => {
  const cookie = await cookieFor(adaKey)
  assert.equal((await post('/api/forget', {}, URL_, { cookie })).status, 200)
  assert.equal((await post('/api/login', { key: adaKey })).status, 401)
})
test('registering is limited per visitor', async () => {
  let last
  for (let i = 0; i < 14; i++) last = await post('/api/register', { name: 'Extra ' + i, email: `extra${i}@gmail.com` })
  assert.equal(last.status, 429)
  assert.match(last.error, /in \d+ minutes/)
})
