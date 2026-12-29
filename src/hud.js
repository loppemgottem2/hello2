// Health bar (blood + heart), need bars, messages, inventory, prompts.
import * as THREE from 'three';
import { STATS, KEYS, ILL } from './survival.js';
import { drawPaper } from './textures.js';
import { clamp, lerp, damp, rnd, Rng } from './util.js';
import { INV } from './items.js';
import { Face } from './face.js';
import { GUN, round } from './guns.js';
import { BAG, POCKET, bagPic, moveUnit, pack, wears } from './bag.js';
import { BodyMap } from './bodymap.js';

const $ = (id) => document.getElementById(id);
const fmt = (t) => `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

const HEART = `precision highp float; uniform float uB; uniform vec2 uR;
float sm(float a, float b, float k){ float h=clamp(.5+.5*(b-a)/k,0.,1.); return mix(b,a,h)-k*h*(1.-h); }
float el(vec3 p, vec3 r){ float k=length(p/r); return k*(k-1.)/length(p/(r*r)); }
float cap(vec3 p, vec3 a, vec3 b, float r){ vec3 q=p-a, d=b-a; return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.))-r; }
float h3(vec3 p){ p=fract(p*.3183+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float ns(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fb(vec3 p){ return ns(p)*.55+ns(p*2.1)*.28+ns(p*4.3)*.17; }
float sg(vec2 p, vec2 a, vec2 b){ vec2 q=p-a,d=b-a; return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.)); }
vec3 qq(vec3 p){ float c=.866,s=.5; p.xy=mat2(c,-s,s,c)*p.xy; return p; }
vec2 vess(vec3 q){ vec2 p=q.xy+vec2(.022*sin(q.y*19.),.018*sin(q.x*21.+1.));
  float a=min(sg(p,vec2(.03,.24),vec2(.05,-.12)),sg(p,vec2(.05,-.12),vec2(.12,-.62)));
  a=min(a,sg(p,vec2(.05,.02),vec2(.27,-.2))+.004); a=min(a,sg(p,vec2(.07,-.2),vec2(.28,-.44))+.006); a=min(a,sg(p,vec2(.05,-.1),vec2(-.16,-.3))+.007); a=min(a,sg(p,vec2(.09,-.34),vec2(-.06,-.5))+.008);
  a=min(a,min(sg(p,vec2(-.04,.24),vec2(-.27,.08)),sg(p,vec2(-.27,.08),vec2(-.38,-.18)))); a=min(a,sg(p,vec2(-.27,.06),vec2(-.24,-.3))+.007); a=min(a,sg(p,vec2(.27,-.2),vec2(.36,-.4))+.009); a=min(a,sg(p,vec2(-.25,-.12),vec2(-.13,-.36))+.01);
  float v=min(sg(p,vec2(.075,.2),vec2(.1,-.14)),sg(p,vec2(.1,-.14),vec2(.165,-.56))); v=min(v,sg(p,vec2(.1,-.05),vec2(.31,-.08))+.005); return vec2(a,v); }
vec2 map(vec3 p){ float sq=uB*.085; vec3 o=p; p.xy+=vec2(-.015,.02)*uB; vec3 q=qq(p); float m=smoothstep(.32,-.15,q.y); q/=1.-sq*m; q.xz+=uB*m*.05*q.zx*vec2(1.,-1.);
  float tp=1.+.42*smoothstep(.1,-.75,q.y); vec3 t=vec3(q.x*tp-.03*(tp-1.),q.y,q.z*tp);
  float d=sm(el(t-vec3(.1,-.16,-.03),vec3(.345,.52,.34)),el(t-vec3(-.13,-.1,.1),vec3(.31,.42,.28)),.1);
  float at=1.+.05*(1.-uB); float ra=el(p-vec3(-.34,.2,.02),vec3(.19,.26,.2)*at); float la=el(p-vec3(.27,.3,.05),vec3(.15,.1,.13)*at)-.012*sin(p.x*40.)*sin(p.y*36.); d=sm(d,ra,.055); d=sm(d,la,.04);
  vec2 v=vess(q); float fr=step(0.,q.z); d-=(.017*smoothstep(.026,.004,v.x)+.013*smoothstep(.03,.006,v.y))*fr; d-=.008*fb(q*13.)+.004*sin(q.y*46.+q.x*24.+5.*ns(q*6.))*ns(q*4.);
  float pu=1.+.07*uB; float ao=cap(p,vec3(-.1,.2,.04),vec3(-.14,.6,0.),.115*pu); ao=sm(ao,cap(p,vec3(-.14,.6,0.),vec3(.0,.77,-.07),.112*pu),.05); ao=sm(ao,cap(p,vec3(.0,.77,-.07),vec3(.19,.68,-.2),.11),.05);
  ao=min(ao,cap(p,vec3(-.1,.72,-.02),vec3(-.17,.98,.0),.042)); ao=sm(ao,cap(p,vec3(.0,.8,-.06),vec3(.0,1.03,-.05),.038),.03); ao=sm(ao,cap(p,vec3(.1,.78,-.12),vec3(.16,1.,-.12),.038),.03);
  float pa=cap(p,vec3(.0,.16,.21),vec3(.1,.52,.1),.112*pu); pa=sm(pa,cap(p,vec3(.1,.52,.1),vec3(.43,.6,-.05),.072),.06); float sv=cap(p,vec3(-.35,.24,-.02),vec3(-.34,.86,-.05),.088);
  vec2 r=vec2(d,1.); float b=min(ao,min(pa,sv)); float id=b==ao?2.:b==pa?3.:4.; float j=sm(d,b,.045); return vec2(j-.003*fb(p*30.), d<b?1.:id); }
vec3 nor(vec3 p){ vec2 e=vec2(.004,0.); return normalize(vec3(map(p+e.xyy).x-map(p-e.xyy).x,map(p+e.yxy).x-map(p-e.yxy).x,map(p+e.yyx).x-map(p-e.yyx).x)); }
void main(){ vec2 u=(gl_FragCoord.xy-.5*uR)/uR.y; vec3 ro=vec3(u*2.02+vec2(.02,.14),2.), rd=vec3(0.,0.,-1.); float t=.9,mt=0.; bool hit=false; for(int i=0;i<64;i++){ vec2 m=map(ro+rd*t); if(m.x<.0018){hit=true;mt=m.y;break;} t+=m.x*.72; if(t>3.)break; }
  if(!hit){ gl_FragColor=vec4(0.); return; } vec3 p=ro+rd*t,n=nor(p),q=qq(p); vec2 v=vess(q); float f=fb(q*9.),g=fb(q*22.);
  vec3 mus=mix(vec3(.15,.008,.008),vec3(.36,.03,.024),f)*mix(.75,1.2,g); float fat=smoothstep(.1,.02,min(v.x,v.y))*smoothstep(.36,.6,f+.12)+smoothstep(.1,0.,abs(q.y-.25))*smoothstep(.35,.6,f)*.9; vec3 c=mix(mus,vec3(.66,.42,.17),clamp(fat,0.,1.)*.42); c=mix(c,vec3(.5,.02,.02),smoothstep(.017,.007,v.x)); c=mix(c,vec3(.13,.07,.17),smoothstep(.021,.01,v.y));
  if(mt>1.5) c=mix(mt<2.5?vec3(.42,.11,.08):mt<3.5?vec3(.27,.07,.09):vec3(.14,.06,.13),vec3(.5,.24,.14),smoothstep(.45,.75,f)*.5);
  vec3 bn=normalize(n+.35*(vec3(ns(p*38.),ns(p*38.+9.),ns(p*38.+21.))-.5)); vec3 L=normalize(vec3(-.55,.8,.75)),L2=normalize(vec3(.8,.1,.35)),V=vec3(0.,0.,1.); float df=max(dot(n,L),0.); float ao=clamp(map(p+n*.07).x/.07,0.,1.)*.6+.4; float wrap=max(dot(n,L)*.6+.4,0.);
  vec3 col=c*(vec3(1.15,1.02,.92)*df*1.05+wrap*vec3(.34,.05,.04)+.1)*ao; col+=c*max(dot(n,L2),0.)*vec3(.45,.2,.16); float sp=pow(max(dot(bn,normalize(L+V)),0.),70.)*.95+pow(max(dot(bn,normalize(L2+V)),0.),40.)*.22; col+=sp*vec3(1.,.93,.88); col+=pow(1.-max(n.z,0.),3.)*vec3(.22,.03,.03); gl_FragColor=vec4(pow(col,vec3(.4545)),1.); }`;

// The beat is drawn once, by the game's own renderer, into a sheet of frames. A second WebGL context,
// even a short-lived one, makes some Android WebViews clip the main view to that context's size.
const BEATS = 14;
class Heart {
  constructor(cv, r) {
    this.cv = cv; this.c = cv.getContext('2d'); const w = cv.width, h = cv.height, rt = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false }), px = new Uint8Array(w * h * 4), row = w * 4;
    const mat = new THREE.RawShaderMaterial({ uniforms: { uB: { value: 0 }, uR: { value: new THREE.Vector2(w, h) } }, vertexShader: 'attribute vec3 position; void main(){gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: HEART, blending: THREE.NoBlending, depthTest: false, depthWrite: false });
    const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat), sc = new THREE.Scene(), cam = new THREE.Camera(); q.frustumCulled = false; sc.add(q);
    this.sheet = document.createElement('canvas'); this.sheet.width = w * BEATS; this.sheet.height = h; const s = this.sheet.getContext('2d'), im = s.createImageData(w, h);
    for (let i = 0; i < BEATS; i++) { mat.uniforms.uB.value = i / (BEATS - 1); r.setRenderTarget(rt); r.render(sc, cam); r.readRenderTargetPixels(rt, 0, 0, w, h, px); for (let y = 0; y < h; y++) im.data.set(px.subarray((h - 1 - y) * row, (h - y) * row), y * row); s.putImageData(im, i * w, 0); }
    r.setRenderTarget(null); rt.dispose(); mat.dispose(); q.geometry.dispose();
  }
  draw(b, low) {
    const i = Math.round(clamp(b) * (BEATS - 1)), l = Math.round(low * 20); if (i === this.i && l === this.l) return; this.i = i; this.l = l;
    const c = this.c, w = this.cv.width, h = this.cv.height; c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, w, h); c.drawImage(this.sheet, i * w, 0, w, h, 0, 0, w, h);
    if (l) { c.globalCompositeOperation = 'source-atop'; c.fillStyle = `rgba(0,0,0,${1 - (1 - 0.0175 * l) ** 0.4545})`; c.fillRect(0, 0, w, h); }
  }
}

// A picture of one round for every kind of gun, taken once with the game's own renderer.
function roundPics(r) {
  const w = 44, h = 66, rt = new THREE.WebGLRenderTarget(w, h, { samples: 4 }), px = new Uint8Array(w * h * 4), sc = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1.5, -1.5, 0.1, 20), out = {}, cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha(), ac = r.autoClear; cam.position.z = 8;
  sc.add(new THREE.HemisphereLight(0xffffff, 0x665548, 1.7)); for (const [x, y, z, k] of [[-3, 3, 5, 2.6], [4, 1, 2, 1.1]]) { const l = new THREE.DirectionalLight(0xffffff, k); l.position.set(x, y, z); sc.add(l); }
  r.setClearColor(0, 0); r.autoClear = true;
  for (const D of Object.values(GUN)) {
    const m = round(D.ammo), b = new THREE.Box3().setFromObject(m), H = b.max.y - b.min.y, g = new THREE.Group(); m.position.y = -H / 2; g.add(m); g.rotation.z = -0.32; g.rotation.x = 0.22; g.scale.setScalar(Math.min(2.55 / H, 1.02 / (b.max.x - b.min.x))); sc.add(g); r.setRenderTarget(rt); r.clear(); r.render(sc, cam); r.readRenderTargetPixels(rt, 0, 0, w, h, px); sc.remove(g);
    const c = (out[D.ammo] = document.createElement('canvas')); c.width = w; c.height = h; const x = c.getContext('2d'), im = x.createImageData(w, h); for (let i = 0; i < h; i++) for (let j = 0; j < w; j++) { const s = ((h - 1 - i) * w + j) * 4, t = (i * w + j) * 4, a = px[s + 3] / 255; for (let k = 0; k < 3; k++) im.data[t + k] = a ? 255 * Math.min(1, px[s + k] / 255 / a) ** 0.4545 : 0; im.data[t + 3] = px[s + 3]; } x.putImageData(im, 0, 0); m.traverse((q) => { q.geometry?.dispose(); q.material?.dispose(); });
  }
  r.setRenderTarget(null); r.setClearColor(cc, ca); r.autoClear = ac; rt.dispose(); return out;
}

// Writing the same text again still makes the browser lay the page out again, so only write what changed.
const put = (id, k, v) => { const e = $(id); if (e[k] !== v) e[k] = v; };
// One bubble, painted once and stamped.
let bubble; const bubbleImg = () => { if (bubble) return bubble; bubble = document.createElement('canvas'); bubble.width = bubble.height = 32; const c = bubble.getContext('2d'), r = 15, x = 16, gg = c.createRadialGradient(x - r * 0.3, x - r * 0.3, r * 0.1, x, x, r); gg.addColorStop(0, 'rgba(235,110,90,.28)'); gg.addColorStop(0.75, 'rgba(150,20,14,.18)'); gg.addColorStop(1, 'rgba(240,120,100,.6)'); c.fillStyle = gg; c.beginPath(); c.arc(x, x, r, 0, 7); c.fill(); return bubble; };
const W = 340, BH = 58, CH = 210, ROWS = 20;
class BloodBar {
  constructor(r) {
    this.cv = $('blood'); this.dpr = 2; this.cv.width = W * 2; this.cv.height = CH * 2; this.c = this.cv.getContext('2d'); this.heart = new Heart($('heart'), r);
    this.lv = 1; this.film = 1; this.h = new Float32Array(ROWS); this.vh = new Float32Array(ROWS); this.slope = 0; this.vs = 0; this.bub = Array.from({ length: 34 }, () => this.newBub(true)); this.drops = []; this.phase = 0; this.leak = 0; this.stain = [];
  }
  newBub(any) { return { x: rnd(0.02, 1), y: any ? rnd(1) : 1.05, r: rnd() < 0.2 ? rnd(2.4, 4.4) : rnd(0.7, 2.2), s: rnd(0.12, 0.4), w: rnd(6.28) }; }
  hit(d) { const k = clamp(d / 12, 0.25, 2.2); for (let i = 0; i < ROWS; i++) this.vh[i] -= rnd(40, 150) * k; this.vs += rnd(-1, 1) * 9 * k; this.leak += clamp(d * 0.55, 1, 16); }
  // `tilt` leans the blood the way the phone leans; `jolt` throws it about. Slow losses (radiation, illness) only lower the level.
  update(dt, hp, sway, bpm, onBeat, tilt = 0, jolt = 0) {
    const old = this.lv; this.lv = damp(this.lv, hp / 100, 5, dt); this.film = Math.max(this.lv, this.film - dt * 0.035); if (this.lv > old + 0.0005) this.film = Math.max(this.film, this.lv);
    if (Math.abs(jolt) > 0.03) for (let i = 0; i < ROWS; i++) this.vh[i] += jolt * (60 + 50 * Math.sin(i * 0.7 + this.phase * 9));
    this.vs += (-(this.slope - tilt * 1.5) * 60 - this.vs * 2.2 + sway * 26 + jolt * 34) * dt; this.slope += this.vs * dt; this.slope = clamp(this.slope, -1.6, 1.6);
    // small even steps: with uneven frames one big step made the edge of the blood spike wildly
    for (let s = Math.ceil(dt / 0.009), q = dt / s; s > 0; s--) { for (let i = 0; i < ROWS; i++) { const l = this.h[i - 1] ?? this.h[i], r = this.h[i + 1] ?? this.h[i]; this.vh[i] += ((l + r - 2 * this.h[i]) * 260 - this.h[i] * 34 - this.vh[i] * 2.3 + rnd(-3, 3)) * q; } for (let i = 0; i < ROWS; i++) this.h[i] = clamp(this.h[i] + this.vh[i] * q, -26, 26); }
    const X0 = 6, X1 = W - 8, fx = X0 + (X1 - X0) * this.lv;
    while (this.leak >= 1 && this.drops.length < 60) { this.leak--; const x = clamp(fx + rnd(-46, 10), X0 + 8, X1 - 8); this.drops.push({ x, y: BH + 1, r: 0.4, R: rnd(1.8, 4.2), v: 0, hang: rnd(0.15, 0.9), y0: BH }); }
    this.leak = Math.min(this.leak, 14);
    for (const d of this.drops) { if (d.hang > 0) { d.hang -= dt; d.r = Math.min(d.R, d.r + dt * d.R * 2.4); d.y += dt * 5; } else { d.v += 520 * dt; d.y += d.v * dt; } } this.drops = this.drops.filter((d) => d.y < CH + 20);
    const b = this.phase + (dt * bpm) / 60; if (Math.floor(b) !== Math.floor(this.phase)) { onBeat(); } this.phase = b; const t = b % 1; this.beat = Math.exp(-(((t - 0.09) / 0.055) ** 2)) + 0.45 * Math.exp(-(((t - 0.31) / 0.07) ** 2));
    for (const q of this.bub) { q.y -= q.s * dt * (0.6 + this.beat * 0.8); q.w += dt * 3; if (q.y < -0.02 || q.x > 1) Object.assign(q, this.newBub(false)); }
    this.draw(fx, X0, X1); this.heart.draw(this.beat, clamp(1 - hp / 40));
  }
  draw(fx, X0, X1) {
    const c = this.c; c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); c.clearRect(0, 0, W, CH); const Y0 = 5, Y1 = BH - 3, R = 23, edge = (i) => { const y = i / (ROWS - 1) - 0.5; return fx + this.h[i] + this.slope * y * 24 + (y * y - 0.12) * 14; };
    const shape = (g = 0) => { c.beginPath(); c.roundRect(X0 - g, Y0 - g, X1 - X0 + 2 * g, Y1 - Y0 + 2 * g, R + g); };
    // drips and their trails behind the frame
    for (const d of this.drops) { const g = c.createLinearGradient(0, d.y0, 0, d.y); g.addColorStop(0, 'rgba(96,4,4,.85)'); g.addColorStop(1, 'rgba(130,8,6,.95)'); c.fillStyle = g; const L = Math.min(d.y - d.y0, 34), n = d.hang > 0 ? d.r * 0.8 : d.r * 0.42; c.beginPath(); c.moveTo(d.x - n * 0.5, d.y - L); c.quadraticCurveTo(d.x - n * 0.4, d.y - d.r, d.x - d.r, d.y); c.arc(d.x, d.y, d.r, Math.PI, 0, true); c.quadraticCurveTo(d.x + n * 0.4, d.y - d.r, d.x + n * 0.5, d.y - L); c.fill(); c.fillStyle = 'rgba(255,190,180,.55)'; c.beginPath(); c.ellipse(d.x - d.r * 0.35, d.y - d.r * 0.1, d.r * 0.18, d.r * 0.35, 0.3, 0, 7); c.fill(); }
    c.save(); shape(); c.fillStyle = 'rgba(14,9,8,.72)'; c.fill(); c.clip();
    const film = X0 + (X1 - X0) * this.film; if (film > fx) { const g = c.createLinearGradient(fx, 0, film, 0); g.addColorStop(0, 'rgba(96,6,5,.62)'); g.addColorStop(1, 'rgba(60,4,4,.12)'); c.fillStyle = g; c.fillRect(X0, Y0, film - X0, BH); }
    if (this.lv > 0.004) {
      c.beginPath(); c.moveTo(X0 - 30, Y0 - 4); for (let i = 0; i < ROWS; i++) { const y = lerp(Y0 - 1, Y1 + 1, i / (ROWS - 1)); c.lineTo(edge(i), y); } c.lineTo(X0 - 30, Y1 + 4); c.closePath(); const g = c.createLinearGradient(0, Y0, 0, Y1); g.addColorStop(0, '#5d0303'); g.addColorStop(0.16, '#a80c09'); g.addColorStop(0.42, '#8c0706'); g.addColorStop(0.8, '#560303'); g.addColorStop(1, '#2b0101'); c.fillStyle = g; c.fill(); c.save(); c.clip();
      const t = this.phase; for (let k = 0; k < 4; k++) { c.strokeStyle = `rgba(${k & 1 ? '190,24,16' : '40,0,0'},.16)`; c.lineWidth = 7; c.beginPath(); for (let x = X0; x <= fx + 20; x += 9) c.lineTo(x, Y0 + 9 + k * 12 + Math.sin(x * 0.034 + t * 0.7 + k * 2) * 6 + Math.sin(x * 0.081 - t * 0.9 + k) * 3); c.stroke(); }
      for (const q of this.bub) { const x = X0 + q.x * (X1 - X0) + Math.sin(q.w) * 1.8, y = Y0 + q.y * (Y1 - Y0); if (x > fx + 10) continue; const z = q.r * 32 / 15; c.drawImage(bubbleImg(), x - z / 2, y - z / 2, z, z); c.fillStyle = 'rgba(255,225,215,.8)'; c.beginPath(); c.arc(x - q.r * 0.35, y - q.r * 0.4, q.r * 0.2, 0, 7); c.fill(); }
      c.restore(); // bright meniscus and froth along the moving edge
      c.lineWidth = 2.4; c.strokeStyle = 'rgba(214,44,30,.85)'; c.beginPath(); for (let i = 0; i < ROWS; i++) c.lineTo(edge(i) - 1, lerp(Y0 - 1, Y1 + 1, i / (ROWS - 1))); c.stroke(); for (let i = 1; i < ROWS; i += 2) { const r = 1 + ((i * 7) % 5) * 0.45, y = lerp(Y0, Y1, i / (ROWS - 1)); c.strokeStyle = 'rgba(240,110,90,.55)'; c.lineWidth = 0.7; c.beginPath(); c.arc(edge(i) - 3 - r, y, r, 0, 7); c.stroke(); }
    }
    const gl = c.createLinearGradient(0, Y0, 0, Y1); gl.addColorStop(0, 'rgba(255,255,255,.05)'); gl.addColorStop(0.1, 'rgba(255,240,230,.34)'); gl.addColorStop(0.24, 'rgba(255,240,230,.05)'); gl.addColorStop(0.85, 'rgba(255,255,255,0)'); gl.addColorStop(1, 'rgba(255,220,200,.14)'); c.fillStyle = gl; c.fillRect(X0, Y0, X1 - X0, Y1 - Y0); c.restore();
    shape(1); c.lineWidth = 3.4; c.strokeStyle = '#1b1512'; c.stroke(); shape(1); c.lineWidth = 1.5; const m = c.createLinearGradient(0, 0, W, BH); m.addColorStop(0, '#8a6a50'); m.addColorStop(0.35, '#4a3222'); m.addColorStop(0.6, '#93725a'); m.addColorStop(1, '#3d2a1e'); c.strokeStyle = m; c.stroke();
  }
}

export class Hud {
  constructor(onUse, renderer) {
    this.bar = new BloodBar(renderer); this.onUse = onUse; const r = $('stats'), more = $('more'); this.sel = null; this.el = {}; r.innerHTML = more.innerHTML = ''; // the 14 rows of 1.0.0 keep their exact places, the later ones stand beside them
    for (const k of KEYS) { const s = STATS[k], b = document.createElement('button'); b.className = 'stat'; b.setAttribute('aria-label', s.name); b.innerHTML = `<b></b><span class="tube"><i style="background:${s.color}"></i></span><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="${s.icon}"/></svg>`; b.onclick = (e) => { e.stopPropagation(); this.select(this.sel === k ? null : k); b.blur(); }; (KEYS.indexOf(k) < 14 ? r : more).append(b); this.el[k] = { b, f: b.querySelector('i'), g: b.querySelector('b'), sh: -1, gt: 0 }; }
    this.rounds = roundPics(renderer); $('bagb').prepend(bagPic(renderer)); $('bagb').onclick = (e) => { e.stopPropagation(); this.openBag(!this.bagOpen); $('bagb').blur(); };
    this.face = new Face($('web')); this.map = new BodyMap($('bodymap')); $('big').hidden = true;
  }
  select(k) { this.sel = k; for (const q of KEYS) this.el[q].b.classList.toggle('sel', q === k); const p = $('info'); p.hidden = !k; if (k) { const s = STATS[k]; p.innerHTML = `<b></b><p>${s.what}</p><dl><dt id="whyt">Why it went up</dt><dd id="why"></dd><dt>Goes up from</dt><dd>${s.up}</dd><dt>Comes down with</dt><dd>${s.down}</dd></dl>`; this.title = p.querySelector('b'); this.whyT = 0; } }
  // What actually pushed this bar up this round, biggest first.
  why(s, k) {
    const o = $('why'), rows = []; if (k === 'disease') for (const i of s.ill) if (i.on) { const d = ILL[i.id]; rows.push([`${d.name}, from ${d.from} (${['', 'mild', 'unpleasant', 'serious', 'dangerous', 'deadly'][d.danger]})`, d.danger * 13]); }
    if (k === 'hygiene') rows.push(['Need to sleep', s.tired, 1]);
    for (const [w, q] of [...s.why[k]].sort((a, b) => b[1].d - a[1].d).slice(0, 6)) if (q.d >= 1) rows.push([w + (q.n > 1 ? `, ${q.n === 2 ? 'twice' : q.n + ' times'}` : ''), q.d]);
    const key = JSON.stringify(rows.map(([a, b]) => [a, Math.round(b)])); if (key === this.whyK && o.childNodes.length) return; this.whyK = key; o.textContent = ''; if (!rows.length) { o.textContent = 'Nothing yet.'; return; }
    for (const [t, d, pc] of rows) { const e = document.createElement('div'), n = document.createElement('span'); e.textContent = t; n.textContent = pc ? `${Math.round(d)} of 100` : '+' + Math.round(d); e.append(n); o.append(e); }
  }
  log(t, cls = '') { const l = $('log'), last = l.firstChild; if (last && last.textContent === t && last.age < 3) return; const d = document.createElement('div'); d.textContent = t; d.className = cls; d.age = 0; l.prepend(d); while (l.children.length > 5) l.lastChild.remove(); }
  update(dt, g) {
    const s = g.s, danger = clamp(1 - s.health / 60), bpm = 64 + danger * 70 + s.pain * 46 + (s.lastHurt < 8 ? 14 : 0) + g.fear * 40 + (g.pl.running ? 18 : 0);
    this.bt = (this.bt || 0) + dt; if (Math.abs(g.jolt) > Math.abs(this.bj || 0)) this.bj = g.jolt; // the liquid is painted 30 times a second, which looks the same and costs half
    if (this.bt > 0.03) this.bar.update(this.bt, s.health, g.sway, bpm, () => g.a.beat(0.05 + danger * 0.3 + s.pain * 0.16 + g.fear * 0.22), g.tilt, this.bj), (this.bt = this.bj = 0);
    this.map.update(dt, g);
    const pops = []; for (const k of KEYS) { const e = this.el[k], v = Math.round(s.v[k]); if (e.sh !== v) { e.sh = v; e.f.style.height = v + '%'; e.b.classList.toggle('hot', v >= 65); e.b.classList.toggle('mid', v >= 40 && v < 65); } e.gt -= dt; /* whatever made it rise, the number is what the meter really gained since the last one */ if (e.of !== s) { e.of = s; e.from = s.v[k]; } if (s.v[k] < e.from) e.from = s.v[k]; const up = Math.floor(s.v[k] - e.from + 0.02); if (e.gt <= 0 && up >= 1) { e.g.textContent = '+' + up; e.from += up; e.gt = 1.4; e.b.classList.remove('gain'); pops.push(e.b); } if (s.pulse[k]) { s.pulse[k] = 0; e.b.classList.remove('up'); void e.b.offsetWidth; e.b.classList.add('up'); } } if (pops.length) { void pops[0].offsetWidth; for (const b of pops) b.classList.add('gain'); }
    if (this.sel && this.title) { const v = s.v[this.sel]; const how = v < 15 ? 'fine' : v < 40 ? 'raised' : v < 65 ? 'high' : v < 88 ? 'severe' : 'critical', c = 37 + (s.heat > 0 ? s.heat * 0.05 : s.heat * 0.09); const tx = this.sel === 'temperature' ? `Temperature: ${c.toFixed(1)} °C, ${v < 15 ? 'fine' : s.heat < 0 ? 'cold' : 'hot'}` : `${STATS[this.sel].name}: ${Math.round(v)} of 100, ${how}`; if (tx !== this.title.textContent) this.title.textContent = tx; this.whyT -= dt; if (this.whyT <= 0) { this.whyT = 0.4; this.why(s, this.sel); } }
    { const v = s.heat < 0 ? '#5aa9d6' : '#d9683a'; if (v !== this.heatC) this.el.temperature.f.style.background = this.heatC = v; }
    for (const d of [...$('log').children]) { d.age += dt; if (d.age > 8) d.classList.add('out'); if (d.age > 9.2) d.remove(); }
    const t = Math.max(0, g.left); put('time', 'textContent', fmt(Math.ceil(t))); $('time').classList.toggle('late', t < 120);
    put('goal', 'textContent', `${g.done ? 1 : 0}/1`);
    const bt = g.battery; $('torch').hidden = !g.pl.torchHeld; { const v = Math.round(bt * 2) / 2 + '%'; if (v !== this.chW) $('charge').style.width = this.chW = v; } $('charge').classList.toggle('low', bt < 20);
    { const k = g.guns.cur, D = GUN[k]; $('ammo').hidden = !D; if (D) { const n = g.guns.mag[k]; put('rounds', 'textContent', `${n}/${D.mag}`); $('ammo').classList.toggle('none', !n); if (this.rk !== k) { this.rk = k; const c = $('round').getContext('2d'); c.clearRect(0, 0, 44, 66); c.drawImage(this.rounds[D.ammo], 0, 0); } } } // only with a gun in your hands
  }
  prompt(t, k, prog) { const p = $('prompt'); p.hidden = !t; if (t) { put('ptext', 'textContent', t); put('pkey', 'textContent', k); const v = (prog || 0) * 100 + '%'; if (v !== this.prW) $('pring').style.width = this.prW = v; } $('dot').classList.toggle('on', !!t); }
  // Four squares of pocket, always on screen in a plain row, and nine more behind the bag's button. A thing takes as many squares as it is big.
  inv(o) {
    const to = (bag, r, c) => (e) => { e.stopPropagation(); this.moveTo(bag, r, c); }; this.own = o; const P = pack(o), w = o.on?.() || {}, worn = Object.keys(w).filter((k) => (w[k] || k === 'bag') && o[k] > 0).map((k) => ({ k, n: 1, w: 1, worn: w[k] ? 'on' : 'off' })), all = [...P.pockets, ...P.bag, ...worn], cells = (n, w) => Array.from({ length: n }, (_, i) => { const e = document.createElement('i'); e.style.gridArea = `${((i / w) | 0) + 1}/${(i % w) + 1}`; e.onclick = to(true, (i / w) | 0, i % w); return e; });
    this.slots = all.map((q) => q.k); this.units = all; const hk = this.held?.() || [], eq = (this.eq ??= {}), ids = P.pockets.concat(P.bag); if (!ids.some((q) => q.id === this.lit)) this.lit = null; const lit = hk.filter(Boolean).map((k) => (ids.some((q) => q.k === k && q.id === eq[k]) ? eq[k] : ids.find((q) => q.k === k)?.id)); if (!wears(o)) this.bagOpen = false;
    const box = (q, i) => { const b = document.createElement('button'), c = $('inv'); if (i < P.pockets.length || q.worn) b.className = 'w' + q.w; else b.style.gridArea = `${q.r + 1}/${q.c + 1}/span ${q.h}/span ${q.w}`; if (i < 9) { const n = document.createElement('kbd'); n.textContent = i + 1; b.append(n); } const t = document.createElement('span'); t.textContent = INV[q.k].name + (q.worn ? ` (${q.worn})` : ''); if (t.textContent.length > 11 && q.w < 2) b.classList.add('long'); b.append(t); if (q.n > 1) { const e = document.createElement('em'); e.textContent = '×' + q.n; b.append(e); } b.title = 'Take it in your hand'; b.dataset.k = q.k; if (!q.worn && this.bagOpen && q.id === this.lit) b.classList.add('pick'); if (q.worn ? hk.includes(q.k) && !ids.some((u) => u.k === q.k) : lit.includes(q.id)) { b.classList.add('lit'); b.setAttribute('aria-pressed', 'true'); }
      b.onpointerdown = (e) => e.stopPropagation(); b.oncontextmenu = (e) => e.preventDefault(); b.onclick = (e) => { e.stopPropagation(); this.tapItem(i); b.blur(); }; return b; };
    // with the bag open you see the empty pockets too, to move things into
    const row = P.pockets.map((q, i) => ({ c: q.c, e: box(q, i) })); if (this.bagOpen) for (let c = 0; c < POCKET; c++) if (!P.pockets.some((q) => c >= q.c && c < q.c + q.w)) { const e = document.createElement('i'); e.onclick = to(false, 0, c); row.push({ c, e }); } $('pockets').replaceChildren(...row.sort((a, b) => a.c - b.c).map((q) => q.e)); $('sack').replaceChildren(...cells(BAG * BAG, BAG), ...P.bag.map((q, i) => box(q, i + P.pockets.length)));
    $('worn').replaceChildren(...worn.map((q, i) => box(q, i + P.pockets.length + P.bag.length))); // what you wear takes no square
    $('bagb').hidden = !wears(o); const n = P.bag.reduce((a, q) => a + q.w * q.h, 0); $('bagn').textContent = `${n}/${BAG * BAG}`; $('bagbox').hidden = !this.bagOpen; $('bagb').setAttribute('aria-expanded', !!this.bagOpen);
  }
  // One tap takes a thing in your hand, another puts it away. What you wear is picked out the same way, and the use button takes it off.
  tapItem(i) { const q = this.units?.[i]; if (!q) return; if (q.worn) { this.onTap(q.k); this.lit = null; this.inv(this.own); return; } const other = this.held?.().includes(q.k) && this.units.some((u) => u !== q && u.k === q.k && u.id === this.eq[q.k]); if (!other) this.onTap(q.k); this.eq[q.k] = q.id; this.lit = q.id; this.inv(this.own); }
  // Then a tap on an empty box moves it there, in the bag or in your pockets.
  moveTo(bag, r, c) { const id = this.lit; if (!id) { this.log('Tap a thing first, then the box'); return; } if (moveUnit(this.own, id, bag, r, c)) { this.lit = id; this.inv(this.own); } else this.log('It does not fit there'); }
  openBag(on) { if (!this.own || !wears(this.own)) { this.log(this.own?.bag ? 'Put the bag on first' : 'You have no bag. Your pockets hold four squares.'); return; } if (this.bagOpen === on) return; this.bagOpen = on; this.lit = null; this.inv(this.own); this.onBag?.(on); }
  note(t) { const n = $('note'), c = document.createElement('canvas'), h = Math.round(300 + t.length * 1.1); c.width = 640; c.height = h; drawPaper(c.getContext('2d'), 640, h, new Rng(t.length * 131 + t.charCodeAt(3))); n.style.backgroundImage = `url(${c.toDataURL()})`; $('notet').textContent = t; n.hidden = false; $('notex').onclick = (e) => { e.stopPropagation(); this.closeNote(); }; }
  closeNote() { $('note').hidden = true; }
}
export { fmt };
