// The front door. It checks where requests come from, then hands them to the one World.
export { World } from './world.js'

const json = (body, status = 200, headers = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers } })

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    const origin = request.headers.get('origin')
    const world = () => env.WORLD.get(env.WORLD.idFromName('earth-2'))

    // Browsers always send Origin on a WebSocket. Only our own page may open one.
    if (url.pathname === '/ws') {
      if (request.headers.get('upgrade') !== 'websocket') return json({ error: 'Expected a WebSocket.' }, 426)
      if (origin !== url.origin) return json({ error: 'Not allowed from this site.' }, 403)
      return world().fetch(request)
    }
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request)

    // The portfolio may register people and log them in. Everything else is same-origin only.
    const fromPortfolio = ['/api/register', '/api/verify', '/api/login', '/api/recover', '/api/status'].includes(url.pathname)
    const allowed = env.PORTFOLIO_ORIGINS.split(',').map((s) => s.trim())
    const cors = fromPortfolio && allowed.includes(origin)
      ? { 'access-control-allow-origin': origin, vary: 'origin' } : { vary: 'origin' }

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: { ...cors, 'access-control-allow-methods': 'GET, POST', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400' } })
    }
    if (request.method === 'POST') {
      if (origin !== url.origin && !(fromPortfolio && allowed.includes(origin))) return json({ error: 'Not allowed from this site.' }, 403, cors)
      if (!request.headers.get('content-type')?.startsWith('application/json')) return json({ error: 'Send JSON.' }, 415, cors)
      if (Number(request.headers.get('content-length') ?? 0) > 2000) return json({ error: 'Too large.' }, 413, cors)
    }
    const answer = await world().fetch(request)
    const out = new Response(answer.body, answer)
    for (const [k, v] of Object.entries(cors)) out.headers.set(k, v)
    out.headers.set('cache-control', 'no-store')
    return out
  },
}
