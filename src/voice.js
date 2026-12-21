// Talking to each other. A voice goes straight from browser to browser over the link that net.js made; nothing is recorded and nothing passes through a server.
// How loud somebody is depends on how far their animal stands from yours. Beyond FAR metres the voice is not even sent, so nobody can listen in from the other side of the campus.
export const NEAR = 3, FAR = 25
const HALF = 8, EVERY = 1 / 15, TALK = .012, HOLD = .35, WAIT = 12, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), num = Number.isFinite, now = () => performance.now() / 1000
// 1 up to three metres, a half at eight, a fifth at fifteen, nothing from twenty-five
export const loud = d => { if (d <= NEAR) return 1; if (!(d < FAR)) return 0; const t = Math.max(0, (d - HALF) / (FAR - HALF)); return (NEAR / d) ** .707 * (1 - t * t * (3 - 2 * t)) }
// -1 is the left ear, 1 the right one; never quite all the way, and in the middle for somebody who stands right beside you
export const side = (ear, x, y) => { const dx = x - ear.x, dy = y - ear.y; return -Math.sin(Math.atan2(dy, dx) - ear.yaw) * .8 * Math.min(1, Math.hypot(dx, dy) / 1.5) }
const WHY = { NotAllowedError: 'Trình duyệt đang chặn mic. Bạn bấm biểu tượng cạnh địa chỉ trang, cho phép mic rồi thử lại.', NotFoundError: 'Không tìm thấy mic nào trên máy này.', NotReadableError: 'Mic đang bị một chương trình khác giữ.', Missing: 'Trình duyệt này không cho trang web dùng mic.' }

export class Voice {
  // ear(): {x, y, yaw} of your animal; note(text): tell the player; changed(): something in the list is different; tick(): 15 times a second, for the green rings
  constructor({ ear, note = () => { }, changed = () => { }, tick = () => { } }) {
    Object.assign(this, { ear, note, changed, tick, room: null, ctx: null, mic: null, asking: false, want: false, told: false, mine: null, talk: false, people: new Map(), saved: new Map(), all: 1 })
    try { const s = JSON.parse(localStorage.getItem('voice')); if (num(s?.all)) this.all = clamp(s.all, 0, 2); for (const [n, v, m] of s?.people ?? []) if (typeof n === 'string' && num(v)) this.saved.set(n, { volume: clamp(v, 0, 2), muted: !!m }) } catch { }
  }
  get on() { return !!this.mic }
  enter(room) { this.leave(); this.room = room; this.timer = setInterval(() => this.update(), EVERY * 1000); if (navigator.userActivation?.hasBeenActive) this.start(); this.update() }
  leave() { if (!this.room) return; this.want = false; this.close(); clearInterval(this.timer); for (const v of this.people.values()) this.unwire(v); this.people.clear(); this.room = null; this.ctx?.suspend(); this.changed() }
  // browsers only play sound after a click, a key or a touch. This is not the sound of the campus: it goes on while the page is hidden, and when the campus is silent
  start() {
    if (!this.room) return; if (this.ctx) { if (this.ctx.state !== 'running') this.ctx.resume().catch(() => { }); return } const C = globalThis.AudioContext ?? globalThis.webkitAudioContext; if (!C) return
    const c = this.ctx = new C(), lim = c.createDynamicsCompressor(); this.out = c.createGain(); this.out.gain.value = this.all; lim.threshold.value = -8; lim.knee.value = 6; lim.ratio.value = 20; lim.attack.value = .003; lim.release.value = .2; this.out.connect(lim).connect(c.destination); this.end = lim
  }

  // ---------- your microphone: off until you turn it on, and given back to the computer as soon as you turn it off ----------
  async toggle() {
    if (!this.room) return; this.start(); this.want = !this.want; if (!this.want) return this.close(); if (this.asking) return; this.asking = true; this.changed(); let s, e
    try { if (!navigator.mediaDevices?.getUserMedia) throw { name: 'Missing' }; s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }) } catch (x) { e = x }
    this.asking = false; const t = s?.getAudioTracks()[0]; if (!this.want || !this.room || !t) { s?.getTracks().forEach(q => q.stop()); if (this.want) { this.want = false; this.note(WHY[e?.name] ?? 'Chưa mở được mic. Bạn thử lại nhé.') } return this.changed() }
    this.mic = t; t.onended = () => { if (this.mic !== t) return; this.want = false; this.close(); this.note('Mic vừa bị ngắt.') }; this.mine = this.meter(s); if (!this.told) { this.told = true; this.note(`Mic đang bật. Ai đứng trong ${FAR} m sẽ nghe được bạn.`) } this.update(); this.changed()
  }
  close() { const t = this.mic; this.mic = null; this.talk = false; if (t) { t.onended = null; this.update(); t.stop() } this.mine?.src.disconnect(); this.mine = null; this.changed() }

  // ---------- the others ----------
  of(p) { let v = this.people.get(p.id); if (!v) this.people.set(p.id, v = { volume: 1, muted: false, ...this.saved.get(p.name), link: null, sent: null, near: false, talk: false, heard: 0, since: null, cut: false, told: false }); return v }
  set(p, o) { const v = this.of(p); if ('volume' in o) v.volume = clamp(+o.volume || 0, 0, 2); if ('muted' in o) v.muted = !!o.muted; this.saved.delete(p.name); if (v.volume !== 1 || v.muted) this.saved.set(p.name, { volume: v.volume, muted: v.muted }); this.save(); this.update(); this.changed() }
  setAll(x) { this.all = clamp(+x || 0, 0, 2); this.out?.gain.setTargetAtTime(this.all, this.ctx.currentTime, .03); this.save() }
  // remembered on this computer only, by name, so that somebody you muted stays muted when they come back
  save() { try { localStorage.setItem('voice', JSON.stringify({ all: this.all, people: [...this.saved].slice(-60).map(([n, s]) => [n, s.volume, s.muted ? 1 : 0]) })) } catch { } }
  meter(stream) { if (!this.ctx) return null; try { const src = this.ctx.createMediaStreamSource(stream), an = this.ctx.createAnalyser(); an.fftSize = 1024; src.connect(an); return { src, an, buf: new Float32Array(1024) } } catch (e) { console.warn('voice', e.message); return null } }
  level(m) { if (!m) return 0; m.an.getFloatTimeDomainData(m.buf); let s = 0; for (const x of m.buf) s += x * x; return Math.sqrt(s / m.buf.length) }
  unwire(v) { if (v.link && v.sent) v.link.sender.replaceTrack(null).catch(() => { }); if (v.m) { v.m.src.disconnect(); v.gain.disconnect(); v.pan.disconnect() } if (v.el) v.el.srcObject = null; v.link = v.m = v.el = v.sent = null; v.talk = false }
  wire(v) {
    const s = new MediaStream([v.link.receiver.track]); v.el = new Audio(); v.el.muted = true; v.el.srcObject = s; v.el.play().catch(() => { })          // Chrome hands a voice from elsewhere to the mixer only while an element plays it too
    if (!(v.m = this.meter(s))) return; const c = this.ctx; v.gain = c.createGain(); v.gain.gain.value = 0; v.gain.channelCount = 1; v.gain.channelCountMode = 'explicit';          // one channel in, so that somebody beside you is as loud as somebody in front of you
    v.pan = c.createStereoPanner(); v.m.src.connect(v.gain).connect(v.pan).connect(this.out)
  }
  glide(a, to, k) { if (Math.abs((a.goal ?? 1e9) - to) < .003) return; a.goal = to; a.setTargetAtTime(to, this.ctx.currentTime, k) }
  update() {
    const room = this.room, t = now(); if (!room) return; const ear = this.ear(); let news = false
    for (const [id, v] of this.people) if (!room.peers.has(id)) { this.unwire(v); this.people.delete(id) }
    for (const p of room.peers.values()) {
      const v = this.of(p), link = p.audio ?? null; if (v.link !== link) { this.unwire(v); v.link = link } if (link && !v.m && this.ctx) this.wire(v)
      const d = v.d = p.pos ? Math.hypot(p.pos.x - ear.x, p.pos.y - ear.y) : Infinity; v.near = d < (v.near ? FAR : FAR - .5)
      const send = p.open && v.near ? this.mic : null; if (link && v.sent !== send) { v.sent = send; link.sender.replaceTrack(send).catch(() => { if (v.link === link) v.sent = undefined }) }
      if (v.m) { this.glide(v.gain.gain, v.muted ? 0 : loud(d) * v.volume * Math.SQRT2, v.muted ? .02 : .08); if (p.pos) this.glide(v.pan.pan, side(ear, p.pos.x, p.pos.y), .08); if (this.level(v.m) > TALK) v.heard = t } v.talk = !!v.m && t - v.heard < HOLD
      // two networks that do not let each other in: say so, instead of leaving you talking to nobody
      const fine = p.open && link; v.since = fine ? null : v.since ?? t; const cut = !fine && t - v.since > WAIT; if (cut !== v.cut) { v.cut = cut; news = true } if (cut && !v.told && (this.on || p.mic)) { v.told = true; this.note(`Mạng không cho bạn và ${p.name} nối thẳng, nên hai người chưa nghe được nhau.`) }
    }
    if (this.mine && this.level(this.mine) > TALK) this.said = t; this.talk = this.on && t - (this.said ?? 0) < HOLD; if (news) this.changed(); this.tick()
  }
  // what to say about somebody in the list
  state(p) { const v = this.of(p); return v.cut ? 'mạng chặn, không nghe được' : !p.open || !v.link ? 'đang nối giọng nói' : !v.near ? 'đứng xa, không nghe được' : '' }
}
