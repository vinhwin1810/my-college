// Recorded: the forest in the background and paws on grass (public/snd, made by tools/sounds.mjs). Computed: the bell in the Nott, dry leaves, gravel, the little bell on the collar.
// How loud each thing is. Everything is meant to stay soft; change it here.
export const LEVEL = { ambience: .55, walk: .30, run: .36, leaf: .10, gravel: .09, bell: .070, collar: .006 }
const SLOT = .36, TAKES = 12, FADE = 5
const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a)
// a step on leaves or gravel is a handful of tiny cracks; how many, how sharp and how low decides which
export function stepSamples(kind, rate, rand = Math.random) {
  const K = { leaf: { len: .17, n: 34, d: [.0012, .007], lo: .32, body: .10 }, gravel: { len: .12, n: 46, d: [.0008, .0035], lo: .62, body: .22 } }[kind], N = Math.ceil(K.len * rate), o = new Float32Array(N)
  for (let c = 0; c < K.n; c++) { const at = Math.pow(rand(), 1.5) * (N * .82) | 0, d = (K.d[0] + rand() * (K.d[1] - K.d[0])) * rate, amp = .25 + rand() ** 3; let y = 0, z = 0; for (let i = 0; i < d * 6 && at + i < N; i++) { const w = rand() * 2 - 1; y += (w - y) * K.lo * (.6 + .8 * (c % 5) / 5); z += (y - z) * .05; o[at + i] += (y - z) * amp * Math.exp(-i / d) } }
  let b = 0; for (let i = 0; i < N; i++) { b += ((rand() * 2 - 1) - b) * .03; o[i] = (o[i] + b * K.body * 6 * Math.exp(-i / (rate * .018))) * Math.min(1, i / 40, (N - i) / 400) } let m = 0; for (const v of o) m = Math.max(m, Math.abs(v)); return o.map(v => v / m * .9)
}
export const BELL = [[.5, .55, 11], [1, .9, 8], [1.183, .62, 6], [1.506, .30, 4.2], [2, 1, 5.5], [2.514, .28, 2.6], [2.662, .24, 2.2], [3.011, .34, 1.9], [4.166, .20, 1.1], [5.433, .12, .7]]
export class Sound {
  constructor() { this.on = true; this.ctx = null; this.next = 7; this.buf = {} }
  // browsers only allow sound after a click, a key or a touch
  start() { if (this.ctx) { if (this.ctx.state !== 'running' && this.on && !document.hidden) this.ctx.resume(); return } const C = globalThis.AudioContext ?? globalThis.webkitAudioContext; if (!C) return; const c = this.ctx = new C(); this.out = c.createGain(); this.out.gain.value = 0; const lim = this.master = c.createDynamicsCompressor(); lim.threshold.value = -10; this.out.connect(lim).connect(c.destination); this.build(c); this.out.gain.setTargetAtTime(this.on ? .9 : 0, c.currentTime, .6); c.resume?.(); document.addEventListener('visibilitychange', () => document.hidden ? c.suspend() : this.on && c.resume()) }
  set(on) { this.on = on; if (!on && !this.ctx) return; this.start(); this.out?.gain.setTargetAtTime(on ? .9 : 0, this.ctx.currentTime, .12) }
  build(c) {
    const R = c.sampleRate, node = (f, q, type = 'bandpass') => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b }, gain = v => { const g = c.createGain(); g.gain.value = v; return g }
    this.amb = gain(LEVEL.ambience); this.amb.connect(this.out); this.load(c).catch(e => console.warn('sound', e))
    // open-air echo for the bell
    const ir = c.createBuffer(2, R * 3.2, R); for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let y = 0; for (let i = 0; i < d.length; i++) { const t = i / R; y += ((Math.random() * 2 - 1) - y) * (.35 * Math.exp(-t * .9) + .04); d[i] = y * Math.exp(-t * 2.1) * (t < .035 ? .15 : 1) } } const rv = c.createConvolver(); rv.buffer = ir; this.wet = gain(.5); this.bellIn = gain(1); this.bellPan = c.createStereoPanner?.() ?? gain(1); this.bellTone = node(5200, .3, 'lowpass'); this.bellIn.connect(this.bellTone).connect(this.bellPan).connect(this.out); this.bellTone.connect(rv).connect(this.wet).connect(this.out)
    for (const k of ['leaf', 'gravel']) this.buf[k] = Array.from({ length: 7 }, () => { const d = stepSamples(k, R), b = c.createBuffer(1, d.length, R); b.copyToChannel(d, 0); return b })
  }
  // the recordings arrive after the page is already playable
  async load(c) {
    const get = async f => { const r = await fetch('snd/' + f); if (!r.ok) throw Error(f + ' ' + r.status); const b = await r.arrayBuffer(); return new Promise((ok, no) => c.decodeAudioData(b, ok, no)) }
    const cut = get('steps.flac').then(b => { const n = Math.round(SLOT * b.sampleRate), d = b.getChannelData(0); ['paw', 'foot'].forEach((k, q) => { this.buf[k] = Array.from({ length: TAKES }, (_, i) => { const o = c.createBuffer(1, n, b.sampleRate); o.copyToChannel(d.subarray((q * TAKES + i) * n, (q * TAKES + i + 1) * n), 0); return o }) }) })
    this.forest = await get('ambience.mp3'); this.again(c.currentTime + .05, Math.random() * 40); await cut
  }
  // the forest plays forever: before one pass ends the next one fades in over it
  again(at, from) { const c = this.ctx, s = c.createBufferSource(), g = c.createGain(), end = this.forest.duration - .1, n = 24, up = new Float32Array(n), dn = new Float32Array(n); for (let i = 0; i < n; i++) { up[i] = Math.sin(i / (n - 1) * Math.PI / 2); dn[i] = Math.cos(i / (n - 1) * Math.PI / 2) } s.buffer = this.forest; g.gain.setValueCurveAtTime(up, at, FADE); const stop = at + end - from; g.gain.setValueCurveAtTime(dn, stop - FADE, FADE); s.connect(g).connect(this.amb); s.start(at, from); s.stop(stop); this.turn = stop - FADE }
  play(kind, vol, rate = 1, pan = 0) { if (!this.ctx || !this.on || vol < .003 || !this.buf[kind]) return; const c = this.ctx, s = c.createBufferSource(), g = c.createGain(), l = this.buf[kind]; s.buffer = l[Math.random() * l.length | 0]; s.playbackRate.value = rate * rnd(.86, 1.16); g.gain.value = vol * rnd(.75, 1.1); let o = s.connect(g); if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); o = o.connect(p) } o.connect(this.out); s.start() }
  // leaves 0..1 = how many lie here, path = on the gravel, run 0..1 = walking .. running, force 0..1
  step(leaves, path, force, { run = 0, rate = 1, pan = 0 } = {}) {
    if (path) this.play('gravel', LEVEL.gravel * force, rate, pan); else { this.play('paw', LEVEL.walk * force * (1 - run * .65), rate, pan); this.play('foot', LEVEL.run * force * run, rate * 1.12, pan) }
    this.play('leaf', LEVEL.leaf * force * Math.max(0, leaves - .25) * (path ? .6 : 1), rate, pan)
  }
  jingle(v) { if (!this.ctx || !this.on) return; const c = this.ctx, t = c.currentTime; for (const [f, a] of [[4180, 1], [5630, .6], [7340, .4]]) { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = f * rnd(.992, 1.008); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * a, t + .002); g.gain.exponentialRampToValueAtTime(1e-5, t + rnd(.10, .22)); o.connect(g).connect(this.out); o.start(t); o.stop(t + .25) } }
  strike(at, f0 = 164.8, vol = LEVEL.bell) { const c = this.ctx; for (const [r, a, d] of BELL) for (const u of [-.35, .35]) { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = f0 * r + u; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol * a * .5, at + .004); g.gain.exponentialRampToValueAtTime(vol * a * 1e-4, at + d); o.connect(g).connect(this.bellIn); o.start(at); o.stop(at + d) } }
  // called every frame with the listener's place relative to the Nott
  tick(dt, dist, side, high) { const c = this.ctx; if (!c || c.state !== 'running') return; const t = c.currentTime; if (this.forest && t > this.turn - 1) this.again(Math.max(t, this.turn), 0); this.amb.gain.setTargetAtTime(LEVEL.ambience * (high ? 1.25 : 1), t, .8)
    this.next -= dt; const v = 1 / (1 + dist / 34); this.bellIn.gain.setTargetAtTime(v, t, .2); this.bellTone.frequency.setTargetAtTime(1400 + 4600 * v, t, .3); this.bellPan.pan?.setTargetAtTime(side * .7, t, .15); if (this.next < 0) { const n = 3 + (Math.random() * 3 | 0); for (let i = 0; i < n; i++) this.strike(t + .1 + i * 2.7); this.next = n * 2.7 + rnd(70, 115); this.rings = (this.rings ?? 0) + 1 } }
}
