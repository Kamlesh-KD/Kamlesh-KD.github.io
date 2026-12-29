// The address Cloudflare prints after `npm run deploy` in earth2-server.
// Until it is filled in, the page says that the planet isn't open yet.
const LIVE = ''

const local = ['localhost', '127.0.0.1'].includes(location.hostname)
export const SERVER = local ? `http://${location.hostname}:8787` : LIVE.replace(/\/$/, '')
