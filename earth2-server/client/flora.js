// Plants: real kinds of trees, each growing where it grows on Earth, and the grass between them.
import * as THREE from 'three'
import * as E from '../shared/earth.js'
import { Geo, T, clad, atlas, air, shadeOf } from './gfx.js'

const rand = (seed) => { let i = 0; return () => E.hash(i++, seed, 5, 4242) }
const ball = new THREE.IcosahedronGeometry(1, 2)
// A flat piece of foliage. Its light comes from the shape of the whole crown, so that many flat pieces look round.
function tuft(g, at, size, way, col, layer, from, r) {
  const up = Math.abs(way[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], x = E.unit(E.cross(up, way)), y = E.cross(way, x), a = r() * 6.283, c = Math.cos(a) * size, s = Math.sin(a) * size
  const X = [0, 1, 2].map((i) => x[i] * c + y[i] * s), Y = [0, 1, 2].map((i) => y[i] * c - x[i] * s), p = (u, v) => [0, 1, 2].map((i) => at[i] + X[i] * u + Y[i] * v)
  g.quad(p(-0.5, -0.5), p(0.5, -0.5), p(0.5, 0.5), p(-0.5, 0.5), col, { layer, mode: 2, uv: [0, 0, 1, 1], normal: E.unit([0, 1, 2].map((i) => at[i] - from[i] + (i === 1 ? size * 0.35 : 0))) })
}
function crown(g, r, { at, wide, tall, n, size, col, layer = T.leaves, hollow = 0.55 }) {
  const from = [at[0], at[1] - tall * 0.35, at[2]]
  for (let i = 0; i < n; i++) {
    const y = r() * 2 - 1, a = r() * 6.283, k = Math.sqrt(1 - y * y), m = hollow + (1 - hollow) * r(), p = [at[0] + Math.cos(a) * k * wide * m, at[1] + y * tall * m, at[2] + Math.sin(a) * k * wide * m]
    tuft(g, p, size * (0.75 + r() * 0.5), E.unit([Math.cos(a) * k + r() - 0.5, y * 0.8 + r() - 0.3, Math.sin(a) * k + r() - 0.5]), shadeOf(col, (0.62 + 0.38 * (0.5 + y / 2)) * (0.85 + r() * 0.3) * (0.75 + 0.25 * m)), layer, from, r)
  }
}
const trunk = (g, h, r0, r1, col = '#8a7460', layer = T.bark, bend = 0) => { let a = [0, -0.4, 0]; for (let i = 1; i <= 3; i++) { const b = [bend * (i / 3) ** 2, (h * i) / 3, 0]; g.limb(a, b, r0 + ((r1 - r0) * (i - 1)) / 3, r0 + ((r1 - r0) * i) / 3, col, { layer, round: 2, scale: 1.4 }, 8); a = b } return a }
const boughs = (g, r, from, to, n, reach, thick, col, layer) => { for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + r(), y = from + (to - from) * r() * 0.5; g.limb([0, y, 0], [Math.cos(a) * reach, y + (to - y) * (0.6 + r() * 0.4), Math.sin(a) * reach], thick, thick * 0.35, col, { layer, scale: 1.4 }, 5) } }

export const TREES = {
  oak: [9, 9, (g, r) => { trunk(g, 4.4, 0.36, 0.22); boughs(g, r, 2.6, 6.4, 6, 2.5, 0.14, '#8a7460', T.bark); crown(g, r, { at: [0, 6, 0], wide: 3.7, tall: 2.7, n: 62, size: 2.5, col: '#7d9c4a' }); crown(g, r, { at: [1.3, 7.4, 0.5], wide: 1.9, tall: 1.4, n: 16, size: 2, col: '#8bab55' }) }],
  maple: [8.6, 9, (g, r) => { trunk(g, 4.2, 0.3, 0.17, '#85776a'); boughs(g, r, 2.2, 6, 5, 2, 0.11, '#85776a', T.bark); crown(g, r, { at: [0, 5.7, 0], wide: 3, tall: 2.9, n: 58, size: 2.2, col: '#94a848', layer: T.maple }) }],
  redmaple: [8.2, 8, (g, r) => { trunk(g, 4, 0.28, 0.16, '#7c6c60'); boughs(g, r, 2.2, 5.6, 5, 1.9, 0.11, '#7c6c60', T.bark); crown(g, r, { at: [0, 5.4, 0], wide: 2.9, tall: 2.6, n: 56, size: 2.1, col: '#c9602f', layer: T.maple }) }],
  birch: [10, 6, (g, r) => { trunk(g, 8.6, 0.17, 0.05, '#e9e6dc', T.birch); boughs(g, r, 3.4, 8, 6, 1.2, 0.045, '#cfcabd', T.birch); crown(g, r, { at: [0, 6.7, 0], wide: 1.75, tall: 3.2, n: 48, size: 1.65, col: '#a3bb5c' }) }],
  spruce: [13, 7, (g, r) => {
    trunk(g, 11.5, 0.27, 0.05, '#6f5a4a')
    for (let y = 1.3, k = 0; y < 12.4; y += 0.62, k++) { const w = 3 * (1 - y / 13.2) + 0.25, n = y > 9 ? 4 : 6; for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + k * 0.9, c = Math.cos(a), s = Math.sin(a), h = w * 0.52, q = [-s * h, 0, c * h], d = w * 0.42, tint = shadeOf('#4c7a58', 0.7 + (y / 13) * 0.4 + r() * 0.15)
      g.quad([q[0] * 0.35, y + 0.35, q[2] * 0.35], [-q[0] * 0.35, y + 0.35, -q[2] * 0.35], [c * w - q[0], y - d, s * w - q[2]], [c * w + q[0], y - d, s * w + q[2]], tint, { layer: T.needles, mode: 2, uv: [0, 1, 1, 0], normal: E.unit([c, 0.75, s]) }) } }
  }],
  pine: [12.5, 8, (g, r) => { trunk(g, 10.6, 0.27, 0.1, '#a87452', T.bark, 0.5); for (let i = 0; i < 7; i++) { const a = i * 2.4, y = 7.2 + i * 0.66, w = 2.1 * (1 - (y - 7) / 7), at = [Math.cos(a) * w + 0.3, y, Math.sin(a) * w]; g.limb([0.25, y - 0.7, 0], at, 0.07, 0.03, '#a87452', { layer: T.bark }, 4); crown(g, r, { at, wide: 1.35, tall: 0.75, n: 9, size: 1.8, col: '#5e8a56', layer: T.needles, hollow: 0.2 }) } }],
  cypress: [10, 3.6, (g, r) => { trunk(g, 2, 0.2, 0.16); for (let y = 1; y < 9.6; y += 0.62) crown(g, r, { at: [0, y, 0], wide: 0.95 * Math.sin(Math.min(1, (10 - y) / 5) * 1.57) * Math.min(1, 0.5 + y / 3), tall: 0.7, n: 6, size: 1.35, col: '#466b48', layer: T.needles, hollow: 0.5 }) }],
  palm: [9, 8, (g, r) => {
    const top = trunk(g, 7.6, 0.23, 0.14, '#a08a6c', T.palmbark, 1.1)
    for (let i = 0; i < 15; i++) { const a = (i / 15) * 6.283 + r() * 0.3, c = Math.cos(a), s = Math.sin(a), l = 3.3, up = 0.9 - (i % 3) * 0.75; let p = top.slice(); for (let k = 0; k < 3; k++) { const t = (k + 1) / 3, q = [top[0] + c * l * t, top[1] + up * t * 1.6 - t * t * 2, top[2] + s * l * t], w = 0.62; g.quad([p[0] + s * w, p[1] - 0.1, p[2] - c * w], [q[0] + s * w, q[1] - 0.1, q[2] - c * w], [q[0] - s * w, q[1] - 0.1, q[2] + c * w], [p[0] - s * w, p[1] - 0.1, p[2] + c * w], shadeOf('#7fa04c', 0.8 + r() * 0.35), { layer: T.frond, mode: 2, uv: [k / 3, 0, (k + 1) / 3, 1], turned: true, normal: [c * 0.3, 0.95, s * 0.3] }); p = q } }
    for (let i = 0; i < 5; i++) g.add(ball, '#7a5a34', [top[0] + Math.cos(i * 1.26) * 0.24, top[1] - 0.22, Math.sin(i * 1.26) * 0.24], [0.13])
  }],
  kapok: [17, 13, (g, r) => { trunk(g, 12, 0.5, 0.3, '#a89c88'); for (let i = 0; i < 6; i++) { const a = i * 1.047; g.limb([Math.cos(a) * 1.25, -0.3, Math.sin(a) * 1.25], [Math.cos(a) * 0.3, 3, Math.sin(a) * 0.3], 0.16, 0.12, '#a89c88', { layer: T.bark }, 5) } boughs(g, r, 9.5, 14, 8, 4.6, 0.17, '#a89c88', T.bark); crown(g, r, { at: [0, 13.6, 0], wide: 6, tall: 2, n: 74, size: 3.1, col: '#5d8a3e', hollow: 0.35 }); for (let i = 0; i < 5; i++) g.limb([Math.cos(i * 1.3) * 3, 12.4, Math.sin(i * 1.3) * 3], [Math.cos(i * 1.3) * 3.2, 5 + r() * 3, Math.sin(i * 1.3) * 3.1], 0.035, 0.03, '#5d6b3a', {}, 3) }],
  banana: [4.6, 5, (g, r) => { trunk(g, 2.4, 0.17, 0.12, '#9aa45e', T.palmbark); for (let i = 0; i < 9; i++) { const a = i * 0.7 + r() * 0.3, c = Math.cos(a), s = Math.sin(a), l = 2.1; let p = [0, 2.2, 0]; for (let k = 0; k < 2; k++) { const t = (k + 1) / 2, q = [c * l * t, 2.2 + t * 2.3 - t * t * (1.4 + (i % 3) * 0.7), s * l * t], w = k ? 0.32 : 0.45; g.quad([p[0] + s * w, p[1], p[2] - c * w], [p[0] - s * w, p[1], p[2] + c * w], [q[0] - s * w, q[1], q[2] + c * w], [q[0] + s * w, q[1], q[2] - c * w], shadeOf('#83b04a', 0.8 + r() * 0.35), { layer: T.fabric, uv: [0, k, 1, k + 1], both: true }); p = q } } }],
  acacia: [6.6, 9, (g, r) => { trunk(g, 3, 0.22, 0.14, '#7e6a52', T.bark, 0.3); boughs(g, r, 1.6, 5.2, 7, 2.7, 0.09, '#7e6a52', T.bark); crown(g, r, { at: [0.2, 5.5, 0], wide: 4, tall: 0.62, n: 52, size: 1.9, col: '#8f9a4c', hollow: 0.15 }) }],
  baobab: [10, 9, (g, r) => { trunk(g, 6.4, 1.25, 0.75, '#a3907c'); boughs(g, r, 5.8, 9, 9, 2.6, 0.26, '#a3907c', T.bark); for (let i = 0; i < 9; i++) { const a = i * 0.7; crown(g, r, { at: [Math.cos(a) * 2.7, 8.6 + r(), Math.sin(a) * 2.7], wide: 0.9, tall: 0.5, n: 5, size: 1.4, col: '#7e9a48', hollow: 0.3 }) } }],
  eucalyptus: [13, 8, (g, r) => { trunk(g, 9.6, 0.3, 0.12, '#d6cbb8', T.birch, 0.7); boughs(g, r, 5, 10.5, 7, 2.3, 0.1, '#d6cbb8', T.render); for (let i = 0; i < 8; i++) { const a = i * 2.4, y = 7.6 + i * 0.55; crown(g, r, { at: [Math.cos(a) * 1.9 + 0.4, y, Math.sin(a) * 1.9], wide: 1.25, tall: 0.85, n: 8, size: 1.7, col: '#86a07a', hollow: 0.25 }) } }],
  bamboo: [9, 4, (g, r) => { for (let i = 0; i < 11; i++) { const a = r() * 6.283, m = r() * 1.05, x = Math.cos(a) * m, z = Math.sin(a) * m, h = 6.4 + r() * 2.4, lx = x + Math.cos(a) * 0.9, lz = z + Math.sin(a) * 0.9; g.limb([x, -0.3, z], [(x + lx) / 2, h * 0.6, (z + lz) / 2], 0.055, 0.05, '#a9b85a', { layer: T.palmbark, scale: 2.4 }, 5); g.limb([(x + lx) / 2, h * 0.6, (z + lz) / 2], [lx, h, lz], 0.05, 0.02, '#b4c062', { layer: T.palmbark, scale: 2.4 }, 5); crown(g, r, { at: [lx * 0.9, h * 0.82, lz * 0.9], wide: 0.65, tall: 1.4, n: 6, size: 1.25, col: '#9ab852', hollow: 0.1 }) } }],
  cactus: [4.4, 3, (g) => { const c = (a, b, w) => g.limb(a, b, w, w * 0.94, '#6f9a5e', { layer: T.metal, round: 1, scale: 60 }, 12); c([0, -0.2, 0], [0, 4, 0], 0.27); g.add(ball, '#6f9a5e', [0, 4, 0], [0.255]); for (const [s, y, h] of [[1, 1.7, 1.5], [-1, 2.2, 1.1]]) { c([0, y, 0], [s * 0.72, y + 0.05, 0], 0.15); g.add(ball, '#6f9a5e', [s * 0.72, y + 0.05, 0], [0.155]); c([s * 0.72, y, 0], [s * 0.72, y + h, 0], 0.155); g.add(ball, '#6f9a5e', [s * 0.72, y + h, 0], [0.148]) } }],
  cherry: [5.4, 6, (g, r) => { trunk(g, 2.4, 0.2, 0.12, '#5e4840', T.bark, 0.2); boughs(g, r, 1.3, 4, 6, 1.6, 0.08, '#5e4840', T.bark); crown(g, r, { at: [0, 3.8, 0], wide: 2.5, tall: 1.4, n: 52, size: 1.5, col: '#f0b8cc', hollow: 0.35 }) }],
}
const lump = (g, r, col, at, size, layer = T.rock) => { const s = new THREE.IcosahedronGeometry(1, 3), p = s.attributes.position, seed = r() * 90; for (let i = 0; i < p.count; i++) { const v = [p.getX(i), p.getY(i), p.getZ(i)], k = 0.7 + 0.42 * E.noise(v[0] * 1.6 + seed, v[1] * 1.6, v[2] * 1.6, 3) + 0.2 * E.noise(v[0] * 4 + seed, v[1] * 4, v[2] * 4, 4); p.setXYZ(i, v[0] * k, v[1] * k, v[2] * k) } s.computeVertexNormals(); g.add(s, col, at, size, [r() * 3, r() * 3, r() * 3], { layer, cast: 0.5 }) }
export const WILD = {
  rock: (g, r) => { lump(g, r, '#a39c92', [0, 0.3, 0], [1.15, 0.85, 1]); lump(g, r, '#948d84', [0.95, 0.12, 0.4], [0.6, 0.45, 0.55]) },
  iron: (g, r) => { lump(g, r, '#7d736c', [0, 0.32, 0], [1.1, 0.95, 1]); for (const [x, y, z] of [[0.6, 0.75, 0.35], [-0.5, 0.85, 0.25], [0.1, 1.08, -0.3], [-0.2, 0.5, 0.8]]) lump(g, r, '#c8693a', [x, y, z], [0.26, 0.24, 0.26]) },
  gold: (g, r) => { lump(g, r, '#c9c2b4', [0, 0.25, 0], [1, 0.75, 0.9]); for (const [x, y, z] of [[0.55, 0.62, 0.3], [-0.45, 0.66, 0.25], [0.1, 0.85, -0.2], [-0.15, 0.4, 0.7]]) g.add(ball, '#f2c544', [x, y, z], [0.13, 0.1, 0.12], [x, y, z], { gloss: 170 }) },
  bush: (g, r) => { crown(g, r, { at: [0, 0.62, 0], wide: 0.95, tall: 0.62, n: 24, size: 0.95, col: '#6f9347', hollow: 0.35 }); for (let i = 0; i < 20; i++) { const a = r() * 6.28, y = r(); g.add(BERRY, '#c62f55', [Math.cos(a) * 0.86 * Math.sqrt(1 - y * y * 0.7), 0.55 + y * 0.55, Math.sin(a) * 0.86 * Math.sqrt(1 - y * y * 0.7)], [0.055], [0, 0, 0], { gloss: 90 }) } },
}
const BERRY = new THREE.IcosahedronGeometry(1, 0)
const cluster = (layer, col, high, wide, both) => (g, r) => { for (let i = 0; i < 3; i++) { const a = i * 1.047 + 0.3, x = Math.cos(a) * wide, z = Math.sin(a) * wide; g.quad([-x, -0.09, -z], [x, -0.09, z], [x, high, z], [-x, high, -z], shadeOf(col, 0.55), { top: shadeOf(col, 1.12), layer, mode: 2, uv: [0, 0, 1, 1], normal: [0, 1, 0] }) } void r; void both }
export const TURF = { green: cluster(T.blades, '#7f9a4a', 0.42, 0.6), dry: cluster(T.blades, '#b8a263', 0.6, 0.6), fern: cluster(T.fern, '#5f8440', 0.62, 0.7), reed: cluster(T.blades, '#a3ad5c', 1.5, 0.5), heath: cluster(T.blades, '#9d9a78', 0.3, 0.6) }
export const shapeOf = (make, seed = 1) => { const g = new Geo(); make(g, rand(seed)); return g.build() }

// Which tree stands here: by climate, continent and height.
export function species(x) {
  if (x.kin) return x.kin
  const [lat, lon] = E.toLatLon(x.d), a = (x.turn * 1000) % 1, any = (...l) => l[Math.floor(a * l.length)]
  const america = lon < -30, australia = lat < -10 && lon > 110, africa = lon > -20 && lon < 52 && lat < 36, east = lon > 95 && lat > 18, med = lat > 30 && lat < 45.5 && lon > -10 && lon < 42
  return (x.kin = x.bio === E.JUNGLE ? (australia ? any('eucalyptus', 'palm', 'kapok') : any('kapok', 'kapok', 'palm', 'banana', 'kapok', lon > 60 ? 'bamboo' : 'palm'))
    : x.bio === E.DESERT ? (america ? 'cactus' : australia ? 'eucalyptus' : any('palm', 'acacia'))
    : x.bio === E.SAVANNA ? (australia ? any('eucalyptus', 'acacia', 'baobab') : africa ? any('acacia', 'acacia', 'acacia', 'baobab') : any('acacia', 'palm', 'oak'))
    : x.bio === E.TAIGA || x.bio === E.TUNDRA || x.h > 24 ? any('spruce', 'spruce', 'pine', 'spruce', 'birch') : australia ? any('eucalyptus', 'eucalyptus', 'acacia')
    : med ? any('pine', 'cypress', 'oak', 'oak') : east ? any('redmaple', 'pine', 'bamboo', 'maple', 'oak') : Math.abs(lat) > 50 ? any('birch', 'spruce', 'oak', 'pine', 'birch') : america && lat > 38 ? any('maple', 'redmaple', 'oak', 'pine', 'birch') : any('oak', 'maple', 'birch', 'oak', 'pine'))
}

// ---------- stand-ins for far trees: a photograph of the real one on two crossed cards ----------
const KINDS = Object.keys(TREES), CW = 128, CH = 192
export function photograph(renderer, shapes) {
  const cols = 8, rows = Math.ceil(KINDS.length / cols), target = new THREE.WebGLRenderTarget(CW * cols, CH * rows, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, depthBuffer: true }), scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100)
  const film = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { atlas }, vertexShader: 'attribute vec4 tint; attribute vec4 look; varying vec3 c; varying vec2 t; varying float l; flat varying vec2 k; void main(){ c = tint.rgb * tint.rgb; t = uv * 63.9990234; k = look.xy; l = .5 + .5 * normalize(normal).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'precision highp sampler2DArray; uniform sampler2DArray atlas; varying vec3 c; varying vec2 t; varying float l; flat varying vec2 k; void main(){ vec4 p = texture(atlas, vec3(t, k.x)); if (k.y > 1.5 && p.a < .35) discard; gl_FragColor = vec4(sqrt(c * p.rgb * 2. * (.55 + .5 * l)), 1.); }' })
  const back = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), new THREE.ShaderMaterial({ uniforms: { c: { value: new THREE.Color() } }, depthWrite: false, vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'uniform vec3 c; void main(){ gl_FragColor = vec4(c, 0.); }' })); back.position.z = -30; back.renderOrder = -1; scene.add(back)
  const cards = {}, was = renderer.getClearColor(new THREE.Color()), wasA = renderer.getClearAlpha(), auto = renderer.autoClear, tone = renderer.toneMapping
  renderer.toneMapping = THREE.NoToneMapping; renderer.autoClear = false; renderer.setRenderTarget(target)
  KINDS.forEach((k, i) => {
    const [h, w] = TREES[k], x = i % cols, y = Math.floor(i / cols), half = Math.max(w / 2, ((h + 0.6) * CW) / CH / 2) * 1.04, tall = (half * 2 * CH) / CW, m = new THREE.Mesh(shapes[k], film)
    cam.left = -half; cam.right = half; cam.bottom = -0.3; cam.top = tall - 0.3; cam.position.set(0, 0, 40); cam.updateProjectionMatrix(); scene.add(m)
    target.viewport.set(x * CW, y * CH, CW, CH); target.scissor.set(x * CW, y * CH, CW, CH); target.scissorTest = true; renderer.setRenderTarget(target)
    back.material.uniforms.c.value.set(...{ cherry: [0.8, 0.6, 0.68], redmaple: [0.62, 0.34, 0.2], palm: [0.42, 0.5, 0.26], birch: [0.5, 0.56, 0.32] }[k] ?? [0.36, 0.45, 0.24]); renderer.clear(); renderer.render(scene, cam); scene.remove(m)
    const g = new THREE.BufferGeometry(), p = [], n = [], u = [], id = [], u0 = (x + 0.02) / cols, u1 = (x + 0.98) / cols, v0 = (y + 0.005) / rows, v1 = (y + 0.99) / rows
    for (const a of [0, Math.PI / 2]) { const c = Math.cos(a) * half * 0.96, s = Math.sin(a) * half * 0.96, b = p.length / 3; p.push(-c, -0.3, -s, c, -0.3, s, c, tall - 0.3, s, -c, tall - 0.3, -s); for (const e of [0.35, 0.35, 1, 1]) n.push(0, e, 0.4); u.push(u0, v0, u1, v0, u1, v1, u0, v1); id.push(b, b + 1, b + 2, b, b + 2, b + 3) }
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(id); cards[k] = g
  })
  renderer.setRenderTarget(null); renderer.setClearColor(was, wasA); renderer.autoClear = auto; renderer.toneMapping = tone; film.dispose()
  const mat = new THREE.MeshLambertMaterial({ map: target.texture, alphaTest: 0.32, side: THREE.DoubleSide })
  mat.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'vec4 shot = texture2D(map, vMapUv); diffuseColor = vec4(diffuseColor.rgb * shot.rgb * shot.rgb, shot.a);').replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;') }
  return { cards, mat }
}
export const leafy = (peep) => clad(new THREE.MeshPhongMaterial({ side: THREE.DoubleSide, specular: '#2a2f22', shininess: 12 }), { sway: true, peep, bump: 1.4 })

// Many copies of one shape. It grows when it must, so that nothing is reserved for trees that aren't there.
export class Crowd {
  constructor(scene, shape, material, shadow) { Object.assign(this, { scene, shape, material, shadow, n: 0, mesh: null }) }
  start() { this.n = 0 }
  put(m) {
    if (!this.mesh || this.n >= this.mesh.instanceMatrix.count) {
      const old = this.mesh, size = Math.max(16, Math.ceil(this.n * 1.7)), mesh = new THREE.InstancedMesh(this.shape, this.material, size)
      if (old) { mesh.instanceMatrix.array.set(old.instanceMatrix.array); this.scene.remove(old); old.dispose() }
      mesh.castShadow = this.shadow; mesh.receiveShadow = this.shadow; mesh.frustumCulled = false; this.scene.add(mesh); this.mesh = mesh
    }
    this.mesh.setMatrixAt(this.n++, m)
  }
  done(P) { const m = this.mesh; if (!m) return; m.count = this.n; m.visible = this.n > 0; m.userData.P = P; if (this.n) { m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, this.n * 16); m.instanceMatrix.needsUpdate = true } }
}
void air
