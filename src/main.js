import * as THREE from 'three'
import { BlendFunction, BloomEffect, Effect, EffectComposer, EffectPass, RenderPass } from 'postprocessing'
import { LITE, SKY_ROT, SUN, bytes, clear, collide, floorAt, height, pathSD, loadBin, loadTex, onProgress, setTotal } from './world.js'
import { HERD, TEX, U, building, ground, noise3D } from './materials.js'
import { buildGrass, buildLeaves, buildProps, buildTrees } from './nature.js'
import { Controls, typing } from './controls.js'
import { Cat, Squirrel, animalShadows } from './animals.js'
import { Brain } from './squirrel.js'
import { Body } from './player.js'
import { follow } from './net.js'
import { together } from './together.js'
import { NAME } from './animal.js'
import { LEVEL, Sound } from './sound.js'
import { touchControls } from './touch.js'
const $ = id => document.getElementById(id), qs = new URLSearchParams(location.search), say = t => { $('msg').textContent = t; return new Promise(r => setTimeout(r, 0)) }
onProgress.fn = p => { $('bar').style.transform = `scaleX(${p})`; $('pct').textContent = Math.round(p * 100) + '%' }
LITE.on = qs.has('lite') ? qs.get('lite') !== '0' : matchMedia('(pointer:coarse)').matches && Math.min(screen.width, screen.height) < 1100
async function start() {
  const renderer = new THREE.WebGLRenderer({ canvas: $('c'), antialias: false, powerPreference: 'high-performance' }); renderer.toneMapping = THREE.NoToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false; renderer.info.autoReset = false
  // haze: same curve as the Blender compositor, then the ground dissolves into the horizon
  THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\nvarying float vFogDepth;\n#endif'; THREE.ShaderChunk.fog_pars_fragment = '#ifdef USE_FOG\nvarying float vFogDepth;\nuniform vec3 fogColor;uniform float fogNear;uniform float fogFar;\n#endif'
  THREE.ShaderChunk.fog_fragment = '#ifdef USE_FOG\n{float m=clamp((vFogDepth-50.)/420.,0.,1.);gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(.62,.52,.46),m*(1.-m)*.5);gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,smoothstep(230.,430.,vFogDepth));}\n#endif'
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, .12, 900); scene.fog = new THREE.Fog(new THREE.Color(.34, .27, .15), 1, 2)
  const man = await (await fetch('data/manifest.json')).json(); setTotal(man.total); const bin = {}, tex = async (n, f, o) => { TEX[n] = await loadTex('tex/' + f, o) }
  const list = { trees: null, props: null }
  await Promise.all([...['nott', 'college', 'jac0', 'jac1', 'isl0', 'isl1', 'sml0', 'sml1', 'lamp', 'bench', 'cat', 'nose', 'squirrel'].map(async n => { bin[n] = await loadBin(n) }), ...['trees', 'props'].map(async n => { list[n] = JSON.parse(new TextDecoder().decode(await bytes(`data/${n}.json`))) }),
    ...man.tex.filter(f => f.endsWith('.avif')).map(f => tex(f.slice(0, -5), f, { srgb: f.endsWith('_d.avif') })), ...['jac', 'isl', 'sml'].map(k => tex(k + '_leaf', k + '_leaf.webp', { srgb: true, aniso: 4 })), tex('sky', 'sky.webp', { mip: false }), tex('impostors', 'impostors.webp', { repeat: false }),
    (async () => { U.tLM.value = await loadTex('data/ground_light.png', { repeat: false }) })()])
  await say('Đang dựng cảnh'); U.tN.value = noise3D()
  // ---------- sky, reflections, sun ----------
  const skyMat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { t: { value: TEX.sky }, uG: { value: 1 } }, vertexShader: 'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position=p.xyww;}',
    fragmentShader: `uniform sampler2D t;uniform float uG;varying vec3 d;void main(){vec3 n=normalize(d);float a=atan(-n.z,n.x)+${SKY_ROT.toFixed(5)},u=.5-a/6.2831853,v=.5+asin(clamp(n.y,-1.,1.))/3.14159265;vec3 c=texture2D(t,vec2(u,max((v*4096.-1792.)/2304.,.002))).rgb;c=c*c*8.*.72*uG;c=mix(c,vec3(.34,.27,.15)*uG/1.48,smoothstep(-.004,-.075,n.y));gl_FragColor=vec4(c,1.);}` })
  const sky = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), skyMat); sky.frustumCulled = false; sky.renderOrder = -10; const es = new THREE.Scene(); es.add(sky); const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(es, 0, .1, 100).texture; pm.dispose(); skyMat.uniforms.uG.value = 1.48; scene.add(sky)
  const sun = new THREE.DirectionalLight(new THREE.Color(1, .58, .28), 17); sun.castShadow = true; sun.target.position.set(-20, 0, 0); sun.position.copy(SUN).multiplyScalar(260).add(sun.target.position); const sc = sun.shadow; sc.mapSize.set(LITE.on ? 4096 : 8192, LITE.on ? 2048 : 4096); Object.assign(sc.camera, { left: -128, right: 128, top: 64, bottom: -26, near: 40, far: 480 }); sc.bias = LITE.on ? -.0004 : -.0002; sc.normalBias = LITE.on ? .09 : .05; sc.radius = 1.4; scene.add(sun, sun.target)
  // ---------- campus ----------
  // the two college ranges are drawn separately so the one behind the camera costs nothing
  const half = (g, s) => { const p = g.attributes.position, I = g.index.array, out = [], r = new THREE.BufferGeometry(); for (const k in g.attributes) r.setAttribute(k, g.attributes[k]); for (const { start, count, materialIndex } of g.groups) { const a = out.length; for (let i = start; i < start + count; i += 3) if ((p.getZ(I[i]) < 0) === s) out.push(I[i], I[i + 1], I[i + 2]); r.addGroup(a, out.length - a, materialIndex) } r.setIndex(new THREE.BufferAttribute(new Uint32Array(out), 1)); r.boundingSphere = new THREE.Sphere(new THREE.Vector3(11, 8, s ? -51 : 51), 68); return r }
  const walls = bin.college.groups.map(building); for (const [g, mats] of [[bin.nott.geo, bin.nott.groups.map(building)], [half(bin.college.geo, true), walls], [half(bin.college.geo, false), walls]]) { const m = new THREE.Mesh(g, mats); m.castShadow = m.receiveShadow = true; m.material.forEach(x => { x.shadowSide = THREE.DoubleSide }); scene.add(m) }
  const gg = new THREE.PlaneGeometry(300, 220, 300, 220); gg.rotateX(-Math.PI / 2); const gp = gg.attributes.position; for (let i = 0; i < gp.count; i++) { const x = gp.getX(i) - 15, z = gp.getZ(i); gp.setXYZ(i, x, Math.abs(z) < 105 && Math.abs(x + 15) < 145 ? height(x, -z) : 0, z) } gg.computeVertexNormals()
  const gm = ground(), lawn = new THREE.Mesh(gg, gm); lawn.receiveShadow = true; lawn.frustumCulled = false; scene.add(lawn)
  const rim = new THREE.Shape([[-500, -500], [500, -500], [500, 500], [-500, 500]].map(p => new THREE.Vector2(...p))); rim.holes.push(new THREE.Path([[-165, -110], [-165, 110], [135, 110], [135, -110]].map(p => new THREE.Vector2(...p)))); const rg = new THREE.ShapeGeometry(rim); rg.rotateX(-Math.PI / 2); const outer = new THREE.Mesh(rg, gm); outer.receiveShadow = false; scene.add(outer)
  const trees = buildTrees(list.trees, bin), grass = buildGrass(), leaves = buildLeaves(trees.near), props = buildProps(list.props, bin.lamp, bin.bench); scene.add(trees.group, grass.group, leaves.group, props)
  if (LITE.on) trees.update.bias = .45
  // ---------- you (a cat or a squirrel), the people you play with, and the squirrel that plays by itself ----------
  const build = kind => { const a = kind === 'cat' ? new Cat(bin.cat, LITE.on ? 11 : 18, bin.nose) : new Squirrel(bin.squirrel, LITE.on ? 10 : 16); a.root.visible = false; scene.add(a.root); if (a.nut) scene.add(a.nut); return a }
  const me = new Body(build).use('cat'), pal = build('squirrel'), brain = new Brain({ trees: trees.trunks }), castAnimals = animalShadows(renderer, LITE.on ? 224 : 320), friends = new Map(), spare = []; pal.root.visible = true
  // ---------- picture ----------
  // AgX as Blender ships it, with the "Medium High Contrast" look applied in log space, then vignette + grain
  const look = { uP: new THREE.Uniform(1.2), uSat: new THREE.Uniform(1.1), uExp: new THREE.Uniform(1), uT: new THREE.Uniform(0) }
  class Grade extends Effect { constructor() { super('Grade', `uniform float uT,uP,uSat,uExp;float hh(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
    vec3 agxC(vec3 x){vec3 a=x*x,b=a*a;return 15.5*b*a-40.14*b*x+31.96*b-6.868*a*x+.4298*a+.1191*x-.00232;}
    void mainImage(const in vec4 i,const in vec2 uv,out vec4 o){const mat3 A=mat3(.856627153315983,.137318972929847,.11189821299995,.0951212405381588,.761241990602591,.0767994186031903,.0482516061458583,.101439036467562,.811302368396859),B=mat3(1.1271005818144368,-.1413297634984383,-.14132976349843826,-.11060664309660323,1.157823702216272,-.11060664309660294,-.016493938717834573,-.016493938717834257,1.2519364065950405),
     R=mat3(.6274,.0691,.0164,.3293,.9195,.0880,.0433,.0113,.8956),Q=mat3(1.6605,-.1246,-.0182,-.5876,1.1329,-.1006,-.0728,-.0083,1.1187);
     vec3 c=R*(max(i.rgb,0.)*uExp);c=A*c;c=clamp((log2(max(c,1e-10))+12.47393)/(4.026069+12.47393),0.,1.);c=agxC(c);float l=dot(c,vec3(.2126,.7152,.0722));c=pow(max(c,0.),vec3(uP));l=dot(c,vec3(.2126,.7152,.0722));c=l+(c-l)*uSat;c=Q*pow(max(B*c,0.),vec3(2.2));
     vec3 s=pow(clamp(c,0.,1.),vec3(1./2.2));vec2 r=uv-.5;s*=1.-dot(r,r)*.32;s+=(hh(floor(uv*resolution)+fract(uT)*311.)-.5)*.018;o=vec4(pow(max(s,0.),vec3(2.2)),i.a);}`, { blendFunction: BlendFunction.SRC, uniforms: new Map(Object.entries(look)) }) } }
  const composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType, multisampling: LITE.on ? 2 : 4 }); composer.addPass(new RenderPass(scene, camera));
  const grade = new Grade(); composer.addPass(new EffectPass(camera, new BloomEffect({ mipmapBlur: true, luminanceThreshold: 1.7, luminanceSmoothing: .4, intensity: .28, radius: .7 }), grade))
  let dpr = Math.min(devicePixelRatio, +(qs.get('dpr') ?? 1.25)); const size = () => { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); composer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix() }; addEventListener('resize', size); size()
  // ---------- controls + interface ----------
  const ctl = new Controls(camera, $('c')), VIEWS = [['Bãi cỏ phía tây', { x: -74, y: -13.5, tx: 0, ty: 2, tz: 14.2 }], ['Cửa chính', { x: -29, y: -5.5, tx: -13, ty: .6, tz: 6.2 }], ['North College', { x: -34, y: 27, tx: 4, ty: 47, tz: 7.5 }], ['Hành lang cột', { x: 42.5, y: 41.2, tx: 60, ty: 49.5, tz: 2.6 }], ['Vườn phía đông', { x: 60, y: 14, tx: 2, ty: -1, tz: 13 }]]
  const nav = $('views'), mark = i => [...nav.children].forEach((b, k) => b.toggleAttribute('aria-current', false) || b.setAttribute('aria-current', k === i)); let busy = false
  const go = (i, now) => { if (!VIEWS[i] || busy) return; const f = () => { ctl.place(VIEWS[i][1]); mark(i) }; if (now) return f(); busy = true; $('fade').classList.add('on'); setTimeout(() => { f(); busy = false; $('fade').classList.remove('on') }, 240); $('c').focus({ preventScroll: true }) }
  VIEWS.forEach(([n], i) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = n; b.onclick = () => go(i); nav.append(b) })
  const orbit = () => { ctl.setMode(ctl.mode === 'orbit' ? 'walk' : 'orbit'); $('c').focus({ preventScroll: true }) }, help = () => { const h = $('keys').hidden; $('keys').hidden = !h; $('help').setAttribute('aria-expanded', h) }; $('orbit').onclick = orbit; $('help').onclick = help
  ctl.onMode = m => { { const l = m === 'orbit' ? `Về với ${NAME[me.kind]}` : 'Nhìn từ trên cao'; $('orbit').lastElementChild.textContent = l; $('orbit').setAttribute('aria-label', l) } $('orbit').setAttribute('aria-pressed', m === 'orbit'); if (m === 'orbit') mark(-1) }; const seen = new Set(); ctl.onMove = k => { seen.add(k); if (k === 'walk') mark(-1); if (k === 'walk' || seen.size > 1) $('hint').classList.add('off') }; setTimeout(() => $('hint').classList.add('off'), 11000)
  addEventListener('keydown', e => { if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || typing(e)) return; const d = /^Digit([1-5])$/.exec(e.code); if (d) go(d[1] - 1); else if (e.code === 'KeyC') orbit(); else if (e.code === 'Escape' && !$('keys').hidden) help() })
  const sound = new Sound(); for (const n of ['pointerup', 'touchend', 'click', 'keydown']) addEventListener(n, () => { if (sound.on) sound.start() }, { capture: true, passive: true }); const mute = () => { sound.set(!sound.on); $('sound').setAttribute('aria-pressed', sound.on) }; $('sound').onclick = mute; addEventListener('keydown', e => { if (e.code === 'KeyM' && !e.repeat && !e.metaKey && !e.ctrlKey && !typing(e)) mute() })
  touchControls(ctl, k => ctl.onMove(k)); ctl.onLand = () => { const p = ctl.pos, small = me.kind === 'squirrel'; sound.step(leaves.dens(p.x, p.y), pathSD(p.x, p.y) < 0, small ? .6 : 1.2, { run: .5, rate: small ? 1.3 : .9 }) }
  const setAnimal = kind => { me.use(kind); ctl.setBody(kind); document.body.dataset.animal = kind; $('c').setAttribute('aria-label', `Khuôn viên Union College dạng 3D, bạn điều khiển một con ${NAME[kind]}`); ctl.onMode(ctl.mode) }; setAnimal('cat')
  // ---------- the animals, every frame ----------
  const pv = new THREE.Vector3(), inView = (x, y) => { pv.set(x, floorAt(x, y) + .2, -y).applyMatrix4(camera.matrixWorldInverse); if (pv.z > -.3) return false; pv.applyMatrix4(camera.projectionMatrix); if (Math.abs(pv.x) > .97 || Math.abs(pv.y) > .97) return false; const p = ctl.pos, cx = camera.position.x, cy = -camera.position.z, a = Math.hypot(p.x - cx, p.y - cy), b = Math.hypot(x - cx, y - cy); return !(b > a && Math.abs(Math.atan2((p.x - cx) * (y - cy) - (p.y - cy) * (x - cx), (p.x - cx) * (x - cx) + (p.y - cy) * (y - cy))) * a < .17) }, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), fwd = new THREE.Vector3(), nor = new THREE.Vector3(), rgt = new THREE.Vector3(); let born = false, palY = 0, hops = 0
  let clock = performance.now() / 1000          // the time shown in the current picture
  const mine = () => ({ t: clock, x: ctl.pos.x, y: ctl.pos.y, heading: ctl.heading, speed: ctl.speed ?? 0, turn: ctl.turn, lift: ctl.lift, vz: ctl.vz, foot: ctl.foot, sit: ctl.still > 3.2 }), // where you hear from: your animal, also when you look from above; left and right are those of the picture
    ear = () => { let yaw = ctl.yaw; if (ctl.mode !== 'walk') { const e = camera.matrixWorld.elements; yaw = Math.atan2(e[10], -e[8]) } return { x: ctl.pos.x, y: ctl.pos.y, yaw } }, net = together({ setAnimal, state: mine, bot: () => brain, ear }), tags = $('tags')
  function animals(dt) {
    const p = ctl.pos, c = Math.cos(ctl.heading), s = Math.sin(ctl.heading), info = { x: p.x, y: p.y, vx: ctl.v.x, vy: ctl.v.y, speed: ctl.speed ?? 0, yaw: ctl.yaw, heading: ctl.heading, spread: Math.min(.42, Math.atan(Math.tan(camera.fov * Math.PI / 360) * camera.aspect) * .72) }
    if (!born) { brain.spawn(info); born = true; palY = floorAt(brain.x, brain.y) } const room = net.room, there = room && !room.isHost ? room.botTrack.at(clock) : null; if (there) follow(brain, there); else if (dt > 0) brain.update(dt, info, ctl.mode === 'walk' ? inView : () => true)
    // the others: where they were a moment ago, moving on from there
    for (const [id, f] of friends) if (!room?.peers.has(id)) { f.hide(); f.tag.remove(); friends.delete(id); spare.push(f) }
    for (const q of room?.peers.values() ?? []) { const st = q.track.at(clock); if (!st) continue; let f = friends.get(q.id); if (!f) { f = spare.pop() ?? new Body(build); f.tag ??= document.createElement('span'); tags.append(f.tag); friends.set(q.id, f) } f.use(q.animal); f.s = st; f.x = st.x; f.y = st.y; if (f.tag.textContent !== q.name) f.tag.textContent = q.name }
    const bx = brain.x - p.x, by = brain.y - p.y, bd = Math.hypot(bx, by), all = [{ x: brain.x, y: brain.y, h: brain.climb ? brain.climb.h : .12 }, me, ...friends.values()]; me.x = p.x; me.y = p.y
    // everybody looks at whoever is closest
    const nearest = b => { let best, d = 81; for (const o of all) if (o !== b) { const q = (o.x - b.x) ** 2 + (o.y - b.y) ** 2; if (q < d) { d = q; best = o } } return best && { x: best.x, y: best.y, h: best.h ?? best.head } }
    me.drive(dt, mine(), nearest(me)); for (const f of friends.values()) f.drive(dt, f.s, nearest(f))
    // squirrel: on the ground, or clinging to a trunk
    const k = brain.climb; if (k) { const a = k.tree.at(k.h, k.ang), b = k.tree.at(k.h + .2, k.ang), g = floorAt(k.tree.x, k.tree.y); nor.set(Math.cos(k.ang), 0, -Math.sin(k.ang)); fwd.set(b[0] - a[0], .2, a[1] - b[1]).normalize().multiplyScalar(k.dir); nor.addScaledVector(fwd, -nor.dot(fwd)).normalize(); rgt.crossVectors(fwd, nor); m4.makeBasis(fwd, nor, rgt); q4.setFromRotationMatrix(m4); pal.root.quaternion.slerp(q4, 1 - Math.exp(-12 * dt)); pv.set(k.tree.x + a[0], g + k.h + .05, -k.tree.y - a[1]); pal.root.position.lerp(pv, 1 - Math.exp(-18 * dt)); palY = g }
    else { palY += (floorAt(brain.x, brain.y) - palY) * (1 - Math.exp(-14 * dt)); q4.setFromAxisAngle(nor.set(0, 1, 0), brain.heading); pal.root.quaternion.slerp(q4, 1 - Math.exp(-16 * dt)); pv.set(brain.x, palY + brain.lift, -brain.y); if (pal.root.position.distanceTo(pv) > 1.5) pal.root.position.copy(pv); else pal.root.position.lerp(pv, 1 - Math.exp(-30 * dt)) }
    pal.nut.visible = false; const cr = wrap(Math.atan2(p.y - brain.y, p.x - brain.x) - brain.heading); pal.update(dt, { speed: k ? k.v : brain.v, turn: brain.turn, up: brain.up, hold: brain.hold, dig: brain.dig, nut: brain.nut, flick: brain.flick, air: brain.lift > .02, vy: brain.vz, lookYaw: brain.v < 1 && Math.abs(cr) < 1.6 ? cr : 0 })
    if (!pal.nut.visible && brain.acorn) { const a = brain.acorn; pal.nut.position.set(a.x, floorAt(a.x, a.y) + .045, -a.y); pal.nut.rotation.z = 1.1; pal.nut.visible = true } else pal.nut.rotation.z = 0
    me.detail(camera); pal.detail(camera.position.distanceTo(pal.root.position)); for (const f of friends.values()) f.detail(camera, LITE.on ? 7 : 11)
    herd = [me.rig, ...[pal, ...[...friends.values()].map(f => f.rig)].filter(a => a.root.position.distanceToSquared(camera.position) < 1200).sort((a, b) => a.root.position.distanceToSquared(camera.position) - b.root.position.distanceToSquared(camera.position))].slice(0, LITE.on ? 3 : HERD)          // no shadows beyond 35 m, and only the nearest three on a phone
    // paws: yours, and those of anybody close by, from the side they are on
    const here = pathSD(p.x, p.y) < 0 || ctl.foot > .1, small = me.kind === 'squirrel'; if (me.stepped() && ctl.speed > .4 && ctl.lift <= 0 && ctl.mode === 'walk') { const n = me.first, r = Math.max(0, Math.min(1, (ctl.speed - 3.2) / 2.2)), f = (.6 + .4 * Math.min(1, ctl.speed / 5)) * (n ? 1 : .45); sound.step(leaves.dens(p.x, p.y), here, small ? f * .5 : f, small ? { rate: 1.4 } : { run: n ? r : 0 }); if (ctl.speed > 1.5 && n && !small) sound.jingle(LEVEL.collar * f) }
    for (const f of friends.values()) { const d = Math.hypot(f.x - p.x, f.y - p.y); if (f.stepped() && f.speed > .4 && f.lift <= .02 && d < 14) sound.step(leaves.dens(f.x, f.y), pathSD(f.x, f.y) < 0, (f.kind === 'cat' ? .8 : .35) * (f.first ? 1 : .45) / (1 + d * .45), { rate: f.kind === 'cat' ? 1 : 1.4, pan: Math.max(-1, Math.min(1, -Math.sin(Math.atan2(f.y - p.y, f.x - p.x) - ctl.yaw))) }) }
    const h = Math.floor(pal.phase * 2); if (h !== hops) { hops = h; if (brain.v > .8 && !k && brain.lift <= 0 && bd < 9) sound.step(leaves.dens(brain.x, brain.y), pathSD(brain.x, brain.y) < 0, .30 / (1 + bd * .45), { rate: 1.45, pan: Math.max(-1, Math.min(1, -Math.sin(Math.atan2(by, bx) - ctl.yaw))) }) }
    const cx = camera.position.x, cy = -camera.position.z, a = Math.atan2(-cy, -cx) - ctl.yaw; sound.tick(dt, Math.hypot(cx, cy, 20), ctl.mode === 'walk' ? -Math.sin(a) : 0, ctl.mode === 'orbit' ? 1 : 0)
  }
  // two animals never stand in each other: you are nudged aside
  function apart(dt) { const p = ctl.pos; if (ctl.mode !== 'walk') return; for (const f of friends.values()) { let dx = p.x - f.x, dy = p.y - f.y, d = Math.hypot(dx, dy); const want = ctl.body.R * .8 + (f.kind === 'cat' ? .34 : .16); if (d >= want) continue; if (d < .01) { const a = (net.slot ?? 1) * 2.4; dx = Math.cos(a); dy = Math.sin(a); d = 1 } const k = (want - Math.min(d, want)) * (1 - Math.exp(-6 * dt)) / d; p.x += dx * k; p.y += dy * k; collide(p, ctl.body.R) } }
  // names above heads; fainter when a wall or a tree is in between
  me.tag = document.createElement('span'); me.tag.className = 'me'; me.tag.hidden = true; tags.append(me.tag)
  function names() { const w = innerWidth, h = innerHeight, own = net.name; me.tag.classList.toggle('talk', !!net.voice?.talk); for (const [id, f] of friends) f.tag.classList.toggle('talk', !!net.voice?.people.get(id)?.talk); if (!own) me.tag.hidden = true; else if (me.tag.textContent !== own) me.tag.textContent = own; for (const f of own ? [me, ...friends.values()] : friends.values()) { const r = f.rig.root.position; pv.set(r.x, r.y + (f.kind === 'cat' ? .66 : .42), r.z).project(camera); const on = pv.z < 1 && Math.abs(pv.x) < 1.05 && Math.abs(pv.y) < 1.05; f.tag.hidden = !on; if (on) { f.tag.style.transform = `translate(${((pv.x * .5 + .5) * w).toFixed(1)}px,${((.5 - pv.y * .5) * h).toFixed(1)}px) translate(-50%,-100%)`; if (f !== me && frames % 15 === 0) f.tag.classList.toggle('far', ctl.mode === 'walk' && !clear(camera.position.x, -camera.position.z, f.x, f.y, .02)) } } }
  let herd = [me.rig, pal]
  go(0, true); ctl.update(0); camera.updateMatrixWorld()
  // the sun never moves, so its shadows are drawn once, with every tree at full detail
  trees.update(camera, true); grass.group.visible = false; renderer.shadowMap.needsUpdate = true; await say('Đang chuẩn bị ánh sáng'); renderer.compile(scene, camera)
  let last = performance.now(), slow = 0, frames = 0, mean = 1 / 60; const auto = !qs.has('dpr'), low = LITE.on ? .7 : 1, bias = LITE.on ? .3 : .45, span = []
  // A busy graphics card makes the browser call unevenly (17 ms, 83 ms, 17 ms...), while the pictures still reach the screen at an even pace. So everything moves by the average time, and only a real pause counts as one
  function pace(now, raw) {
    if (raw > .25 || (span.length > 5 && raw > .1 && raw > mean * 2.5)) { if (raw > .25) { span.length = 0; clock = now / 1000 - .25; return .25 } return raw } span.push(raw); if (span.length > 12) span.shift(); mean = span.reduce((a, b) => a + b) / span.length
    return mean + Math.min(.12 * mean, Math.max(-.12 * mean, (now / 1000 - clock - mean) * .1)) }
  function frame(dt) { clock += dt; U.uTime.value += dt; grade.uniforms.get('uT').value = U.uTime.value; apart(dt); ctl.update(dt); camera.updateMatrixWorld(); animals(dt); names(); castAnimals(herd); U.uSunV.value.copy(SUN).transformDirection(camera.matrixWorldInverse); if (frames > 0) { trees.update(camera); grass.update(camera) } leaves.update(camera); renderer.info.reset(); composer.render(dt); if (frames++ === 0) grass.group.visible = true; net.room?.pulse?.() }
  const loop = now => { const raw = (now - last) / 1000; last = now; frame(pace(now, raw))
    // too slow for this computer: first simpler trees further away, little by little, which costs no pause; then once a less sharp picture, which does
    if (auto && frames > 90 && !document.hidden && raw < .5) { const b = trees.update.bias ?? 1; mean > (LITE.on ? 1 / 38 : 1 / 48) ? slow++ : slow = Math.max(0, slow - .5); if (slow > 30 && b > bias) trees.update.bias = Math.max(bias, b - .012); else if (slow > 150 && dpr > low) { dpr = low; slow = 0; size() } } }
  frame(.016); frame(.016); renderer.setAnimationLoop(loop); onProgress.fn(1); $('load').classList.add('off'); setTimeout(() => $('load').remove(), 1000); $('c').focus({ preventScroll: true })
  net.start()
  window.W = { get cat() { return me.rig }, me, friends, net, setAnimal, pal, brain, sound, LITE, castAnimals, look, THREE, renderer, scene, camera, ctl, trees, grass, leaves, sun, composer, U, go, frame, setDpr: v => { dpr = v; size() }, get dpr() { return dpr } }
}
start().catch(e => { console.error(e); $('msg').textContent = 'Không tải được cảnh. Bạn thử tải lại trang nhé.'; $('pct').textContent = e.message })
