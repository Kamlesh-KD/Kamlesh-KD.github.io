// Animals, where they really live, and what vehicles can do.
import { ICE, TUNDRA, TAIGA, FOREST, GRASS, DESERT, JUNGLE, SAVANNA, toLatLon } from './earth.js'

const inside = (a, b, c, d) => (lat, lon) => lat >= a && lat <= b && lon >= c && lon <= d
const australia = inside(-45, -10, 110, 156), africa = inside(-36, 18, -20, 52), asia = inside(-10, 55, 60, 145)
export const ANIMALS = {
  cow: { hp: 60, walk: 1.1, run: 6, size: 1.25, meat: 4, voice: 'moo', color: '#7a4b32', patch: '#efe6da', in: [GRASS, FOREST], where: () => true },
  sheep: { hp: 35, walk: 1, run: 5.5, size: 0.8, meat: 2, voice: 'baa', color: '#ece6da', patch: '#3a332f', in: [GRASS, TUNDRA], where: () => true },
  horse: { hp: 70, walk: 1.6, run: 11, size: 1.35, meat: 3, voice: 'neigh', color: '#6a4028', in: [GRASS], where: () => true },
  deer: { hp: 45, walk: 1.4, run: 10, size: 1, meat: 3, voice: 'bark', color: '#a5713f', horns: 1, in: [FOREST, TAIGA], where: (a, o) => !australia(a, o) },
  camel: { hp: 80, walk: 1.2, run: 8, size: 1.55, meat: 4, voice: 'groan', color: '#c99a5e', hump: 1, in: [DESERT], where: (a, o) => a > 0 },
  elephant: { hp: 160, walk: 1.3, run: 7, size: 2.3, meat: 8, voice: 'trumpet', color: '#86858a', trunk: 1, in: [SAVANNA, JUNGLE], where: (a, o) => africa(a, o) || asia(a, o) },
  zebra: { hp: 55, walk: 1.5, run: 11, size: 1.15, meat: 3, voice: 'neigh', color: '#f1eee8', patch: '#26222a', in: [SAVANNA, GRASS], where: africa },
  kangaroo: { hp: 45, walk: 1.6, run: 10, size: 1, meat: 3, voice: 'bark', color: '#b07a4e', upright: 1, in: [DESERT, GRASS, SAVANNA, FOREST], where: australia },
  penguin: { hp: 25, walk: 0.7, run: 2, size: 0.6, meat: 1, voice: 'honk', color: '#23232c', patch: '#f4f4f4', upright: 1, in: [ICE, TUNDRA], where: (a) => a < -50 },
  capybara: { hp: 35, walk: 0.9, run: 7, size: 0.7, meat: 2, voice: 'bark', color: '#8d6440', in: [JUNGLE], where: (a, o) => o < -34 },
  monkey: { hp: 25, walk: 1.4, run: 8, size: 0.6, meat: 1, voice: 'bark', color: '#6d4e38', upright: 1, in: [JUNGLE], where: (a, o) => !australia(a, o) },
  yak: { hp: 75, walk: 1, run: 6, size: 1.35, meat: 4, voice: 'moo', color: '#3b2c28', horns: 1, in: [GRASS, FOREST, TAIGA, DESERT], where: inside(26, 40, 74, 104) },
  lion: { hp: 80, walk: 1.3, run: 9.5, size: 1.1, meat: 2, voice: 'roar', color: '#d1a05a', bite: 16, in: [SAVANNA], where: africa },
  tiger: { hp: 85, walk: 1.3, run: 9.5, size: 1.15, meat: 2, voice: 'roar', color: '#dd8134', patch: '#2b1f1c', bite: 18, in: [JUNGLE], where: asia },
  jaguar: { hp: 65, walk: 1.3, run: 9, size: 0.95, meat: 2, voice: 'roar', color: '#cf9a4d', bite: 14, in: [JUNGLE], where: (a, o) => o < -34 },
  wolf: { hp: 50, walk: 1.6, run: 9, size: 0.85, meat: 1, voice: 'howl', color: '#7d7f86', bite: 10, in: [TAIGA, TUNDRA], where: (a) => a > 30 },
  bear: { hp: 110, walk: 1.1, run: 8, size: 1.45, meat: 5, voice: 'roar', color: '#5d4030', bite: 20, in: [TAIGA, FOREST], where: (a, o) => a > 35 },
  polarbear: { hp: 120, walk: 1.1, run: 8, size: 1.55, meat: 5, voice: 'roar', color: '#f2efe6', bite: 22, in: [ICE], where: (a) => a > 60 },
}
export const nameOf = (k) => (k === 'polarbear' ? 'polar bear' : k)
export function nativeTo(d, biome) {
  const [lat, lon] = toLatLon(d)
  return Object.keys(ANIMALS).filter((k) => ANIMALS[k].in.includes(biome) && ANIMALS[k].where(lat, lon))
}
export const VEHICLES = {
  car: { mass: 1200, name: 'car', hp: 100, top: 36, push: 7.5, turn: 0.62, base: 2.6, long: 4.2, wide: 1.8, seats: 4 },
  pickup: { mass: 1900, name: 'pickup', hp: 150, top: 29, push: 6.5, turn: 0.55, base: 3, long: 5, wide: 2, seats: 4 },
  horse: { mass: 500, name: 'horse', hp: 80, top: 13.5, push: 5, turn: 0.75, base: 1.5, long: 2.2, wide: 0.7, seats: 1, alive: true },
  bike: { mass: 230, name: 'motorbike', hp: 60, top: 40, push: 10, turn: 0.7, base: 1.4, long: 2.1, wide: 0.7, seats: 2 },
}
// Falls are judged by the speed you land at, so weak gravity really does make high jumps safe.
export const fallHurt = (v, water) => Math.max(0, Math.round(((v * v) / 19.62 - 3.4) * 8.5 * (water ? 0.25 : 1)))
export const crashHurt = (v) => Math.max(0, Math.round((v - 6) * 3.1))
