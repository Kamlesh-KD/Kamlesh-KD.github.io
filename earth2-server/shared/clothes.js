// Clothes: what can be worn, what it costs, and what it does for you. `warm` is in degrees.
import { SHIRTS } from './earth.js'
export const SLOTS = { top: 'Top', legs: 'Legs', feet: 'Feet', head: 'Head', eyes: 'Eyes' }
export const DYES = [...SHIRTS, '#f4f1ea', '#26262b', '#51617c', '#6b5b45', '#7a2030', '#2f4a3a'] // any colour, any time
export const WEAR = {
  tshirt: { slot: 'top', name: 'T-shirt', price: 0, warm: 2 },
  shirt: { slot: 'top', name: 'Buttoned shirt', price: 10, warm: 4 },
  kurta: { slot: 'top', name: 'Kurta', price: 14, warm: 4 },
  hoodie: { slot: 'top', name: 'Hoodie', price: 18, warm: 9 },
  dress: { slot: 'top', name: 'Dress', price: 18, warm: 3, whole: true },
  jacket: { slot: 'top', name: 'Leather jacket', price: 30, warm: 11, dry: 0.6, tough: 0.1 },
  coat: { slot: 'top', name: 'Winter coat', price: 36, warm: 20, dry: 0.7 },
  trousers: { slot: 'legs', name: 'Trousers', price: 0, warm: 4 },
  shorts: { slot: 'legs', name: 'Shorts', price: 8, warm: 1 },
  jeans: { slot: 'legs', name: 'Jeans', price: 12, warm: 5 },
  skirt: { slot: 'legs', name: 'Skirt', price: 12, warm: 2 },
  shoes: { slot: 'feet', name: 'Shoes', price: 0, warm: 1 },
  sandals: { slot: 'feet', name: 'Sandals', price: 6, warm: 0 },
  sneakers: { slot: 'feet', name: 'Running shoes', price: 16, warm: 1, fast: 0.06 },
  boots: { slot: 'feet', name: 'Boots', price: 20, warm: 4, grip: 0.6 },
  cap: { slot: 'head', name: 'Cap', price: 7, warm: 1 },
  sunhat: { slot: 'head', name: 'Sun hat', price: 9, warm: 0, shade: 6 },
  beanie: { slot: 'head', name: 'Woolly hat', price: 9, warm: 5 },
  helmet: { slot: 'head', name: 'Helmet', price: 24, warm: 2, tough: 0.35 },
  glasses: { slot: 'eyes', name: 'Glasses', price: 7, warm: 0 },
  sunglasses: { slot: 'eyes', name: 'Sunglasses', price: 10, warm: 0 },
}
export const MUST = ['top', 'legs', 'feet'] // the rest can be left off
const about = { warm: (v) => (v >= 4 ? `+${v} °C` : ''), dry: () => 'keeps rain out', tough: (v) => `${Math.round(v * 100)}% less crash and fall damage`, fast: (v) => `run ${Math.round(v * 100)}% faster`, grip: () => 'grips ice and steep slopes', shade: () => 'cooler in the heat' }
export const doesWhat = (k) => Object.entries(about).map(([p, f]) => (WEAR[k][p] ? f(WEAR[k][p]) : '')).filter(Boolean).join(', ')
const adds = (wear, what) => Object.values(wear ?? {}).reduce((s, w) => s + (WEAR[w?.[0]]?.[what] ?? 0), 0)
export const warmth = (wear) => adds(wear, 'warm'), toughness = (wear) => Math.min(0.5, adds(wear, 'tough')), keepsDry = (wear) => adds(wear, 'dry'), shade = (wear) => adds(wear, 'shade')
export const worn = (wear, slot) => WEAR[wear?.[slot]?.[0]] ?? {}

export function seedOf(name) { let seed = 7; for (const ch of String(name ?? '')) seed = (seed * 31 + ch.charCodeAt(0)) % 99991; return seed }
// What someone wears who has never chosen anything.
export function firstClothes(p) { const s = seedOf(p.name); return { top: ['tshirt', p.shirt ?? 0], legs: ['trousers', [7, 8, 9][s % 3]], feet: ['shoes', [7, 9, 6][s % 3]] } }
// Bots dress for where they live.
export function botClothes(p, t) {
  const s = seedOf(p.name), her = p.sex === 1, any = (list, n) => list[Math.floor(s / n) % list.length], c = (n) => Math.floor(s / n) % DYES.length
  const w = t < 3 ? { top: any(['coat', 'coat', 'jacket', 'hoodie'], 3), legs: any(['jeans', 'trousers'], 5), feet: 'boots', head: any(['beanie', 'beanie', null], 7) }
    : t < 17 ? { top: any(her ? ['shirt', 'hoodie', 'jacket', 'dress', 'tshirt'] : ['shirt', 'hoodie', 'jacket', 'tshirt'], 3), legs: any(her ? ['jeans', 'trousers', 'skirt'] : ['jeans', 'trousers'], 5), feet: any(['shoes', 'sneakers', 'boots'], 11), head: any([null, null, 'cap'], 7) }
    : { top: any(her ? ['tshirt', 'dress', 'shirt', 'kurta'] : ['tshirt', 'shirt', 'kurta', 'tshirt'], 3), legs: any(her ? ['shorts', 'skirt', 'trousers'] : ['shorts', 'trousers', 'jeans'], 5), feet: any(['sandals', 'sneakers', 'shoes'], 11), head: any([null, 'sunhat', 'cap', null], 7) }
  w.eyes = any([null, null, 'glasses', t > 16 ? 'sunglasses' : null, null], 13)
  return Object.fromEntries(Object.entries(w).filter(([, k]) => k).map(([slot, k], i) => [slot, [k, slot === 'legs' ? [7, 8, 9][s % 3] : c(17 + i * 6)]]))
}

export const HOT = 46
// How the air feels on your skin. Between 5 and 46 degrees a body can keep its own heat.
export function feels({ t, wind = 0, wet = 0, wear, busy = 0, sheltered = false }) {
  if (sheltered) return Math.max(20, t) + (wet ? -4 * wet : 0)
  const hot = t > 26 ? shade(wear) : 0
  return t + warmth(wear) - wet * 14 - Math.max(0, wind - 3) * 0.35 + busy * 6 - hot
}
