// The address Cloudflare prints after `npm run deploy` in earth2-server.
// While it is empty, the page says that the planet isn't open yet.
const LIVE = 'https://earth2.kranabhat-krb.workers.dev'

const local = ['localhost', '127.0.0.1'].includes(location.hostname)
export const SERVER = local ? `http://${location.hostname}:8787` : LIVE.replace(/\/$/, '')
