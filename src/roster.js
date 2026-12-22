// The list of people you play with: their animal, a green ring while they talk, a crossed-out microphone, and how loud you want to hear them.
import { NAME } from './animal.js'
import cat from './img/cat.webp'
import dog from './img/dog.webp'
import squirrel from './img/squirrel.webp'
const PIC = { cat, dog, squirrel }, el = (tag, o = {}, ...kids) => { const e = Object.assign(document.createElement(tag), o); e.append(...kids); return e }, icon = d => { const t = document.createElement('template'); t.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`; return t.content.firstChild }, pct = v => Math.round(v * 100) + '%'
const MIC = '<path d="M9 6.500a3 3 0 0 1 6 0v5a3 3 0 0 1-6 0zM5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v3"/>', CUT = '<path d="M4 4l16 16"/>', EAR = '<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z"/>'
// a slider from silent to twice as loud. The keys belong to the animal again as soon as you let go
export function slider(input, out, get, set) { Object.assign(input, { type: 'range', min: 0, max: 200, step: 5 }); const show = v => { out.textContent = pct(v); input.style.setProperty('--at', v * 50 + '%'); input.setAttribute('aria-valuetext', pct(v)) }; input.addEventListener('input', () => { set(input.value / 100); show(input.value / 100) }); input.addEventListener('pointerup', () => document.getElementById('c')?.focus({ preventScroll: true })); return () => { const v = get(); if (Math.abs(input.value / 100 - v) > .004 || !out.textContent) input.value = v * 100; show(v) } }
export function roster(list, voice) {
  const rows = new Map(); let mine
  const row = p => {
    const me = !p, name = el('b'), sub = el('span'), pic = el('img', { width: 40, height: 40, alt: '' }), off = icon(MIC + CUT), li = el('li', {}, pic, el('div', {}, name, sub), off); off.classList.add('off'); const r = { li, name, sub, pic, off }; if (me) return r
    const mute = el('button', { type: 'button', className: 'mute' }, icon(EAR + '<path class="w" d="M15.500 9a4 4 0 0 1 0 6M18 6.500a7.500 7.500 0 0 1 0 11"/><path class="x" d="M16 9.500l5 5M21 9.500l-5 5"/>')), input = el('input'), out = el('output'); mute.onclick = () => voice.set(r.p, { muted: !voice.of(r.p).muted }); r.show = slider(input, out, () => voice.of(r.p).volume, v => voice.set(r.p, { volume: v })); li.append(mute, el('label', { className: 'vol' }, input, out)); return Object.assign(r, { mute, input })
  }
  const text = (e, t) => { if (e.textContent !== t) e.textContent = t }, common = (r, name, animal, mic) => { text(r.name, name); if (r.animal !== animal) { r.animal = animal; r.pic.src = PIC[animal] } r.off.style.display = mic ? 'none' : ''; r.li.setAttribute('aria-label', `${name}, ${NAME[animal]}, ${mic ? 'mic đang bật' : 'mic đang tắt'}`) }
  return {
    // rows stay the same elements, so a slider you hold does not slip away when somebody comes in
    draw(room, me) {
      list.hidden = !room; if (!room) { rows.clear(); mine = null; return list.replaceChildren() } mine ??= row(); common(mine, me.name, me.animal, voice.on); text(mine.sub, `Bạn, ${NAME[me.animal]}`)
      for (const id of rows.keys()) if (!room.peers.has(id)) { rows.get(id).li.remove(); rows.delete(id) }
      for (const p of room.peers.values()) { let r = rows.get(p.id); if (!r) rows.set(p.id, r = row(p)); r.p = p; common(r, p.name, p.animal, p.mic); const v = voice.of(p); r.show(); r.li.classList.toggle('muted', v.muted); r.mute.setAttribute('aria-pressed', v.muted); r.mute.setAttribute('aria-label', `${v.muted ? 'Nghe lại' : 'Không nghe'} ${p.name}`); r.input.setAttribute('aria-label', `Âm lượng của ${p.name}`) }
      const want = [mine, ...[...room.peers.values()].sort((a, b) => a.slot - b.slot).map(p => rows.get(p.id))].map(r => r.li); want.forEach((e, i) => { if (list.children[i] !== e) list.insertBefore(e, list.children[i] ?? null) }); this.tick()
    },
    // the rings, and what is in the way of hearing each other
    tick() { if (mine) mine.li.classList.toggle('talk', voice.talk); for (const r of rows.values()) { r.li.classList.toggle('talk', voice.of(r.p).talk); const s = voice.state(r.p), a = NAME[r.p.animal]; text(r.sub, a[0].toUpperCase() + a.slice(1) + (s ? ', ' + s : '')) } }
  }
}
