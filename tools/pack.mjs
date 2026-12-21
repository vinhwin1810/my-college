// bake/bin/*.bin (from Blender) -> public/data/*.binz: positions rounded to .5 mm, byte planes, delta indices, gzip
import { readFileSync, writeFileSync, readdirSync, renameSync, mkdirSync, existsSync } from 'fs'; import { gzipSync } from 'zlib'
mkdirSync('bake/bin', { recursive: true }); for (const f of readdirSync('public/data').filter(f => f.endsWith('.bin'))) renameSync('public/data/' + f, 'bake/bin/' + f)
let A = 0, B = 0; for (const f of readdirSync('bake/bin').filter(f => f.endsWith('.bin'))) {
  const b = readFileSync('bake/bin/' + f), n = b.readUInt32LE(0), h = JSON.parse(b.subarray(4, 4 + n)), base = 4 + n, out = Buffer.from(b)
  for (const [k, [t, c, l, o]] of Object.entries(h.arrays)) { const w = { float32: 4, uint32: 4, uint8: 1, int8: 1 }[t], len = l * c * w, src = Buffer.from(b.subarray(base + o, base + o + len)), ab = src.buffer.slice(src.byteOffset, src.byteOffset + len)
    if (t === 'float32') { const a = new Float32Array(ab), q = k === 'position' ? 2048 : k === 'uv' ? 4096 : 1024; for (let i = 0; i < a.length; i++) a[i] = Math.round(a[i] * q) / q } if (k === 'index') { const a = new Uint32Array(ab); for (let i = a.length - 1; i > 0; i--) a[i] -= a[i - 1] }
    const s = new Uint8Array(ab), st = w * c; let i = base + o; for (let p = 0; p < st; p++) for (let q = p; q < len; q += st) out[i++] = s[q] }
  const z = gzipSync(out, { level: 9 }); writeFileSync('public/data/' + f + 'z', z); A += b.length; B += z.length; console.log(f, (b.length / 1e6).toFixed(1), '->', (z.length / 1e6).toFixed(1)) }
console.log('GEOMETRY MB', (A / 1e6).toFixed(1), '->', (B / 1e6).toFixed(1))
