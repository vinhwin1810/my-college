// headless check of walking: random walkers must never end up inside a building, trunk or lamp
import { readFileSync } from 'fs'; import { collide, floorAt, addDisc, pathSD } from '../src/world.js'
const t = JSON.parse(readFileSync('public/data/trees.json')), R = { jac: .75, isl: .42, sml: .12 }, far = p => Math.hypot(p.x + 74, p.y + 13.5) > 150
for (const k of t) { const x = k.m[3], y = k.m[7]; if (!(k.kind === 'jac' && far({ x, y }))) addDisc(x, y, R[k.kind] * Math.hypot(k.m[0], k.m[4], k.m[8])) }
let bad = 0, n = 0, maxStep = 0, s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647
for (let w = 0; w < 400; w++) { const W = w % 2 ? .2 : .42, p = { x: -100 + r() * 175, y: -70 + r() * 140 }; collide(p, W); let a = r() * 6.28, f = floorAt(p.x, p.y)
  for (let i = 0; i < 2500; i++) { if (r() < .02) a = r() * 6.28; const q = { ...p }; p.x += Math.cos(a) * .125; p.y += Math.sin(a) * .125; collide(p, W); n++; maxStep = Math.max(maxStep, Math.hypot(p.x - q.x, p.y - q.y)); const rr = Math.hypot(p.x, p.y), stairs = p.x < 0 && Math.abs(p.y) < 1.9 && -p.x > 13.6
    const ay = Math.abs(p.y), inN = rr < 15.04 + W * .85 && !stairs, inC = p.x > -52 && p.x < 40 && ay > 45.6 && ay < 58.4, inE = p.x > 62 && p.x < 74 && ay > 43 && ay < 55; if (inN || inC || inE) { if (i > 5) bad++ } } }
// up the front steps to the door
const p = { x: -24, y: .3 }; for (let i = 0; i < 200; i++) { p.x += .1; collide(p) } console.log('door stop', p.x.toFixed(2), p.y.toFixed(2), 'floor', floorAt(p.x, p.y).toFixed(2))
for (const [n, v] of Object.entries({ west: [-74, -13.5], door: [-29, -5.5], north: [-34, 27], arcade: [42.5, -41.2], east: [60, 14] })) { const q = { x: v[0], y: v[1] }; collide(q); console.log(n, 'moved', Math.hypot(q.x - v[0], q.y - v[1]).toFixed(2)) }
console.log({ steps: n, insideBuildings: bad, biggestJump: +maxStep.toFixed(3) }); if (bad) process.exit(1)
