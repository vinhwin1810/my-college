// Signing in, choosing an animal, getting one of the five places, and the panel for all of it. Clerk knows who you are, Supabase keeps the profile and the places, net.js does the playing.
import { KEYS } from './keys.js'
import { NAME, animalOf } from './animal.js'
import { Room } from './net.js'
import { Voice } from './voice.js'
import { roster, slider } from './roster.js'
import { typing } from './typing.js'
const $ = id => document.getElementById(id), BEAT = 25e3, TEND = 10e3, RETRY = 6e3, AWAY = 5 * 60e3, script = (src, attrs = {}) => new Promise((ok, no) => { const s = Object.assign(document.createElement('script'), { src, async: true, crossOrigin: 'anonymous', onload: ok, onerror: () => no(Error('script ' + src)) }); for (const k in attrs) s.setAttribute(k, attrs[k]); document.head.append(s) })
export function together({ setAnimal, state, bot, ear = () => { const s = state(); return { x: s.x, y: s.y, yaw: s.heading } } }) {
  const T = { room: null, slot: null, status: 'off', start }, tab = crypto.randomUUID(); let clerk, db, channel, profile, user, token = '', minted = 0, holder, asking, loading, beat, tend, mute = 0, tries = 0, retune, retry, away, busy = 0, closing, noteT
  if (!KEYS.clerk || !KEYS.supabaseUrl || !KEYS.supabaseKey) return Object.assign(T, { start() { } }); Object.defineProperty(T, 'name', { get: () => user && profile?.name })
  // ---------- talking: the button, the key V, the list and its sliders ----------
  const mic = $('mic'), voice = T.voice = new Voice({ ear, note: t => note(t), changed: () => draw(), tick: () => { mic.classList.toggle('talk', voice.talk); if (!panel.hidden) people.tick() } }), people = roster($('plist'), voice), loudness = slider($('vall'), $('vallout'), () => voice.all, v => voice.setAll(v))
  mic.onclick = () => { voice.toggle(); $('c')?.focus({ preventScroll: true }) }; addEventListener('keydown', e => { if (e.code === 'KeyV' && T.room && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey && !typing(e)) voice.toggle() })
  for (const n of ['pointerup', 'touchend', 'click', 'keydown']) addEventListener(n, () => voice.start(), { capture: true, passive: true })
  const btn = $('friends'), panel = $('party'), form = $('pform'), open = v => { if (v && profile) fill(profile); if (v) $('pedit').open = !T.room; panel.hidden = !v; btn.setAttribute('aria-expanded', v); if (v) { $('keys').hidden = true; $('help').setAttribute('aria-expanded', false) } else if (profile) setAnimal(profile.animal) }, show = (status, text) => { const news = text && text !== T.text && ['full', 'lost', 'elsewhere'].includes(status); T.status = status; T.text = text; draw(); if (news) note(text) },
    note = t => { $('hint').classList.add('off'); $('note').textContent = t; $('note').classList.add('on'); clearTimeout(noteT); noteT = setTimeout(() => $('note').classList.remove('on'), 6000) }
  // ---------- what the panel says ----------
  function draw() {
    const n = T.room ? T.room.peers.size + 1 : 0, first = T.status === 'pick'; btn.lastElementChild.textContent = !user ? 'Chơi cùng bạn' : T.status === 'in' ? `Đang chơi ${n}/5` : T.status === 'full' ? 'Đang chờ chỗ' : T.status === 'joining' ? 'Đang vào' : 'Chơi cùng bạn'; btn.dataset.n = T.status === 'in' ? n : ''; btn.setAttribute('aria-label', btn.lastElementChild.textContent)
    $('ptitle').textContent = first ? `Bạn là một con ${NAME[animalOf(mail())]}` : 'Chơi cùng bạn'; $('pmsg').textContent = T.text ?? ''; $('psave').textContent = first ? 'Vào chơi' : 'Lưu'; $('psave').disabled = !!busy; $('pagain').hidden = !['lost', 'elsewhere'].includes(T.status)
    people.draw(T.room, profile); $('pall').hidden = n < 2; loudness(); $('pedit').classList.toggle('fold', !!T.room); if (!T.room) $('pedit').open = true
    mic.hidden = !T.room; document.body.classList.toggle('playing', !!T.room); mic.setAttribute('aria-pressed', voice.on); mic.classList.toggle('wait', voice.asking); { const l = voice.asking ? 'Đang mở mic' : voice.on ? 'Tắt mic' : 'Bật mic'; mic.setAttribute('aria-label', l); mic.title = l + ' (V)' }
  }
  const mail = () => user?.primaryEmailAddress?.emailAddress ?? user?.id ?? '', fill = p => { form.animal.value = p.animal; form.pname.value = p.name }
  // ---------- signing in ----------
  async function load() {
    const host = atob(KEYS.clerk.split('_')[2]).replace(/\$$/, ''), base = `https://${host}/npm/@clerk`, [{ viVN }, { createClient }] = await Promise.all([import('@clerk/localizations/vi-VN'), import('@supabase/supabase-js'), script(base + '/ui@1/dist/ui.browser.js'), script(base + '/clerk-js@6/dist/clerk.browser.js', { 'data-clerk-publishable-key': KEYS.clerk })])
    clerk = window.Clerk; await clerk.load({ ui: { ClerkUI: window.__internal_ClerkUICtor }, localization: viVN, appearance: { variables: { colorPrimary: '#f0a35c', colorPrimaryForeground: '#231a14', colorBackground: '#2d211a', colorForeground: '#f7efe4', colorMutedForeground: '#d9c9b4', colorNeutral: '#f7efe4', colorInput: '#1f1611', colorInputForeground: '#f7efe4', borderRadius: '10px' } } })
    // Supabase accepts the Clerk session itself, so there is no second account and no second password
    db = createClient(KEYS.supabaseUrl, KEYS.supabaseKey, { accessToken: async () => pass() })
    clerk.addListener(({ user: u }) => { if (u === undefined || u?.id === user?.id) return; u ? enter(u) : exit() })
  }
  // A Clerk session token lives for one minute, and Supabase closes the live channel the moment it runs out. Clerk's own getToken() may hand out one with a few seconds left, so ask for a new one after 25 seconds.
  function pass() { const s = clerk.session; if (!s) { holder = null; return token = '' } if (holder === s.id && token && Date.now() - minted < 25e3) return token; if (asking?.id === s.id) return asking.p
    const at = Date.now(), a = asking = { id: s.id }; return a.p = s.getToken({ skipCache: true }).then(t => { if (clerk.session?.id === s.id) { holder = s.id; minted = at; token = t ?? '' } return t ?? '' }, e => { if (holder === s.id && token) return token; throw e }).finally(() => { if (asking === a) asking = null }) }
  function start() { btn.hidden = false; draw(); loading ??= load().catch(e => { loading = null; console.error(e); throw e }); return loading.catch(() => { }) }
  async function enter(u) { user = u; show('loading', 'Đang mở hồ sơ của bạn'); const { data, error } = await db.from('players').select('name,animal').maybeSingle(); if (user !== u) return
    if (error) { console.error(error); return show('lost', 'Chưa đọc được hồ sơ của bạn. Bạn thử lại nhé.') }
    if (data) { profile = data; fill(data); setAnimal(data.animal); return join() }
    const animal = animalOf(mail()); fill({ animal, name: (u.firstName ?? u.username ?? '').slice(0, 20) }); setAnimal(animal); show('pick', `Con ${NAME[animal]} này đi với email của bạn. Bạn có thể đổi bây giờ hoặc lúc khác.`); open(true); form.pname.focus() }
  function exit() { leave(); user = profile = null; setAnimal('cat'); open(false); show('out', '') }
  // ---------- one of the five places ----------
  async function join() {
    clearTimeout(retry); await closing; if (!profile || T.room) return; if (document.hidden) { retry = setTimeout(join, RETRY); return } const who = user; show(T.status === 'full' ? 'full' : 'joining', T.status === 'full' ? T.text : 'Đang vào chỗ')
    const { data: slot, error } = await db.rpc('join_campus', { p_tab: tab }); if (user !== who || T.room) return; if (error) { console.error(error); return show('lost', 'Chưa vào chơi chung được. Bạn vẫn chơi một mình được.') }
    if (!slot) { retry = setTimeout(join, RETRY); return show('full', 'Đủ 5 người rồi. Có người ra là bạn vào ngay, trong lúc chờ bạn cứ chơi một mình.') }
    await db.realtime.setAuth(); if (user !== who || T.room) return          // the live channel is private: it needs the session before it is joined
    T.slot = slot; const room = T.room = new Room({ id: tab, signal: (event, payload) => { if (channel?.state === 'joined') channel.send({ type: 'broadcast', event, payload }) }, me: () => ({ name: profile.name, animal: profile.animal, slot: T.slot }), state, bot, mic: () => voice.on, onPeers: (p, came) => { if (p) note(`${p.name} vừa ${came ? 'vào' : 'ra'}`); draw() }, onRival: keep })
    voice.enter(room); tries = mute = 0; tune(room); beat = setInterval(keep, BEAT); tend = setInterval(() => { db.realtime.setAuth().catch(() => { }); if (channel?.state === 'joined') mute = 0; else if (++mute > 2) { mute = 0; again(room) } }, TEND)
  }
  // the live channel. The service may close it at any time (a restart, a session that ran out while the computer slept): then it is opened again, and direct links between players just go on
  function tune(room) {
    const ch = channel = db.channel('campus', { config: { private: true, broadcast: { self: false } } }); ch.on('broadcast', { event: '*' }, m => room.hear(m.event, m.payload)).subscribe((s, e) => { if (T.room !== room || channel !== ch) return; if (s === 'SUBSCRIBED') { tries = mute = 0; show('in', ''); return room.announce() }
      console.warn('channel', s, e?.message ?? ''); if (!room.peers.size) show('joining', 'Đang nối với những người khác'); if (s === 'CLOSED') { clearTimeout(retune); retune = setTimeout(() => again(room), Math.min(15e3, 400 * 2 ** tries++)) } }) }
  async function again(room) { if (T.room !== room) return; const old = channel; channel = null; if (old) await db.removeChannel(old).catch(() => { }); await keep(); if (T.room !== room || channel) return; await db.realtime.setAuth(); if (T.room === room && !channel) tune(room) }
  // still here? An empty answer means the place is gone: taken over by another window of yours, or given away after a long silence
  async function keep() { const room = T.room; if (!room) return; const { data, error } = await db.from('seats').update({ tab }).eq('tab', tab).select('slot'); if (error || T.room !== room) return; if (data.length) { const { data: all } = await db.from('seats').select('slot'); if (T.room === room && all?.length > room.peers.size + 1) room.announce(); return }          // more places taken than people seen: somebody missed a greeting
    leave(); const { data: other } = await db.from('seats').select('slot').eq('user_id', user?.id ?? '').maybeSingle(); if (!user) return; other ? show('elsewhere', 'Bạn đang chơi ở một cửa sổ khác. Ở đây bạn chơi một mình.') : join() }
  function leave(free) { clearTimeout(retry); clearTimeout(retune); clearInterval(beat); clearInterval(tend); const r = T.room, c = channel; T.room = T.slot = null; if (!r) return closing; r.onPeers = draw; voice.leave(); r.leave(); channel = null; draw(); return closing = (async () => { if (free) await db.from('seats').delete().eq('tab', tab); await new Promise(ok => setTimeout(ok, 250)); if (c) await db.removeChannel(c) })().catch(e => console.warn(e)) }
  // closing the page gives the place back at once; the normal client cannot finish a request then
  const goodbye = () => { if (!T.room) return; T.room.onPeers = () => { }; T.room.leave(); T.room = null; voice.leave(); clearInterval(beat); clearInterval(tend); clearTimeout(retune); fetch(`${KEYS.supabaseUrl}/rest/v1/seats?tab=eq.${tab}`, { method: 'DELETE', keepalive: true, headers: { apikey: KEYS.supabaseKey, authorization: 'Bearer ' + token } }).catch(() => { }) }
  addEventListener('pagehide', goodbye); addEventListener('pageshow', e => { if (e.persisted && profile) location.reload() })
  // out of sight for five minutes: somebody else may have the place
  document.addEventListener('visibilitychange', () => { clearTimeout(away); if (!document.hidden && T.room) { const r = T.room; keep().then(() => T.room === r && r.announce()) } if (document.hidden) { if (T.room) away = setTimeout(() => { leave(true); show('away', '') }, AWAY) } else if (T.status === 'away' || T.status === 'full') join() })
  // ---------- the panel ----------
  btn.onclick = async () => { if (!user) { try { await start(); await loading } catch { panel.hidden = false; form.hidden = true; $('pmsg').textContent = 'Chưa mở được phần đăng nhập. Bạn kiểm tra mạng rồi thử lại nhé.'; return } form.hidden = false; if (!user) return clerk.openSignIn({ withSignUp: true, fallbackRedirectUrl: location.href, signUpFallbackRedirectUrl: location.href }) } open(panel.hidden) }
  form.addEventListener('change', e => { if (e.target.name === 'animal') setAnimal(form.animal.value) })          // the animal on screen is the preview
  form.addEventListener('submit', async e => { e.preventDefault(); const p = { name: form.pname.value.replace(/\s+/g, ' ').trim().slice(0, 20), animal: form.animal.value }; if (!p.name) return form.pname.focus(); busy = 1; draw(); const { error } = await db.from('players').upsert({ email: mail().slice(0, 254), ...p }, { onConflict: 'user_id' }); busy = 0; if (!user) return
    if (error) { console.error(error); return show(T.status, 'Chưa lưu được. Bạn thử lại nhé.') } const old = profile; profile = p; setAnimal(p.animal); open(false); $('c').focus({ preventScroll: true }); if (T.room) { T.room.announce({ same: 1 }); show('in', '') } else if (!old || T.status !== 'full') join(); else draw() })
  $('pclose').onclick = () => open(false); $('pagain').onclick = () => profile ? join() : enter(user); $('pacc').onclick = () => clerk.openUserProfile(); $('pout').onclick = async () => { await leave(true); await clerk.signOut({ redirectUrl: location.href }) }
  addEventListener('keydown', e => { if (e.code === 'Escape' && !panel.hidden) open(false) })
  return T
}
