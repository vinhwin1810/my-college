import * as THREE from 'three'
import { BlendFunction, BloomEffect, Effect, EffectComposer, EffectPass, RenderPass } from 'postprocessing'
import { SKY_ROT, SUN, bytes, height, loadBin, loadTex, onProgress, setTotal } from './world.js'
import { TEX, U, building, ground, noise3D } from './materials.js'
import { buildGrass, buildLeaves, buildProps, buildTrees } from './nature.js'
import { Controls } from './controls.js'
const $ = id => document.getElementById(id), qs = new URLSearchParams(location.search), say = t => { $('msg').textContent = t; return new Promise(r => setTimeout(r, 0)) }
onProgress.fn = p => { $('bar').style.transform = `scaleX(${p})`; $('pct').textContent = Math.round(p * 100) + '%' }
async function start() {
  const renderer = new THREE.WebGLRenderer({ canvas: $('c'), antialias: false, powerPreference: 'high-performance' }); renderer.toneMapping = THREE.NoToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false; renderer.info.autoReset = false
  // haze: same curve as the Blender compositor, then the ground dissolves into the horizon
  THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\nvarying float vFogDepth;\n#endif'; THREE.ShaderChunk.fog_pars_fragment = '#ifdef USE_FOG\nvarying float vFogDepth;\nuniform vec3 fogColor;uniform float fogNear;uniform float fogFar;\n#endif'
  THREE.ShaderChunk.fog_fragment = '#ifdef USE_FOG\n{float m=clamp((vFogDepth-50.)/420.,0.,1.);gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(.62,.52,.46),m*(1.-m)*.5);gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,smoothstep(230.,430.,vFogDepth));}\n#endif'
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, .12, 900); scene.fog = new THREE.Fog(new THREE.Color(.34, .27, .15), 1, 2)
  const man = await (await fetch('data/manifest.json')).json(); setTotal(man.total); const bin = {}, tex = async (n, f, o) => { TEX[n] = await loadTex('tex/' + f, o) }
  const list = { trees: null, props: null }
  await Promise.all([...['nott', 'college', 'jac0', 'jac1', 'isl0', 'isl1', 'sml0', 'sml1', 'lamp', 'bench'].map(async n => { bin[n] = await loadBin(n) }), ...['trees', 'props'].map(async n => { list[n] = JSON.parse(new TextDecoder().decode(await bytes(`data/${n}.json`))) }),
    ...man.tex.filter(f => f.endsWith('.avif')).map(f => tex(f.slice(0, -5), f, { srgb: f.endsWith('_d.avif') })), ...['jac', 'isl', 'sml'].map(k => tex(k + '_leaf', k + '_leaf.webp', { srgb: true, aniso: 4 })), tex('sky', 'sky.webp', { mip: false }), tex('impostors', 'impostors.webp', { repeat: false }),
    (async () => { U.tLM.value = await loadTex('data/ground_light.png', { repeat: false }) })()])
  await say('Đang dựng cảnh'); U.tN.value = noise3D()
  // ---------- sky, reflections, sun ----------
  const skyMat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { t: { value: TEX.sky }, uG: { value: 1 } }, vertexShader: 'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position=p.xyww;}',
    fragmentShader: `uniform sampler2D t;uniform float uG;varying vec3 d;void main(){vec3 n=normalize(d);float a=atan(-n.z,n.x)+${SKY_ROT.toFixed(5)},u=.5-a/6.2831853,v=.5+asin(clamp(n.y,-1.,1.))/3.14159265;vec3 c=texture2D(t,vec2(u,max((v*4096.-1792.)/2304.,.002))).rgb;c=c*c*8.*.72*uG;c=mix(c,vec3(.34,.27,.15)*uG/1.48,smoothstep(-.004,-.075,n.y));gl_FragColor=vec4(c,1.);}` })
  const sky = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), skyMat); sky.frustumCulled = false; sky.renderOrder = -10; const es = new THREE.Scene(); es.add(sky); const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(es, 0, .1, 100).texture; pm.dispose(); skyMat.uniforms.uG.value = 1.48; scene.add(sky)
  const sun = new THREE.DirectionalLight(new THREE.Color(1, .58, .28), 17); sun.castShadow = true; sun.target.position.set(-20, 0, 0); sun.position.copy(SUN).multiplyScalar(260).add(sun.target.position); const sc = sun.shadow; sc.mapSize.set(8192, 4096); Object.assign(sc.camera, { left: -128, right: 128, top: 64, bottom: -26, near: 40, far: 480 }); sc.bias = -.0002; sc.normalBias = .05; sc.radius = 1.4; scene.add(sun, sun.target)
  // ---------- campus ----------
  // the two college ranges are drawn separately so the one behind the camera costs nothing
  const half = (g, s) => { const p = g.attributes.position, I = g.index.array, out = [], r = new THREE.BufferGeometry(); for (const k in g.attributes) r.setAttribute(k, g.attributes[k]); for (const { start, count, materialIndex } of g.groups) { const a = out.length; for (let i = start; i < start + count; i += 3) if ((p.getZ(I[i]) < 0) === s) out.push(I[i], I[i + 1], I[i + 2]); r.addGroup(a, out.length - a, materialIndex) } r.setIndex(new THREE.BufferAttribute(new Uint32Array(out), 1)); r.boundingSphere = new THREE.Sphere(new THREE.Vector3(11, 8, s ? -51 : 51), 68); return r }
  const walls = bin.college.groups.map(building); for (const [g, mats] of [[bin.nott.geo, bin.nott.groups.map(building)], [half(bin.college.geo, true), walls], [half(bin.college.geo, false), walls]]) { const m = new THREE.Mesh(g, mats); m.castShadow = m.receiveShadow = true; m.material.forEach(x => { x.shadowSide = THREE.DoubleSide }); scene.add(m) }
  const gg = new THREE.PlaneGeometry(300, 220, 300, 220); gg.rotateX(-Math.PI / 2); const gp = gg.attributes.position; for (let i = 0; i < gp.count; i++) { const x = gp.getX(i) - 15, z = gp.getZ(i); gp.setXYZ(i, x, Math.abs(z) < 105 && Math.abs(x + 15) < 145 ? height(x, -z) : 0, z) } gg.computeVertexNormals()
  const gm = ground(), lawn = new THREE.Mesh(gg, gm); lawn.receiveShadow = true; lawn.frustumCulled = false; scene.add(lawn)
  const rim = new THREE.Shape([[-500, -500], [500, -500], [500, 500], [-500, 500]].map(p => new THREE.Vector2(...p))); rim.holes.push(new THREE.Path([[-165, -110], [-165, 110], [135, 110], [135, -110]].map(p => new THREE.Vector2(...p)))); const rg = new THREE.ShapeGeometry(rim); rg.rotateX(-Math.PI / 2); const outer = new THREE.Mesh(rg, gm); outer.receiveShadow = false; scene.add(outer)
  const trees = buildTrees(list.trees, bin), grass = buildGrass(), leaves = buildLeaves(trees.near), props = buildProps(list.props, bin.lamp, bin.bench); scene.add(trees.group, grass.group, leaves.group, props)
  // ---------- picture ----------
  // AgX as Blender ships it, with the "Medium High Contrast" look applied in log space, then vignette + grain
  const look = { uP: new THREE.Uniform(1.2), uSat: new THREE.Uniform(1.1), uExp: new THREE.Uniform(1), uT: new THREE.Uniform(0) }
  class Grade extends Effect { constructor() { super('Grade', `uniform float uT,uP,uSat,uExp;float hh(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
    vec3 agxC(vec3 x){vec3 a=x*x,b=a*a;return 15.5*b*a-40.14*b*x+31.96*b-6.868*a*x+.4298*a+.1191*x-.00232;}
    void mainImage(const in vec4 i,const in vec2 uv,out vec4 o){const mat3 A=mat3(.856627153315983,.137318972929847,.11189821299995,.0951212405381588,.761241990602591,.0767994186031903,.0482516061458583,.101439036467562,.811302368396859),B=mat3(1.1271005818144368,-.1413297634984383,-.14132976349843826,-.11060664309660323,1.157823702216272,-.11060664309660294,-.016493938717834573,-.016493938717834257,1.2519364065950405),
     R=mat3(.6274,.0691,.0164,.3293,.9195,.0880,.0433,.0113,.8956),Q=mat3(1.6605,-.1246,-.0182,-.5876,1.1329,-.1006,-.0728,-.0083,1.1187);
     vec3 c=R*(max(i.rgb,0.)*uExp);c=A*c;c=clamp((log2(max(c,1e-10))+12.47393)/(4.026069+12.47393),0.,1.);c=agxC(c);float l=dot(c,vec3(.2126,.7152,.0722));c=pow(max(c,0.),vec3(uP));l=dot(c,vec3(.2126,.7152,.0722));c=l+(c-l)*uSat;c=Q*pow(max(B*c,0.),vec3(2.2));
     vec3 s=pow(clamp(c,0.,1.),vec3(1./2.2));vec2 r=uv-.5;s*=1.-dot(r,r)*.32;s+=(hh(floor(uv*resolution)+fract(uT)*311.)-.5)*.018;o=vec4(pow(max(s,0.),vec3(2.2)),i.a);}`, { blendFunction: BlendFunction.SRC, uniforms: new Map(Object.entries(look)) }) } }
  const composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType, multisampling: 4 }); composer.addPass(new RenderPass(scene, camera));
  const grade = new Grade(); composer.addPass(new EffectPass(camera, new BloomEffect({ mipmapBlur: true, luminanceThreshold: 1.7, luminanceSmoothing: .4, intensity: .28, radius: .7 }), grade))
  let dpr = Math.min(devicePixelRatio, +(qs.get('dpr') ?? 1.25)); const size = () => { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); composer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix() }; addEventListener('resize', size); size()
  // ---------- controls + interface ----------
  const ctl = new Controls(camera, $('c')), VIEWS = [['Bãi cỏ phía tây', { x: -74, y: -13.5, tx: 0, ty: 2, tz: 14.2, fov: 2 * Math.atan(12 / 35) * 180 / Math.PI }], ['Cửa chính', { x: -29, y: -5.5, tx: -13, ty: .6, tz: 6.2, fov: 58 }], ['North College', { x: -34, y: 27, tx: 4, ty: 47, tz: 7.5, fov: 52 }], ['Hành lang cột', { x: 42.5, y: 41.2, tx: 60, ty: 49.5, tz: 2.6, fov: 55 }], ['Vườn phía đông', { x: 60, y: 14, tx: 2, ty: -1, tz: 13, fov: 50 }]]
  const nav = $('views'), mark = i => [...nav.children].forEach((b, k) => b.toggleAttribute('aria-current', false) || b.setAttribute('aria-current', k === i)); let busy = false
  const go = (i, now) => { if (!VIEWS[i] || busy) return; const f = () => { ctl.place(VIEWS[i][1]); mark(i) }; if (now) return f(); busy = true; $('fade').classList.add('on'); setTimeout(() => { f(); busy = false; $('fade').classList.remove('on') }, 240); $('c').focus({ preventScroll: true }) }
  VIEWS.forEach(([n], i) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = n; b.onclick = () => go(i); nav.append(b) })
  const orbit = () => { ctl.setMode(ctl.mode === 'orbit' ? 'walk' : 'orbit'); $('c').focus({ preventScroll: true }) }, help = () => { const h = $('keys').hidden; $('keys').hidden = !h; $('help').setAttribute('aria-expanded', h) }; $('orbit').onclick = orbit; $('help').onclick = help
  ctl.onMode = m => { $('orbit').textContent = m === 'orbit' ? 'Về đi bộ' : 'Nhìn từ trên cao'; $('orbit').setAttribute('aria-pressed', m === 'orbit'); if (m === 'orbit') mark(-1) }; const seen = new Set(); ctl.onMove = k => { seen.add(k); if (k === 'walk') mark(-1); if (seen.size > 1) $('hint').classList.add('off') }; setTimeout(() => $('hint').classList.add('off'), 14000)
  addEventListener('keydown', e => { if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return; const d = /^Digit([1-5])$/.exec(e.code); if (d) go(d[1] - 1); else if (e.code === 'KeyC') orbit(); else if (e.code === 'Escape' && !$('keys').hidden) help() })
  go(0, true)
  // the sun never moves, so its shadows are drawn once, with every tree at full detail
  trees.update(camera, true); grass.group.visible = false; renderer.shadowMap.needsUpdate = true; await say('Đang chuẩn bị ánh sáng'); renderer.compile(scene, camera)
  let last = performance.now(), slow = 0, fast = 0, frames = 0; const auto = !qs.has('dpr')
  function frame(dt) { U.uTime.value += dt; grade.uniforms.get('uT').value = U.uTime.value; ctl.update(dt); camera.updateMatrixWorld(); U.uSunV.value.copy(SUN).transformDirection(camera.matrixWorldInverse); if (frames > 0) { trees.update(camera); grass.update(camera) } leaves.update(camera); renderer.info.reset(); composer.render(dt); if (frames++ === 0) grass.group.visible = true }
  const loop = now => { const raw = (now - last) / 1000; last = now; frame(Math.min(raw, .25)); if (auto && frames > 90 && !document.hidden && raw < .5) { raw > 1 / 48 ? slow++ : slow = Math.max(0, slow - .5); if (slow > 45 && dpr > 1) { dpr = Math.max(1, dpr - .25); slow = 0; size() } } }
  frame(.016); frame(.016); renderer.setAnimationLoop(loop); onProgress.fn(1); $('load').classList.add('off'); setTimeout(() => $('load').remove(), 1000); $('c').focus({ preventScroll: true })
  window.W = { look, THREE, renderer, scene, camera, ctl, trees, grass, leaves, sun, composer, U, go, frame, setDpr: v => { dpr = v; size() }, get dpr() { return dpr } }
}
start().catch(e => { console.error(e); $('msg').textContent = 'Không tải được cảnh. Bạn thử tải lại trang nhé.'; $('pct').textContent = e.message })
