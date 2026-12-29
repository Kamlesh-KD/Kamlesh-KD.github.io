// Animals, where they really live, and what vehicles can do.
import { ICE, TUNDRA, TAIGA, FOREST, GRASS, DESERT, JUNGLE, SAVANNA, toLatLon } from './earth.js'

const inside = (a, b, c, d) => (lat, lon) => lat >= a && lat <= b && lon >= c && lon <= d
const australia = inside(-45, -10, 110, 156), africa = inside(-36, 18, -20, 52), asia = inside(-10, 55, 60, 145)
export const ANIMALS = {
  cow: { hp: 60, walk: 1.1, run: 6, size: 1.25, meat: 4, voice: 'cow', color: '#7a4b32', patch: '#efe6da', in: [GRASS, FOREST], where: () => true },
  sheep: { hp: 35, walk: 1, run: 5.5, size: 0.8, meat: 2, voice: 'sheep', color: '#ece6da', patch: '#3a332f', in: [GRASS, TUNDRA], where: () => true },
  horse: { hp: 70, walk: 1.6, run: 11, size: 1.35, meat: 3, voice: 'horse', color: '#6a4028', in: [GRASS], where: () => true },
  deer: { hp: 45, walk: 1.4, run: 10, size: 1, meat: 3, voice: 'deer', color: '#a5713f', horns: 1, in: [FOREST, TAIGA], where: (a, o) => !australia(a, o) },
  camel: { hp: 80, walk: 1.2, run: 8, size: 1.55, meat: 4, voice: 'camel', color: '#c99a5e', hump: 1, in: [DESERT], where: (a, o) => a > 0 },
  elephant: { hp: 160, walk: 1.3, run: 7, size: 2.3, meat: 8, voice: 'elephant', color: '#86858a', trunk: 1, in: [SAVANNA, JUNGLE], where: (a, o) => africa(a, o) || asia(a, o) },
  zebra: { hp: 55, walk: 1.5, run: 11, size: 1.15, meat: 3, voice: 'zebra', color: '#f1eee8', patch: '#26222a', in: [SAVANNA, GRASS], where: africa },
  kangaroo: { hp: 45, walk: 1.6, run: 10, size: 1, meat: 3, voice: 'kangaroo', color: '#b07a4e', upright: 1, in: [DESERT, GRASS, SAVANNA, FOREST], where: australia },
  penguin: { hp: 25, walk: 0.7, run: 2, size: 0.6, meat: 1, voice: 'penguin', color: '#23232c', patch: '#f4f4f4', upright: 1, in: [ICE, TUNDRA], where: (a) => a < -50 },
  capybara: { hp: 35, walk: 0.9, run: 7, size: 0.7, meat: 2, voice: 'capybara', color: '#8d6440', in: [JUNGLE], where: (a, o) => o < -34 },
  monkey: { hp: 25, walk: 1.4, run: 8, size: 0.6, meat: 1, voice: 'monkey', color: '#6d4e38', upright: 1, in: [JUNGLE], where: (a, o) => !australia(a, o) },
  yak: { hp: 75, walk: 1, run: 6, size: 1.35, meat: 4, voice: 'yak', color: '#3b2c28', horns: 1, in: [GRASS, FOREST, TAIGA, DESERT], where: inside(26, 40, 74, 104) },
  lion: { hp: 80, walk: 1.3, run: 9.5, size: 1.1, meat: 2, voice: 'lion', color: '#d1a05a', bite: 16, in: [SAVANNA], where: africa },
  tiger: { hp: 85, walk: 1.3, run: 9.5, size: 1.15, meat: 2, voice: 'tiger', color: '#dd8134', patch: '#2b1f1c', bite: 18, in: [JUNGLE], where: asia },
  jaguar: { hp: 65, walk: 1.3, run: 9, size: 0.95, meat: 2, voice: 'jaguar', color: '#cf9a4d', bite: 14, in: [JUNGLE], where: (a, o) => o < -34 },
  wolf: { hp: 50, walk: 1.6, run: 9, size: 0.85, meat: 1, voice: 'wolf', color: '#7d7f86', bite: 10, in: [TAIGA, TUNDRA], where: (a) => a > 30 },
  bear: { hp: 110, walk: 1.1, run: 8, size: 1.45, meat: 5, voice: 'bear', color: '#5d4030', bite: 20, in: [TAIGA, FOREST], where: (a, o) => a > 35 },
  polarbear: { hp: 120, walk: 1.1, run: 8, size: 1.55, meat: 5, voice: 'polarbear', color: '#f2efe6', bite: 22, in: [ICE], where: (a) => a > 60 },
  dolphin: { hp: 60, walk: 2.6, run: 8, size: 1.25, meat: 3, voice: 'dolphin', color: '#6f7f8c', patch: '#c9d2d6', sea: true, in: [], where: (a) => Math.abs(a) < 62 },
  turtle: { hp: 50, walk: 0.7, run: 2, size: 0.9, meat: 2, voice: 'turtle', color: '#5f6b3c', patch: '#d9cf9f', sea: true, in: [], where: (a) => Math.abs(a) < 38 },
  shark: { hp: 90, walk: 1.8, run: 5.2, size: 1.8, meat: 4, voice: 'shark', color: '#66727a', patch: '#dfe3e3', bite: 17, sea: true, in: [], where: (a) => Math.abs(a) < 50 },
  whale: { hp: 400, walk: 1.5, run: 4, size: 6.5, meat: 12, voice: 'whale', color: '#3d4a56', patch: '#a9b4b9', sea: true, in: [], where: () => true },
}
export const seaKinds = (d) => { const [lat] = toLatLon(d); return Object.keys(ANIMALS).filter((k) => ANIMALS[k].sea && ANIMALS[k].where(lat)) }
export const nameOf = (k) => (k === 'polarbear' ? 'polar bear' : k)
export function nativeTo(d, biome) {
  const [lat, lon] = toLatLon(d)
  return Object.keys(ANIMALS).filter((k) => ANIMALS[k].in.includes(biome) && ANIMALS[k].where(lat, lon))
}
// Speeds in m/s. `use` is how many litres 1 km takes at an easy pace (everything here is 1:100, so tanks are too);
// going fast burns more. `sound`: cylinders, idle and top revs, and how deep it growls.
export const VEHICLES = {
  hatch: { mass: 1050, name: 'hatchback', hp: 90, top: 33, push: 6.2, turn: 0.66, base: 2.45, long: 3.8, wide: 1.72, seats: 4, tank: 40, use: 1.8, sound: { cyl: 3, idle: 950, max: 6200, deep: 0.9 } },
  car: { mass: 1450, name: 'saloon', hp: 100, top: 39, push: 7.2, turn: 0.6, base: 2.8, long: 4.7, wide: 1.84, seats: 4, tank: 55, use: 2.4, sound: { cyl: 4, idle: 820, max: 6300, deep: 1 } },
  taxi: { mass: 1500, name: 'taxi', hp: 100, top: 36, push: 6.6, turn: 0.62, base: 2.8, long: 4.7, wide: 1.84, seats: 4, tank: 55, use: 2.2, sound: { cyl: 4, idle: 780, max: 4800, deep: 1.1 } },
  suv: { mass: 2050, name: 'SUV', hp: 130, top: 37, push: 6.8, turn: 0.56, base: 2.85, long: 4.75, wide: 1.95, seats: 4, tank: 72, use: 3.8, rough: 0.72, tippy: 9.1, sound: { cyl: 6, idle: 700, max: 5600, deep: 1.25 } },
  sports: { mass: 1380, name: 'sports car', hp: 85, top: 58, push: 11.5, turn: 0.6, base: 2.5, long: 4.4, wide: 1.92, seats: 2, tank: 60, use: 5.2, rough: 0.35, sound: { cyl: 8, idle: 900, max: 8400, deep: 1.15 } },
  pickup: { mass: 2150, name: 'pickup', hp: 150, top: 32, push: 6.4, turn: 0.52, base: 3.2, long: 5.3, wide: 1.98, seats: 4, tank: 80, use: 4.1, rough: 0.75, tippy: 8.6, sound: { cyl: 6, idle: 650, max: 4400, deep: 1.4 } },
  van: { mass: 2400, name: 'delivery van', hp: 140, top: 30, push: 5, turn: 0.52, base: 3.3, long: 5.4, wide: 2.02, seats: 2, tank: 75, use: 3.6, tippy: 8.2, sound: { cyl: 4, idle: 720, max: 4000, deep: 1.35 } },
  bus: { mass: 11000, name: 'bus', hp: 320, top: 24, push: 2.7, turn: 0.55, base: 5.6, long: 10.6, wide: 2.5, seats: 12, tank: 240, use: 11, tippy: 7.6, sound: { cyl: 6, idle: 520, max: 2300, deep: 2 } },
  bike: { mass: 260, name: 'motorbike', hp: 60, top: 52, push: 12.5, turn: 0.7, base: 1.42, long: 2.1, wide: 0.7, seats: 2, two: true, rough: 0.7, tank: 17, use: 1.5, sound: { cyl: 2, idle: 1250, max: 9800, deep: 0.8 } },
  scooter: { mass: 160, name: 'scooter', hp: 45, top: 22, push: 5.2, turn: 0.75, base: 1.3, long: 1.8, wide: 0.65, seats: 2, two: true, rough: 0.6, tank: 7, use: 0.6, sound: { cyl: 1, idle: 1700, max: 7600, deep: 0.6 } },
  bicycle: { mass: 95, name: 'bicycle', hp: 30, top: 9.5, push: 2.6, turn: 0.8, base: 1.08, long: 1.7, wide: 0.5, seats: 1, two: true, rough: 0.75 },
  horse: { mass: 500, name: 'horse', hp: 80, top: 13.5, push: 5, turn: 0.75, base: 1.5, long: 2.2, wide: 0.7, seats: 1, alive: true },
}
export const ENGINE = (k) => !!VEHICLES[k]?.use
// How much of a full tank, in percent, `m` metres at `v` m/s take.
export const burns = (k, m, v) => { const c = VEHICLES[k]; return c.use ? ((m / 1000) * c.use * (0.75 + 0.9 * (v / c.top) ** 2) * 100) / c.tank : 0 }
export const PUMP = 0.28 // coins for a litre
export const fillCost = (k, fuel) => Math.max(1, Math.ceil(((100 - fuel) / 100) * VEHICLES[k].tank * PUMP))
export const PARKED = { city: ['car', 'car', 'hatch', 'hatch', 'suv', 'taxi', 'sports', 'pickup', 'van', 'bike', 'scooter', 'bicycle', 'bus'], village: ['pickup', 'bicycle', 'scooter', 'bike'] }
// Falls are judged by the speed you land at, so weak gravity really does make high jumps safe.
export const fallHurt = (v, water) => Math.max(0, Math.round(((v * v) / 19.62 - 3.4) * 8.5 * (water ? 0.25 : 1)))
export const crashHurt = (v) => Math.max(0, Math.round((v - 6) * 3.1))
