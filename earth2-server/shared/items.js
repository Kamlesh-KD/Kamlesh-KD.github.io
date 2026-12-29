// What people can carry, eat, make, buy and sell, and the things there are to do.
export const ITEMS = {
  wood: { w: 1, sell: 1 }, stone: { w: 2, sell: 1 }, iron: { w: 2, sell: 4 }, gold: { w: 0.5, sell: 16, name: 'gold nugget' }, pearl: { w: 0.1, sell: 14 }, wool: { w: 1, sell: 6 }, milk: { w: 1, sell: 4, food: 16, hp: 5 }, hide: { w: 1, sell: 4 },
  berries: { w: 0.2, sell: 1, food: 7, hp: 3 }, meat: { w: 1, sell: 2, food: 10, hp: -4, name: 'raw meat' }, fish: { w: 1, sell: 3, food: 8, hp: -2, name: 'raw fish' },
  steak: { w: 1, sell: 6, food: 45, hp: 25 }, grilled: { w: 1, sell: 6, food: 35, hp: 20, name: 'grilled fish' }, bread: { w: 0.5, sell: 1, food: 25, hp: 8, buy: 4 }, fuel: { w: 4, sell: 3, buy: 8, name: 'fuel can' },
}
export const nameItem = (k) => ITEMS[k]?.name ?? k
export const BAG = 30, BIG_BAG = 70
export const load = (inv) => Object.entries(inv).reduce((s, [k, n]) => s + (ITEMS[k]?.w ?? 0) * n, 0)
export const COOK = { meat: 'steak', fish: 'grilled' }
export const TOOLS = { // things you own once and keep
  axe: { name: 'axe', cost: { wood: 5, stone: 3 }, buy: 18, about: 'Chop and hit twice as hard' },
  rod: { name: 'fishing rod', cost: { wood: 4, hide: 1 }, buy: 14, about: 'Fish from any shore' },
  glider: { name: 'glider', cost: { hide: 5, wood: 5 }, buy: 45, about: 'Press Space in the air to fly' },
  big: { name: 'backpack', cost: { hide: 4, wood: 2 }, buy: 32, about: 'Carry 70 kg instead of 30' },
}
export const GOODS = { shop: ['bread', 'fuel', 'axe', 'rod', 'big', 'glider'], cafe: ['bread', 'steak', 'grilled'], clinic: [], home: [], wear: [] }
export const PRICE = { bread: 4, fuel: 8, steak: 10, grilled: 9, axe: 18, rod: 14, big: 32, glider: 45 }
export const CARE = 6 // coins for a full recovery at a clinic
export const PLACES = { shop: 'Shop', cafe: 'Café', clinic: 'Clinic', wear: 'Clothes', home: 'Home' }
export const COSTS = { tree: {}, flower: {}, fire: { wood: 3 }, cairn: { stone: 3 }, tent: { wood: 6, hide: 2 } }
export const TASKS = [
  ['chop', 'Fell 5 trees', 5, 5], ['mine', 'Break 5 rocks or iron seams', 5, 6], ['cook', 'Cook 3 meals over a fire', 3, 8], ['hunt', 'Bring down 3 animals', 3, 8], ['fish', 'Catch 3 fish', 3, 8],
  ['help', 'Do 3 favours for bots', 3, 12], ['visit', 'Visit 5 towns', 5, 10], ['drive', 'Drive 5 km', 5000, 10], ['fix', 'Repair a vehicle', 1, 6], ['enter', 'Go inside 5 buildings', 5, 5], ['roof', 'Climb onto a roof', 1, 5], ['kick', 'Kick a football 10 times', 10, 5], ['camp', 'Pitch a tent', 1, 8], ['throw', 'Hit an animal with a thrown stone', 1, 6], ['glide', 'Glide 500 m', 500, 12], ['dive', 'Dive 3 m deep', 1, 5], ['dress', 'Buy something new to wear', 1, 5], ['skip', 'Skip a stone 3 times on water', 1, 8], ['work', 'Finish 5 jobs', 5, 15], ['photo', 'Photograph 8 kinds of animals', 8, 20], ['grab', 'Catch 5 fish with your hands', 5, 10], ['stairs', 'Take the stairs to a rooftop', 1, 6],
]
