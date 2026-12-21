import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { collide, floorAt } from './world.js'
const EYE = 1.7, MOVE = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] }, damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt))
export class Controls {
  constructor(camera, el) {
    Object.assign(this, { camera, el, mode: 'walk', keys: new Set(), down: {}, pos: { x: -74, y: -13.5 }, eye: EYE, yaw: 0, pitch: 0, tYaw: 0, tPitch: 0, fov: 50, tFov: 50, v: new THREE.Vector2(), bob: 0, onMode: () => {}, onMove: () => {} })
    this.orbit = new OrbitControls(camera, el); Object.assign(this.orbit, { enabled: false, enableDamping: true, dampingFactor: .07, enablePan: false, minDistance: 34, maxDistance: 105, minPolarAngle: .35, maxPolarAngle: 1.5, rotateSpeed: .6 }); this.orbit.target.set(0, 13, 0)
    let last = null; el.addEventListener('pointerdown', e => { if (this.mode !== 'walk' || e.button > 0) return; last = [e.clientX, e.clientY]; el.setPointerCapture(e.pointerId); el.classList.add('drag') })
    el.addEventListener('pointermove', e => { if (!last || this.mode !== 'walk') return; const k = this.fov * Math.PI / 180 / el.clientHeight * 1.15; this.tYaw += (e.clientX - last[0]) * k; this.tPitch = THREE.MathUtils.clamp(this.tPitch + (e.clientY - last[1]) * k, -1.2, 1.35); last = [e.clientX, e.clientY]; this.onMove('look') })
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(n, () => { last = null; el.classList.remove('drag') })
    el.addEventListener('wheel', e => { e.preventDefault(); if (this.mode === 'walk') this.tFov = THREE.MathUtils.clamp(this.tFov * Math.exp(e.deltaY * .0012), 16, 68) }, { passive: false })
    addEventListener('keydown', e => { if (e.metaKey || e.ctrlKey || e.altKey) return; if (MOVE[e.code]) { e.preventDefault(); if (this.mode === 'orbit') this.setMode('walk'); this.keys.add(e.code); if (!e.repeat) this.down[e.code] = performance.now(); this.onMove('walk') } else if (e.code.startsWith('Shift')) this.keys.add('Shift') })
    // a quick tap still takes a step: a movement key counts for at least 120 ms
    addEventListener('keyup', e => { const k = e.code.startsWith('Shift') ? 'Shift' : e.code, t = this.down[k], w = t ? t + 120 - performance.now() : 0; if (w > 0) setTimeout(() => { if (this.down[k] === t) this.keys.delete(k) }, w); else this.keys.delete(k) }); addEventListener('blur', () => this.keys.clear()); document.addEventListener('visibilitychange', () => this.keys.clear())
  }
  place({ x, y, tx, ty, tz, fov = 50 }) { this.setMode('walk'); this.pos = { x, y }; collide(this.pos); this.eye = floorAt(this.pos.x, this.pos.y) + EYE; const dx = tx - x, dy = ty - y; this.yaw = this.tYaw = Math.atan2(dy, dx); this.pitch = this.tPitch = Math.atan2(tz - this.eye, Math.hypot(dx, dy)); this.fov = this.tFov = fov; this.v.set(0, 0); this.apply() }
  setMode(m) { if (m === this.mode) return; this.mode = m; this.orbit.enabled = m === 'orbit'; if (m === 'orbit') { const a = Math.atan2(this.pos.y, this.pos.x); this.camera.position.set(Math.cos(a) * 82, 36, -Math.sin(a) * 82); this.camera.fov = 42; this.camera.updateProjectionMatrix(); this.orbit.update() } else { this.eye = floorAt(this.pos.x, this.pos.y) + EYE; this.apply() } this.onMode(m) }
  apply() { const c = this.camera, cp = Math.cos(this.pitch); c.position.set(this.pos.x, this.eye + Math.sin(this.bob) * .022 * Math.min(1, this.v.length() / 3), -this.pos.y); c.lookAt(c.position.x + Math.cos(this.yaw) * cp, c.position.y + Math.sin(this.pitch), c.position.z - Math.sin(this.yaw) * cp); if (Math.abs(c.fov - this.fov) > .001) { c.fov = this.fov; c.updateProjectionMatrix() } }
  update(dt) {
    if (this.mode === 'orbit') return this.orbit.update()
    let r = 0, f = 0; for (const k of this.keys) if (MOVE[k]) { r += MOVE[k][0]; f += MOVE[k][1] } const l = Math.hypot(r, f) || 1, s = (this.keys.has('Shift') ? 7.5 : 3.1) / l, c = Math.cos(this.yaw), n = Math.sin(this.yaw)
    this.v.x = damp(this.v.x, (c * f + n * r) * s, 9, dt); this.v.y = damp(this.v.y, (n * f - c * r) * s, 9, dt); const steps = Math.max(1, Math.ceil(this.v.length() * dt / .2)); for (let i = 0; i < steps; i++) { this.pos.x += this.v.x * dt / steps; this.pos.y += this.v.y * dt / steps; collide(this.pos) }
    this.bob += dt * this.v.length() * 2.6; this.eye = damp(this.eye, floorAt(this.pos.x, this.pos.y) + EYE, 11, dt); this.yaw = damp(this.yaw, this.tYaw, 22, dt); this.pitch = damp(this.pitch, this.tPitch, 22, dt); this.fov = damp(this.fov, this.tFov, 12, dt); this.apply()
  }
}
