# Earth 2

A tiny planet with its own physics. People register on the portfolio, get an access key, and are sent to Cloudflare to walk the planet together. Whoever holds the god key rules it.

| Where | What |
|---|---|
| `KD/earth2/`, `KD/src/earth2/` | Registration and login page, published with the portfolio |
| `earth2-server/src/` | Accounts, sessions and the live world (Cloudflare Worker and Durable Object) |
| `earth2-server/client/` | The 3D planet, also served by Cloudflare |
| `earth2-server/shared/` | Terrain, climate and evolution, used by both sides |

## Put it online

You need a Cloudflare account and Node 22 or newer.

```sh
cd earth2-server
npm install
npx wrangler login
npm run deploy                     # prints https://earth2.<your-name>.workers.dev
npx wrangler secret put GOD_KEY    # choose your own, at least 16 characters, and keep it private
```

Then put the printed address in `KD/src/earth2/config.js` as `LIVE`, commit, and merge to `main`. GitHub publishes the portfolio by itself.

To be god, choose "I have a key" on the login page and enter your god key.

## Run it on your computer

```sh
cd earth2-server && cp .dev.vars.example .dev.vars && npm install && npm run dev
cd KD && npm install && npm run dev    # in a second terminal
```

Open http://localhost:3000/earth2/. The local god key is in `.dev.vars`. `npm test` in `earth2-server` checks the accounts, the live world and god's powers.

## How entry works

1. Registering returns an access key once. Only its SHA-256 hash is stored, so a lost key can't be recovered.
2. Logging in trades the key for a ticket that works once, within a minute.
3. The portfolio opens the planet with that ticket after the `#`. Cloudflare swaps it for a 7-day session cookie that scripts can't read.

## Good to know

- Time stops on the planet while nobody is there. Tabs left idle for 15 minutes are disconnected. Both save the free plan's daily allowance.
- On the free plan, the world is unavailable until 00:00 UTC if a daily limit is reached.
- People can mute each other and delete their own human. God can remove someone for good, along with what they built. There is no automatic word filter.
- If the portfolio moves to another address, change `PORTFOLIO_ORIGINS` and `LOGIN_URL` in `wrangler.jsonc` and deploy again.
