// Playing together: smooth movement of the others, and the links between the browsers. No graphics and no accounts here, so it can be tested on its own.
// Movement goes straight from browser to browser (WebRTC). `signal` (a Supabase channel) only introduces people to each other, and carries slow updates for a pair that cannot connect directly.
import { LIMIT } from './world.js'
import { KINDS, NAME } from './animal.js'
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), r3 = v => Math.round(v * 1000) / 1000, num = Number.isFinite
export const FAST = 1 / 15, SLOW = 1 / 3, GONE = 20
// ---------- what is sent ----------
const KEYS = ['x', 'y', 'heading', 'speed', 'turn', 'lift', 'vz', 'sit'], BOT = ['x', 'y', 'heading', 'v', 'turn', 'lift', 'vz', 'up', 'hold', 'dig', 'nut', 'flick', 'tree', 'h', 'ang', 'dir', 'cv', 'ax', 'ay'], ANGLE = new Set(['heading', 'ang']), STEP = new Set(['sit', 'up', 'hold', 'dig', 'nut', 'flick', 'tree', 'dir', 'ax', 'ay'])
const pack = (K, s) => K.map(k => r3(+s[k] || 0)), unpack = (K, a) => {
  if (!Array.isArray(a) || a.length !== K.length || !a.every(num)) return null; const s = Object.fromEntries(K.map((k, i) => [k, a[i]]))      // whatever another browser sends is checked before it is used
  s.x = clamp(s.x, LIMIT.x0, LIMIT.x1); s.y = clamp(s.y, LIMIT.y0, LIMIT.y1); s.lift = clamp(s.lift, 0, 3); for (const k of ['speed', 'v', 'cv']) if (k in s) s[k] = clamp(s[k], 0, 14); return s }
export const packMe = s => pack(KEYS, s), openMe = a => unpack(KEYS, a), openBot = a => unpack(BOT, a)
export const packBot = b => { const c = b.climb, a = b.acorn; return pack(BOT, { ...b, x: b.x, y: b.y, tree: c ? b.trees.indexOf(c.tree) : -1, h: c?.h, ang: c?.ang, dir: c?.dir, cv: c?.v, ax: a?.x, ay: a?.y }) }
// let the squirrel's mind on this computer follow the one that is thinking elsewhere
export function follow(b, s) { for (const k of ['x', 'y', 'heading', 'v', 'turn', 'lift', 'vz', 'up', 'hold', 'dig', 'nut', 'flick']) b[k] = s[k]; const t = b.trees[s.tree]; b.climb = t ? { tree: t, h: clamp(s.h, 0, t.top), ang: s.ang, dir: s.dir < 0 ? -1 : 1, v: s.cv } : null; b.acorn = s.ax || s.ay ? { x: s.ax, y: s.ay, t: 1 } : null; b.act = null; b.hid = 0 }
// ---------- movement of somebody else: shown a moment late, so there is always a next position to move towards ----------
export class Track {
  constructor() { this.b = []; this.off = this.lag = null; this.gap = FAST; this.was = 0 }
  push(t, s, now) {
    let l = this.b.at(-1); if (l && t <= l.t) { if (l.t - t < 5) return; this.b.length = 0; this.off = this.lag = null; l = null }      // late or double; far back = the other page was reloaded
    const o = now - t, g = l ? t - l.t : 0; this.off = this.off === null || o < this.off ? o : this.off + Math.min(o - this.off, g * .05)
    if (l && g < .8) this.gap += (g - this.gap) * .15; if (l && g > this.gap * 2.2 && !(l.s.speed ?? l.s.v) && !l.s.lift) this.b.push({ t: t - this.gap, s: l.s }); this.b.push({ t, s }); if (this.b.length > 40) this.b.splice(0, 20)
  }
  at(now) {
    const b = this.b, n = b.length; if (!n) return null; const want = this.off + clamp(this.gap * 1.5 + .03, .08, .6), step = Math.max(0, now - this.was) * .12; this.was = now
    // the delay follows the connection little by little: at most 12 percent faster or slower, which nobody notices
    this.lag = this.lag === null || Math.abs(want - this.lag) > 1 ? want : this.lag + clamp(want - this.lag, -step, step); const t = now - this.lag; let i = n - 1; while (i > 0 && b[i].t > t) i--; const A = b[i], B = b[i + 1]; if (i > 2) b.splice(0, i - 1)
    if (!B) { const s = { ...A.s }, d = clamp(t - A.t, 0, .25), v = s.speed ?? (s.tree >= 0 ? 0 : s.v); s.x += Math.cos(s.heading) * v * d; s.y += Math.sin(s.heading) * v * d; if (t - A.t > .5 && 'speed' in s) s.speed = 0; return s }
    const k = clamp((t - A.t) / (B.t - A.t), 0, 1), s = {}; if (Math.hypot(B.s.x - A.s.x, B.s.y - A.s.y) > 5) return { ...(k < 1 ? A : B).s }                                 // a jump to another viewpoint is a jump
    for (const q in A.s) s[q] = STEP.has(q) ? A.s[q] : ANGLE.has(q) ? A.s[q] + wrap(B.s[q] - A.s[q]) * k : A.s[q] + (B.s[q] - A.s[q]) * k; return s
  }
}
// ---------- the room ----------
const ICE = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }], clean = v => String(v ?? '').replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, 20)
export class Room {
  // me(): {name, animal, slot}; state(): this player; mic(): is the microphone on; bot(): the squirrel, asked for only while this browser looks after it
  constructor({ id, signal, me, state, bot, onPeers = () => {}, onRival = () => {}, mic = () => false, rtc = typeof RTCPeerConnection !== 'undefined', now = () => performance.now() / 1000 }) { Object.assign(this, { id, signal, me, state, bot, onPeers, onRival, mic, rtc, now, peers: new Map(), last: '', sent: 0, slow: 0, pulsed: -1, botTrack: new Track(), host: null, count: { fast: 0, slow: 0, hi: 0, sdp: 0 } }); this.timer = setInterval(() => this.tick(), FAST * 1000) }
  // the one with the lowest place looks after the squirrel
  get isHost() { let h = this.id, s = this.me().slot; for (const p of this.peers.values()) if (p.slot < s) { s = p.slot; h = p.id } if (h !== this.host) { this.host = h; this.botTrack = new Track() } return h === this.id }
  say(event, o = {}) { this.count[event === 's' ? 'slow' : event] ??= 0; this.count[event === 's' ? 'slow' : event]++; this.signal(event, { from: this.id, ...o }) }
  announce(o) { this.say('hi', { ...this.me(), ...o }) }
  hear(event, m) {
    if (!m || typeof m.from !== 'string' || m.from.length > 40 || m.from === this.id || (m.to && m.to !== this.id)) return; let p = this.peers.get(m.from); if (p) p.seen = this.now()
    if (event === 'hi') {
      const slot = m.slot | 0, name = clean(m.name), animal = KINDS.includes(m.animal) ? m.animal : 'cat'; if (slot < 1 || slot > 5) return; if (slot === this.me().slot) return this.onRival()
      for (const q of [...this.peers.values()]) if (q.slot === slot && q.id !== m.from) this.drop(q.id)                       // same place, new page: the old one is gone
      if (!p) { p = { id: m.from, track: new Track(), seen: this.now(), born: this.now(), open: false, tries: 0 }; this.peers.set(p.id, p) } const came = !p.name; Object.assign(p, { slot, name: name || NAME[animal][0].toUpperCase() + NAME[animal].slice(1), animal }); came ? this.onPeers(p, true) : this.onPeers()
      if (!m.to && (!m.same || came)) this.announce({ to: p.id }); if (!p.pc && this.rtc) this.id < p.id ? this.offer(p) : this.ask(p); this.last = ''
    } else if (event === 'bye') this.drop(m.from)
    else if (p && event === 'sdp') this.answer(p, m.d, m.n).catch(e => console.warn('link', e.message))
    else if (p && event === 'call') { if (this.rtc && this.id < p.id) this.offer(p) }
    else if (p && event === 's') { if (!p.open) this.take(p, m.d) }
  }
  take(p, d) { if (!Array.isArray(d) || !num(d[0])) return; const s = openMe(d[1]); if (!s) return; p.seen = this.now(); p.track.push(d[0], s, p.seen); if (!(d[0] < p.t)) { p.t = d[0]; p.pos = s; const m = d[3] === 1; if (m !== !!p.mic) { p.mic = m; this.onPeers() } } if (d[2] && !this.isHost && this.host === p.id) { const b = openBot(d[2]); if (b) this.botTrack.push(d[0], b, p.seen) } }
  drop(id) { const p = this.peers.get(id); if (!p) return; this.peers.delete(id); this.unlink(p); this.onPeers(p, false) }
  unlink(p) { p.open = false; clearTimeout(p.again); const c = p.pc; p.pc = p.dc = p.audio = null; if (c) { c.onconnectionstatechange = c.ondatachannel = null; c.close() } }
  // ---- direct links, for movement and for voices: `audio` is there from the start and stays empty until voice.js puts a microphone on it, so nothing has to be agreed again. The page with the smaller id calls, so two never call each other at once; addresses are sent together with the call, in one message ----
  link(p) { this.unlink(p); const c = p.pc = new RTCPeerConnection({ iceServers: ICE, bundlePolicy: 'max-bundle' }); c.onconnectionstatechange = () => { if (p.pc !== c) return; p.open = c.connectionState === 'connected' && p.dc?.readyState === 'open'; if (c.connectionState === 'failed') { this.unlink(p); if (this.id < p.id && p.tries < 4) p.again = setTimeout(() => this.peers.has(p.id) && this.offer(p), 3000 * 3 ** p.tries++) } }; return c }
  wire(p, dc) { p.dc = dc; dc.onopen = () => { if (p.dc === dc) { p.open = true; p.tries = 0; this.last = '' } }; dc.onclose = () => { if (p.dc === dc) p.open = false }; dc.onmessage = e => { if (typeof e.data !== 'string' || e.data.length > 1200) return; let d; try { d = JSON.parse(e.data) } catch { return } d === 'bye' ? this.drop(p.id) : this.take(p, d) } }
  // the other side should call; if it does not (it may think the old link still works, or the call got lost), ask for it
  ask(p, n = 0) { clearTimeout(p.again); p.again = setTimeout(() => { if (this.peers.get(p.id) !== p || p.pc || n > 3) return; this.say('call', { to: p.id }); this.ask(p, n + 1) }, 2000 * 2 ** n) }
  gathered(c) { return c.iceGatheringState === 'complete' ? null : new Promise(r => { const t = setTimeout(r, 1500); c.addEventListener('icegatheringstatechange', () => { if (c.iceGatheringState === 'complete') { clearTimeout(t); r() } }) }) }
  async offer(p) { try { const c = this.link(p), n = p.n = Math.random(); p.audio = c.addTransceiver('audio'); this.wire(p, c.createDataChannel('move', { ordered: false, maxRetransmits: 0 })); await c.setLocalDescription(); await this.gathered(c); if (p.pc === c) this.say('sdp', { to: p.id, n, d: { type: 'offer', sdp: c.localDescription.sdp } }) } catch (e) { console.warn('link', e.message) } }
  async answer(p, d, n) { if (!this.rtc || typeof d?.sdp !== 'string') return
    if (d.type === 'answer') { if (p.pc && p.n === n && p.pc.signalingState === 'have-local-offer') await p.pc.setRemoteDescription({ type: 'answer', sdp: d.sdp }); return } if (d.type !== 'offer' || this.id < p.id) return
    const c = this.link(p); c.ondatachannel = e => this.wire(p, e.channel); await c.setRemoteDescription({ type: 'offer', sdp: d.sdp }); if (p.pc !== c) return; const a = c.getTransceivers().find(t => t.receiver.track.kind === 'audio'); if (a) { a.direction = 'sendrecv'; p.audio = a } await c.setLocalDescription(); await this.gathered(c); if (p.pc === c) this.say('sdp', { to: p.id, n, d: { type: 'answer', sdp: c.localDescription.sdp } }) }
  // ---- 15 times a second to direct links, 3 times a second through the channel for the others; nothing while nobody moves, apart from a sign of life ----
  // `pulse` is called after each picture, so that a position is sent the moment it is worked out, with the time it belongs to; the timer only takes over while nothing is drawn
  pulse() { const now = this.now(); if (now - this.pulsed < FAST * .7) return; this.pulsed = now; this.tick(true) }
  tick(drawn) {
    const now = this.now(); if (!drawn && now - this.pulsed < .3) return; for (const p of [...this.peers.values()]) if (now - p.seen > GONE) this.drop(p.id); if (!this.peers.size) return
    const st = this.state(), t = st.t ?? now, s = packMe(st), b = this.isHost ? packBot(this.bot()) : 0, mic = this.mic() ? 1 : 0, key = JSON.stringify([s, b, mic]), moved = key !== this.last, list = [...this.peers.values()], d = [r3(t), s, ...(mic ? [b, 1] : b ? [b] : [])]
    if (moved || now - this.sent > 1) { let m; for (const p of list) if (p.open && p.dc.bufferedAmount < 4096) try { p.dc.send(m ??= JSON.stringify(d)); this.count.fast++ } catch { p.open = false } this.last = key; this.sent = now }
    if (list.some(p => !p.open && (!this.rtc || now - p.born > 3)) && now - this.slow > (key !== this.lastSlow ? SLOW : 5)) { this.slow = now; this.lastSlow = key; this.say('s', { d }) }
  }
  leave() { clearInterval(this.timer); for (const p of this.peers.values()) if (p.open) try { p.dc.send('"bye"') } catch { } this.say('bye'); for (const id of [...this.peers.keys()]) this.drop(id) }
}
