// One player's animal on screen. The same code moves you and the people you play with: it gets a state (place, speed, heading...) and poses a cat or a squirrel.
import { floorAt } from './world.js'
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), clamp = (v, a, b) => Math.min(b, Math.max(a, v))
export const KINDS = ['cat', 'squirrel']
export class Body {
  // build(kind) makes a new rig that is already in the scene
  constructor(build) { Object.assign(this, { build, rigs: {}, rig: null, kind: null, tilt: 0, look: 0, sat: 0, foot: null, half: 0, x: 0, y: 0, head: .42 }) }
  use(kind) { if (kind === this.kind) return this; this.hide(); this.kind = kind; this.rig = this.rigs[kind] ??= this.build(kind); this.rig.root.visible = true; this.head = kind === 'cat' ? .42 : .14; this.foot = null; return this }
  hide() { if (!this.rig) return; this.rig.root.visible = false; if (this.rig.nut) this.rig.nut.visible = false; this.rig = this.kind = null }
  // s: x, y, heading, speed, turn, lift, vz, sit; at: what it looks at {x, y, h}, or nothing
  drive(dt, s, at) {
    const r = this.rig, c = Math.cos(s.heading), n = Math.sin(s.heading), f = floorAt(s.x, s.y); this.foot = s.foot ?? (this.foot === null || Math.hypot(s.x - this.x, s.y - this.y) > 2 ? f : damp(this.foot, f, 13, dt)); this.x = s.x; this.y = s.y; this.heading = s.heading; this.speed = s.speed; this.lift = s.lift
    const g = this.kind === 'cat' ? .2 : .09, dz = floorAt(s.x + c * g, s.y + n * g) - floorAt(s.x - c * g, s.y - n * g); this.tilt = damp(this.tilt, Math.atan2(clamp(dz, -.3, .3), g * 2.1), 11, dt); this.sat = s.sit ? this.sat + dt : 0
    r.root.position.set(s.x, this.foot + s.lift, -s.y); r.root.rotation.set(0, s.heading, this.tilt * (1 - (this.kind === 'cat' ? r.sitW : r.up)), 'YXZ')
    const dx = at ? at.x - s.x : 0, dy = at ? at.y - s.y : 0, d = Math.hypot(dx, dy), rel = at ? wrap(Math.atan2(dy, dx) - s.heading) : 0; this.look = damp(this.look, at && d < 9 && d > .05 && Math.abs(rel) < 2 && s.speed < 4 ? 1 : 0, 4, dt); if (at) { this.rel = rel; this.pit = Math.atan2(at.h - this.head, Math.max(.5, d)) } const yaw = (this.rel ?? 0) * this.look
    if (this.kind === 'cat') return r.update(dt, { speed: s.speed, turn: s.turn, sit: s.sit, air: s.lift > .02, vy: s.vz, lookYaw: yaw, lookPitch: (this.pit ?? 0) * this.look })
    // a squirrel that waits sits up, and every now and then nibbles a nut
    const eat = s.sit && this.sat % 11 > 4.5; r.nut.visible = false; r.nut.rotation.z = 0; r.update(dt, { speed: s.speed, turn: s.turn, up: s.sit, hold: eat, nut: eat, flick: s.sit && this.sat % 11 < 2, air: s.lift > .02, vy: s.vz, lookYaw: yaw })
  }
  detail(camera, most = 99) { this.rig.detail(camera.position.distanceTo(this.rig.root.position), most) }
  // true each time a pair of feet comes down
  stepped() { const n = Math.floor(this.rig.phase * 2), hit = n !== this.half; this.half = n; return hit && (this.first = n, true) }
}
