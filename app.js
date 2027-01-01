import * as THREE from 'three';
import {dayNow, seasonOf, TINT} from './life.js';
import {makeCar, mirror, meadow, SHADE, SMOOTH} from './look.js';

const $ = id => document.getElementById(id);
// Спільне з грою (game.js): у грі вона сама вирішує, де світло, яка погода й куди дивиться камера
export const world = {game: null};
const KINDS = [['2.2'], [], ['1.2'], ['2.1'], ['2.2', '1.2']];           // черги будинків, як у make_village.py
const SOURCES = ['https://raw.githubusercontent.com/uapowerguardkit/outage-data-ua/main/data/kyiv-region.json',
  'https://raw.githubusercontent.com/osinniy/outage-data-ua-clean/HEAD/data/kyiv-region.json'];
const METEO = 'https://api.open-meteo.com/v1/forecast?latitude=50.16&longitude=30.85&current=temperature_2m,weather_code,cloud_cover,snow_depth,wind_speed_10m'
  + '&hourly=temperature_2m,weather_code,cloud_cover,snow_depth,wind_speed_10m&daily=sunrise,sunset&timezone=Europe%2FKyiv&forecast_days=1&wind_speed_unit=ms';
const HOUR = {yes: '++', no: '--', first: '-+', second: '+-', maybe: '??', mfirst: '?+', msecond: '+?'};
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

// ---------- час і дані ----------
const kyiv = new Intl.DateTimeFormat('en-CA', {timeZone: 'Europe/Kyiv', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'});
function local(d = new Date()) {
  const p = Object.fromEntries(kyiv.formatToParts(d).map(x => [x.type, x.value]));
  return {day: `${p.year}-${p.month}-${p.day}`, min: +p.hour * 60 + +p.minute + +p.second / 60};
}
const S = {days: null, emergency: false, meteo: null, live: true, min: local().min, failed: false};
const hm = m => `${Math.floor(m / 60)}:${String(Math.round(m) % 60).padStart(2, '0')}`;

async function loadSchedule() {
  const got = await Promise.allSettled(SOURCES.map(async u => {
    const r = await fetch(u, {cache: 'no-store'}); if (!r.ok) throw r.status; return r.json();
  }));
  const ok = got.filter(x => x.status === 'fulfilled' && x.value?.fact?.data).map(x => x.value)
    .sort((a, b) => (b.lastUpdated || '').localeCompare(a.lastUpdated || ''));
  S.failed = !ok.length;
  if (ok.length) {
    const raw = ok[0], days = {};
    for (const [ts, q] of Object.entries(raw.fact.data)) {
      const d = days[local(new Date(ts * 1000)).day] = {};
      for (const g of ['1.2', '2.1', '2.2']) if (q['GPV' + g]) d[g] = Array.from({length: 24}, (_, h) => HOUR[q['GPV' + g][h + 1]] || '  ').join('');
    }
    S.days = days;
    S.emergency = !!raw.meta?.emergency || /не діє/i.test(raw.attention?.text || '');
  }
  strip();
}
async function loadWeather() {
  try { const r = await fetch(METEO); if (r.ok) S.meteo = {...await r.json(), at: Date.now()}; } catch {}
}
const row = q => S.days?.[local().day]?.[q];
const state = (q, min) => S.emergency ? ' ' : row(q)?.[Math.floor(min / 30)] ?? ' ';
function sky(min) {
  if (world.game) return world.game.sky;
  const m = S.meteo; if (!m || Date.now() - m.at > 3 * 3600e3) return null;
  const h = Math.floor(min / 60), pick = k => S.live ? m.current[k] : m.hourly[k]?.[h];
  return {temp: pick('temperature_2m'), code: pick('weather_code') ?? 0, cloud: pick('cloud_cover') ?? 0, snow: pick('snow_depth') ?? 0, wind: pick('wind_speed_10m') ?? 2};
}
function word(s) {
  const c = s.code;
  return c >= 95 ? 'гроза' : [71, 73, 75, 77, 85, 86].includes(c) ? 'сніг' : c >= 51 && c <= 57 ? 'мряка' : c >= 61 && c <= 82 ? 'дощ'
    : c === 45 || c === 48 ? 'туман' : s.cloud >= 70 ? 'хмарно' : s.cloud >= 30 ? 'мінлива хмарність' : 'ясно';
}
function strip() {
  const r = row('2.2');
  $('strip').replaceChildren(...Array.from({length: 48}, (_, i) => {
    const e = document.createElement('i'), s = S.emergency ? ' ' : r?.[i] ?? ' ';
    e.className = {'+': 'p', '?': 'm', ' ': 'u'}[s] || ''; return e;
  }));
}

// ---------- сцена ----------
const phone = matchMedia('(pointer: coarse)').matches;
const renderer = new THREE.WebGLRenderer({canvas: $('c'), antialias: true, powerPreference: 'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio, phone ? 1.6 : 2));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, 1, .3, 5200);
scene.fog = new THREE.Fog(0x111827, 200, 3600);
const hemi = new THREE.HemisphereLight(0xffffff, 0x334455, 1), sun = new THREE.DirectionalLight(0xffffff, 1);
scene.add(hemi, sun, sun.target); sun.castShadow = true; sun.shadow.mapSize.setScalar(phone ? 1024 : 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .12; const sunDir = new THREE.Vector3(.5, .8, .6);
let reach = 0;
function shade() {   // тіні рахуємо лише довкола глядача: зблизька чіткі, здалеку ширші
  const R = Math.round(clamp(camera.position.y * 1.7 + 42, 55, 300) / 15) * 15, c = sun.shadow.camera, d = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion); d.y = 0; d.normalize();
  if (R !== reach) { reach = R; Object.assign(c, {left: -R, right: R, top: R, bottom: -R, near: 1, far: 900}); c.updateProjectionMatrix(); }
  const step = R * 2 / sun.shadow.mapSize.x * 8, x = camera.position.x + d.x * R * .75, z = camera.position.z + d.z * R * .75; sun.target.position.set(Math.round(x / step) * step, 0, Math.round(z / step) * step); sun.position.copy(sunDir).normalize().multiplyScalar(420).add(sun.target.position);
}
const V = (x, y, h = 0) => new THREE.Vector3(x, h, -y);
const U = {time: {value: 0}, night: {value: 1}, power: {value: [0, 0, 0, 0, 0]}, game: {value: 0}, cut: {value: Array.from({length: 10}, () => new THREE.Vector3())}, storm: {value: 0}, lightDir: {value: new THREE.Vector3(.5, .8, .6)}, lightCol: {value: new THREE.Color()}, snowy: {value: 0}, rainy: {value: 0}, fogColor: {value: scene.fog.color}, fogNear: {value: 200}, fogFar: {value: 3600},
  cam: {value: camera.position}, wind: {value: 2}, amount: {value: 0}, dpr: {value: renderer.getPixelRatio()}, tint: {value: new THREE.Color()}};
const FOG = 'uniform vec3 fogColor;uniform float fogNear,fogFar;float fogAt(float d){return clamp((d-fogNear)/(fogFar-fogNear),0.,1.);}';
const POWER = `uniform float power[5];uniform float night,game,storm;uniform vec3 cut[10];
float powerOf(float q,float delay,vec2 at){if(game>.5){float o=1.-storm;for(int i=0;i<10;i++)if(cut[i].z>.5){float k=smoothstep(cut[i].z-5.,cut[i].z,distance(at,cut[i].xy));o=storm>.5?max(o,1.-k):o*k;}return o;}float p=q<.5?power[0]:q<1.5?power[1]:q<2.5?power[2]:q<3.5?power[3]:power[4];return smoothstep(delay,delay+.04,p*1.04);}`;

function flatLayer(polys, order, material) {
  const geos = [], pos = [], idx = [];
  for (const rings of polys) {
    const pts = rings.map(r => { const o = []; for (let i = 0; i < r.length; i += 2) o.push(new THREE.Vector2(r[i] / 10, r[i + 1] / 10)); return o; });
    if (pts[0].length < 3) continue;
    if (THREE.ShapeUtils.isClockWise(pts[0])) pts[0].reverse();
    const holes = pts.slice(1).filter(h => h.length > 2).map(h => THREE.ShapeUtils.isClockWise(h) ? h : h.reverse());
    const base = pos.length / 3;
    for (const p of [pts[0], ...holes].flat()) pos.push(p.x, 0, -p.y);
    for (const t of THREE.ShapeUtils.triangulateShape(pts[0], holes)) idx.push(base + t[0], base + t[1], base + t[2]);
  }
  return layer(pos, idx, order, material);
}
function layer(pos, idx, order, material, track) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => i % 3 === 1 ? 1 : 0), 3));
  g.setAttribute('track', new THREE.Float32BufferAttribute(track || new Float32Array(pos.length / 3), 1)); g.setIndex(idx);
  Object.assign(material, {depthWrite: false, side: THREE.DoubleSide});
  const m = new THREE.Mesh(g, material); m.renderOrder = order; m.frustumCulled = false; m.receiveShadow = true; scene.add(m); return m;
}
const BUMP = `#include <normal_fragment_maps>
{vec3 a=dFdx(-vViewPosition),b=dFdy(-vViewPosition),r=cross(b,normal),q=cross(normal,a);float D=dot(a,r);normal=normalize(abs(D)*normal-sign(D)*(dFdx(bumpH)*r+dFdy(bumpH)*q)+1e-9);}`;
const paints = [];   // шари, що біліють від снігу
function grain(m, amount) {   // трава, сніг і ґрунт уже не пласкі
  m.onBeforeCompile = s => {
    s.uniforms.amount = {value: amount}; s.uniforms.rainy = U.rainy; s.uniforms.skyTint = U.tint; s.vertexShader = 'attribute float track;varying float vTrack;varying vec3 vAt;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvTrack=track;vAt=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = `float bumpH=0.;uniform float amount,rainy;uniform vec3 skyTint;varying float vTrack;varying vec3 vAt;
float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
` + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
{float far=exp(-length(vAt-cameraPosition)/170.);float f7=n2(vAt.xz*7.),f2=n2(vAt.xz*2.6),g=n2(vAt.xz*.045)*.55+n2(vAt.xz*.32)*.3+(f2*.5+f7*.35)*far;diffuseColor.rgb*=1.+(g-.62)*amount;bumpH=(f2*.07+f7*.025)*far*far;
float t=abs(vTrack);if(t>1e-6){float w=n2(vAt.xz*.6)*.12;diffuseColor.rgb*=1.-.2*smoothstep(.16,.07,abs(t-.45+w*.3))*(.6+.4*far);diffuseColor.rgb*=1.+.16*smoothstep(.72,1.,t+w);float nr=far*far,ck=0.,gr=(h2(mod(floor(vAt.xz*22.),97.))-.5)*nr;diffuseColor.rgb*=1.+gr*.2-ck*.42;float ed=smoothstep(.8,.99,t+(f2-.5)*.22);diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.02,.9,.74),ed*.8);bumpH=(f7*.012+gr*.012-ck*.03+ed*f7*.04)*nr;}}`).replace('#include <normal_fragment_maps>', BUMP).replace('#include <opaque_fragment>', `if(rainy>.01&&abs(vTrack)>1e-6){float q=smoothstep(.5,.62,n2(vAt.xz*.17)*.7+n2(vAt.xz*.5)*.3)*rainy;vec3 E=normalize(cameraPosition-vAt);float f=.25+.75*pow(1.-max(E.y,0.),3.);outgoingLight=mix(outgoingLight*(1.-.3*rainy),skyTint*1.7+outgoingLight*.35,q*f);}
#include <opaque_fragment>`);
  }; return m;
}
const SEASON = seasonOf(dayNow()), tinted = (summer, kind) => new THREE.Color(TINT[kind]?.[SEASON] ?? summer);   // узимку без снігу лишається літній колір
const paint = (summer, winter, kind, amount = .34) => { const m = grain(new THREE.MeshLambertMaterial({color: summer}), amount); paints.push([m, tinted(summer, kind), new THREE.Color(winter)]); return m; };

const inPoly = (x, y, r) => {
  let c = false;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    const xi = r[i] / 10, yi = r[i + 1] / 10, xj = r[j] / 10, yj = r[j + 1] / 10;
    if (yi > y !== yj > y && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
  }
  return c;
};
const box = r => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (let i = 0; i < r.length; i += 2) { a = Math.min(a, r[i]); c = Math.max(c, r[i]); b = Math.min(b, r[i + 1]); d = Math.max(d, r[i + 1]); } return [a / 10, b / 10, c / 10, d / 10]; };
const grid = new Map(), cell = (x, y) => Math.floor(x / 25) + ',' + Math.floor(y / 25);
let roads = [], homeAt = null;
const SUB = [-607, 891];   // підстанція «Кийлів»: звідси хвилею вмикаються вікна
const soft = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.35, 'rgba(255,255,255,.4)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();

const roofColors = []; let snowRoofs, smoke;
function build(D) {
  const ground = new THREE.PlaneGeometry(16000, 16000).rotateX(-Math.PI / 2);
  const gm = new THREE.Mesh(ground, paint(0x6c8f47, 0xd8dfeb, 'ground')); gm.material.depthWrite = false; gm.renderOrder = -10; gm.receiveShadow = true; scene.add(gm);
  flatLayer(D.land, -9, paint(0x86aa55, 0xe6ebf4, 'land')); const sand = flatLayer(D.sand, -8, paint(0xe0c98c, 0xe9ecf2)); flatLayer(D.wood, -7, paint(0x4f7d3e, 0xc3cfd9, 'wood'));
  const pond = flatLayer(D.water, -6, new THREE.ShaderMaterial({uniforms: U,
    vertexShader: 'varying vec3 w;varying float d;void main(){w=(modelMatrix*vec4(position,1.)).xyz;vec4 v=viewMatrix*vec4(w,1.);d=-v.z;gl_Position=projectionMatrix*v;}',
    fragmentShader: `${FOG}uniform float time,night,wind;uniform vec3 tint,lightDir,lightCol;varying vec3 w;varying float d;
      void main(){vec2 p=w.xz*.35;float t=time*(.5+wind*.08);
      float a=sin(p.x*1.3+t)+sin(p.y*1.7-t*1.2)+sin((p.x+p.y)*.9+t*.7)+sin((p.x*.6-p.y*1.9)+t*1.4);
      float near=exp(-d/260.);vec3 c=mix(vec3(.16,.33,.45),vec3(.05,.12,.23),night);c=mix(c,pow(tint,vec3(.4545)),.28);
      c+=near*a*.022+near*smoothstep(2.6,3.6,a)*mix(.35,.16,night);c=pow(max(c,0.),vec3(2.2));vec3 N=normalize(vec3(cos(p.x*1.3+t)*.1+cos((p.x+p.y)*.9+t*.7)*.07+cos(p.x*4.1-t*2.)*.05,1.,cos(p.y*1.7-t*1.2)*.1+cos(p.y*3.7+t*1.7)*.05)),E=normalize(cameraPosition-w);
      float sp=pow(max(dot(reflect(-lightDir,N),E),0.),110.),fr=pow(1.-max(E.y,0.),5.);c=mix(c,tint,fr*.5);c+=lightCol*min(sp*1.3,1.);gl_FragColor=vec4(mix(c,fogColor,fogAt(d)),1.);gl_FragColor=linearToOutputTexel(gl_FragColor);}`}));
  

  // дороги
  const rp = [], ri = [], rd = [], rt = [];
  for (const [w, name, f] of D.roads) {
    const p = []; for (let i = 0; i < f.length; i += 2) p.push([f[i] / 10, f[i + 1] / 10]);
    roads.push({w, name, p});
    for (let i = 0; i < p.length; i++) {
      const n = rp.length / 3; rp.push(p[i][0], 0, -p[i][1]); rt.push(0);
      if (w > 3) { for (let k = 0; k < 8; k++) { rp.push(p[i][0] + Math.cos(k * .7854) * w / 2, 0, -p[i][1] - Math.sin(k * .7854) * w / 2); rt.push(0); } for (let k = 0; k < 8; k++) rd.push(n, n + 1 + k, n + 1 + (k + 1) % 8); }
      if (!i) continue;
      const a = p[i - 1], b = p[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, x = (b[1] - a[1]) / L * w / 2, y = (a[0] - b[0]) / L * w / 2, m = rp.length / 3;
      rp.push(a[0] + x, 0, -a[1] - y, b[0] + x, 0, -b[1] - y, b[0] - x, 0, -b[1] + y, a[0] - x, 0, -a[1] + y); rt.push(1, 1, -1, -1); ri.push(m, m + 1, m + 2, m, m + 2, m + 3);
    }
  }
  const lane = layer(rp, [...rd, ...ri], -5, paint(0x7c7f86, 0xa9b2c2, '', .26), rt);   // спершу кола на поворотах, тоді смуги з коліями

  // будинки
  const P = [], C = [], R = [], wp = [], wa = [], wc = [], wu = [], gp = [], ga = [], chim = [], col = new THREE.Color();
  const PK = []; let style = 0;
  const tri = (a, b, c, k, to = [P, C]) => { for (const v of [a, b, c]) { if (to[0] === P) PK.push(style); to[0].push(v[0], v[2], -v[1]); to[1].push(k.r, k.g, k.b); } };
  const quad = (a, b, c, d, k, to) => { tri(a, b, c, k, to); tri(a, c, d, k, to); };
  const shadeQuad = (a, b, c, d, lo, hi) => { for (const [v, k] of [[a, lo], [b, lo], [c, hi], [a, lo], [c, hi], [d, hi]]) { PK.push(style); P.push(v[0], v[2], -v[1]); C.push(k.r, k.g, k.b); } }, plinth = new THREE.Color(0x77736c), door = [0x6b3f2a, 0x2f5b52, 0x7a2f2c, 0x3f4f6b].map(c => new THREE.Color(c));
  const WALL = [0xf2dba6, 0xa6d2c0, 0xf7f0e2, 0xeaa98b, 0xa5c8e8, 0xf0c468], ROOF = [0xc9543a, 0x3c6c96, 0xa2495c, 0x3d8069, 0xbb6a3c, 0x5c62a0], TRIM = [0x3f7d6a, 0xb5443a, 0x3c6c96, 0xf4f1ea].map(c => new THREE.Color(c)), WHITE = new THREE.Color(0xf4f1ea), STEP = new THREE.Color(0x9a958c), lp = [], la = [], lc = [];
  // брус уздовж стіни: ґанок, віконниці, стовпчики
  const slab = (o, t, n, hw, d0, d1, z0, z1, k) => { const at = (s, d, z) => [o[0] + t[0] * s + n[0] * d, o[1] + t[1] * s + n[1] * d, z], A = at(-hw, d1, z0), B = at(hw, d1, z0), C2 = at(hw, d1, z1), D2 = at(-hw, d1, z1), E = at(-hw, d0, z0), F = at(hw, d0, z0), G = at(hw, d0, z1), H2 = at(-hw, d0, z1), side = k.clone().multiplyScalar(.82); quad(A, B, C2, D2, k); quad(D2, C2, G, H2, k); quad(E, A, D2, H2, side); quad(B, F, G, C2, side); };
  const hp = location.hash.match(/home=(-?\d+),(-?\d+)/)?.slice(1).map(Number);
  let best = null, bd = 30;
  const H = D.houses.map(([q, kind, f]) => { const r = []; let x = 0, y = 0; for (let i = 0; i < f.length; i += 2) { r.push([f[i] / 10, f[i + 1] / 10]); x += f[i] / 10; y += f[i + 1] / 10; } const h = {q, kind, r, f, x: x / r.length, y: y / r.length}; if (hp?.length === 2) { const d = Math.hypot(h.x - hp[0], h.y - hp[1]); if (d < bd) { bd = d; best = h; } } return h; });
  for (const h of H) {
    const {q, kind, r} = h, mine = h === best, known = KINDS[q].length > 0;
    let area = 0; r.forEach((a, i) => { const b = r[(i + 1) % r.length]; area += (a[0] * b[1] - b[0] * a[1]) / 2; });
    const shed = area < 45 && !mine, green = kind === 1, ht = kind === 2 ? 9 : green || shed ? 2.5 : area > 350 ? 6 : 3.4;
    const wall = new THREE.Color(mine ? 0xf1e9da : green ? 0xa9ccc4 : known ? WALL[rnd() * 6 | 0] : 0x9a9fa8), roof = new THREE.Color(mine ? 0xd2553b : green ? 0xbfe0d8 : known ? ROOF[rnd() * 6 | 0] : 0x747a85);
    for (let x = Math.floor(box(h.f)[0] / 25); x <= Math.floor(box(h.f)[2] / 25); x++) for (let y = Math.floor(box(h.f)[1] / 25); y <= Math.floor(box(h.f)[3] / 25); y++) { const k = x + ',' + y; (grid.get(k) || grid.set(k, []).get(k)).push(h.f); }
    const code = Math.abs(Math.round(h.x * 13 + h.y * 7)); style = green || !known ? 0 : code % 3; const trim = TRIM[code % 4];
    const delay = clamp(Math.hypot(h.x - SUB[0], h.y - SUB[1]) / 2600, 0, .95), lit = known && !shed && !green && (mine || rnd() < .88);
    r.forEach((a, i) => {
      const b = r[(i + 1) % r.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < .2) return;
      const low = wall.clone().multiplyScalar(.74), base = shed || green ? 0 : .45; if (base) shadeQuad([...a, 0], [...b, 0], [...b, base], [...a, base], plinth, plinth); shadeQuad([...a, base], [...b, base], [...b, ht], [...a, ht], low, wall);
      if (shed || green || L < 3.2) return;
      const nx = (b[1] - a[1]) / L * .05, ny = (a[0] - b[0]) / L * .05, n = Math.max(1, L / 3.6 | 0);
      for (let k = 0; k < n; k++) {
        const m = (k + .5) / n, u = .68 / L, at = (t, z) => [a[0] + (b[0] - a[0]) * t + nx, z, -(a[1] + (b[1] - a[1]) * t + ny)];
        const s = lit && rnd() < .78 ? rnd() * .9 + .05 : -1;
        if (k === n - 1 && n > 1 && !h.door) { h.door = 1; const D = door[(h.x * 7 + h.y * 3 | 0) & 3], e = .55 / L, q = (t, z) => { const v = at(t, z); return [v[0], -v[2], z]; }; shadeQuad(q(m - e, 0), q(m + e, 0), q(m + e, 2.25), q(m - e, 2.25), D.clone().multiplyScalar(.8), D);
          const o = [a[0] + (b[0] - a[0]) * m, a[1] + (b[1] - a[1]) * m], T = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], N = [T[1], -T[0]], was = style; style = 0; slab(o, T, N, .85, 0, 1.15, 0, .2, STEP); slab(o, T, N, 1.02, 0, 1.35, 2.5, 2.64, roof); for (const s of [-.84, .84]) slab([o[0] + T[0] * s, o[1] + T[1] * s], T, N, .055, 1.08, 1.19, .2, 2.5, WHITE); style = was; continue; }
        if (style === 1 && !green) { const T = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], N = [T[1], -T[0]]; style = 0; for (const s of [-.9, .9]) slab([a[0] + (b[0] - a[0]) * m + T[0] * s, a[1] + (b[1] - a[1]) * m + T[1] * s], T, N, .17, .02, .08, .95, 2.5, trim); style = 1; }
        if (!green) { const T = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], was = style; style = 0; slab([a[0] + (b[0] - a[0]) * m, a[1] + (b[1] - a[1]) * m], T, [T[1], -T[0]], .8, .02, .2, .86, .94, WHITE); style = was; }
        for (const [i, v] of [[m - u, .95], [m + u, .95], [m + u, 2.5], [m - u, .95], [m + u, 2.5], [m - u, 2.5]].entries()) { wu.push(i === 1 || i === 2 || i === 4 ? 1 : 0, i === 2 || i === 4 || i === 5 ? 1 : 0); wp.push(...at(...v)); wa.push(q, delay + s * .02, s); wc.push(h.x, -h.y); }
      }
    });
    if (r.length === 4 && !green) {
      const o = Math.hypot(r[0][0] - r[1][0], r[0][1] - r[1][1]) < Math.hypot(r[1][0] - r[2][0], r[1][1] - r[2][1]) ? r : [...r.slice(1), r[0]];
      const w = Math.hypot(o[0][0] - o[1][0], o[0][1] - o[1][1]), rh = ht + Math.min(3.4, w * .42), mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, rh], m1 = mid(o[0], o[1]), m2 = mid(o[2], o[3]), t = o.map(p => [...p, ht]);
      tri(t[0], t[1], m1, wall); tri(t[2], t[3], m2, wall);
      const len = Math.hypot(m2[0] - m1[0], m2[1] - m1[1]) || 1, ex = (m2[0] - m1[0]) / len, ey = (m2[1] - m1[1]) / len, over = shed ? .25 : .5, fall = over * (rh - ht) / (w / 2), up = .07, dark = roof.clone().multiplyScalar(.8);
      const ridge = (q, k) => [q[0] + ex * over * k, q[1] + ey * over * k, rh + up], eave = (q, c, k) => { const nx = q[0] - c[0], ny = q[1] - c[1], l = Math.hypot(nx, ny) || 1; return [q[0] + nx / l * over + ex * over * k, q[1] + ny / l * over + ey * over * k, ht - fall + up]; };
      const A = ridge(m1, -1), Z = ridge(m2, 1), slope = (p, q, c, d) => { for (const [v, k] of [[p, dark], [q, dark], [c, roof], [p, dark], [c, roof], [d, roof]]) { R.push(v[0], v[2], -v[1]); roofColors.push(k.r, k.g, k.b); } }; slope(eave(t[1], m1, -1), eave(t[2], m2, 1), Z, A); slope(eave(t[3], m2, 1), eave(t[0], m1, -1), A, Z);
      if (!shed) { const was = style, e = [eave(t[1], m1, -1), eave(t[2], m2, 1), eave(t[3], m2, 1), eave(t[0], m1, -1)], low = (q, d) => [q[0], q[1], q[2] - d]; style = 0; for (const [p, q] of [[e[0], e[1]], [e[2], e[3]], [e[0], A], [A, e[3]], [e[1], Z], [Z, e[2]]]) quad(low(p, .2), low(q, .2), low(q, .01), low(p, .01), WHITE); style = was; }
      if (lit && code % 7 === 0) for (const [p, q2] of [[eave(t[1], m1, -1), eave(t[2], m2, 1)], [eave(t[3], m2, 1), eave(t[0], m1, -1)]]) { const n = Math.round(Math.hypot(q2[0] - p[0], q2[1] - p[1]) / .8); for (let i = 0; i <= n; i++) { lp.push(mix(p[0], q2[0], i / n), p[2] - .1 - Math.abs(Math.sin(i * .9)) * .14, -mix(p[1], q2[1], i / n)); la.push(q, delay, i); lc.push(h.x, -h.y); } }   // новорічні гірлянди
      if (!shed && kind !== 2) { const e = .72, x = mix(m1[0], m2[0], e), y = mix(m1[1], m2[1], e); chim.push([x, y, rh]); }
    } else for (const t of THREE.ShapeUtils.triangulateShape(r.map(p => new THREE.Vector2(...p)), [])) tri(...t.map(i => [...r[i], ht]), roof, [R, roofColors]);
    if (kind === 2) { const g = new THREE.Mesh(new THREE.SphereGeometry(2.4, 16, 12).scale(1, 1.4, 1).translate(h.x, ht + 5, -h.y), new THREE.MeshLambertMaterial({color: 0xe0b23c})); scene.add(g); }
    if (lit) { gp.push(h.x, 2.4, -h.y); ga.push(q, delay, clamp(area / 120, .7, 1.7)); }
    if (mine) homeAt = {x: h.x, y: h.y, h: ht + 4};
  }
  const mesh = (pos, colr, mat) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3)); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; scene.add(m); return m; };
  const SKIN = (body, extra = '') => { const m = new THREE.MeshLambertMaterial({vertexColors: true, side: THREE.DoubleSide}); m.onBeforeCompile = s => { s.uniforms.snowy = U.snowy; s.vertexShader = 'attribute float kind;varying float vK;varying vec3 vAt,vNo;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvK=kind;vAt=position;vNo=normal;'); s.fragmentShader = 'float bumpH=0.;uniform float snowy;varying float vK;varying vec3 vAt,vNo;\n' + s.fragmentShader.replace('#include <normal_fragment_maps>', BUMP).replace('#include <color_fragment>', `#include <color_fragment>\n{float far=exp(-length(vAt-cameraPosition)/48.);vec2 T=normalize(vec2(-vNo.z,vNo.x)+1e-4);float u=dot(vAt.xz,T),y=vAt.y;${body}}`); }; m.customProgramCacheKey = () => body; return m; };
  mesh(P, C, SKIN('if(y>.46){if(vK>1.5){float r=floor(y*4.6),f=fract(y*4.6),c=fract(u*2.1+mod(r,2.)*.5);float l=max(step(f,.12),step(c,.07));diffuseColor.rgb*=mix(1.,mix(.93+.1*fract(sin(r*7.+floor(u*2.1+mod(r,2.)*.5)*3.)*43.),1.16,l),far);bumpH=-l*.014*far;}else if(vK>.5){float f=fract(y*3.4);bumpH=smoothstep(0.,.12,f)*.014*far;diffuseColor.rgb*=mix(1.,.97+.06*f-.28*step(f,.1),far);}}')).geometry.setAttribute('kind', new THREE.Float32BufferAttribute(PK, 1));
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3)); lg.setAttribute('a', new THREE.Float32BufferAttribute(la, 3)); lg.setAttribute('c', new THREE.Float32BufferAttribute(lc, 2));
  const bulbs = new THREE.Points(lg, new THREE.ShaderMaterial({uniforms: {...U, map: {value: soft}}, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: `${POWER}uniform float time,dpr;attribute vec3 a;attribute vec2 c;varying vec4 k;void main(){vec4 v=modelViewMatrix*vec4(position,1.);float d=-v.z,i=mod(a.z,4.);vec3 q=i<.5?vec3(1.,.25,.2):i<1.5?vec3(.3,1.,.45):i<2.5?vec3(.35,.6,1.):vec3(1.,.8,.25);k=vec4(q,powerOf(a.x,a.y,c)*mix(.35,1.,night)*(.55+.45*sin(time*2.6+a.z*1.57))*smoothstep(260.,90.,d));gl_PointSize=clamp(620./max(d,1.),2.,26.)*dpr*.8;gl_Position=projectionMatrix*v;}`, fragmentShader: 'uniform sampler2D map;varying vec4 k;void main(){float m=texture2D(map,gl_PointCoord).a;gl_FragColor=vec4(k.rgb+m*m*.5,m*k.a);}'})); bulbs.frustumCulled = false; scene.add(bulbs);
  const roofs = mesh(R, roofColors, SKIN('float r=floor(y*3.6),f=fract(y*3.6),c=fract(u*1.7+mod(r,2.)*.5);float l=max(step(f,.16),step(c,.06)*.7);float up=step(.2,vNo.y*vNo.y);diffuseColor.rgb*=1.-.24*l*far*(1.-snowy)*up;diffuseColor.rgb*=1.+(fract(sin(r*13.+floor(u*1.7+mod(r,2.)*.5)*7.)*91.)-.5)*.16*far*(1.-snowy)*up;bumpH=((1.-f)*.05-step(c,.06)*.02)*far*(1.-snowy*.75)*up;')); roofs.geometry.setAttribute('kind', new THREE.Float32BufferAttribute(new Float32Array(R.length / 3), 1));
  roofs.userData.base = Float32Array.from(roofColors); snowRoofs = roofs;

  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wp, 3)); wg.setAttribute('a', new THREE.Float32BufferAttribute(wa, 3)); wg.setAttribute('p', new THREE.Float32BufferAttribute(wu, 2)); wg.setAttribute('c', new THREE.Float32BufferAttribute(wc, 2));
  scene.add(new THREE.Mesh(wg, new THREE.ShaderMaterial({uniforms: U, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: `${POWER}attribute vec3 a;attribute vec2 c,p;varying vec2 w2;varying float on,s,d;void main(){w2=p;s=a.z;on=a.z<0.?0.:powerOf(a.x,a.y,c);vec4 v=modelViewMatrix*vec4(position,1.);d=-v.z;gl_Position=projectionMatrix*v;}`,
    fragmentShader: `${FOG}uniform float night;uniform vec3 tint;varying vec2 w2;varying float on,s,d;void main(){vec3 off=mix(vec3(.3,.38,.46),vec3(.07,.09,.14),night);off=mix(off,pow(max(tint,0.),vec3(.4545)),(.18+.5*w2.y*w2.y)*mix(1.,.5,night));vec3 w=mix(vec3(1.,.72,.3),vec3(1.,.9,.62),fract(s*7.));
      float near=smoothstep(150.,55.,d),ex=min(w2.x,1.-w2.x),ey=min(w2.y,1.-w2.y);w*=mix(1.,(.78+.3*w2.y)*(1.-.3*smoothstep(.3,.1,ex)*step(.35,fract(s*13.))),near);off+=near*.09*smoothstep(.1,.0,abs(w2.x-w2.y*.6-.15));
      float fr=max(max(step(ex,.085),step(ey,.07)),max(step(abs(w2.x-.5),.03),step(abs(w2.y-.66),.025)))*near;vec3 c=pow(mix(mix(off,w,on*mix(.5,1.,night)),mix(vec3(.9),vec3(.36,.37,.42)+on*vec3(.3,.2,.06),night),fr),vec3(2.2));gl_FragColor=vec4(mix(c,fogColor,fogAt(d)*mix(1.,.3,on*night)),1.);gl_FragColor=linearToOutputTexel(gl_FragColor);}`})));
  const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3)); gg.setAttribute('a', new THREE.Float32BufferAttribute(ga, 3));
  const gl = new THREE.Points(gg, new THREE.ShaderMaterial({uniforms: {...U, map: {value: soft}}, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `${POWER}uniform float dpr;attribute vec3 a;varying float o;void main(){vec4 v=modelViewMatrix*vec4(position,1.);float d=-v.z;o=powerOf(a.x,a.y,position.xz)*night*smoothstep(6.,40.,d)*mix(.42,.7,smoothstep(150.,1500.,d));o*=1.+storm*.9;gl_PointSize=clamp(a.z*(11000.+storm*9000.)/max(d,1.),9.,130.)*dpr*.8;gl_Position=projectionMatrix*v;}`,
    fragmentShader: 'uniform sampler2D map;varying float o;void main(){gl_FragColor=vec4(1.,.74,.36,pow(texture2D(map,gl_PointCoord).a,1.4)*o);}'}));
  gl.frustumCulled = false; scene.add(gl);

  // тепле світло з вікон лягає на землю
  const pool = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `${POWER}attribute vec3 a;varying vec2 p;varying float o;void main(){p=uv*2.-1.;vec4 w=instanceMatrix*vec4(position,1.);vec4 v=viewMatrix*w;o=powerOf(a.x,a.y,instanceMatrix[3].xz)*night*smoothstep(520.,160.,-v.z);gl_Position=projectionMatrix*v;}`,
    fragmentShader: 'varying vec2 p;varying float o;void main(){float r=max(0.,1.-length(p));gl_FragColor=vec4(1.,.66,.28,r*r*(3.-2.*r)*o*.5);}'}), gp.length / 3), PM = new THREE.Matrix4();
  for (let i = 0; i < gp.length / 3; i++) { const r = 10 + ga[i * 3 + 2] * 5; pool.setMatrixAt(i, PM.makeScale(r, 1, r).setPosition(gp[i * 3], .06, gp[i * 3 + 2])); }
  pool.geometry.setAttribute('a', new THREE.InstancedBufferAttribute(new Float32Array(ga), 3)); pool.frustumCulled = false; pool.renderOrder = 1; scene.add(pool);
  fences(D.land);

  const cg = new THREE.InstancedMesh(new THREE.BoxGeometry(.7, 1.6, .7), new THREE.MeshLambertMaterial({color: 0x9c6b58}), chim.length), M = new THREE.Matrix4();
  chim.forEach((c, i) => cg.setMatrixAt(i, M.makeTranslation(c[0], c[2] + .1, -c[1]))); scene.add(cg);
  // дим із частини димарів
  const sp = [], sa = []; chim.filter(() => rnd() < .22).forEach(c => { for (let k = 0; k < 9; k++) { sp.push(c[0], c[2] + 1, -c[1]); sa.push(k / 9 + rnd() * .05); } });
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); sg.setAttribute('a', new THREE.Float32BufferAttribute(sa, 1));
  smoke = new THREE.Points(sg, new THREE.ShaderMaterial({uniforms: {...U, map: {value: soft}}, transparent: true, depthWrite: false,
    vertexShader: 'uniform float time,wind,dpr;attribute float a;varying float o;void main(){float k=fract(time*.09+a);vec3 p=position+vec3(k*k*wind*3.+sin(time+a*20.)*k*.5,k*11.,k*k*wind*1.2);vec4 v=modelViewMatrix*vec4(p,1.);float d=-v.z;o=(1.-k)*smoothstep(0.,.08,k)*.42*(1.-smoothstep(350.,700.,d));gl_PointSize=clamp((1.+k*4.)*620./max(d,1.),1.,150.)*dpr;gl_Position=projectionMatrix*v;}',
    fragmentShader: 'uniform sampler2D map;uniform vec3 tint;varying float o;void main(){gl_FragColor=vec4(tint*.6+.22,texture2D(map,gl_PointCoord).a*o);gl_FragColor=linearToOutputTexel(gl_FragColor);}'}));
  smoke.frustumCulled = false; scene.add(smoke);

  Object.assign(world, {houses: H.map(h => ({x: h.x, y: h.y, known: KINDS[h.q].length > 0 && !h.kind, poly: h.r})), water: D.water, wood: D.wood});

  // дерева
  const trees = [];
  for (const r of D.wood) {
    const b = box(r[0]), n = Math.min(phone ? 900 : 2200, (b[2] - b[0]) * (b[3] - b[1]) / 95);
    for (let i = 0; i < n; i++) { const x = mix(b[0], b[2], rnd()), y = mix(b[1], b[3], rnd()); if (Math.abs(x) < 2400 && y > -1500 && y < 3000 && inPoly(x, y, r[0]) && !blocked(x, y, 5) && !(homeAt && Math.hypot(x - homeAt.x, y - homeAt.y) < 14) && !r.slice(1).some(h => inPoly(x, y, h))) trees.push([x, y]); }
  }
  for (const h of H) if (rnd() < .55) { const a = rnd() * 6.28, d = 10 + rnd() * 9, x = h.x + Math.cos(a) * d, y = h.y + Math.sin(a) * d; if (!blocked(x, y, 2.5) && !roads.some(o => o.w > 3 && o.p.some((p, i) => i && seg(x, y, o.p[i - 1], p) < o.w / 2 + 1.5))) trees.push([x, y, 1]); }
  const tier = (() => { const P = [], N = [], C = []; [[1, .38, .1], [.86, .36, .27], [.69, .34, .44], [.5, .32, .6], [.31, .28, .76]].forEach(([r, h, y], i) => { const g = ((c, q) => { for (let i = 0; i < q.count; i++) if (q.getY(i) < 0 && i % 2) { q.setXYZ(i, q.getX(i) * .74, q.getY(i) + h * .13, q.getZ(i) * .74); } c.computeVertexNormals(); return c.toNonIndexed(); })(...(c => [c, c.attributes.position])(new THREE.ConeGeometry(r, h, 12, 1, true))), p = g.attributes.position; g.translate(0, y + h / 2, 0); P.push(...p.array); N.push(...g.attributes.normal.array); for (let k = 0; k < p.count; k++) { const e = .55 + .6 * clamp((p.getY(k) - y) / h, 0, 1) + i * .06; C.push(e, e, e); } }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); return g; })();
  const puff = (() => { const P = [], N = [], C = []; for (const [r, x, y, z] of [[.46, 0, .74, 0], [.34, .33, .6, .1], [.34, -.29, .62, -.19], [.3, .04, 1, .1], [.28, -.1, .56, .32], [.27, .14, .82, -.3]]) { const g = new THREE.IcosahedronGeometry(r, 1), p = g.attributes.position; g.translate(x, y, z); P.push(...p.array); N.push(...g.attributes.normal.array); for (let k = 0; k < p.count; k++) { const e = .62 + .5 * clamp((p.getY(k) - .25) / .95, 0, 1); C.push(e, e, e); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); return g; })();
  const leaf = (summer, winter, kind, soften = false) => { const m = new THREE.MeshLambertMaterial({color: summer, vertexColors: true}); paints.push([m, tinted(summer, kind), new THREE.Color(winter)]); m.onBeforeCompile = s => { s.uniforms.time = U.time; s.uniforms.wind = U.wind; s.vertexShader = 'uniform float time,wind;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat w0=instanceMatrix[3].x*.13+instanceMatrix[3].z*.17;transformed.x+=sin(time*1.6+w0)*position.y*(.015+wind*.007);transformed.z+=cos(time*1.2+w0)*position.y*(.01+wind*.004);').replace('#include <project_vertex>', '#include <project_vertex>\nvLeaf=(instanceMatrix*vec4(transformed,1.)).xyz;vFar=-mvPosition.z;'); s.vertexShader = 'varying vec3 vLeaf;varying float vFar;\n' + s.vertexShader; s.fragmentShader = `varying vec3 vLeaf;varying float vFar;
float h3(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
` + s.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
if(vFar<90.){float near=smoothstep(90.,45.,vFar),n=n3(vLeaf*5.5)*.6+n3(vLeaf*13.)*.4,face=abs(dot(normal,normalize(vViewPosition)));${soften ? 'if(n>face*1.7+.34+(1.-near))discard;' : ''}diffuseColor.rgb*=1.+(n-.5)*.75*near;normal=normalize(normal+(vec3(n,n3(vLeaf*7.+9.),n3(vLeaf*7.+21.))-.5)*.9*near);}`); }; m.customProgramCacheKey = () => 'leaf' + soften; return m; };
  const leafy = new Map(); for (const [x, y, g] of trees) { const k = Math.floor(x / 12) + ',' + Math.floor(y / 12); (leafy.get(k) || leafy.set(k, []).get(k)).push([x, y, g ? 2.7 : 3.9]); }
  world.leafy = (x, y) => { const i = Math.floor(x / 12), j = Math.floor(y / 12); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) if ((leafy.get((i + a) + ',' + (j + b)) || []).some(t => Math.hypot(t[0] - x, t[1] - y) < t[2])) return true; return false; };
  const Q = new THREE.Quaternion(), Yx = new THREE.Vector3(0, 1, 0), tone = new THREE.Color(), bark = new THREE.MeshLambertMaterial({color: 0x5b4636});
  const plant = (list, shape, mat, stem, size) => { const a = new THREE.InstancedMesh(shape, mat, list.length), b = new THREE.InstancedMesh(stem, bark, list.length); list.forEach(([x, y, garden], i) => { const [h, w] = size(garden); M.compose(V(x, y), Q.setFromAxisAngle(Yx, rnd() * 6.28), new THREE.Vector3(w, h, w)); a.setMatrixAt(i, M); b.setMatrixAt(i, M); const e = .82 + rnd() * .36; a.setColorAt(i, tone.setRGB(e, e * (.95 + rnd() * .1), e * .97)); }); for (const m of [a, b]) { m.castShadow = m === a; m.userData.far = m === a ? 1400 : 500; scene.add(m); } };
  const stem = new THREE.CylinderGeometry(.07, .1, .3, 5).translate(0, .1, 0), round = trees.filter((t, i) => t[2] && i % 2), pines = trees.filter((t, i) => !(t[2] && i % 2));
  plant(pines, tier, leaf(0x4c9450, 0xc4d6e0, 'pine'), stem, g => { const h = g ? 3.5 + rnd() * 3 : 7 + rnd() * 8; return [h, h * .27]; }); plant(round, puff, leaf(0x8cb83f, 0xd2dce6, 'round', true), new THREE.CylinderGeometry(.05, .08, .6, 5).translate(0, .25, 0), () => { const h = 3.4 + rnd() * 2.4; return [h, h * .8]; });
  // кущі, трава, очерет
  const blade = (() => { const P = [], C = []; for (let i = 0; i < 13; i++) { const a = i * 2.4, r = .03 + i * .022, x = Math.cos(a) * r, z = Math.sin(a) * r, h = .7 + (i * 37 % 10) / 22, lx = Math.cos(a) * .13, lz = Math.sin(a) * .13, w = .02; P.push(x - w * Math.sin(a), 0, z + w * Math.cos(a), x + w * Math.sin(a), 0, z - w * Math.cos(a), x + lx, h, z + lz); C.push(.6, .6, .6, .6, .6, .6, 1.25, 1.25, 1.25); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); return g; })();
  const sow = (list, shape, mat, size) => { const m = new THREE.InstancedMesh(shape, mat, list.length); list.forEach(([x, y], i) => { const [w, h] = size(); M.compose(V(x, y), Q.setFromAxisAngle(Yx, rnd() * 6.28), new THREE.Vector3(w, h, w)); m.setMatrixAt(i, M); const e = .8 + rnd() * .4; m.setColorAt(i, tone.setRGB(e, e, e * .95)); }); m.userData.far = shape === blade ? 260 : 600; m.receiveShadow = true; scene.add(m); return m; };
  const grassy = [], bushy = [], reedy = [], homes = H.filter(h => Math.abs(h.x) < 2000), total = phone ? 2600 : 6500;
  for (let i = 0; i < total * 2 && grassy.length < total; i++) { const h = homes[rnd() * homes.length | 0], a = rnd() * 6.28, d = 6 + rnd() * 26, x = h.x + Math.cos(a) * d, y = h.y + Math.sin(a) * d; if (gapTo(x, y) > .5 && !blocked(x, y, .4)) grassy.push([x, y]); }
  for (let i = 0; i < 2600 && bushy.length < (phone ? 800 : 1500); i++) { const h = homes[rnd() * homes.length | 0], a = rnd() * 6.28, d = 7 + rnd() * 9, x = h.x + Math.cos(a) * d, y = h.y + Math.sin(a) * d; if (gapTo(x, y) > 1.6 && !blocked(x, y, 1.1)) bushy.push([x, y]); }
  for (const r of D.water) { const f = r[0]; for (let i = 0; i < f.length; i += 2) { const j = (i + 2) % f.length, ax = f[i] / 10, ay = f[i + 1] / 10, bx = f[j] / 10, by = f[j + 1] / 10, L = Math.hypot(bx - ax, by - ay); if (Math.abs(ax) > 1900 || ay > 2400 || ay < -1000) continue; for (let q = 0; q < L / 2.2; q++) if (rnd() < .42 && reedy.length < (phone ? 2200 : 5000)) { const t = rnd(), x = mix(ax, bx, t) + rnd() * 2.4 - 1.2, y = mix(ay, by, t) + rnd() * 2.4 - 1.2; if (gapTo(x, y) > 1) reedy.push([x, y]); } } }
  const straw = leaf(0x9cc255, 0xe0cf9e, 'straw'), reed = leaf(0xb0c060, 0xe2cd98, 'straw'); straw.side = reed.side = THREE.DoubleSide;
  sow(grassy, blade, straw, () => [.8 + rnd() * .7, .32 + rnd() * .34]); sow(reedy, blade, reed, () => [1.5 + rnd(), 1.9 + rnd() * 1.1]); sow(bushy, puff, leaf(0x74a83c, 0xd4dee8, 'bush', true), () => [1.1 + rnd() * .9, .9 + rnd() * .7]).castShadow = true;
  const bp = [], ba = []; for (let i = 0; i < 26; i++) { const a = [rnd(), rnd(), rnd()]; for (const [x, z, w] of [[0, -.35, 0], [0, .25, 0], [-1, .1, 1], [0, .25, 0], [0, -.35, 0], [1, .1, 1]]) { bp.push(x, 0, z); ba.push(a[0], a[1], a[2] * .98 + (w ? 1 : 0)); } }
  const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3)); bg.setAttribute('a', new THREE.Float32BufferAttribute(ba, 3));
  const birds = new THREE.Mesh(bg, new THREE.ShaderMaterial({uniforms: U, side: THREE.DoubleSide, transparent: true, vertexShader: 'uniform float time;uniform vec3 cam;attribute vec3 a;varying float o;void main(){float s=fract(a.z),wing=step(1.,a.z),t=time*(.11+.05*s)+a.x*6.28,R=60.+150.*a.y;vec3 c=vec3(cos(t)*R,38.+26.*s+sin(time*.7+a.x*9.)*4.,sin(t)*R);vec2 f=vec2(-sin(t),cos(t));vec3 p=position*1.15;p.y+=wing*sin(time*(8.+3.*s)+a.x*20.)*.7;vec3 q=c+vec3(f.y*p.x+f.x*p.z*-1.,p.y,-f.x*p.x-f.y*p.z);q.xz+=floor(cam.xz/220.+.5)*220.;vec4 v=viewMatrix*vec4(q,1.);o=smoothstep(420.,160.,-v.z);gl_Position=projectionMatrix*v;}', fragmentShader: 'uniform float night;varying float o;void main(){gl_FragColor=vec4(vec3(.05,.06,.09),o*(1.-night*.75));}'})); birds.frustumCulled = false; scene.add(birds);
  makeCars();
  lawn = meadow(renderer, scene, {count: phone ? 15000 : 80000, size: phone ? 27 : 46, U}); for (const m of [pond, sand, lane, roofs]) lawn.block(m.geometry); world.lawn = lawn; turf = paints[1][0].color; chunks();
}
let lawn, turf;
const cells = [];
function chunks() {   // село ділимо на квадрати: відеокарта малює лише ті, що в кадрі, а не всі дерева одразу
  const S = 300, key = (x, z) => Math.floor(x / S) + ',' + Math.floor(z / S), split = (n, at) => { const m = new Map(); for (let i = 0; i < n; i++) { const k = at(i); (m.get(k) || m.set(k, []).get(k)).push(i); } return m; };
  for (const o of [...scene.children]) {
    const g = o.geometry; let made = null;
    if (o.isInstancedMesh && o.userData.far) { const A = o.instanceMatrix.array, K = o.instanceColor?.array; made = [...split(o.count, i => key(A[i * 16 + 12], A[i * 16 + 14])).values()].map(list => { const q = new THREE.InstancedMesh(g, o.material, list.length); if (K) q.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 3), 3); list.forEach((i, n) => { q.instanceMatrix.array.set(A.subarray(i * 16, i * 16 + 16), n * 16); if (K) q.instanceColor.array.set(K.subarray(i * 3, i * 3 + 3), n * 3); }); q.computeBoundingSphere(); cells.push({o: q, at: q.boundingSphere.center, r: q.boundingSphere.radius, far: o.userData.far}); return q; }); o.dispose(); }
    else if (o.isMesh && !o.isInstancedMesh && o.castShadow && !g.index && g.attributes.position.count > 15000) { const p = g.attributes.position; made = [...split(p.count / 3, i => key(p.getX(i * 3), p.getZ(i * 3))).values()].map(list => { const q = new THREE.BufferGeometry(); for (const [name, t] of Object.entries(g.attributes)) { const s = t.itemSize * 3, out = new t.array.constructor(list.length * s); list.forEach((i, n) => out.set(t.array.subarray(i * s, i * s + s), n * s)); q.setAttribute(name, new THREE.BufferAttribute(out, t.itemSize, t.normalized)); } return new THREE.Mesh(q, o.material); }); }
    if (!made) continue; scene.remove(o); for (const q of made) { q.castShadow = o.castShadow; q.receiveShadow = o.receiveShadow; q.matrixAutoUpdate = false; scene.add(q); }
  }
}
function near() {   // дрібне здалеку не видно, тож і не малюємо
  const all = !world.game || camera.position.y > 45, k = look.step > 2 || look.fast ? .55 : phone ? .75 : 1; for (const c of cells) c.o.visible = all || Math.hypot(c.at.x - camera.position.x, c.at.z - camera.position.z) - c.r < c.far * k;
}
const seg = (x, y, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1); return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy); };
function blocked(x, y, pad = .6) {
  for (const [a, b] of [[0, 0], [pad, 0], [-pad, 0], [0, pad], [0, -pad]]) if ((grid.get(cell(x + a, y + b)) || []).some(f => inPoly(x + a, y + b, f))) return true;
  return false;
}

let gapTo = () => 99;
function fences(land) {   // паркани вздовж ділянок: без них біля доріг і хат, з проїздом до вулиці
  const near = new Map(); for (const o of roads) for (let i = 1; i < o.p.length; i++) { const [a, b] = [o.p[i - 1], o.p[i]], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 12); for (let k = 0; k <= n; k++) { const key = Math.floor(mix(a[0], b[0], k / n || 0) / 24) + ',' + Math.floor(mix(a[1], b[1], k / n || 0) / 24), l = near.get(key) || near.set(key, new Set()).get(key); l.add(o.w > 3 ? [a, b, o.w] : [a, b, 2]); } }
  const gap = gapTo = (x, y) => { let d = 99; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const [a, b, w] of near.get((Math.floor(x / 24) + i) + ',' + (Math.floor(y / 24) + j)) || []) d = Math.min(d, seg(x, y, a, b) - w / 2); return d; };
  const P = [], C = [], F = [], done = new Set(), tint = [0x8a6a48, 0x6f7f5a, 0x9c8f7c, 0x5f7187, 0xa39a8c, 0x7d4f3a].map(c => new THREE.Color(c));
  land.forEach((rings, n) => {
    const r = rings[0], pts = []; for (let i = 0; i < r.length; i += 2) pts.push([r[i] / 10, r[i + 1] / 10]); let area = 0; pts.forEach((a, i) => { const b = pts[(i + 1) % pts.length]; area += (a[0] * b[1] - b[0] * a[1]) / 2; }); area = Math.abs(area);
    if (area < 180 || area > 6500 || Math.abs(pts[0][0]) > 2300 || pts[0][1] > 2600 || pts[0][1] < -1200) return; const k = tint[n % tint.length], tall = 1.15 + (n % 3) * .18;
    let gate = null, best = 30; pts.forEach((a, i) => { const b = pts[(i + 1) % pts.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 9) return; const x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2, d = gap(x, y); if (d < best) { best = d; gate = [x, y]; } });
    pts.forEach((a, i) => { const b = pts[(i + 1) % pts.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.max(1, Math.round(L / 2.4)); if (L < 1.5) return;
      for (let q = 0; q < m; q++) { const t = q / m, e = (q + 1) / m, x = mix(a[0], b[0], (t + e) / 2), y = mix(a[1], b[1], (t + e) / 2), key = Math.round(x / 1.6) + ',' + Math.round(y / 1.6); if (done.has(key) || gate && Math.hypot(x - gate[0], y - gate[1]) < 3.2 || gap(x, y) < 1.3 || blocked(x, y, .9)) continue; done.add(key);
        const A = [mix(a[0], b[0], t), mix(a[1], b[1], t)], B = [mix(a[0], b[0], e), mix(a[1], b[1], e)]; for (const [v, h, f] of [[A, 0, t], [B, 0, e], [B, 1, e], [A, 0, t], [B, 1, e], [A, 1, t]]) { P.push(v[0], h * tall, -v[1]); C.push(k.r, k.g, k.b); F.push(f * L, h); } } });
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('f', new THREE.Float32BufferAttribute(F, 2)); g.computeVertexNormals();
  const m = new THREE.MeshLambertMaterial({vertexColors: true, side: THREE.DoubleSide}); m.onBeforeCompile = s => { s.vertexShader = 'attribute vec2 f;varying vec2 vF;varying float vD;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvF=f;vD=-mvPosition.z;'); s.fragmentShader = 'varying vec2 vF;varying float vD;\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
{float c=fract(vF.x*5.5),p=step(.16,c)*step(c,.84),tip=.93-abs(c-.5)*.24,rail=max(step(abs(vF.y-.28),.05),step(abs(vF.y-.72),.05)),post=step(fract(vF.x/2.4+.03),.06);
float on=max(max(p*step(vF.y,tip),rail*step(vF.y,.9)),post);if(vD<75.){if(on<.5)discard;diffuseColor.rgb*=mix(.72,1.06,p)*(.75+.35*vF.y);}else{if(vF.y>.88)discard;diffuseColor.rgb*=.8;}}`); };
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.receiveShadow = true; scene.add(mesh);
}

// ---------- машини: просто для життя, не справжні ----------
const cars = [];
function makeCars() {
  const at = new Map(), main = roads.filter(r => r.w >= 5 && r.p.length > 1), key = p => p[0].toFixed(1) + '_' + p[1].toFixed(1);
  main.forEach(r => r.p.forEach((p, i) => { const k = key(p); (at.get(k) || at.set(k, []).get(k)).push([r, i]); }));
  if (!main.length) return;
  for (let n = 0; n < 14; n++) {
    const car = makeCar(n), g = car.g;
    const lamps = car.lamps.map(([x, y, z, k, s]) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({map: soft, color: k, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending})); m.position.set(x, y, z); m.scale.setScalar(s); g.add(m); return m; });
    const r = main[(n * 37 + 11) % main.length]; scene.add(g);
    cars.push({g, lamps, axles: car.axles, spin: car.r, r, i: 0, dir: 1, t: 0, v: 8 + rnd() * 6, at, key});
  }
}
function drive(c, dt) {
  let a = c.r.p[c.i], b = c.r.p[c.i + c.dir];
  if (!b) { c.dir *= -1; return; }
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || .01; c.t += c.v * dt / L; c.axles.forEach(m => m.rotation.x -= c.v * dt / c.spin);
  if (c.t >= 1) {
    c.t = 0; c.i += c.dir;
    const opts = (c.at.get(c.key(b)) || []).flatMap(([r, i]) => [1, -1].filter(d => r.p[i + d] && !(r === c.r && d === -c.dir)).map(d => [r, i, d]));
    if (opts.length) [c.r, c.i, c.dir] = opts[Math.random() * opts.length | 0]; else c.dir *= -1;
    return;
  }
  const s = 1.2, x = mix(a[0], b[0], c.t) + (b[1] - a[1]) / L * s, y = mix(a[1], b[1], c.t) - (b[0] - a[0]) / L * s;
  c.g.position.lerp(V(x, y), 1 - Math.exp(-dt * 9)); const h = Math.atan2(-(b[0] - a[0]), b[1] - a[1]);
  c.g.rotation.y += Math.atan2(Math.sin(h - c.g.rotation.y), Math.cos(h - c.g.rotation.y)) * Math.min(1, dt * 6);
}

// ---------- небо й погода ----------
const stars = (() => { const p = []; for (let i = 0; i < 1400; i++) { const a = rnd() * 6.283, e = Math.asin(rnd() * .97 + .03); p.push(Math.cos(a) * Math.cos(e) * 4600, Math.sin(e) * 4600, Math.sin(a) * Math.cos(e) * 4600); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); const m = new THREE.Points(g, new THREE.PointsMaterial({color: 0xdfe7ff, size: 1.7, sizeAttenuation: false, transparent: true, fog: false, depthWrite: false})); m.frustumCulled = false; scene.add(m); return m; })();
const dome = new THREE.Mesh(new THREE.SphereGeometry(4900, 32, 16), new THREE.ShaderMaterial({side: THREE.BackSide, depthWrite: false, uniforms: {a: {value: new THREE.Color()}, b: {value: scene.fog.color}, d: U.lightDir, c: U.lightCol},
  vertexShader: 'varying vec3 n;void main(){n=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform vec3 a,b,c,d;varying vec3 n;void main(){vec3 q=normalize(n);float h=q.y,s=max(dot(q,d),0.);vec3 k=mix(b,a,smoothstep(0.,.42,h));k+=c*(pow(s,6.)*.1+pow(s,40.)*.16)*smoothstep(-.02,.1,h);gl_FragColor=vec4(k,1.);gl_FragColor=linearToOutputTexel(gl_FragColor);}'}));
dome.renderOrder = -20; scene.add(dome);
const disc = new THREE.Sprite(new THREE.SpriteMaterial({map: soft, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending})); scene.add(disc);
const moon = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(54, 50, 8, 64, 64, 60); g.addColorStop(0, '#fffdf2'); g.addColorStop(1, '#cfd6e6'); x.fillStyle = g; x.beginPath(); x.arc(64, 64, 58, 0, 7); x.fill(); x.fillStyle = 'rgba(120,132,160,.32)'; for (const [a, b, r] of [[44, 46, 13], [76, 38, 8], [84, 72, 15], [52, 84, 10], [34, 70, 6], [66, 62, 6]]) { x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); } const m = new THREE.Sprite(new THREE.SpriteMaterial({map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, fog: false})); m.material.map.colorSpace = THREE.SRGBColorSpace; m.scale.setScalar(250); scene.add(m); return m; })();
const cloudArt = [0, 1, 2, 3].map(n => { const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d'), blobs = 11 + n; for (let i = 0; i < blobs; i++) { const t = i / (blobs - 1), px = 74 + t * 364, lift = Math.sin(t * Math.PI), r = 34 + lift * (34 + rnd() * 26), py = 186 - lift * (28 + rnd() * 44), g = x.createRadialGradient(px, py, r * .55, px, py, r); g.addColorStop(0, '#fff'); g.addColorStop(.75, 'rgba(255,255,255,.96)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(px - r, py - r, r * 2, r * 2); } x.globalCompositeOperation = 'source-atop'; const g = x.createLinearGradient(0, 70, 0, 232); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(.55, 'rgba(190,205,232,.35)'); g.addColorStop(1, 'rgba(142,160,200,.85)'); x.fillStyle = g; x.fillRect(0, 0, 512, 256); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; });
const clouds = Array.from({length: 46}, (_, i) => { const g = new THREE.Group(); g.userData = {x: rnd() * 7000 - 3500, z: rnd() * 7000 - 3500, y: 560 + rnd() * 330}; const m = new THREE.Sprite(new THREE.SpriteMaterial({map: cloudArt[i % 4], transparent: true, depthWrite: false, fog: false})), w = 620 + rnd() * 620; m.scale.set(w * (i % 2 ? 1 : -1), w * .46, 1); m.scale.x = Math.abs(m.scale.x); g.add(m); scene.add(g); return g; });
function falling(lines) {
  const N = lines ? 5200 : 7000, p = [], e = []; for (let i = 0; i < N; i++) { const v = [rnd(), rnd(), rnd()], k = i / N; p.push(...v); e.push(0, k); if (lines) { p.push(...v); e.push(1, k); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('e', new THREE.Float32BufferAttribute(e, 2));
  const mat = new THREE.ShaderMaterial({uniforms: {...U, map: {value: soft}, hue: {value: new THREE.Color(1, 1, 1)}}, transparent: true, depthWrite: false,
    vertexShader: `uniform float time,wind,amount,dpr;uniform vec3 cam;attribute vec2 e;varying float o;void main(){float B=${lines ? '70.' : '80.'};vec3 f=vec3(wind*${lines ? '1.2' : '1.0'},-${lines ? '34.' : '3.2'},wind*.4);
      vec3 q=position*B+f*time*(.85+.3*position.x);${lines ? '' : 'q.x+=sin(time*.9+position.y*40.)*1.2;q.z+=cos(time*.7+position.x*40.)*1.2;'}q=mod(q-cam,B)-B*.5+cam;${lines ? 'q-=e.x*normalize(f)*1.5;' : ''}
      vec4 v=modelViewMatrix*vec4(q,1.);float d=-v.z;o=step(e.y,amount)*smoothstep(B*.5,B*.25,d)*step(0.,q.y);${lines ? '' : 'gl_PointSize=clamp(150./max(d,.5),2.,26.)*dpr*.8;'}gl_Position=projectionMatrix*v;}`,
    fragmentShader: lines ? 'uniform vec3 tint;varying float o;void main(){gl_FragColor=vec4(tint*.5+.42,o*.42);}' : 'uniform sampler2D map;uniform vec3 tint,hue;varying float o;void main(){gl_FragColor=vec4((tint*.35+.65)*hue,texture2D(map,gl_PointCoord).a*o);}'});
  const m = lines ? new THREE.LineSegments(g, mat) : new THREE.Points(g, mat); m.frustumCulled = false; m.visible = false; scene.add(m); return m;
}
const rain = falling(true), snow = falling(false);
const K = (n) => new THREE.Color(n), NIGHT = [K(0x0a1020), K(0x1c2740)], DUSK = [K(0x34436e), K(0xd98a5e)], DAY = [K(0x3f82c9), K(0xb9d4e8)], GREY = K(0x8e99a8), GREYN = K(0x1b2333);
const now = {cloud: .3, snow: 0, night: 1, wet: 0, flash: 0, day: 0}; const tmp = [new THREE.Color(), new THREE.Color()];
function atmosphere(dt, first) {
  const s = sky(S.min), k = first ? 1 : 1 - Math.exp(-dt * 1.6), w = s ? word(s) : '';
  const day = S.meteo?.daily, mm = t => +t.slice(11, 13) * 60 + +t.slice(14, 16), up = world.game ? 478 : day ? mm(day.sunrise[0]) : 420, down = world.game ? 962 : day ? mm(day.sunset[0]) : 1080;   // у грі вечір темний і влітку
  const el = S.min > up && S.min < down ? Math.sin(Math.PI * (S.min - up) / (down - up)) : -Math.min(Math.abs(S.min - up), Math.abs(S.min - down), 1440 - Math.max(S.min, 0) + up) / 90;
  const light = smooth(-.45, .35, el), dusk = Math.exp(-((el + .02) ** 2) / .035);
  const wetness = /дощ|мряка|сніг|гроза/.test(w), cl = s ? Math.max(s.cloud / 100, wetness ? .85 : 0) : .2;
  now.cloud = mix(now.cloud, cl, k); now.day = mix(now.day, light, k); now.night = 1 - now.day; now.dusk = mix(now.dusk ?? 0, dusk, k);
  const heavy = {51: .25, 53: .35, 55: .5, 61: .35, 63: .65, 65: 1, 71: .3, 73: .6, 75: 1, 80: .4, 81: .7, 82: 1, 85: .5, 86: 1, 95: .8}[s?.code] ?? .7;
  now.wet = mix(now.wet, wetness ? heavy : 0, k); now.snow = mix(now.snow, s && s.snow >= .01 ? clamp(.55 + s.snow * 4, 0, 1) : 0, k); now.fog = mix(now.fog ?? 0, w === 'туман' ? 1 : wetness ? .35 : 0, k);
  U.wind.value = s?.wind ?? 2; U.amount.value = now.wet; if (wetness) { rain.visible = w !== 'сніг'; snow.visible = w === 'сніг'; } else if (now.wet < .02) rain.visible = snow.visible = false;
  const drift = world.game && !wetness && now.wet < .02 && {spring: 0xffb3d0, autumn: 0xf0912e}[SEASON]; snow.material.uniforms.hue.value.set(drift || 0xffffff); if (drift) { snow.visible = true; U.amount.value = .035; }
  now.flash = Math.max(0, now.flash - dt * 4); if (w === 'гроза' && !calm && Math.random() < dt * .12) now.flash = 1;
  [0, 1].forEach(i => { tmp[i].copy(NIGHT[i]).lerp(DAY[i], now.day).lerp(DUSK[i], now.dusk * .6 * (1 - now.cloud * .8)); tmp[i].lerp(GREYN.clone().lerp(GREY, now.day), smooth(.4, 1, now.cloud) * .8); tmp[i].lerp(K(0xcfd8ff), now.flash * .5); });
  dome.material.uniforms.a.value.copy(tmp[0]); scene.fog.color.copy(tmp[1]); U.tint.value.copy(tmp[1]);
  scene.fog.near = U.fogNear.value = mix(260, 10, now.fog); scene.fog.far = U.fogFar.value = mix(3900, w === 'туман' ? 420 : 2400, now.fog);
  U.night.value = now.night; const bright = 1 - now.cloud * .3;
  hemi.color.copy(tmp[0]).lerp(K(0xffffff), mix(.12, .55, now.day)); hemi.groundColor.copy(K(0x2a3350)).lerp(K(0x5a5f58), now.day); hemi.intensity = mix(world.game ? 3.3 : 2.5, 1.55, now.day) + now.flash * 3; sun.intensity = mix(1.5, 2.9, now.day) * bright * (1 - now.cloud * .55);
  sun.color.copy(K(0x9db4ff)).lerp(K(0xfff1da), now.day).lerp(K(0xffa566), now.dusk * .6);
  const ang = Math.PI * clamp((S.min - up) / (down - up), 0, 1), isDay = el > 0; U.snowy.value = now.snow; U.rainy.value = w === 'сніг' ? 0 : now.wet; U.lightCol.value.copy(sun.color).multiplyScalar((1 - now.cloud * .85) * (isDay ? 1 : .55)); sunDir.set(isDay ? Math.cos(ang) : .5, isDay ? Math.sin(ang) * .7 + .16 : .8, .6); shade(); U.lightDir.value.copy(sunDir).normalize();
disc.position.copy(sunDir).normalize().multiplyScalar(4200).add(camera.position); disc.material.color.copy(sun.color); disc.scale.setScalar(isDay ? 900 : 1100); disc.material.opacity = (1 - now.cloud) * (isDay ? .95 : .2);
  const mk = clamp(1 - now.cloud * 1.2, 0, 1) * now.night; moon.visible = !isDay && mk > .02; moon.material.opacity = mk; moon.position.set(.34, .5, -.8).normalize().multiplyScalar(4300).add(camera.position); if (!isDay) disc.position.copy(moon.position);
  stars.material.opacity = now.night * now.night * clamp(1 - now.cloud * 1.25, 0, 1); stars.position.copy(camera.position); dome.position.copy(camera.position);
  const cc = K(0x2c3750).lerp(K(0xffffff), now.day * (1 - now.cloud * .35)); clouds.forEach((g, i) => { const o = clamp(now.cloud * 50 - i, 0, 1), u = g.userData; g.visible = o > .01; u.x += dt * (4 + U.wind.value * 3); if (u.x > 3500) u.x -= 7000; g.position.set(camera.position.x * .9 + u.x, u.y, camera.position.z * .9 + u.z); const e = smooth(3600, 2300, Math.hypot(u.x, u.z)); g.children.forEach(m => { m.material.color.copy(cc); m.material.opacity = o * .9 * e; }); });
  paints.forEach(([m, a, b]) => m.color.copy(a).lerp(b, now.snow)); lawn?.step(camera.position, turf); reflect(dt, tmp[0], tmp[1], K(0x1b1f22).lerp(K(0x6c7164), now.day), U.lightCol.value, sunDir, now.day + now.cloud * .4 + now.dusk * .5 + now.snow * .2); if (smoke) smoke.visible = (s?.temp ?? 0) < 12;
  if (snowRoofs && Math.abs((snowRoofs.userData.s ?? -1) - now.snow) > .02) { snowRoofs.userData.s = now.snow; const c = snowRoofs.geometry.attributes.color, b = snowRoofs.userData.base; for (let i = 0; i < b.length; i++) c.array[i] = mix(b[i], .88, now.snow * .85); c.needsUpdate = true; }
  cars.forEach(c => c.lamps.forEach(l => l.material.opacity = .15 + now.night * .85));
}

const reflect = mirror(renderer, scene);

// ---------- рух ----------
const me = {x: -60, y: -330, z: 190, yaw: .1, pitch: -.42, tour: !calm, fly: null, vx: 0, vy: 0, vz: 0}, keys = new Set(), stick = {x: 0, y: 0}; let lift = 0, spin = 0;
const middle = () => homeAt || {x: 0, y: 300};
function touch() { if (me.tour) { me.tour = false; ui(); } me.fly = null; }
function ui() { $('tour').setAttribute('aria-pressed', me.tour); $('live').setAttribute('aria-pressed', S.live); $('go').hidden = !homeAt; }
function glide(to, sec = 2.2) { me.fly = {from: {x: me.x, y: me.y, z: me.z, yaw: me.yaw, pitch: me.pitch}, to, t: 0, sec: calm ? .01 : sec}; }
function move(dt) {
  if (world.game) world.game.aim(me, dt);
  else if (me.fly) {
    const f = me.fly, k = smooth(0, 1, f.t += dt / f.sec), dy = Math.atan2(Math.sin(f.to.yaw - f.from.yaw), Math.cos(f.to.yaw - f.from.yaw));
    for (const c of ['x', 'y', 'z', 'pitch']) me[c] = mix(f.from[c], f.to[c], k); me.yaw = f.from.yaw + dy * k; if (f.t >= 1) me.fly = null;
  } else if (me.tour) {
    const c = middle(); spin += dt * .045; const R = 330, a = spin + Math.PI + .2; const e = 1 - Math.exp(-dt * 1.2); me.x = mix(me.x, c.x + Math.sin(a) * R, e); me.y = mix(me.y, c.y + Math.cos(a) * R, e); me.z = mix(me.z, 135, e); me.yaw = Math.atan2(c.x - me.x, c.y - me.y); me.pitch = -.26;
  } else {
    const on = (...k) => k.some(x => keys.has(x)) ? 1 : 0;
    const f = clamp(on('KeyW', 'ArrowUp') - on('KeyS', 'ArrowDown') - stick.y, -1, 1), s = clamp(on('KeyD') - on('KeyA') + stick.x, -1, 1), v = clamp(on('KeyE', 'Space', 'PageUp') - on('KeyQ', 'PageDown') + lift, -1, 1), run = on('ShiftLeft', 'ShiftRight') ? 2.2 : 1;
    me.yaw += (on('ArrowRight') - on('ArrowLeft')) * dt * 1.6;
    const sp = clamp(me.z * .9, 14, 230) * run, e = 1 - Math.exp(-dt * 8), sy = Math.sin(me.yaw), cy = Math.cos(me.yaw);
    me.vx = mix(me.vx, (sy * f + cy * s) * sp, e); me.vy = mix(me.vy, (cy * f - sy * s) * sp, e); me.vz = mix(me.vz, v * sp * .7, e);
    const nx = clamp(me.x + me.vx * dt, -2100, 2100), ny = clamp(me.y + me.vy * dt, -1400, 2900);
    if (me.z < 8) { const inside = blocked(me.x, me.y); if (inside || !blocked(nx, me.y)) me.x = nx; if (inside || !blocked(me.x, ny)) me.y = ny; } else { me.x = nx; me.y = ny; }
    me.z = clamp(me.z + me.vz * dt, 2, 700);
  }
  camera.position.set(me.x, me.z, -me.y); camera.rotation.set(me.pitch, -me.yaw, 0, 'YXZ');
}
const cv = $('c'), ptr = new Map(); let pinch = 0;
cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]); pinch = 0; document.activeElement?.blur(); touch(); });
cv.addEventListener('pointermove', e => {
  const p = ptr.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; ptr.set(e.pointerId, [e.clientX, e.clientY]);
  if (ptr.size === 1) { me.yaw -= dx * .0042; me.pitch = clamp(me.pitch + dy * .0036, -1.45, 1.2); }
  else { const [a, b] = [...ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) me.z = clamp(me.z * pinch / d, 2, 700); pinch = d; }
});
for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, e => { ptr.delete(e.pointerId); pinch = 0; });
cv.addEventListener('wheel', e => { e.preventDefault(); touch(); me.z = clamp(me.z * Math.exp(clamp(e.deltaY, -120, 120) * .0016), 2, 700); }, {passive: false});
addEventListener('keydown', e => { if (world.game || e.target.id === 'time' && /^(Arrow|Page)/.test(e.code) || e.ctrlKey || e.metaKey || e.altKey) return; if (/^(Key[WASDQE]|Arrow|Space|Page)/.test(e.code)) { if (e.code === 'Space' && e.target.tagName === 'BUTTON') return; e.preventDefault(); touch(); keys.add(e.code); } else if (e.code.startsWith('Shift')) keys.add(e.code); });
addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => { keys.clear(); lift = 0; });
const st = $('stick'), knob = st.firstElementChild;
const stickTo = e => { const b = st.getBoundingClientRect(); let x = (e.clientX - b.left - 56) / 42, y = (e.clientY - b.top - 56) / 42; const l = Math.max(1, Math.hypot(x, y)); stick.x = x / l; stick.y = y / l; knob.style.transform = `translate(${stick.x * 33}px,${stick.y * 33}px)`; };
st.addEventListener('pointerdown', e => { st.setPointerCapture(e.pointerId); touch(); stickTo(e); }); st.addEventListener('pointermove', e => st.hasPointerCapture(e.pointerId) && stickTo(e));
for (const n of ['pointerup', 'pointercancel']) st.addEventListener(n, () => { stick.x = stick.y = 0; knob.style.transform = ''; });
document.querySelectorAll('[data-lift]').forEach(b => { b.addEventListener('pointerdown', e => { b.setPointerCapture(e.pointerId); touch(); lift = +b.dataset.lift; }); for (const n of ['pointerup', 'pointercancel']) b.addEventListener(n, () => lift = 0); });
$('tour').onclick = () => { me.tour = !me.tour; me.fly = null; if (me.tour) { const c = middle(); spin = Math.atan2(me.x - c.x, me.y - c.y) - Math.PI - .2; } ui(); };
$('go').onclick = () => { if (!homeAt) return; me.tour = false; const x = homeAt.x + 30, y = homeAt.y - 60; glide({x, y, z: 32, yaw: Math.atan2(-30, 60), pitch: -.42}); ui(); };
$('live').onclick = () => { S.live = true; ui(); }; $('time').oninput = e => { S.live = false; S.min = +e.target.value; ui(); hud(); };

// ---------- гра ----------
$('play').onclick = async () => {
  $('play').disabled = true;
  try { const g = await import('./game.js'); g.open(); } catch (e) { console.error(e); $('street').textContent = 'Гра не завантажилася'; }
  $('play').disabled = false;
};
world.enter = game => { Object.assign(me, {tour: false, fly: null, vx: 0, vy: 0, vz: 0}); keys.clear(); ptr.clear(); world.game = game; U.game.value = 1; document.body.classList.add('game'); };
world.leave = () => { world.game = null; world.zoom(1); U.game.value = U.storm.value = 0; document.body.classList.remove('game'); S.live = true; S.min = local().min; me.tour = !calm; if (calm) Object.assign(me, {x: -60, y: -330, z: 190, yaw: .1, pitch: -.42}); ui(); hud(); };
world.ahead = () => {   // графік 2.2: темно до котрої або коли наступне відключення
  const r = row('2.2'), i = Math.floor(local().min / 30); if (S.emergency || !r || r[i] === ' ') return null; const off = r[i] === '-'; let j = i; while (j < 48 && (r[j] === '-') === off) j++; return {off, at: j < 48 ? hm(j * 30) : off ? '24:00' : ''};
};
world.season = SEASON;
world.real = () => S.emergency ? ' ' : state('2.2', local().min);   // справжній графік зараз: для подвійних очок
world.zoom = (k, e = 1) => { const f = (camera.aspect < 1 ? 74 : 60) * k; if (Math.abs(camera.fov - f) > .05) { camera.fov = mix(camera.fov, f, e); camera.updateProjectionMatrix(); } };
world.ray = (px, py) => { const d = new THREE.Vector3(px / innerWidth * 2 - 1, 1 - py / innerHeight * 2, .5).unproject(camera).sub(camera.position).normalize(); return {o: camera.position, d}; };
world.project = (x, y, h) => { const v = V(x, y, h).project(camera); return v.z < 1 && Math.abs(v.x) < .96 && Math.abs(v.y) < .96 ? [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight] : null; };
Object.assign(world, {U, mix, smooth, source: SUB, clamp, calm, scene, V, seg, inPoly, box, blocked, roads, cars, stick, soft, mark: () => homeAt});

// ---------- написи ----------
function hud() {
  if (world.game) return;
  if (S.live) { S.min = local().min; $('time').value = S.min; }
  const r = row('2.2'), s = state('2.2', S.min), el = $('status'); let text, at = S.live ? '' : hm(S.min) + ', ';
  if (S.emergency) text = 'Екстрені відключення, графік не діє'; else if (!r) text = S.failed ? 'Графік не завантажився' : S.days ? 'Графіка на сьогодні немає' : 'Завантажую графік…';
  else { let i = Math.floor(S.min / 30); while (i < 48 && r[i] === s) i++; const to = i < 48 ? ' до ' + hm(i * 30) : ''; text = at + (s === '+' ? 'світло є' : s === '-' ? 'світла немає' : 'можливо, світла немає') + to; text = text[0].toUpperCase() + text.slice(1); }
  el.textContent = text; el.className = s === '+' ? 'on' : '';
  $('time').setAttribute('aria-valuetext', text);
  const w = sky(S.min), t = w && Math.round(w.temp); $('sky').textContent = w ? `${t > 0 ? '+' : t < 0 ? '−' : ''}${Math.abs(t)}°, ${word(w)}` : '';
  let near = 60, name = ''; if (me.z < 60) for (const o of roads) if (o.name) for (let i = 1; i < o.p.length; i++) { const d = seg(me.x, me.y, o.p[i - 1], o.p[i]); if (d < near) { near = d; name = o.name; } } $('street').textContent = name;
}
function label() {
  const e = $('home'); if (!homeAt) return; if (world.game) { e.style.display = 'none'; return; } const v = V(homeAt.x, homeAt.y, homeAt.h + 3).project(camera), ok = v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1;
  e.style.display = ok ? 'block' : 'none'; if (ok) e.style.transform = `translate(${(v.x + 1) / 2 * innerWidth}px,${(1 - v.y) / 2 * innerHeight}px) translate(-50%,-100%)`;
}
function size() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.fov = camera.aspect < 1 ? 74 : 60; camera.updateProjectionMatrix(); }
addEventListener('resize', size);
let last = 0, tick = 0;
const glowUp = (() => {   // кадр копіюємо з екрана, яскраве розмиваємо й додаємо зверху
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), stage = new THREE.Scene(), px = new THREE.Vector2(), vs = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}'; quad.frustumCulled = false; stage.add(quad);
  const mk = (uniforms, fs) => new THREE.ShaderMaterial({uniforms, vertexShader: vs, fragmentShader: fs, depthTest: false, depthWrite: false, toneMapped: false});
  const pick = mk({t: {value: null}, e: {value: px}, cut: {value: .7}}, 'uniform sampler2D t;uniform vec2 e;uniform float cut;varying vec2 v;void main(){vec3 c=vec3(0.);for(int i=0;i<4;i++){vec2 o=vec2(float(i-(i/2)*2)*2.-1.,float(i/2)*2.-1.);vec3 q=texture2D(t,v+o/e).rgb;float m=max(q.r,max(q.g,q.b));c+=q*smoothstep(cut,cut+.28,m);}gl_FragColor=vec4(c*.25,1.);}');
  const blur = mk({t: {value: null}, d: {value: new THREE.Vector2()}}, 'uniform sampler2D t;uniform vec2 d;varying vec2 v;void main(){vec3 c=texture2D(t,v).rgb*.227;c+=(texture2D(t,v+d*1.385).rgb+texture2D(t,v-d*1.385).rgb)*.316;c+=(texture2D(t,v+d*3.231).rgb+texture2D(t,v-d*3.231).rgb)*.0703;gl_FragColor=vec4(c,1.);}');
  const ao = mk({z: {value: null}, e: {value: px}, ip: {value: new THREE.Matrix4()}, seed: {value: 0}}, SHADE), even = mk({t: {value: null}, d: {value: new THREE.Vector2()}}, SMOOTH);
  const join = mk({t: {value: null}, a: {value: null}, b: {value: null}, o: {value: null}, ak: {value: 0}, k: {value: 1}, night: U.night}, `uniform sampler2D t,a,b,o;uniform float k,ak,night;varying vec2 v;void main(){vec3 c=texture2D(t,v).rgb;if(ak>0.){float q=texture2D(o,v).r,lum=max(c.r,max(c.g,c.b));c*=mix(1.,q,ak*(1.-smoothstep(.75,1.,lum)*.7));}vec3 g=texture2D(a,v).rgb*.55+texture2D(b,v).rgb*.75;c=1.-(1.-c)*(1.-clamp(g*k,0.,1.));
    float l=dot(c,vec3(.299,.587,.114));c=mix(vec3(l),c,1.24);c=mix(c,c*c*(3.-2.*c),.3);c+=mix(vec3(.012,.006,-.012),vec3(-.008,.0,.03),night)*(1.-l);c+=vec3(.03,.014,-.02)*smoothstep(.5,1.,l);gl_FragColor=vec4(c,1.);}`);
  let sound = 0, shot, A, A2, B, B2, O, O2, W = 0, Hh = 0; const rt = (w, h) => new THREE.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), {depthBuffer: false}), run = (m, to) => { quad.material = m; renderer.setRenderTarget(to); renderer.render(stage, cam); };
  const draw = () => {
    renderer.getDrawingBufferSize(px); if (px.x !== W || px.y !== Hh) {
      W = px.x; Hh = px.y; shot?.depthTexture?.dispose(); [shot, A, A2, B, B2, O, O2].forEach(o => o?.dispose()); shot = new THREE.WebGLRenderTarget(W, Hh, {samples: 4}); shot.isXRRenderTarget = true; Object.assign(shot.texture, {colorSpace: THREE.SRGBColorSpace, internalFormat: 'RGBA8'}); shot.depthTexture = new THREE.DepthTexture(W, Hh, THREE.UnsignedIntType);
      const w = W >> 2, h = Hh >> 2, n = phone ? 3 : 2; A = rt(w, h); A2 = rt(w, h); B = rt(w >> 1, h >> 1); B2 = rt(w >> 1, h >> 1); O = rt(W / n | 0, Hh / n | 0); O2 = rt(W / n | 0, Hh / n | 0);
    }
    renderer.setRenderTarget(shot); if (!sound) { const gl = renderer.getContext(); sound = 1; if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) { look.glow = look.ao = false; world.plain = true; renderer.setRenderTarget(null); renderer.render(scene, camera); return; } } renderer.render(scene, camera); const auto = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false;
    if (look.ao) { ao.uniforms.z.value = shot.depthTexture; ao.uniforms.ip.value.copy(camera.projectionMatrixInverse); run(ao, O); for (const [x, y, a, b] of [[O, O2, 1, 0], [O2, O, 0, 1]]) { even.uniforms.t.value = x.texture; even.uniforms.d.value.set(a / x.width, b / x.height); run(even, y); } } join.uniforms.o.value = O.texture; join.uniforms.ak.value = look.ao ? mix(.62, .9, now.day) : 0;
    pick.uniforms.t.value = shot.texture; pick.uniforms.cut.value = mix(.95, .7, now.night); run(pick, A);
    for (const [x, y, n] of [[A, A2, 1], [B, B2, 1.6]]) { if (x === B) { blur.uniforms.t.value = A.texture; blur.uniforms.d.value.set(1 / A.width, 0); run(blur, B); } blur.uniforms.t.value = x.texture; blur.uniforms.d.value.set(n / x.width, 0); run(blur, y); blur.uniforms.t.value = y.texture; blur.uniforms.d.value.set(0, n / x.height); run(blur, x); }
    join.uniforms.t.value = shot.texture; join.uniforms.a.value = A.texture; join.uniforms.b.value = B.texture; join.uniforms.k.value = mix(.4, .62, now.night); run(join, null); renderer.shadowMap.autoUpdate = auto;
  }; return draw;
})();
const look = {glow: true, ao: true, fast: false, step: 0, mode: 'auto'}, MODES = {top: 0, mid: 3, fast: 5};
const crisp = {ratio: renderer.getPixelRatio(), n: 0, sum: 0, before: 0, off: false, skip: 2};
const sharp = r => { crisp.ratio = r; renderer.setPixelRatio(r); U.dpr.value = r; size(); };
function level(n) {   // 0: краса, 5: найшвидше. Кожна сходинка прибирає те, що помітно найменше
  look.step = n; look.ao = n < 1 && !world.plain; if (lawn) lawn.mesh.geometry.instanceCount = n > 4 ? 0 : n > 1 ? lawn.full * .3 | 0 : lawn.full; look.glow = n < 4 && !world.plain; sun.castShadow = n < 5; look.fast = n > 4;
  sharp(Math.min(devicePixelRatio, [phone ? 1.6 : 2, phone ? 1.6 : 2, phone ? 1.5 : 1.75, phone ? 1.3 : 1.5, 1.25, 1.1][n])); crisp.n = crisp.sum = crisp.before = 0;
}
world.mode = m => { if (m) { look.mode = m; crisp.off = m !== 'auto'; crisp.skip = 1; level(MODES[m] ?? 0); try { localStorage.setItem('selo-look', m); localStorage.removeItem('selo-auto'); } catch {} } return look.mode; };
world.quality = on => { if (on !== undefined) world.mode(on ? 'top' : 'fast'); return !look.fast; };
world.snap = () => { renderer.setRenderTarget(null); if (look.glow) glowUp(); else renderer.render(scene, camera); return renderer.domElement.toDataURL('image/jpeg', .93); };
const meter = {on: false, n: 0, t: 0, fps: 0, e: null}; try { meter.on = localStorage.getItem('selo-fps') === '1'; } catch {}
world.fps = on => { if (on !== undefined) { meter.on = on; try { localStorage.setItem('selo-fps', on ? '1' : '0'); } catch {} $('gFps').classList.toggle('on', on); } return meter; };
function pace(ms) {   // у режимі «авто» спускаємося сходинками, доки гра не стане плавною
  if (ms < 1000) { meter.n++; meter.t += ms; if (meter.t > 500) { meter.fps = Math.round(meter.n * 1000 / meter.t); meter.n = meter.t = 0; if (meter.on) $('gFps').textContent = `${meter.fps} FPS`; const e = $('mFps'); if (e) e.textContent = meter.fps; } }
  if (crisp.off || ms > 250) return; crisp.sum += ms; if (++crisp.n < 50) return;
  const avg = crisp.sum / crisp.n; crisp.n = crisp.sum = 0; if (crisp.skip-- > 0) return; crisp.skip = 0;   // перші секунди завантаження не рахуємо
  if (crisp.before && avg > crisp.before * .88) { sharp(crisp.ratio / .8); crisp.off = true; return; }
  if (avg > 24 && look.step < 5) { level(Math.min(5, look.step + (avg > 45 ? 2 : 1))); try { localStorage.setItem('selo-auto', look.step + ' ' + Date.now()); } catch {} return; }
  if (avg > 24 && crisp.ratio * .8 >= .8) { crisp.before = avg; sharp(crisp.ratio * .8); } else crisp.before = 0;
}
function frame(ms) {
  pace(ms - last);
  const dt = clamp((ms - last) / 1000, .001, .05); last = ms; U.time.value += dt;
  if ((tick += dt) > .5) { tick = 0; hud(); }
  KINDS.forEach((q, i) => { const on = q.length && q.every(x => state(x, S.min) === '+'), p = U.power.value; p[i] = clamp(p[i] + (on ? 1 : -1) * dt / (calm ? .01 : 2.4), 0, 1); });
  if (world.game) { world.game.frame(dt); S.min = world.game.minute; U.power.value.fill(0); }
  move(dt); atmosphere(dt, false); cars.forEach(c => drive(c, dt)); label(); near(); if (look.glow) glowUp(); else renderer.render(scene, camera);
}
if (/tgWebApp/.test(location.hash)) {   // відкрито в Telegram: на весь екран, і щоб жест угору-вниз не закривав вікно
  const s = document.createElement('script'); s.src = 'https://telegram.org/js/telegram-web-app.js';
  s.onload = () => { const t = window.Telegram?.WebApp; t?.ready(); t?.expand(); if (t?.isVersionAtLeast?.('7.7')) t.disableVerticalSwipes(); };
  document.head.append(s);
}
async function start() {
  size(); const [D] = await Promise.all([fetch('village.json?v=' + (document.getElementById('ver')?.dataset.v || 0)).then(r => { if (!r.ok) throw r.status; return r.json(); }), loadSchedule(), loadWeather()]);
  build(D); hud(); ui(); atmosphere(.016, true); renderer.setAnimationLoop(frame); try { const m = localStorage.getItem('selo-look'), [n, t] = (localStorage.getItem('selo-auto') || '').split(' ').map(Number); if (m in MODES) world.mode(m); else if (n > 0 && Date.now() - t < 2592e5) level(Math.min(5, n)); } catch {} $('gFps').classList.toggle('on', meter.on); $('msg').classList.add('gone');
  if (/[#&]game/.test(location.hash)) $('play').click();
  setInterval(loadSchedule, 300e3); setInterval(loadWeather, 900e3); document.addEventListener('visibilitychange', () => { if (!document.hidden) { loadSchedule(); loadWeather(); } });
}
if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) window.__v = {look, get lawn() { return lawn; }, world, frame, pace, me, S, U, now, renderer, cars, keys};   // лише для перевірки на цьому комп'ютері
start().catch(e => { console.error(e); $('msg').textContent = 'Не вдалося відкрити 3D-карту. Онови сторінку або спробуй інший браузер.'; });
