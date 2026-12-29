// Draws the ground at just the detail you can see: coarse from space, down to 2 m patches under your feet.
import * as THREE from 'three'
import * as E from '../shared/earth.js'
import { shapes } from './models.js'
import { cityMesh, roadMesh, riverMesh, stationMesh, roomsOf } from './city.js'
import { T, SKY, air, solid } from './gfx.js'
import { TREES, WILD, TURF, shapeOf, species, photograph, leafy, Crowd } from './flora.js'

const N = 24, DEEP = 11, R = E.RADIUS, FACE = (R * Math.PI) / 2, CLOSE = 62 // metres within which trees are shown in full
const TINT = ['#dcc99a', '#f3f7fa', '#a3a57c', '#67744f', '#708549', '#8b9c58', '#d6b27c', '#4b6b33', '#b5a05c'].map((c) => new THREE.Color(c))
const SAND = new THREE.Color('#dcc99a'), BED = new THREE.Color('#5c7466'), ROCK = new THREE.Color('#8f877d'), SNOW = new THREE.Color('#f4f7fb'), PAVE = new THREE.Color('#b4aea4'), DIRT = new THREE.Color('#ad8c62'), LAWN = new THREE.Color('#7fa24c'), HOT = new THREE.Color('#b86a42'), LITTER = new THREE.Color('#6f6440')
const DEEPSEA = new THREE.Color('#11486f'), SHALLOW = new THREE.Color('#3a9aa5'), PACK = new THREE.Color('#e8f3f9'), STREAM = new THREE.Color('#3f7a74')
const C = new THREE.Color(), D = new THREE.Color()
const store = (a, k, c, w = 255) => { D.copy(c).convertLinearToSRGB(); a[k] = D.r * 255; a[k + 1] = D.g * 255; a[k + 2] = D.b * 255; a[k + 3] = w }

const index = (() => { // one triangle list serves every patch, with a skirt that hides the seams
  const w = N + 3, out = []
  for (let j = 0; j < w - 1; j++) for (let i = 0; i < w - 1; i++) { const a = j * w + i; out.push(a, a + 1, a + w, a + 1, a + w + 1, a + w) }
  return new THREE.BufferAttribute(new Uint16Array(out), 1)
})()
const wide = new THREE.Matrix4(), forget = (a) => { a.onUpload(function () { this.array = new Uint8Array(0) }); return a }

// The ground mixes six pictures by how much of each there is: grass, sand, rock, snow, pavement and forest floor.
function groundMaterial() {
  const m = new THREE.MeshLambertMaterial()
  m.onBeforeCompile = (s) => {
    for (const k in air) s.uniforms[k] = air[k]
    s.vertexShader = 'attribute vec4 tint; attribute vec4 mixes; varying vec4 vTint; varying vec4 vMix; varying vec2 vTex;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvTint = vec4(tint.rgb * tint.rgb, tint.a); vMix = mixes; vTex = uv * 256.;')
    s.fragmentShader = `varying vec4 vTint; varying vec4 vMix; varying vec2 vTex;\n${SKY}
      vec4 heap = vec4(0.); void lay(float w, float n, vec2 t, vec2 dx, vec2 dy) { if (w > .02) heap += w * mix(textureGrad(atlas, vec3(t, n), dx, dy), textureGrad(atlas, vec3(t.yx * .27 + .37, n), dy.yx * .27, dx.yx * .27), .38); }
    ` + s.fragmentShader
      .replace('#include <color_fragment>', `
        float far = length(vViewPosition), keep = exp(-far * .0065); diffuseColor.rgb *= vTint.rgb; float litter = max(0., 1. - vMix.x - vMix.y - vMix.z - vMix.w - vTint.a);
        vec4 grain = vec4(.5);
        if (keep > .02) {
          vec2 t = vTex * .5, dx = dFdx(t), dy = dFdy(t);
          lay(vMix.x, ${T.grass}., t, dx, dy); lay(vMix.y, ${T.sand}., t * .5, dx * .5, dy * .5); lay(vMix.z, ${T.rock}., t * .5, dx * .5, dy * .5); lay(vMix.w, ${T.snow}., t * .5, dx * .5, dy * .5); lay(vTint.a, ${T.paving}., t, dx, dy); lay(litter, ${T.litter}., t, dx, dy);
          grain = mix(vec4(.5), heap, keep); diffuseColor.rgb *= grain.rgb * 2.;
        }
        float broad = texture(atlas, vec3(vTex * .03125, 0.)).a, wider = texture(atlas, vec3(vTex * .0078125, 0.)).a; diffuseColor.rgb *= .72 + (broad * .55 + wider * .5) * exp(-far * .0012) + .26 * (1. - exp(-far * .0012));
        float dirt = vMix.x * smoothstep(.56, .74, broad) * .35 * keep; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.2, .15, .085) * grain.rgb * 2., dirt);
        diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(.3, .59, .11))), diffuseColor.rgb, .74);
        diffuseColor.rgb *= 1. - .32 * wet * (1. - vMix.w);`)
      .replace('#include <normal_fragment_maps>', `
        if (keep > .3) { vec3 px = dFdx(vViewPosition), py = dFdy(vViewPosition), r1 = cross(py, normal), r2 = cross(normal, px); float det = dot(px, r1);
          normal = normalize(abs(det) * normal + sign(det) * (dFdx(heap.a) * r1 + dFdy(heap.a) * r2) * .055 * exp(-far * .05)); }`)
  }
  return m
}
// Water: ripples, a mirror of the sky that grows as you look across it, clear shallows, and foam where it meets land.
export function waterMaterial() {
  const m = new THREE.MeshPhongMaterial({ transparent: true, specular: '#dfe9ee', shininess: 220 })
  m.onBeforeCompile = (s) => {
    for (const k in air) s.uniforms[k] = air[k]
    s.vertexShader = 'attribute vec4 tint; varying vec4 vTint; varying vec3 seaAt;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nseaAt = (modelMatrix * vec4(position, 1.)).xyz; vTint = vec4(tint.rgb * tint.rgb, tint.a);')
    s.fragmentShader = `uniform vec3 offset; uniform float gust; varying vec4 vTint; varying vec3 seaAt;\n${SKY}\n` + s.fragmentShader
      .replace('#include <color_fragment>', `
        vec3 q = seaAt + offset; float far = length(seaAt), near = exp(-far * .006), ice = step(.55, vTint.r); float deep = vTint.a * 8.;
        vec3 flatX = normalize(cross(skyUp, vec3(.31, .93, .17))), flatZ = cross(skyUp, flatX); vec3 ax = abs(skyUp); vec2 w = ax.x > ax.y && ax.x > ax.z ? q.yz : ax.y > ax.z ? q.xz : q.xy;
        vec4 a = texture(atlas, vec3(w * .11 + clock * vec2(.021, .013), 0.)), b = texture(atlas, vec3(w.yx * .037 - clock * vec2(.008, .011), 0.));
        float swell = a.a * .45 + b.a * .55; diffuseColor.rgb = mix(vTint.rgb, vTint.rgb * (.72 + swell * .6), 1. - ice);
        float lap = .5 + .5 * sin(clock * .9 + b.a * 9.), foam = (1. - ice) * smoothstep(.55 + lap * .25, .0, deep) * smoothstep(.42, .62, a.a + .12 * lap) * near + (1. - ice) * smoothstep(.7, .78, swell + gust * .05) * .35 * near * smoothstep(1.5, 4., deep);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.86, .92, .93), foam); diffuseColor.a = mix(mix(.42, .93, smoothstep(0., 3.2, deep)), 1., max(ice, foam));`)
      .replace('#include <normal_fragment_maps>', `
        vec3 crest = vec3(sin(q.x * 1.3 + q.z * .7 + clock * 1.6) + .6 * sin(q.y * 2.7 - q.x * 1.9 + clock * 2.3), sin(q.y * 1.1 - q.z * 1.2 + clock * 1.3) + .6 * sin(q.z * 2.9 + q.x * 1.3 - clock * 2.1), sin(q.z * 1.4 + q.y * .9 - clock * 1.7));
        vec2 e = (texture(atlas, vec3(w * .23 + clock * vec2(.03, -.02), 0.)).ra - .5) + (texture(atlas, vec3(w * .23 + vec2(.04, 0.) + clock * vec2(.03, -.02), 0.)).aa - a.aa) * 2.;
        normal = normalize(normal + (viewMatrix * vec4(crest * .035 + (flatX * e.x + flatZ * e.y) * .22, 0.)).xyz * (.35 + near) * (1. - ice) * (.6 + gust * .5));`)
      .replace('#include <specularmap_fragment>', 'float specularStrength = 1. - ice;')
      .replace('#include <opaque_fragment>', `
        { vec3 eye = normalize(vViewPosition), away = inverseTransformDirection(reflect(-eye, normal), viewMatrix); float f = .03 + .97 * pow(1. - max(0., dot(eye, normal)), 5.);
          f *= (1. - ice * .85) * (1. - foam); outgoingLight = mix(outgoingLight, mirrorSky(away, .22) , min(.92, f * mix(.7, 1., shine))); diffuseColor.a = max(diffuseColor.a, f); }
        #include <opaque_fragment>`)
  }
  return m
}

export class Terrain {
  constructor(scene, world, renderer) {
    this.scene = scene; this.world = world; this.patches = new Map(); this.shown = new Set(); this.queue = []
    this.land = groundMaterial(); this.water = waterMaterial()
    this.clock = air.clock; this.offset = air.offset
    this.window = { value: 0 } // whatever stands between the camera and the player opens up
    this.leafy = leafy(this.window)
    this.models = Object.fromEntries(Object.entries(TREES).map(([k, [, , make]], i) => [k, shapeOf(make, i + 3)]))
    const far = photograph(renderer, this.models)
    this.close = Object.fromEntries(Object.keys(TREES).map((k) => [k, new Crowd(scene, this.models[k], this.leafy, true)]))
    this.distant = Object.fromEntries(Object.keys(TREES).map((k) => [k, new Crowd(scene, far.cards[k], far.mat, false)]))
    for (const [k, make] of Object.entries(WILD)) { this.models[k] = shapeOf(make, 40); this.close[k] = new Crowd(scene, this.models[k], this.leafy, true) }
    this.turf = Object.fromEntries(Object.entries(TURF).map(([k, make]) => [k, new Crowd(scene, shapeOf(make, 9), this.leafy, false)])); this.tufts = new Map(); this.lawnAt = [0, 1, 0]
    const many = (shape) => new Crowd(scene, shapes[shape], solid, true)
    this.placed = { ...Object.fromEntries(['fire', 'cairn', 'flower', 'tent'].map((k) => [k, many(k)])), tree: new Crowd(scene, this.models.cherry, this.leafy, true) }
    this.lying = Object.fromEntries(['log', 'stones', 'ore', 'food', 'sack'].map((k) => [k, many(k)])); this.drops = new Map(); this.falling = []
    this.blocks = new Map(); this.gone = new Set(); this.things = new Map(); this.rivers = new Map(); this.fuel = new Map(); this.rooms = new Map()
    this.anchor = [1, 0, 0]; this.sorted = [1, 0, 0]; this.dirty = true; this.cities = new Map(); this.roads = new Map()
  }
  reset(world) { this.world = world; for (const [k, p] of this.patches) this.drop(k, p); this.blocks.clear(); this.tufts.clear(); this.dirty = true }
  drop(k, p) { for (const m of [p.mesh, p.sea]) if (m) { this.scene.remove(m); m.geometry.dispose() } this.patches.delete(k); this.shown.delete(p) }

  // Forget the patches that a change touches, so that they are built again.
  touch(d, r) {
    for (const [k, p] of this.patches) if (E.metres(p.mid, d) < r + p.size) { p.stale = true }
    for (const [k, b] of this.blocks) if (E.metres(b.mid, d) < r + 200) this.blocks.delete(k)
    this.dirty = true
  }
  repaint() { for (const p of this.patches.values()) p.stale = true; this.blocks.clear(); this.dirty = true }

  update(eye, up, height, budget) {
    const horizon = Math.sqrt(Math.max(4, height) * (2 * R + Math.max(4, height))) + 3500, want = [], frame = ++this.frame || (this.frame = 1), use = []
    const visit = (f, l, i, j) => {
      const n = 2 ** l, size = FACE / n, key = `${f}.${l}.${i}.${j}`
      const mid = E.cubeDir(f, ((i + 0.5) / n) * 2 - 1, ((j + 0.5) / n) * 2 - 1)
      const far = Math.hypot(mid[0] * R - eye[0], mid[1] * R - eye[1], mid[2] * R - eye[2])
      if (far > horizon + size) return true
      const p = this.patches.get(key)
      if (p) p.used = frame
      if (!p || p.stale) want.push({ key, f, l, i, j, mid, size, far: far / size + l * 0.4 - (p ? 0 : 6) })
      if (l < DEEP && far < size * (l < 6 ? 4.2 : l < 8 ? 2.6 : 1.75)) {
        const from = use.length
        let ready = true
        for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]]) ready = visit(f, l + 1, i * 2 + x, j * 2 + y) && ready
        if (ready) return true
        if (p) { use.length = from; use.push(p); return true }
        return false
      }
      if (p) { use.push(p); return true }
      return false
    }
    for (let f = 0; f < 6; f++) visit(f, 0, 0, 0)
    const now = new Set(use)
    for (const p of this.shown) if (!now.has(p)) { p.mesh.visible = false; if (p.sea) p.sea.visible = false }
    for (const p of now) { p.mesh.visible = true; if (p.sea) p.sea.visible = true }
    this.shown = now
    want.sort((a, b) => a.far - b.far)
    const until = performance.now() + budget
    let built = 0
    for (const w of want) { if (built && performance.now() > until) break; this.build(w); built++ }
    this.waiting = want.length - built
    if (this.patches.size > 560) for (const [k, p] of this.patches) if (p.used < frame - 90 && !now.has(p)) this.drop(k, p)
  }

  build({ key, f, l, i, j, mid, size }) {
    const old = this.patches.get(key), { world } = this, near = E.around(mid, size * 0.75 + 60, world), n = 2 ** l, w = N + 3, p = world.physics
    const grid = size / N; near.far = grid > 12 && grid < 420 ? E.riverPoints(mid, size * 0.75 + grid, Math.max(1, Math.floor(grid / 60))) : null
    const pos = new Float32Array(w * w * 3), col = new Uint8Array(w * w * 4), mix = new Uint8Array(w * w * 4), nor = new Int8Array(w * w * 4), tex = new Uint16Array(w * w * 2), hs = new Float32Array(w * w), P = mid.map((v) => v * R)
    const near32 = (v) => ((v % 32) + 32) % 32, u0 = near32(i * size), v0 = near32(j * size), fine = size < 210 ? 1 : 0
    const dirs = []
    let low = 1e9
    for (let b = 0; b < w; b++) for (let a = 0; a < w; a++) {
      const s = ((i + (a - 1) / N) / n) * 2 - 1, t = ((j + (b - 1) / N) / n) * 2 - 1, d = E.cubeDir(f, s, t), k = b * w + a, h = E.heightIn(d, near)
      hs[k] = h; dirs.push(d); low = Math.min(low, h)
      for (let q = 0; q < 3; q++) pos[k * 3 + q] = d[q] * (R + h) - P[q]
    }
    const at = (a, b) => { const k = (Math.min(w - 1, Math.max(0, b)) * w + Math.min(w - 1, Math.max(0, a))) * 3; return [pos[k], pos[k + 1], pos[k + 2]] }
    for (let b = 0; b < w; b++) for (let a = 0; a < w; a++) {
      const k = b * w + a, x0 = at(a - 1, b), x1 = at(a + 1, b), y0 = at(a, b - 1), y1 = at(a, b + 1)
      const g = E.unit(E.cross([x1[0] - x0[0], x1[1] - x0[1], x1[2] - x0[2]], [y1[0] - y0[0], y1[1] - y0[1], y1[2] - y0[2]]))
      for (let q = 0; q < 3; q++) nor[k * 4 + q] = g[q] * 127
      const m = this.colour(dirs[k], hs[k], E.dot(g, dirs[k]), p, near, size / N)
      store(col, k * 4, C, m[4] * 255); for (let q = 0; q < 4; q++) mix[k * 4 + q] = m[q] * 255
      if (fine) { tex[k * 2] = ((u0 + ((a - 1) / N) * size + 8) / 256) * 65535; tex[k * 2 + 1] = ((v0 + ((b - 1) / N) * size + 8) / 256) * 65535 }
    }
    for (let b = 0; b < w; b++) for (let a = 0; a < w; a++) if (!a || !b || a === w - 1 || b === w - 1) { // the skirt
      const k = b * w + a, ia = Math.min(w - 2, Math.max(1, a)), ib = Math.min(w - 2, Math.max(1, b)), m = ib * w + ia, d = dirs[m], drop = size * 0.02 + 0.6
      for (let q = 0; q < 3; q++) pos[k * 3 + q] = pos[m * 3 + q] - d[q] * drop
      for (let q = 0; q < 4; q++) { nor[k * 4 + q] = nor[m * 4 + q]; col[k * 4 + q] = col[m * 4 + q]; mix[k * 4 + q] = mix[m * 4 + q] }
    }
    const g = new THREE.BufferGeometry()
    for (const [name, a, n, norm] of [['position', pos, 3, false], ['normal', nor, 4, true], ['tint', col, 4, true], ['mixes', mix, 4, true], ['uv', tex, 2, true]]) g.setAttribute(name, forget(new THREE.BufferAttribute(a, n, norm)))
    g.setIndex(index); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), size * 0.8 + 90)
    const mesh = new THREE.Mesh(g, this.land)
    mesh.receiveShadow = l > 8; mesh.userData.P = P; mesh.visible = false
    const made = { mesh, mid, size, used: this.frame, sea: low < p.sea ? this.sea(f, l, i, j, mid, hs, w) : null }
    if (old) { made.used = old.used; const vis = old.mesh.visible; this.drop(key, old); mesh.visible = vis; if (made.sea) made.sea.visible = vis; if (vis) this.shown.add(made) }
    this.scene.add(mesh); if (made.sea) this.scene.add(made.sea)
    this.patches.set(key, made)
  }
  // The colour of the ground, and how much of each picture it takes: grass, sand, rock, snow, pavement.
  colour(d, h, flat, p, near, grid) {
    const j = E.hash(Math.round(d[0] * 9e4), Math.round(d[1] * 9e4), Math.round(d[2] * 9e4), 3), t = E.temperature(d, h, p), sea = E.waterIn(d, near, p.sea), m = [0, 0, 0, 0, 0]
    const add = (i, k) => { for (let q = 0; q < 5; q++) m[q] *= 1 - k; if (i >= 0) m[i] += k }
    if (h < sea) { C.copy(sea > p.sea + 0.02 ? DIRT : SAND).lerp(BED, Math.min(1, (sea - h) / 5)); m[1] = 1; if (grid > 12) C.lerp(STREAM, 0.9); return m }
    const bio = E.climateAt(d)
    C.copy(TINT[bio])
    m[[1, 3, 0, 0, 0, 0, 1, 0, 0][bio]] = 1
    if (bio === E.FOREST || bio === E.TAIGA || bio === E.JUNGLE) { const k = 0.55 * E.smooth(-0.3, 0.4, E.wave(d, 46, 33)); C.lerp(LITTER, k * 0.8); add(-1, k) }
    if (bio === E.SAVANNA || bio === E.TUNDRA) add(-1, 0.25)
    const shore = h - sea
    if (shore < 0.7 && bio !== E.ICE) { C.lerp(sea > p.sea + 0.02 ? DIRT : SAND, 0.85); add(1, 0.85) }
    if (near.far) for (const q of near.far) { const r = E.metres(q.d, d); if (r < q.w + grid * 0.62) { C.lerp(STREAM, 0.8); break } } // from high up, rivers are thinner than the grid
    if (t > 42) C.lerp(HOT, Math.min(1, (t - 42) / 14))
    if (flat < 0.9) { const k = E.smooth(0.9, 0.72, flat) * 0.95; C.lerp(ROCK, k); add(2, k) }
    if (h > 26) { const k = E.smooth(26, 42, h) * 0.7; C.lerp(ROCK, k); add(2, k) }
    if (bio !== E.ICE) { const k = E.smooth(0, -7, t + (j - 0.5) * 3); C.lerp(SNOW, k); add(3, k) }
    for (const s of near.fuel) if (E.metres(s.d, d) < 15) { C.copy(PAVE); add(4, 1) }
    for (const c of near.cities) {
      const far = E.metres(c.d, d)
      if (far > c.r + 6) continue
      if (c.kind === 'village') { const k = 0.8 * (1 - E.smooth(c.r * 0.6, c.r + 6, far)); C.lerp(DIRT, k); add(-1, k); continue }
      const [x, z] = E.toLocal(c, d), S = E.STREET, park = E.plan(c).parks.some((q) => Math.abs(q.x - x) < S / 2 - 5 && Math.abs(q.z - z) < S / 2 - 5)
      C.copy(park ? LAWN : PAVE); add(park ? 0 : 4, 1)
    }
    C.multiplyScalar(0.95 + j * 0.09)
    return m
  }
  sea(f, l, i, j, mid, hs, w) {
    const m = l < 8 ? N : 12, v = m + 1, n = 2 ** l, p = this.world.physics, P = mid.map((x) => x * R), pos = new Float32Array(v * v * 3), nor = new Int8Array(v * v * 4), col = new Uint8Array(v * v * 4), idx = [], r = R + p.sea
    for (let b = 0; b < v; b++) for (let a = 0; a < v; a++) {
      const d = E.cubeDir(f, ((i + a / m) / n) * 2 - 1, ((j + b / m) / n) * 2 - 1), h = hs[(1 + (b * N) / m) * w + 1 + (a * N) / m], t = E.temperature(d, 0, p), k = b * v + a, deep = Math.max(0, p.sea - h)
      for (let q = 0; q < 3; q++) { pos[k * 3 + q] = d[q] * r - P[q]; nor[k * 4 + q] = d[q] * 127 }
      C.copy(SHALLOW).lerp(DEEPSEA, Math.min(1, deep / 9)); if (t < E.FREEZE) C.copy(PACK)
      store(col, k * 4, C, Math.min(255, (deep / 8) * 255))
      if (a < m && b < m) idx.push(k, k + 1, k + v, k + 1, k + v + 1, k + v)
    }
    const g = new THREE.BufferGeometry()
    for (const [k, x, c, norm] of [['position', pos, 3, false], ['normal', nor, 4, true], ['tint', col, 4, true]]) g.setAttribute(k, forget(new THREE.BufferAttribute(x, c, norm)))
    g.setIndex(idx); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), (FACE / n) * 0.8 + 5)
    const mesh = new THREE.Mesh(g, this.water)
    mesh.userData.P = P; mesh.visible = false; mesh.renderOrder = 1
    return mesh
  }

  // ---------- trees, rocks, cities and roads near the player ----------
  fill(d, reach) {
    if (E.metres(d, this.anchor) > 45 || this.dirty) {
      this.dirty = false; this.anchor = d.slice(); this.sorted = [0, 0, 0]
      const want = E.blocksNear(d, reach)
      for (const k of this.blocks.keys()) if (!want.has(k)) this.blocks.delete(k)
      let made = 0
      for (const [k, b] of want) if (!this.blocks.has(k)) { if (++made > 4) { this.dirty = true; break } const nodes = E.nodesInBlock(...b, this.world); nodes.mid = nodes[0]?.d ?? d; this.blocks.set(k, nodes) }
      this.arrange()
      for (const c of E.CITIES) this.near(this.cities, c.id, E.metres(c.d, d) < 2600, () => cityMesh(c))
      E.roads.forEach((r, i) => { for (let s = 0; s < r.points.length - 1; s += 10) this.near(this.roads, `${i}.${s}`, E.metres(r.points[s].d, d) < 1500, () => roadMesh(r, s, 10, this.world)) })
      E.rivers.forEach((r, i) => { for (let s = 0; s < r.points.length - 1; s += 12) this.near(this.rivers, `${i}.${s}`, E.metres(r.points[s].d, d) < 1900, () => riverMesh(r, s, 12, this.water, this.world)) })
      E.stations.forEach((s, i) => this.near(this.fuel, i, E.metres(s.d, d) < 900, () => stationMesh(s)))
    }
    if (E.metres(d, this.sorted) > 11) this.sort(d)
    if (E.metres(d, this.lawnAt) > 4.5) this.mow(d)
  }
  sort(d) { // trees close by are whole, the rest are pictures of trees
    this.sorted = d.slice()
    for (const m of [this.close, this.distant]) for (const k in m) m[k].start()
    for (const nodes of this.blocks.values()) for (const x of nodes) {
      if (this.gone.has(x.id)) continue
      const tree = x.kind === 'tree', k = tree ? species(x) : x.kind, far = E.metres(x.d, d)
      if (!tree && far > 170) continue
      upright(x.d, x.turn, x.h - 0.08, x.size * (tree ? 1 : 1.05), this.anchor); (tree && far > CLOSE ? this.distant : this.close)[k].put(M)
    }
    for (const c of E.CITIES) if (c.kind === 'city' && this.cities.has(c.id)) for (const x of greens(c)) { const far = E.metres(x.d, d); if (far > 420) continue; upright(x.d, x.turn, c.base - 0.05, x.size, this.anchor); (far > CLOSE ? this.distant : this.close)[x.kin].put(M) }
    const P = this.anchor.map((v) => v * R); for (const m of [this.close, this.distant]) for (const k in m) m[k].done(P)
  }
  mow(d) { // grass, ferns and reeds, only around your feet
    this.lawnAt = d.slice()
    const cells = E.CELLS * 16, [f, ci, cj] = E.cubeCell(d, cells), reach = 17, keep = new Map(), near = E.around(d, 40, this.world), city = near.cities.find((c) => E.metres(c.d, d) < c.r + 40), p = this.world.physics
    for (let i = ci - reach; i <= ci + reach; i++) for (let j = cj - reach; j <= cj + reach; j++) {
      if ((i - ci) ** 2 + (j - cj) ** 2 > reach * reach || i < 0 || j < 0 || i >= cells || j >= cells) continue
      const key = i * cells + j; let t = this.tufts.get(key)
      if (t === undefined) {
        const a = E.hash(i, j, f, 61), b = E.hash(i, j, f, 62), c = E.hash(i, j, f, 63), q = E.cubeDir(f, ((i + a) / cells) * 2 - 1, ((j + b) / cells) * 2 - 1), bio = E.climateAt(q); t = null
        let kind = { [E.GRASS]: c < 0.8 ? 'green' : null, [E.FOREST]: c < 0.4 ? 'green' : c < 0.68 ? 'fern' : null, [E.JUNGLE]: c < 0.7 ? 'fern' : 'green', [E.SAVANNA]: c < 0.75 ? 'dry' : null, [E.TAIGA]: c < 0.25 ? 'fern' : c < 0.5 ? 'green' : null, [E.TUNDRA]: c < 0.5 ? 'heath' : null, [E.DESERT]: c < 0.03 ? 'dry' : null }[bio]
        if (city) { const [x, z] = E.toLocal(city, q), S = E.STREET; if (E.metres(city.d, q) < city.r + 6) kind = city.kind === 'city' && E.plan(city).parks.some((o) => Math.abs(o.x - x) < S / 2 - 6 && Math.abs(o.z - z) < S / 2 - 6) && c < 0.85 ? 'green' : null }
        if (kind && !E.onRoad(q, near) && !near.fuel.some((s) => E.metres(s.d, q) < 16)) {
          const h = E.heightIn(q, near), sea = E.waterIn(q, near, p.sea), tt = E.temperature(q, h, p)
          if (sea > p.sea + 0.02 && h > sea - 0.3 && h < sea + 0.5 && c < 0.5) kind = 'reed'
          if (h > sea + (kind === 'reed' ? -0.4 : 0.75) && tt > -2 && h < 34) t = { kind, m: upright(q, a * 6.28, h, 0.75 + b * 0.6, this.anchor, new THREE.Matrix4()), at: this.anchor }
        }
      }
      if (t && t.at !== this.anchor) { const o = t.at; t.m.elements[12] += (o[0] - this.anchor[0]) * R; t.m.elements[13] += (o[1] - this.anchor[1]) * R; t.m.elements[14] += (o[2] - this.anchor[2]) * R; t.at = this.anchor }
      keep.set(key, t)
    }
    this.tufts = keep
    for (const k in this.turf) this.turf[k].start()
    for (const t of keep.values()) if (t) this.turf[t.kind].put(t.m)
    const P = this.anchor.map((v) => v * R); for (const k in this.turf) this.turf[k].done(P)
  }
  furnish(d, y) { // the inside of buildings exists only while you are close enough to look in
    const at = E.inside(d, y) ?? null, want = new Map()
    const c = E.cityAt(d, 5)
    if (c) { const [x, z] = E.toLocal(c, d); for (const b of c.kind === 'city' ? E.plan(c).boxes : []) { const far = Math.max(Math.abs(b.x - x) - b.w / 2, Math.abs(b.z - z) - b.d / 2); if (far < 13) want.set(`${c.id}.${b.x}.${b.z}.${at?.b === b ? at.storey : Math.max(0, Math.min(b.high, Math.round((y - c.base) / E.STOREY)))}`, [c, b]) } }
    for (const [k, m] of this.rooms) if (!want.has(k)) { this.scene.remove(m); m.traverse((o) => o.geometry?.dispose()); this.rooms.delete(k) }
    for (const [k, [c2, b]] of want) if (!this.rooms.has(k)) { const m = roomsOf(c2, b, +k.split('.').at(-1)); this.rooms.set(k, m); this.scene.add(m) }
  }
  near(map, key, wanted, make) {
    const have = map.get(key)
    if (wanted && !have) { const m = make(); map.set(key, m); this.scene.add(m) } else if (!wanted && have) { this.scene.remove(have); have.traverse((o) => o.geometry?.dispose()); map.delete(key) }
  }
  solids(d, reach) { // things that can be bumped into, or gathered
    const out = []
    for (const nodes of this.blocks.values()) for (const x of nodes) if (!this.gone.has(x.id) && E.metres(x.d, d) < reach) out.push(x)
    return out
  }
  scatter() { // what people and animals left on the ground
    for (const k in this.lying) this.lying[k].start()
    for (const x of this.drops.values()) if (E.metres(x.d, this.anchor) < 300) { upright(x.d, x.d[0] * 9e5, E.surface(x.d, this.world) + 0.02, 1.1, this.anchor); this.lying[LOOKS[x.k] ?? 'sack'].put(M) }
    const P = this.anchor.map((v) => v * R); for (const k in this.lying) this.lying[k].done(P)
  }
  fell(x, b) { // a felled tree topples away from whoever cut it
    this.sorted = [0, 0, 0]
    const o = new THREE.Mesh(this.models[species(x)], this.leafy), group = new THREE.Group()
    o.castShadow = true; o.scale.setScalar(x.size); group.add(o); this.scene.add(group)
    this.falling.push({ group, o, x, b, a: 0.02, v: 0.05, t: 0 })
  }
  topple(dt, O, g) {
    this.falling = this.falling.filter((f) => {
      f.t += dt
      if (f.a < 1.5) { f.v += Math.sin(f.a) * 2.6 * g * dt; f.a += f.v * dt; if (f.a >= 1.5) { f.a = 1.5; this.onThud?.(f.x) } }
      upright(f.x.d, f.b, f.x.h - Math.max(0, f.t - 4) * 0.7, 1, f.x.d, f.group.matrix); f.group.matrixAutoUpdate = false
      const r = R + f.x.h - Math.max(0, f.t - 4) * 0.7
      f.group.matrix.setPosition(f.x.d[0] * r - O[0], f.x.d[1] * r - O[1], f.x.d[2] * r - O[2]); f.o.rotation.x = f.a
      if (f.t < 6) return true
      this.scene.remove(f.group)
      return false
    })
  }
  arrange() {
    this.scatter()
    for (const k in this.placed) this.placed[k].start()
    for (const [id, t] of this.things) if (E.metres(t.d, this.anchor) < 900) { upright(t.d, id * 1.7, E.height(t.d, this.world), 1, this.anchor); this.placed[t.kind].put(M) }
    const P = this.anchor.map((v) => v * R); for (const k in this.placed) this.placed[k].done(P)
    this.sorted = [0, 0, 0]
  }
}
void wide
// Trees people planted: in parks, and along the pavements.
function greens(c) {
  if (c.greens) return c.greens
  const p = E.plan(c), at = E.fromLatLon(c.lat, c.lon), bio = E.climateAt(at) || E.FOREST, out = c.greens = []
  const add = (x, z, i, low) => { const d = E.fromLocal(c, x, z), a = E.hash(c.id, i, 3, 77), hot = Math.abs(c.lat) < 26; let kin = species({ d, bio: bio === E.ICE || bio === E.DESERT || bio === E.SAVANNA || bio === E.OCEAN ? E.GRASS : bio, h: 0, turn: a * 6 }); if (hot) kin = a < 0.6 ? 'palm' : 'acacia'; if (['kapok', 'cactus', 'banana', 'bamboo', 'baobab'].includes(kin)) kin = 'palm'; if (c.name === 'Tokyo' || c.name === 'Seoul') kin = a < 0.6 ? 'cherry' : kin; out.push({ d, kin, turn: a * 6.28, size: (low ? 0.55 : 0.8) + a * 0.25 }) }
  p.parks.forEach((q, i) => { for (let k = 0; k < 9; k++) { const x = ((i * 37 + k * 41) % 32) - 16, z = ((i * 53 + k * 29) % 32) - 16; if (Math.abs(x) > 4 && Math.abs(z) > 4) add(q.x + x, q.z + z, i * 20 + k) } })
  p.lamps.forEach((l, i) => { if (Math.hypot(l.x, l.z) < c.r - 20) for (const [x, z] of [[0.2, 13], [0.2, 27], [14, 0.2], [30, 0.2]]) if (E.hash(c.id, i, x + z, 78) < 0.42) add(l.x + x, l.z + z, i * 9 + x, 1) })
  return out
}
const LOOKS = { wood: 'log', stone: 'stones', iron: 'ore', gold: 'ore', meat: 'food', fish: 'food', steak: 'food', grilled: 'food', berries: 'food' }
const M = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), S = new THREE.Vector3()
// Stand something upright, turned to a bearing, measured from an anchor so that numbers stay small and exact.
export function upright(d, b, h, scale, anchor, out = M) {
  const f = E.heading(d, b), r = R + h
  Y.fromArray(d); Z.fromArray(f); X.crossVectors(Y, Z)
  return out.makeBasis(X, Y, Z).scale(S.setScalar(scale)).setPosition(d[0] * r - anchor[0] * R, d[1] * r - anchor[1] * R, d[2] * r - anchor[2] * R)
}
