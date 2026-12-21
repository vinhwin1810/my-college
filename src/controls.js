// You are a cat or a squirrel: camera-relative walking, running, jumping, a camera that follows, and an orbit view of the whole campus.
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { collide, floorAt, solid } from './world.js'
const MOVE = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] }, damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), clamp = THREE.MathUtils.clamp, wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
export const WALK = 2.6, RUN = 6.8, FOV = 50
// how wide the animal is, how high its camera sits, and how close and far you can zoom
const BODY = { cat: { R: .42, eye: .50, dist: 2.6, min: 1.25, near: 1.3 }, squirrel: { R: .2, eye: .25, dist: 1.75, min: .8, near: .85 } }
// typing a name or an email must not move the animal
export const typing = e => !!e.target?.closest?.('input,textarea,select,[contenteditable]')
export class Controls {
  constructor(camera, el) {
    Object.assign(this, { camera, el, body: BODY.cat, mode: 'walk', keys: new Set(), down: {}, stick: { x: 0, y: 0 }, runBtn: false, pos: { x: -74, y: -13.5 }, foot: 0, lift: 0, vz: 0, heading: 0, turn: 0, still: 0, yaw: 0, pitch: 0, tYaw: 0, tPitch: 0, dist: 2.6, tDist: 2.6, free: 2.6, fov: FOV, v: new THREE.Vector2(), onMode: () => {}, onMove: () => {}, onLand: () => {}, onJump: () => {} })
    this.orbit = new OrbitControls(camera, el); Object.assign(this.orbit, { enabled: false, enableDamping: true, dampingFactor: .07, enablePan: false, minDistance: 34, maxDistance: 105, minPolarAngle: .35, maxPolarAngle: 1.5, rotateSpeed: .6 }); this.orbit.target.set(0, 13, 0)
    // one pointer looks around, two pinch to zoom
    const P = this.ptr = new Map(); let gap = 0; const spread = () => { const [a, b] = [...P.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]) }
    el.addEventListener('pointerdown', e => { if (this.mode !== 'walk' || e.button > 0) return; P.set(e.pointerId, [e.clientX, e.clientY]); if (P.size === 2) gap = spread(); try { el.setPointerCapture(e.pointerId) } catch { } el.classList.add('drag') })
    el.addEventListener('pointermove', e => { const l = P.get(e.pointerId); if (!l || this.mode !== 'walk') return; const dx = e.clientX - l[0], dy = e.clientY - l[1]; l[0] = e.clientX; l[1] = e.clientY; if (P.size === 2) { const g = spread(); if (gap > 10 && g > 10) this.zoom(gap / g); gap = g; return } if (P.size > 2) return
      const k = e.pointerType === 'touch' ? 2.6 / Math.min(el.clientHeight, el.clientWidth) : FOV * Math.PI / 180 / el.clientHeight * 1.5; this.tYaw += dx * k; this.tPitch = clamp(this.tPitch + dy * k * (e.pointerType === 'touch' ? .7 : 1), -1.1, .85); this.onMove('look') })
    const up = e => { P.delete(e.pointerId); if (P.size === 2) gap = spread(); if (!P.size) el.classList.remove('drag') }; for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(n, up)
    el.addEventListener('wheel', e => { e.preventDefault(); if (this.mode === 'walk') this.zoom(Math.exp(e.deltaY * .0012)) }, { passive: false })
    addEventListener('keydown', e => { if (e.metaKey || e.ctrlKey || e.altKey || typing(e)) return; if (MOVE[e.code]) { e.preventDefault(); if (this.mode === 'orbit') this.setMode('walk'); this.keys.add(e.code); if (!e.repeat) this.down[e.code] = performance.now(); this.onMove('walk') } else if (e.code.startsWith('Shift')) this.keys.add('Shift'); else if (e.code === 'Space' && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); if (!e.repeat) this.jump() } })
    // a quick tap still takes a step: a movement key counts for at least 120 ms
    addEventListener('keyup', e => { const k = e.code.startsWith('Shift') ? 'Shift' : e.code, t = this.down[k], w = t ? t + 120 - performance.now() : 0; if (w > 0) setTimeout(() => { if (this.down[k] === t) this.keys.delete(k) }, w); else this.keys.delete(k) }); const drop = () => { this.keys.clear(); P.clear(); el.classList.remove('drag') }; addEventListener('blur', drop); document.addEventListener('visibilitychange', drop)
  }
  setBody(kind) { const b = BODY[kind], k = b.dist / this.body.dist; if (b === this.body) return; this.body = b; this.dist = this.tDist = clamp(this.tDist * k, b.min, 7); collide(this.pos, b.R); this.free = this.room(this.dist); this.still = 0; if (this.mode === 'walk') this.apply() }
  zoom(k) { this.tDist = clamp(this.tDist * k, this.body.min, 7) }
  jump() { if (this.mode !== 'walk' || this.lift > .001) return; this.vz = 3.5; this.lift = .002; this.still = 0; this.onJump() }
  // the animal stands a little in front of the chosen viewpoint, so the camera itself ends up there
  place({ x, y, tx, ty, tz, face = .55 }) { this.setMode('walk'); this.dist = this.tDist = this.body.dist; const dx = tx - x, dy = ty - y, a = Math.atan2(dy, dx); this.pos = { x: x + Math.cos(a) * 2.6, y: y + Math.sin(a) * 2.6 }; collide(this.pos, this.body.R); this.foot = floorAt(this.pos.x, this.pos.y); this.lift = this.vz = 0; this.yaw = this.tYaw = a; this.heading = a + face; this.pitch = this.tPitch = clamp(Math.atan2(tz - 1, Math.hypot(dx, dy)), -.3, .13); this.v.set(0, 0); this.still = 0; this.free = this.room(this.dist); this.apply() }
  setMode(m) { if (m === this.mode) return; this.mode = m; this.orbit.enabled = m === 'orbit'; this.ptr.clear(); this.el.classList.remove('drag'); if (m === 'orbit') { const a = Math.atan2(this.pos.y, this.pos.x); this.camera.position.set(Math.cos(a) * 82, 36, -Math.sin(a) * 82); this.camera.fov = 42; this.camera.updateProjectionMatrix(); this.orbit.update() } else { this.foot = floorAt(this.pos.x, this.pos.y); this.apply() } this.onMode(m) }
  room(d, m = .24) { const c = -Math.cos(this.yaw) * Math.cos(this.pitch), s = -Math.sin(this.yaw) * Math.cos(this.pitch); for (let r = .1; r <= d; r += .1) if (solid(this.pos.x + c * r, this.pos.y + s * r, m)) return Math.max(m < .2 ? .1 : .35, r - .1); return d }
  apply() { const c = this.camera, cp = Math.cos(this.pitch), D = Math.min(this.dist, this.free), near = clamp(this.body.near - D, 0, 1), px = this.pos.x - Math.cos(this.yaw) * cp * D, py = this.pos.y - Math.sin(this.yaw) * cp * D, y = Math.max(this.foot + this.lift * .55 + this.body.eye + .15 * D + near * .35 - Math.sin(this.pitch) * D, floorAt(px, py) + .24)
    c.position.set(px, y, -py); c.lookAt(px + Math.cos(this.yaw) * cp, y + Math.sin(this.pitch - near * .35), -py - Math.sin(this.yaw) * cp); const fov = innerWidth < innerHeight ? 62 : FOV; if (Math.abs(c.fov - fov) > .001) { c.fov = fov; c.updateProjectionMatrix() } }
  update(dt) {
    let r = this.stick.x, f = this.stick.y; for (const k of this.keys) if (MOVE[k]) { r += MOVE[k][0]; f += MOVE[k][1] } if (this.mode === 'orbit') r = f = 0; const l = Math.hypot(r, f), amt = Math.min(1, l), run = this.keys.has('Shift') || this.runBtn, s = l > .05 ? (run ? RUN : WALK) * amt / l : 0, c = Math.cos(this.yaw), n = Math.sin(this.yaw), k = this.lift > 0 ? 2 : 8
    this.v.x = damp(this.v.x, (c * f + n * r) * s, k, dt); this.v.y = damp(this.v.y, (n * f - c * r) * s, k, dt); const o = { ...this.pos }, steps = Math.max(1, Math.ceil(this.v.length() * dt / .2)); for (let i = 0; i < steps; i++) { this.pos.x += this.v.x * dt / steps; this.pos.y += this.v.y * dt / steps; collide(this.pos, this.body.R) }
    this.speed = dt > 0 ? Math.min(this.v.length(), Math.hypot(this.pos.x - o.x, this.pos.y - o.y) / dt) : 0; const h0 = this.heading; if (this.v.length() > .12) { const want = Math.atan2(this.v.y, this.v.x), d = wrap(want - this.heading); this.heading += d * (1 - Math.exp(-10 * dt)) } this.turn = damp(this.turn, dt > 0 ? wrap(this.heading - h0) / dt : 0, 10, dt)
    if (this.lift > 0) { this.vz -= 10.5 * dt; this.lift += this.vz * dt; if (this.lift <= 0) { this.lift = this.vz = 0; this.onLand() } }
    this.foot = damp(this.foot, floorAt(this.pos.x, this.pos.y), 13, dt); this.still = this.speed > .1 || this.lift > 0 ? 0 : this.still + dt
    if (this.mode === 'orbit') return this.orbit.update()
    if (s && !this.ptr.size && Math.abs(r) > .1) this.tYaw -= r / Math.max(1, l) * dt * (f < -.3 ? 0 : .55)      // the camera drifts round behind a turning cat
    this.yaw = damp(this.yaw, this.tYaw, 20, dt); this.pitch = damp(this.pitch, this.tPitch, 20, dt); this.dist = damp(this.dist, this.tDist, 10, dt); const room = this.room(this.dist); this.free = room < this.free ? damp(this.free, room, 25, dt) : damp(this.free, room, 3, dt); this.free = Math.min(this.free, this.room(this.dist, .07)); this.apply()
  }
}

