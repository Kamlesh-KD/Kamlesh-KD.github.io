# Earth 2

The real Earth at 1:100, with its own physics. People register on the portfolio, get an access key, and are sent to Cloudflare to walk the planet together. Whoever holds the god key rules it.

| Where | What |
|---|---|
| `KD/earth2/`, `KD/src/earth2/` | Registration and login page, published with the portfolio |
| `earth2-server/src/` | Accounts, sessions and the live world (Cloudflare Worker and Durable Object) |
| `earth2-server/client/` | The 3D planet, also served by Cloudflare |
| `earth2-server/mail/` | The Google script that sends codes and keys from your Gmail |
| `earth2-server/shared/` | Terrain, cities, roads, animals and vehicles, used by both sides |
| `earth2-server/tools/` | How the map file `client/earth.bin.gz` is made |

## Put it online

**1. Email.** At script.google.com, make a new project and paste in `mail/Code.gs`. Put a long random text in `SECRET` and save. Run `test` once and allow it. Then Deploy > New deployment > Web app, run as you, open to anyone. Copy the address that ends in `/exec`. If you edit the script later, deploy a new version of the same deployment.

**2. Cloudflare.** In Workers & Pages, choose Create application, then GitHub, then this repository. Name it `earth2` and set the root directory to `earth2-server`. Leave the build command empty and the deploy command as it is. Every push to `main` then deploys by itself.

**3. Secrets.** In the Worker's Settings, under Variables and Secrets, add these with type Secret:

| Name | Value |
|---|---|
| `GOD_KEY` | Your own private key, at least 16 characters |
| `MAIL_URL` | The `/exec` address from step 1 |
| `MAIL_SECRET` | The same text as `SECRET` in the script |

**4. Portfolio.** Put the Worker's address in `KD/src/earth2/config.js` as `LIVE` and push to `main`. The Earth 2 icon then appears in the dock.

To be god, choose "I have a key" on the login page and enter your god key.

## Run it on your computer

```sh
cd earth2-server && cp .dev.vars.example .dev.vars && npm install && npm run dev
cd KD && npm install && npm run dev    # in a second terminal
```

Open http://localhost:3000/earth2/. The local god key is in `.dev.vars`, and emails are printed in the server's terminal instead of being sent. `npm test` in `earth2-server` checks the accounts, the live world and god's powers.

## The world

- **Scale.** 1:100 in every direction: 400 km around, and Everest is under 90 m. Travel between 78 towns and villages from the map, or take the roads.
- **Real data.** Coastlines are from Natural Earth. Elevation and climate come from the NASA imagery bundled with [three-globe](https://github.com/vasturiano/three-globe). Hills, buildings and trees are generated from them.
- **Bots.** They fill up to 80 of the 100 places on Earth, near people only, and make way when people arrive. Nothing floats over people's heads except what they say; bots are marked "bot" where their name appears. They follow rules and moods, not an AI model.
- **Living.** People carry 30 kg (70 with a backpack), get hungry from work, cook at fires, and trade in shops for coins. Prices, weights and the list of things to do are in `shared/items.js`.
- **Buildings.** Every ground floor can be entered: shops, cafés, clinics and homes. Stairs lead up to every floor and, on flat roofs, out to the top.
- **Voices.** Bots speak with the browser's own voices, each with its own, from their part of the world where the browser has one. The bag, sounds, voices and reflections can be changed in the panel at the top right.
- **Health.** Falls are judged by landing speed. People and bots can't hurt each other.
- **Where things run.** The server owns health, animals, bots and what people carry. Each browser works out its own person's and vehicle's movement, and the server checks the speed.

- **Weather** depends only on place and time (`shared/weather.js`), so everyone in a town stands in the same rain. Rain takes 42% of a tyre's grip, strong wind pushes people, stones and gliders, and deserts stay dry.
- **Bodies** have breath: sprinting and diving (C) use it up. Hold T to throw a stone. With a glider, jump off a roof and press Space.
- **Vehicles** have mass and limited grip. Too fast for a bend and a car runs wide; a pickup can roll over (R tips it back). In a crash the lighter vehicle is thrown further.
- **Clothes** are in `shared/clothes.js`: five slots, 21 garments, any colour. They are bought in clothes shops (every city has one) and in village shops, and changed anywhere with O. They keep people warm and dry, grip ice, or soften a crash.
- **Body heat.** Cold air, wind and wet clothes take it away; walls, fires and moving keep it. The first clothes are enough down to about -2 °C.
- **Blows.** Moving vehicles and explosions throw people, who tumble and get up. A wrecked vehicle burns for 2.6 seconds before its tank goes up. Slopes too steep to stand on make you slide, and flat, fast stones skip on water.
- **Sound** is made in `client/audio.js` from noise and tones, with nothing to download. Far sounds are quieter, duller and later, rooms and streets echo, and passing engines change pitch. `record()` plays any sound into a buffer so that it can be measured.

- **Graphics.** `client/gfx.js` draws about 45 small textures at the start and keeps them in one array that every material shares. Shapes are packed into 28 bytes a corner. Glass, paint, wet roads and water reflect a computed sky, so nothing is drawn twice for mirrors. The picture gets softer or sharper by itself to keep moving smoothly.
- **Bodies** (`client/human.js`, `client/motion.js`). A person is one smooth skin over 27 bones. Nothing is a recorded animation: each foot is planted on the real ground and stays there until it is lifted, the hips ride over the legs, and lean, recoil and landings come from springs and gravity. Blows start in the hips and land when the hand does. Whoever is thrown or dies falls as a ragdoll.
- **Riding.** Riders move with the vehicle's own transform, with hands on the bars or wheel and feet on the pegs or pedals (`rigOf` in `client/vehicles.js`). Handlebars, steering wheels and cranks turn.
- **Views.** V switches between third and first person, on foot and in every vehicle.
- **Plants** (`client/flora.js`): 16 kinds of trees grow by climate and continent. Beyond 62 m each one is a photograph of the real model on two cards.
- **Buildings.** Eleven styles, mixed differently in each region (`HOUSES` in `shared/earth.js`). Every building has indoor stairs. Rooms are built only while someone is close enough to look in.
- **Rivers** (`shared/rivers.js`): 46 real ones. They run downhill, carry swimmers, and roads cross them on bridges.
- **Vehicles.** Speed, weight, tank, thirst and engine sound of all twelve are in `shared/species.js`. Fuel stations stand in every city and along the roads.
- **Ecosystem.** Herds graze and keep together, hunters stalk when hungry, the well fed have young, and most animals sleep at night. Whales, sharks, dolphins and turtles live in the sea; shoals of fish and birds are drawn by each browser.
- **Bots** have a trade, a temper, a home and a language (`shared/people.js`). They still follow rules, not an AI model.
- **Earning.** Deliveries, taxi rides, photographs, milk, wool, gold, pearls, fish and hides.

## How entry works

1. Registering emails a 6-digit code to a Gmail address. The right code creates the human and shows its access key once. If someone closes the page first, the code still works for its 15 minutes: the page reopens at the code step, also on another device once they enter the same Gmail. Each Gmail gets one human. Only fingerprints (hashes) of the key and the address are stored.
2. Logging in trades the key for a ticket that works once, within a minute.
3. The portfolio opens the planet with that ticket after the `#`. Cloudflare swaps it for a 7-day session cookie that scripts can't read.
4. "Lost access key" emails a new key. The old one stops working when the new one is first used, so strangers can't lock anyone out.

## Good to know

- A personal Gmail can email 100 people a day. New registrations stop at 70 emails a day, which leaves room for lost keys.
- Time stops on the planet while nobody is there. Tabs left idle for 15 minutes are disconnected. Both save the free plan's daily allowance.
- On the free plan, the world is unavailable until 00:00 UTC if a daily limit is reached.
- People can mute each other and delete their own human. God can remove someone for good, along with what they built. There is no automatic word filter.
- If the portfolio moves to another address, change `PORTFOLIO_ORIGINS` and `LOGIN_URL` in `wrangler.jsonc` and deploy again.
