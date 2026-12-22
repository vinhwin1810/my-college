// The Blender shader graphs rewritten as GLSL on top of MeshStandardMaterial. Direct sun is real-time; sky + bounce light is baked by Cycles.
import * as THREE from 'three'
import { LAYOUT_GLSL, LM } from './world.js'
export const HERD = 6      // most animals at once: five players and the squirrel that plays by itself
export const U = { tN: { value: null }, tLM: { value: null }, uTime: { value: 0 }, uSunV: { value: new THREE.Vector3() }, uAmb: { value: new THREE.Color(.74, .62, .52) }, tAM: { value: null }, uAN: { value: 0 }, uAM: { value: Array.from({ length: HERD }, () => new THREE.Matrix4()) }, uAB: { value: Array.from({ length: HERD }, () => new THREE.Vector4(0, 0, -99, 1)) } }, TEX = {}
export function noise3D(n = 64) {                                      // tileable value-noise fbm, 8 base cells per tile
  const lat = {}, rnd = (() => { let s = 1795; return () => (s = Math.imul(s ^ s >>> 15, 2246822519) + 0x9e3779b9 | 0, (s >>> 0) / 4294967296) })(), out = new Float32Array(n ** 3)
  for (const [c, a] of [[8, .54], [16, .29], [32, .17]]) { const L = lat[c] = Float32Array.from({ length: c ** 3 }, rnd), S = n / c, g = (x, y, z) => L[((z % c) * c + y % c) * c + x % c], w = Array.from({ length: n }, (_, i) => { const f = (i % S) / S; return [i / S | 0, f * f * (3 - 2 * f)] })
    for (let z = 0, i = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++, i++) { const [X, u] = w[x], [Y, v] = w[y], [Z, t] = w[z], m = (a, b, k) => a + (b - a) * k; out[i] += a * m(m(m(g(X, Y, Z), g(X + 1, Y, Z), u), m(g(X, Y + 1, Z), g(X + 1, Y + 1, Z), u), v), m(m(g(X, Y, Z + 1), g(X + 1, Y, Z + 1), u), m(g(X, Y + 1, Z + 1), g(X + 1, Y + 1, Z + 1), u), v), t) } }
  const t = new THREE.Data3DTexture(Uint8Array.from(out, v => Math.max(0, Math.min(255, ((v - .5) * 1.15 + .5) * 255))), n, n, n); t.format = THREE.RedFormat; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.unpackAlignment = 1; t.needsUpdate = true; return t
}
const LIB = /* glsl */`
uniform highp sampler3D tN;uniform float uTime;varying vec3 vP;varying vec4 vBaked;varying vec2 vWin;
float ns(vec3 p){return texture(tN,p*.125).r;}
float fb(vec3 p){return ns(p)*.68+ns(p*3.7+2.3)*.32;}
float rp(float a,float b,float x){return clamp((x-a)/(b-a),0.,1.);}
float h1(float n){return fract(sin(n*127.1)*43758.5453);}
float h2(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec3 h3(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
vec3 desat(vec3 c,float s){return mix(vec3(max(c.r,max(c.g,c.b))),c,s);}
float line(float d,float w){float f=fwidth(d)+1e-5;return clamp((w-d)/f+.5,0.,1.)*min(1.,2.*w/f+.35);}
vec3 nrm(vec4 t){vec2 n=t.rg*2.-1.;return vec3(n,sqrt(max(0.,1.-dot(n,n))));}
vec3 weather(vec3 c,float streak,float grime){vec3 p=vP;float st=fb(vec3(p.x*2.2,p.y*2.2,p.z*.12)),big=fb(p*.22);
 c*=mix(1.-streak,1.,rp(.32,.62,st));c*=mix(.82,1.06,rp(.3,.7,big));float a=max(vBaked.r,max(vBaked.g,vBaked.b));a=a*a*4.;c*=mix(1.-grime*.8,1.,rp(.04,.30,a));
 return c*mix(vec3(.62,.60,.52),vec3(1.),rp(0.,.9,p.z/1.6+(big-.5)*1.2));}
vec3 perturb(vec3 N,vec3 n,vec2 uv){vec3 e=-vViewPosition,q0=dFdx(e),q1=dFdy(e);vec2 a=dFdx(uv),b=dFdy(uv);vec3 u=cross(q1,N),v=cross(N,q0),T=u*a.x+v*b.x,B=u*a.y+v*b.y;float d=max(dot(T,T),dot(B,B)),s=d==0.?0.:inversesqrt(d);return normalize(T*(n.x*s)+B*(n.y*s)+N*n.z);}
// moving animals: sun shadow from their own depth picture (softer further away) and a little darkness under the belly
uniform sampler2D tAM;uniform int uAN;uniform mat4 uAM[${HERD}];uniform vec4 uAB[${HERD}];
float animalSun(vec3 P){float r=1.;vec4 w=vec4(P.x,P.z,-P.y,1.);for(int i=0;i<uAN;i++){vec3 p=(uAM[i]*w).xyz;if(max(abs(p.x),abs(p.y))>.97||p.z>.9||p.z<-9.)continue;float b=0.,k=.012+max(-p.z,0.)*.016,a=h2(floor(P.xy*300.)+floor(P.z*300.))*6.283;
 for(int j=0;j<8;j++){float t=a+float(j)*2.4,g=sqrt((float(j)+.5)/8.)*k;vec2 u=clamp(p.xy+vec2(cos(t),sin(t))*g,-.99,.99)*.5+.5;float q=texture2D(tAM,vec2((u.x+float(i))/${HERD}.,u.y)).r;b+=step(10.+p.z+.055,q);}r*=1.-b*.125*smoothstep(-9.,-6.,p.z);}return r;}
float animalAO(vec3 P){float r=1.;for(int i=0;i<uAN;i++){vec3 d=P-uAB[i].xyz;float h=uAB[i].w*.36;r*=1.-.62*exp(-dot(d.xy,d.xy)/(h*h))*exp(-max(d.z,0.)/(h*.35))*step(-.6,d.z);}return r;}
struct S{vec3 col;float rough;float metal;vec3 n;vec3 jit;vec3 emis;};`
const MAP = `texture2D(tLM,vec2((vP.x+${-LM.x0}.)/${LM.w}.,(vP.y+${-LM.y0}.)/${LM.h}.)).rgb;E*=E*4.;E=mix(E,uAmb,smoothstep(80.,90.,abs(vP.y))*1.);E=mix(E,uAmb,max(smoothstep(100.,110.,vP.x),smoothstep(-120.,-130.,vP.x)))`
// animals and their things: the ground picture is black under the front steps, so there they borrow the light from the foot of the steps
const NEAR = `vec3(0.);vec2 lp=vP.xy;if(lp.x>-17.8&&lp.x<-12.&&abs(lp.y)<2.7)lp.x=-18.4;E=${MAP.replaceAll('vP.', 'lp.')};E=max(E,uAmb*.09)`
const T2 = (...n) => n.map(k => `uniform sampler2D ${k};`).join('')
export function make({ name, surface, tex = [], light = 'attr', vertex, vpars = '', attrs = true, uv = 'uv', params = {}, normalHook = '', defs = {}, spec = 1, sun = 1, amb = 1, dir = 1 }) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, side: THREE.DoubleSide, ...params }); m.name = name; m.defines = { ...m.defines, USE_UV: '', ...defs }
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U); for (const k of tex) s.uniforms[k] = { value: TEX[k] }
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vP;varying vec4 vBaked;varying vec2 vWin;uniform float uTime;${attrs ? 'attribute vec4 baked;attribute vec2 win;' : ''}${LAYOUT_GLSL}\n${vpars}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${attrs ? 'vBaked=baked;vWin=win;' : 'vBaked=vec4(1.);vWin=vec2(0.);'}${vertex ?? ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n{vec4 w=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nw=instanceMatrix*w;\n#endif\nw=modelMatrix*w;vP=vec3(w.x,-w.z,w.y);}`)
    if (vertex?.includes('NORMAL:')) { const [a, b] = vertex.split('NORMAL:'); s.vertexShader = s.vertexShader.replace(vertex, a).replace('#include <beginnormal_vertex>', b) }
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${T2(...tex)}uniform sampler2D tLM;uniform vec3 uAmb,uSunV;`).replace('#include <clipping_planes_pars_fragment>', `${LIB}${LAYOUT_GLSL}\n${surface}`)
      .replace('#include <map_fragment>', `S sf=S(diffuseColor.rgb,1.,0.,vec3(0.,0.,1.),vec3(0.),vec3(0.));surface(sf,${uv === 'uv' ? 'vUv' : 'vP.xy'},diffuseColor.a);diffuseColor.rgb=sf.col;`)
      .replace('#include <color_fragment>', '').replace('#include <roughnessmap_fragment>', 'float roughnessFactor=sf.rough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=sf.metal;')
      .replace('#include <normal_fragment_maps>', normalHook || `normal=perturb(normal,sf.n,${uv === 'uv' ? 'vUv' : 'vP.xy'});normal=normalize(normal+mat3(viewMatrix)*vec3(sf.jit.x,sf.jit.z,-sf.jit.y));`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance=sf.emis;')
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', '$&directLight.color*=animalSun(vP)*' + dir.toFixed(2) + ';'))
      .replace('#include <lights_fragment_maps>', `{vec3 E=${{ attr: 'vec3(0.);{vec3 b=clamp(vBaked.rgb,0.,1.);E=max(b*b*4.,vec3(.040,.034,.030));}', map: MAP, item: NEAR, fur: NEAR + ';{float up=inverseTransformDirection(normal,viewMatrix).y*.5+.5;E*=mix(.34,1.22,up*up*(3.-2.*up));}E*=1.*mix(.6,1.,vF.w)*(1.+.45*vF.x*pow(1.-clamp(dot(geometryNormal,geometryViewDir),0.,1.),2.))', amb: 'uAmb*vBaked.g' }[light]};E*=${amb.toFixed(2)}${light === 'fur' ? '' : '*animalAO(vP)'};irradiance+=E*PI;
        #ifdef USE_ENVMAP\nradiance+=getIBLRadiance(geometryViewDir,geometryNormal,material.roughness)*clamp(dot(E,vec3(.45)),0.,1.)*${spec.toFixed(2)};\n#endif\n}`).replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n{vec3 q=reflectedLight.directSpecular*${sun.toFixed(3)};reflectedLight.directSpecular=q/(1.+max(q.r,max(q.g,q.b))/3.);}`)
  }
  m.customProgramCacheKey = () => name; return m
}
// ---------- buildings ----------
const F = {
  Nott_Bluestone_Sandstone: [['blue_d', 'blue_n', 'sand_d', 'sand_n'], `void surface(inout S s,vec2 uv,inout float a){float k=uv.y/1.5,l=fract(k)*1.5,row=floor(k);float f=clamp((.4-l)/fwidth(uv.y)+.5,0.,1.)*clamp(l/fwidth(uv.y)+.5,0.,1.);vec2 sv=vec2(uv.x+row*.83,l)/2.,gx=dFdx(uv),gy=dFdy(uv);
   vec3 cd=desat(texture2D(blue_d,uv/2.5).rgb,.25);cd=mix(cd,cd*vec3(.50,.56,.66),.78)*2.15;vec4 nd=texture2D(blue_n,uv/2.5);vec3 cs=textureGrad(sand_d,sv,gx/2.,gy/2.).rgb*mix(vec3(.52,.45,.37),vec3(.98,.90,.80),rp(.3,.7,fb(vP*1.3)));vec4 nn=textureGrad(sand_n,sv,gx/2.,gy/2.);
   float e=min(abs(l-.4),min(l,1.5-l));vec3 c=mix(cd,cs,f)*(1.-.5*line(e,.011));s.col=weather(c,.35,.55);s.rough=mix(nd.b,nn.b,f);s.n=nrm(mix(nd,nn,f));s.n.xy*=mix(1.7,1.2,f);}`],
  Bluestone: [['blue_d', 'blue_n'], `void surface(inout S s,vec2 uv,inout float a){vec3 c=desat(texture2D(blue_d,uv/2.5).rgb,.25);c=mix(c,c*vec3(.50,.56,.66),.78)*2.15;vec4 n=texture2D(blue_n,uv/2.5);s.col=weather(c,.35,.55);s.rough=n.b;s.n=nrm(n);s.n.xy*=1.7;}`],
  Sandstone: [['sand_d', 'sand_n'], `void surface(inout S s,vec2 uv,inout float a){vec3 c=texture2D(sand_d,uv/2.).rgb*mix(vec3(.52,.45,.37),vec3(.98,.90,.80),rp(.3,.7,fb(vP*1.3)));vec4 n=texture2D(sand_n,uv/2.);s.col=weather(c,.3,.6);s.rough=n.b;s.n=nrm(n);}`],
  CarvedSandstone: [[], carved('vec3(1.)')], RedSandstone: [[], carved('vec3(.62,.30,.23)')],
  Slate: [['slate_d', 'slate_n'], slate('')],
  DomeSlate: [['slate_d', 'slate_n'], slate(`float w=fract(uv.y/3.2);float r=smoothstep(.61,.63,w)*(1.-smoothstep(.79,.81,w)),g=smoothstep(.835,.845,w)*(1.-smoothstep(.895,.905,w));c=mix(c,c*vec3(1.25,.62,.52),r*.85);c=mix(c,c*vec3(.85,1.15,.85),g*.8);`)],
  Stucco: [['stucco_d', 'stucco_n'], stucco('vec3(.80,.665,.49)', .22)], StuccoTrim: [['stucco_d', 'stucco_n'], stucco('vec3(.90,.82,.69)', .22)],
  LeadFlashing: [[], simple('vec3(.17,.18,.20)', .5, .6)], Finial: [[], simple('vec3(.30,.20,.09)', .35, 1)], WroughtIron: [[], simple('vec3(.02,.02,.022)', .45, .5)], WhitePaint: [[], simple('vec3(.66,.64,.59)', .45, 0)],
  RedGranite: [[], `void surface(inout S s,vec2 uv,inout float a){s.col=mix(mix(vec3(.10,.025,.02),vec3(.30,.10,.075),rp(.35,.65,ns(vP*22.))),vec3(.03,.025,.025),rp(.6,.66,ns(vP*55.)));s.rough=.24;}`],
  OakDoor: [[], `void surface(inout S s,vec2 uv,inout float a){float n=fb(vec3(uv.x*22.,uv.y*1.3,1.));s.col=mix(vec3(.07,.03,.013),vec3(.19,.085,.035),rp(.3,.7,n))*(.8+.35*fb(vec3(uv.x*60.,uv.y*3.,4.)));s.rough=.45;}`],
  StainedGlass: [[], /* glsl */`
   vec3 pal(float f){return f<.2?vec3(.02,.05,.30):f<.36?vec3(.30,.012,.015):f<.52?vec3(.55,.24,.03):f<.66?vec3(.03,.20,.12):f<.8?vec3(.62,.50,.26):f<.92?vec3(.04,.12,.38):vec3(.40,.05,.08);}
   float tri(float x){float f=fract(x);return min(f,1.-f);}
   void surface(inout S s,vec2 uv,inout float al){float hw=vWin.x,id=vWin.y,q=.17,a=(uv.x+uv.y*.62)/q,c=(uv.x-uv.y*.62)/q;vec2 i=floor(vec2(a,c));float side=hw-abs(uv.x),bo=step(side,.16),pn=uv.y/.21;
    float e1=min(tri(a),tri(c))*q,e2=min(tri(pn)*.21,abs(side-.16)),e=mix(e1,e2,bo);float fw=fwidth(uv.x)+fwidth(uv.y),ld=max(clamp((.009-e)/fw+.5,0.,1.)*min(1.,.03/fw),clamp((.014-tri(uv.y/.62)*.62)/fw+.5,0.,1.)*min(1.,.03/fw));
    vec3 r=h3(vec3(i,id*10.+.5));float rb=h2(vec2(floor(pn)+sign(uv.x)*37.,id*10.));float big=ns(vec3(uv.x+id*7.3,uv.y,0.)*1.1);
    vec3 g=mix(pal(fract(r.x*.55+big*1.7)),pal(rb),bo);g=desat(g,.86)*.62*mix(.55,1.1,rp(.3,.7,ns(vec3(uv,3.)*9.)));
    s.col=mix(g*.45,vec3(.035,.036,.04),ld);s.rough=mix(.08,.55,ld);s.jit=(h3(vec3(i.yx,id*3.))-.5)*.085*(1.-ld);float lit=mix(.35,1.,h1(floor(id)*1.37));s.emis=g*vec3(1.,.74,.48)*1.25*lit*(1.-ld);}`],
  SashGlass: [[], /* glsl */`void surface(inout S s,vec2 uv,inout float al){float hh=vWin.x,id=vWin.y,d=h1(id*1.7+.3)*.9,bl=step(1.-d,uv.y/hh)*step(.42,h1(id*3.1+.7)),sl=mix(.6,1.,rp(0.,.35,fract(uv.y/.05)));float lit=step(.74,h1(id*5.3+.1));
    sl=mix(sl,.93,clamp(fwidth(uv.y)/.03,0.,1.));vec3 room=mix(vec3(.006,.006,.007),vec3(.045,.038,.03),rp(.35,.75,ns(vec3(uv.x+id*9.,uv.y,0.)*2.2)));s.col=mix(room,vec3(.42,.39,.33)*sl,bl);s.rough=.05;
    vec2 q=vec2(uv.x+id*3.,uv.y)*1.7;float n0=ns(vec3(q,0.));s.jit=vec3(ns(vec3(q.x+.12,q.y,0.))-n0,0.,ns(vec3(q.x,q.y+.12,0.))-n0)*.10+(vec3(h1(id*2.),h1(id*4.),h1(id*6.))-.5)*.012;
    s.emis=mix(vec3(.35,.16,.05),vec3(1.,.60,.28),rp(.3,.7,ns(vec3(uv.x+id*5.,uv.y,2.)*1.4)))*lit*(1.6-bl);}`],
}
function carved(t) { return `void surface(inout S s,vec2 uv,inout float a){vec3 c=mix(vec3(.30,.215,.135),vec3(.50,.385,.255),rp(.3,.7,fb(vP*2.3)));float g=ns(vP*30.),u=uv.x/.93,j=min(fract(u),1.-fract(u))*.93;c*=(1.-.5*line(j,.006))*mix(.80,1.10,h1(floor(u)*1.3))*mix(.86,1.05,rp(.3,.7,g));s.col=weather(c*${t},.5,.75);s.rough=.82;vec2 d=vec2(ns(vP*30.+vec3(.2,.2,0.)),ns(vP*30.+vec3(0.,0.,.2)))-g;s.n=normalize(vec3(-d*.5,1.));}` }
function slate(x) { return `void surface(inout S s,vec2 uv,inout float a){const float Z=2.6,K=.931;float t=uv.y/(Z*K),fl=floor(t);vec2 v=vec2((uv.x+fl*.73)/Z,fract(t)*K),gx=dFdx(uv)/Z,gy=dFdy(uv)/Z;vec3 c=desat(textureGrad(slate_d,v,gx,gy).rgb,.45)*.66*vec3(.86,.92,1.);vec4 n=textureGrad(slate_n,v,gx,gy);${x}s.col=c*mix(vec3(.72,.72,.70),vec3(1.12,1.10,1.05),rp(.3,.7,fb(vP*.5)));s.rough=n.b*.85;s.n=nrm(n);s.n.xy*=1.6;}` }
function stucco(t, k) { return `void surface(inout S s,vec2 uv,inout float a){vec4 n=texture2D(stucco_n,uv/2.);float g=ns(vP*19.);s.col=weather(texture2D(stucco_d,uv/2.).rgb*${t},${k},.45);s.rough=n.b;s.n=nrm(n);s.n.xy*=1.6;s.n.xy-=(vec2(ns(vP*19.+vec3(.25,.25,0.)),ns(vP*19.+vec3(0.,0.,.25)))-g)*.35;s.n=normalize(s.n);}` }
function simple(c, r, m) { return `void surface(inout S s,vec2 uv,inout float a){float n=fb(vP*6.);s.col=${c}*mix(.85,1.07,rp(.3,.7,n));s.rough=${r}*mix(1.15,.85,rp(.3,.7,n));s.metal=${m.toFixed(2)};}` }
export const building = name => { const k = F[name] ? name : 'Stucco'; if (!F[name]) console.warn('no material for', name); return make({ name: k, tex: F[k][0], surface: F[k][1], sun: k.endsWith('Glass') ? .10 : 1 }) }
// ---------- lawn + gravel ----------
export const LAWN = /* glsl */`vec3 lawnTone(vec2 p){float a=rp(.3,.7,fb(vec3(p*.09,1.))),b=rp(.3,.7,ns(vec3(p*.5,2.)));return mix(vec3(.62,.70,.50),vec3(1.05,1.,.82),a)*mix(vec3(1.08,1.,.78),vec3(.88,1.,.86),b);}`
export const ground = () => make({ name: 'ground', light: 'map', attrs: false, uv: 'pos', tex: ['grass_d', 'grass_n', 'gravel_d', 'gravel_n'], surface: `${LAWN}
 void surface(inout S s,vec2 uv,inout float a){float d=pathSD(uv),e=d+(fb(vec3(uv*2.6,0.))-.5)*.55,f=1.-smoothstep(-.05,.05,e);mat2 R=mat2(.6216,.7833,-.7833,.6216);vec2 u2=R*uv;float k=rp(.42,.58,fb(vec3(uv*.35,5.)));
 vec3 g=mix(texture2D(grass_d,uv/2.).rgb,texture2D(grass_d,u2/2.7).rgb,k);vec4 gn=mix(texture2D(grass_n,uv/2.),texture2D(grass_n,u2/2.7),k);g=mix(g,g*vec3(.72,.90,.34),.9)*lawnTone(uv)*.80;
 vec3 p=mix(texture2D(gravel_d,uv/3.4).rgb,texture2D(gravel_d,u2/2.9).rgb,k);vec4 pn=mix(texture2D(gravel_n,uv/3.4),texture2D(gravel_n,u2/2.9),k);p*=1.5*mix(vec3(.42,.35,.27),vec3(.92,.82,.68),rp(.32,.68,fb(vec3(uv*.55,3.))))*.8*mix(.72,1.12,rp(.3,.7,ns(vec3(uv*17.,1.))));p*=1.-.35*smoothstep(-.5,0.,e);
 s.col=mix(g,p,f);s.rough=mix(gn.b,pn.b,f);s.n=nrm(mix(gn,pn,f));s.n.xy*=1.3;}`, spec: .12, sun: .2, amb: .62 })
