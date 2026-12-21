// Campus layout shared by rendering, grass and walking. Plan coordinates are Blender's: x east, y north, z up. three = (x, z, -y).
import * as THREE from 'three'
export const toThree = (x, y, z) => new THREE.Vector3(x, z, -y)
const az = Math.atan2(-.90, -1), el = 10 * Math.PI / 180
export const SUN = toThree(Math.cos(az) * Math.cos(el), Math.sin(az) * Math.cos(el), Math.sin(el)), SKY_ROT = (.5 - .6003) * Math.PI * 2 - az
export const LM = { x0: -130, y0: -90, w: 240, h: 180 }, LIMIT = { x0: -112, x1: 84, y0: -73, y1: 73 }
const SEG = [[-130, 0, 109, 1.6], [110, 0, 89, 1.6], [0, 31, 1.6, 9.5], [0, -31, 1.6, 9.5], [-7.5, 38, 60, 1.6], [-7.5, -38, 60, 1.6], [-15.5, 0, 6, 2.6]]
export function pathSD(x, y) { let d = Math.abs(Math.hypot(x, y) - 20) - 2.5; for (const [a, b, w, h] of SEG) d = Math.min(d, Math.max(Math.abs(x - a) - w, Math.abs(y - b) - h)); return d }
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))
export function height(x, y) {
  const h = .16 * Math.sin(x * .061 + 1.3) * Math.cos(y * .053) + .07 * Math.sin(x * .19 + y * .13) + .02 * Math.sin(x * .7) * Math.sin(y * .8 + 1)
  const f = Math.min(clamp((Math.hypot(x, y) - 24) / 14), clamp((38 - Math.abs(y)) / 6) + (Math.abs(y) > 80 ? 1 : 0)); return h * f - .035 * clamp(-pathSD(x, y) / .25 + .4)
}
const f = v => Number.isInteger(v) ? v + '.' : '' + v
export const LAYOUT_GLSL = /* glsl */`
float pathSD(vec2 p){float d=abs(length(p)-20.)-2.5;${SEG.map(([a, b, w, h]) => `d=min(d,max(abs(p.x-(${f(a)}))-${f(w)},abs(p.y-(${f(b)}))-${f(h)}));`).join('')}return d;}
float groundH(vec2 p){float h=.16*sin(p.x*.061+1.3)*cos(p.y*.053)+.07*sin(p.x*.19+p.y*.13)+.02*sin(p.x*.7)*sin(p.y*.8+1.);
 float f=min(clamp((length(p)-24.)/14.,0.,1.),clamp((38.-abs(p.y))/6.,0.,1.)+step(80.,abs(p.y)));return h*f-.035*clamp(-pathSD(p)/.25+.4,0.,1.);}
float buildSD(vec2 p){vec2 q=vec2(p.x-11.,abs(p.y)-51.);return min(length(p)-15.2,max(abs(q.x)-63.5,abs(q.y)-8.2));}`
// ---------- walking ----------
const boxes = [], discs = []
for (const s of [1, -1]) {
  boxes.push([-52.15, 40.15, 52 * s - 6.65, 52 * s + 6.65]); for (const [x0, x1] of [[-52, -40], [-14, 2], [28, 40]]) boxes.push([x0 - .15, x1 + .15, s > 0 ? 44.35 : -48, s > 0 ? 48 : -44.35])   // one long block, three pavilions standing 1 m proud
  boxes.push([39.5, 62, Math.min(50.8 * s, 51.6 * s), Math.max(50.8 * s, 51.6 * s)], [61.85, 74.15, 49 * s - 6.15, 49 * s + 6.15]); for (let x = 41; x < 62; x += 3) discs.push([x, 46.9 * s, .42])
}
export const addDisc = (x, y, r, low = false) => discs.push([x, y, r, low])
const STEP0 = 13.34
export function floorAt(x, y) { const d = -x - STEP0; if (Math.abs(y) < 2.3 && d > -.5 && d < 3.67) return d < 1.15 ? 1.2 : 1.2 - .15 * Math.min(8, Math.ceil((d - 1.15) / .36)); return height(x, y) }
export function collide(p, R = .42) {              // p: {x, y} in plan coordinates, moved in place; R: how wide the walker is
  p.x = clamp(p.x, LIMIT.x0, LIMIT.x1); p.y = clamp(p.y, LIMIT.y0, LIMIT.y1)
  for (let k = 0; k < 3; k++) {
    if (p.x < 0 && Math.abs(p.y) < 2.25 && -p.x > STEP0 - 1 && -p.x < 17.2) { p.y = clamp(p.y, -1.85, 1.85); p.x = Math.min(p.x, -STEP0 - .35) }
    else { const r = Math.hypot(p.x, p.y), m = 15.05 + R; if (r < m && r > 1e-3) { p.x *= m / r; p.y *= m / r } for (const s of [1, -1]) push(p, [-16.6, -13, 2.55 * s - .3, 2.55 * s + .3], R) }
    for (const b of boxes) push(p, b, R)
    for (const [x, y, r] of discs) { const dx = p.x - x, dy = p.y - y, d = Math.hypot(dx, dy), m = r + R; if (d < m && d > 1e-4) { p.x = x + dx * m / d; p.y = y + dy * m / d } }
  } return p
}
function push(p, [x0, x1, y0, y1], R) { const a = p.x - (x0 - R), b = x1 + R - p.x, c = p.y - (y0 - R), d = y1 + R - p.y; if (a <= 0 || b <= 0 || c <= 0 || d <= 0) return; const m = Math.min(a, b, c, d); if (m === a) p.x -= a; else if (m === b) p.x += b; else if (m === c) p.y -= c; else p.y += d }
// is there something a camera or a line of sight cannot pass (walls and thick trunks, not lamps or benches)?
export function solid(x, y, r = .1) { if (x < 0 && Math.abs(y) < 2.25 - r && -x > STEP0 + r) return false; if (Math.hypot(x, y) < 15.05 + r) return true; for (const [a, b, c, d] of boxes) if (x > a - r && x < b + r && y > c - r && y < d + r) return true; for (const [a, b, q, low] of discs) if (!low && q > .3 && Math.hypot(x - a, y - b) < q * .8 + r) return true; return false }
export function clear(x0, y0, x1, y1, r = .1) { const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / .15); for (let i = 1; i <= n; i++) if (solid(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, r)) return false; return true }
// ---------- loading ----------
let done = 0, total = 1; export let onProgress = { fn: () => {} }
export const setTotal = t => { total = t }
export async function bytes(url) { const r = await fetch(url); if (!r.ok) throw Error(`${url}: ${r.status}`); const rd = r.body.getReader(), parts = []; let n = 0; for (;;) { const { done: d, value } = await rd.read(); if (d) break; parts.push(value); n += value.length; done += value.length; onProgress.fn(Math.min(1, done / total)) } const o = new Uint8Array(n); let i = 0; for (const p of parts) { o.set(p, i); i += p.length } return o.buffer }
const T = { float32: Float32Array, uint32: Uint32Array, uint8: Uint8Array, int8: Int8Array }
export async function loadBin(name) {   // gzip + byte planes + delta-coded indices, see tools/pack.mjs
  const z = await bytes(`data/${name}.binz`), b = await new Response(new Blob([z]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), n = new DataView(b).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), g = new THREE.BufferGeometry(), base = 4 + n
  for (const [k, [t, c, l, o]] of Object.entries(h.arrays)) { const w = T[t].BYTES_PER_ELEMENT, st = w * c, src = new Uint8Array(b, base + o, l * st), dst = new Uint8Array(l * st); for (let p = 0, i = 0; p < st; p++) for (let q = p; q < l * st; q += st) dst[q] = src[i++]
    const a = new T[t](dst.buffer); if (k === 'index') { for (let i = 1; i < a.length; i++) a[i] += a[i - 1]; g.setIndex(new THREE.BufferAttribute(a, 1)) } else g.setAttribute({ light: 'baked', color: 'leaf' }[k] ?? k, new THREE.BufferAttribute(a, c, t.endsWith('int8'))) }
  h.groups.forEach(([, s, c], i) => g.addGroup(s, c, i)); g.computeBoundingSphere(); return { geo: g, groups: h.groups.map(x => x[0]), head: h }
}
// phones: big pictures are halved while loading so they fit in memory
export const LITE = { on: false }
const mime = { avif: 'image/avif', webp: 'image/webp', png: 'image/png' }
export async function loadTex(url, { srgb = false, repeat = true, mip = true, aniso = 8 } = {}) {
  let bmp = await createImageBitmap(new Blob([await bytes(url)], { type: mime[url.split('.').pop()] }), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); if (LITE.on && bmp.width >= 2048) { const b = await createImageBitmap(bmp, { resizeWidth: bmp.width / 2, resizeHeight: bmp.height / 2, resizeQuality: 'medium', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); bmp.close(); bmp = b } const t = new THREE.Texture(bmp)
  t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.generateMipmaps = mip; t.minFilter = mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.anisotropy = aniso; t.needsUpdate = true; return t
}
