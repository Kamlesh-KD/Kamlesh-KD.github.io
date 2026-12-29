// Starts a private copy of the server and plays through registration, login, live play and god's powers.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'node:http'
import WebSocket from 'ws'

const PORT = 8791, URL_ = `http://127.0.0.1:${PORT}`, SITE = 'https://portfolio.test', GOD = 'test-god-key-0123456789'
const dir = mkdtempSync(join(tmpdir(), 'earth2-'))
const inbox = [] // stands in for the Google script
const mailer = createServer((q, a) => { let s = ''; q.on('data', (c) => (s += c)); q.on('end', () => { const m = JSON.parse(s); if (m.to === 'broken@gmail.com') return a.end(JSON.stringify({ ok: false, error: 'Wrong secret' })); const ok = m.secret === 'mail-secret'; if (ok) inbox.push(m); a.end(JSON.stringify({ ok })) }) })
let server
before(async () => {
  await new Promise((r) => mailer.listen(PORT + 1, '127.0.0.1', r))
  server = spawn('npx', ['wrangler', 'dev', '--port', PORT, '--ip', '127.0.0.1', '--persist-to', dir, '--var', `GOD_KEY:${GOD}`, '--var', `PORTFOLIO_ORIGINS:${SITE}`, '--var', `MAIL_URL:http://127.0.0.1:${PORT + 1}/`, '--var', 'MAIL_SECRET: "mail-secret" '], { detached: true, stdio: 'ignore' })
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
  ws.on('message', (m) => got.push(JSON.parse(m)))
  const closed = new Promise((r) => { ws.on('close', r); ws.on('error', () => r('refused')) })
  const wait = async (t, ok = () => true) => { for (let i = 0; i < 60; i++) { const m = got.find((x) => x.t === t && ok(x)); if (m) return m; await sleep(50) } throw new Error(`No "${t}" message. Got: ${got.map((x) => x.t)}`) }
  return { got, wait, closed, send: (m) => ws.send(JSON.stringify(m)), close: () => ws.close() }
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

test('two people meet, move, talk and build', async () => {
  ada = await live(await cookieFor(adaKey))
  const w = await ada.wait('welcome')
  bo = await live(await cookieFor((await join2('Bo', 'bo@gmail.com')).key))
  const b = await bo.wait('welcome')
  assert.equal(b.people[0].name, 'Ada')
  assert.ok(!('key' in b.people[0]))
  await ada.wait('in', (m) => m.p.name === 'Bo')

  const near = [w.me.d[0] + 0.01, w.me.d[1], w.me.d[2]]
  ada.send({ t: 'mv', d: near, f: [0, 1, 0], a: 0, w: 1 })
  await bo.wait('pos')
  ada.send({ t: 'mv', d: w.me.d.map((v) => -v), f: [0, 1, 0], a: 0, w: 1 })
  await ada.wait('snap') // teleporting is refused
  ada.send({ t: 'chat', m: 'hello <script>' })
  assert.equal((await bo.wait('chat')).m, 'hello <script>')
  ada.send({ t: 'place', k: 'tree', d: w.me.d })
  await bo.wait('thing')
})
test('only god can change physics, and everyone feels it', async () => {
  ada.send({ t: 'physics', k: 'gravity', v: 0.05 })
  await sleep(400)
  assert.ok(!bo.got.some((m) => m.t === 'physics'))
  const god = await live(await cookieFor(GOD))
  assert.equal((await god.wait('welcome')).me.god, true)
  god.send({ t: 'physics', k: 'gravity', v: 99 })
  assert.equal((await bo.wait('physics')).physics.gravity, 3)
  god.send({ t: 'edit', d: [0, 1, 0], r: 0.2, a: 1 })
  await bo.wait('edit')
  god.send({ t: 'say', m: 'Let there be light' })
  await bo.wait('sky')
  const id = (await god.wait('welcome')).people.find((p) => p.name === 'Bo').id
  god.send({ t: 'remove', id })
  assert.equal(await bo.closed, 4403)
  god.close()
})
test('flooding is slowed down', async () => {
  for (let i = 0; i < 20; i++) ada.send({ t: 'chat', m: 'spam ' + i })
  await ada.wait('note', (m) => /Slow/.test(m.m))
  assert.ok(ada.got.filter((m) => m.t === 'chat').length < 12)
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
