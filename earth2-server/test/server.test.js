// Starts a private copy of the server and plays through registration, login, live play and god's powers.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import WebSocket from 'ws'

const PORT = 8791, URL_ = `http://127.0.0.1:${PORT}`, SITE = 'https://portfolio.test', GOD = 'test-god-key-0123456789'
const dir = mkdtempSync(join(tmpdir(), 'earth2-'))
let server
before(async () => {
  server = spawn('npx', ['wrangler', 'dev', '--port', PORT, '--ip', '127.0.0.1', '--persist-to', dir, '--var', `GOD_KEY:${GOD}`, '--var', `PORTFOLIO_ORIGINS:${SITE}`], { detached: true, stdio: 'ignore' })
  for (let i = 0; i < 60; i++) { try { if ((await fetch(URL_ + '/api/status')).ok) return } catch {} await sleep(500) }
  throw new Error('The server did not start.')
})
after(() => { try { process.kill(-server.pid) } catch {} rmSync(dir, { recursive: true, force: true }) })

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const post = async (path, body = {}, origin = SITE, headers = {}) => {
  const r = await fetch(URL_ + path, { method: 'POST', headers: { origin, 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) })
  return { status: r.status, cookie: r.headers.get('set-cookie')?.split(';')[0], cors: r.headers.get('access-control-allow-origin'), ...(await r.json()) }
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
test('people register from the portfolio and get a key once', async () => {
  const r = await post('/api/register', { name: 'Ada', skin: 1, shirt: 2 })
  assert.equal(r.status, 201)
  assert.match(r.key, /^E2(-[A-Z2-9]{5}){4}$/)
  assert.equal(r.cors, SITE)
  adaKey = r.key
  assert.equal((await post('/api/register', { name: 'ada' })).status, 409)
  assert.equal((await post('/api/register', { name: '<b>x</b>' })).status, 400)
  assert.equal((await post('/api/register', { name: 'God' })).status, 400)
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
test('nobody gets in without a session', async () => assert.equal((await (await live('')).wait('bye')).why, 4401))

test('two people meet, move, talk and build', async () => {
  ada = await live(await cookieFor(adaKey))
  const w = await ada.wait('welcome')
  bo = await live(await cookieFor((await post('/api/register', { name: 'Bo' })).key))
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
  for (let i = 0; i < 6; i++) last = await post('/api/register', { name: 'Extra ' + i })
  assert.equal(last.status, 429)
})
