import * as THREE from 'three';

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
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, 1, .3, 5200);
scene.fog = new THREE.Fog(0x111827, 200, 3600);
const hemi = new THREE.HemisphereLight(0xffffff, 0x334455, 1), sun = new THREE.DirectionalLight(0xffffff, 1);
scene.add(hemi, sun);
const V = (x, y, h = 0) => new THREE.Vector3(x, h, -y);
const U = {time: {value: 0}, night: {value: 1}, power: {value: [0, 0, 0, 0, 0]}, game: {value: 0}, cut: {value: Array.from({length: 10}, () => new THREE.Vector3())}, storm: {value: 0}, fogColor: {value: scene.fog.color}, fogNear: {value: 200}, fogFar: {value: 3600},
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
function layer(pos, idx, order, material) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => i % 3 === 1 ? 1 : 0), 3));
  g.setIndex(idx);
  Object.assign(material, {depthWrite: false, side: THREE.DoubleSide});
  const m = new THREE.Mesh(g, material); m.renderOrder = order; m.frustumCulled = false; scene.add(m); return m;
}
const paints = [];   // шари, що біліють від снігу
const paint = (summer, winter) => { const m = new THREE.MeshLambertMaterial({color: summer}); paints.push([m, new THREE.Color(summer), new THREE.Color(winter)]); return m; };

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
  const gm = new THREE.Mesh(ground, paint(0x4b5b3c, 0xd8dfeb)); gm.material.depthWrite = false; gm.renderOrder = -10; scene.add(gm);
  flatLayer(D.land, -9, paint(0x5d7047, 0xe6ebf4)); flatLayer(D.sand, -8, paint(0xb3a27a, 0xe9ecf2)); flatLayer(D.wood, -7, paint(0x33502f, 0xb9c6cf));
  flatLayer(D.water, -6, new THREE.ShaderMaterial({uniforms: U,
    vertexShader: 'varying vec3 w;varying float d;void main(){w=(modelMatrix*vec4(position,1.)).xyz;vec4 v=viewMatrix*vec4(w,1.);d=-v.z;gl_Position=projectionMatrix*v;}',
    fragmentShader: `${FOG}uniform float time,night,wind;uniform vec3 tint;varying vec3 w;varying float d;
      void main(){vec2 p=w.xz*.35;float t=time*(.5+wind*.08);
      float a=sin(p.x*1.3+t)+sin(p.y*1.7-t*1.2)+sin((p.x+p.y)*.9+t*.7)+sin((p.x*.6-p.y*1.9)+t*1.4);
      float near=exp(-d/260.);vec3 c=mix(vec3(.16,.33,.45),vec3(.05,.12,.23),night);c=mix(c,pow(tint,vec3(.4545)),.28);
      c+=near*a*.022+near*smoothstep(2.6,3.6,a)*mix(.35,.16,night);c=pow(max(c,0.),vec3(2.2));gl_FragColor=vec4(mix(c,fogColor,fogAt(d)),1.);gl_FragColor=linearToOutputTexel(gl_FragColor);}`}));
  

  // дороги
  const rp = [], ri = [];
  for (const [w, name, f] of D.roads) {
    const p = []; for (let i = 0; i < f.length; i += 2) p.push([f[i] / 10, f[i + 1] / 10]);
    roads.push({w, name, p});
    for (let i = 0; i < p.length; i++) {
      const n = rp.length / 3; rp.push(p[i][0], 0, -p[i][1]);
      if (w > 3) { for (let k = 0; k < 8; k++) rp.push(p[i][0] + Math.cos(k * .7854) * w / 2, 0, -p[i][1] - Math.sin(k * .7854) * w / 2); for (let k = 0; k < 8; k++) ri.push(n, n + 1 + k, n + 1 + (k + 1) % 8); }
      if (!i) continue;
      const a = p[i - 1], b = p[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, x = (b[1] - a[1]) / L * w / 2, y = (a[0] - b[0]) / L * w / 2, m = rp.length / 3;
      rp.push(a[0] + x, 0, -a[1] - y, b[0] + x, 0, -b[1] - y, b[0] - x, 0, -b[1] + y, a[0] - x, 0, -a[1] + y); ri.push(m, m + 1, m + 2, m, m + 2, m + 3);
    }
  }
  layer(rp, ri, -5, paint(0x7c7f86, 0xb4bcca));

  // будинки
  const P = [], C = [], R = [], wp = [], wa = [], wc = [], gp = [], ga = [], chim = [], col = new THREE.Color();
  const tri = (a, b, c, k, to = [P, C]) => { for (const v of [a, b, c]) { to[0].push(v[0], v[2], -v[1]); to[1].push(k.r, k.g, k.b); } };
  const quad = (a, b, c, d, k, to) => { tri(a, b, c, k, to); tri(a, c, d, k, to); };
  const WALL = [0xd8cdb8, 0xc9b79c, 0xe2ddd2, 0xb98f78, 0xbfc5c9, 0xd9c7a0], ROOF = [0x8a4a3c, 0x5c6370, 0x6e4a40, 0x4f6b5c, 0x7a5547, 0x596a80];
  const hp = location.hash.match(/home=(-?\d+),(-?\d+)/)?.slice(1).map(Number);
  let best = null, bd = 30;
  const H = D.houses.map(([q, kind, f]) => { const r = []; let x = 0, y = 0; for (let i = 0; i < f.length; i += 2) { r.push([f[i] / 10, f[i + 1] / 10]); x += f[i] / 10; y += f[i + 1] / 10; } const h = {q, kind, r, f, x: x / r.length, y: y / r.length}; if (hp?.length === 2) { const d = Math.hypot(h.x - hp[0], h.y - hp[1]); if (d < bd) { bd = d; best = h; } } return h; });
  for (const h of H) {
    const {q, kind, r} = h, mine = h === best, known = KINDS[q].length > 0;
    let area = 0; r.forEach((a, i) => { const b = r[(i + 1) % r.length]; area += (a[0] * b[1] - b[0] * a[1]) / 2; });
    const shed = area < 45 && !mine, green = kind === 1, ht = kind === 2 ? 9 : green || shed ? 2.5 : area > 350 ? 6 : 3.4;
    const wall = new THREE.Color(mine ? 0xf1e9da : green ? 0xa9ccc4 : known ? WALL[rnd() * 6 | 0] : 0x9a9fa8), roof = new THREE.Color(mine ? 0xd2553b : green ? 0xbfe0d8 : known ? ROOF[rnd() * 6 | 0] : 0x747a85);
    for (let x = Math.floor(box(h.f)[0] / 25); x <= Math.floor(box(h.f)[2] / 25); x++) for (let y = Math.floor(box(h.f)[1] / 25); y <= Math.floor(box(h.f)[3] / 25); y++) { const k = x + ',' + y; (grid.get(k) || grid.set(k, []).get(k)).push(h.f); }
    const delay = clamp(Math.hypot(h.x - SUB[0], h.y - SUB[1]) / 2600, 0, .95), lit = known && !shed && !green && (mine || rnd() < .88);
    r.forEach((a, i) => {
      const b = r[(i + 1) % r.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < .2) return;
      quad([...a, 0], [...b, 0], [...b, ht], [...a, ht], wall);
      if (shed || green || L < 3.2) return;
      const nx = (b[1] - a[1]) / L * .05, ny = (a[0] - b[0]) / L * .05, n = Math.max(1, L / 3.6 | 0);
      for (let k = 0; k < n; k++) {
        const m = (k + .5) / n, u = .6 / L, at = (t, z) => [a[0] + (b[0] - a[0]) * t + nx, z, -(a[1] + (b[1] - a[1]) * t + ny)];
        const s = lit && rnd() < .78 ? rnd() * .9 + .05 : -1;
        for (const v of [[m - u, 1], [m + u, 1], [m + u, 2.4], [m - u, 1], [m + u, 2.4], [m - u, 2.4]]) { wp.push(...at(...v)); wa.push(q, delay + s * .02, s); wc.push(h.x, -h.y); }
      }
    });
    if (r.length === 4 && !green) {
      const o = Math.hypot(r[0][0] - r[1][0], r[0][1] - r[1][1]) < Math.hypot(r[1][0] - r[2][0], r[1][1] - r[2][1]) ? r : [...r.slice(1), r[0]];
      const w = Math.hypot(o[0][0] - o[1][0], o[0][1] - o[1][1]), rh = ht + Math.min(3.4, w * .42), mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, rh], m1 = mid(o[0], o[1]), m2 = mid(o[2], o[3]), t = o.map(p => [...p, ht]);
      tri(t[0], t[1], m1, wall); tri(t[2], t[3], m2, wall);
      quad(t[1], t[2], m2, m1, roof, [R, roofColors]); quad(t[3], t[0], m1, m2, roof, [R, roofColors]);
      if (!shed && kind !== 2) { const e = .72, x = mix(m1[0], m2[0], e), y = mix(m1[1], m2[1], e); chim.push([x, y, rh]); }
    } else for (const t of THREE.ShapeUtils.triangulateShape(r.map(p => new THREE.Vector2(...p)), [])) tri(...t.map(i => [...r[i], ht]), roof, [R, roofColors]);
    if (kind === 2) { const g = new THREE.Mesh(new THREE.SphereGeometry(2.4, 16, 12).scale(1, 1.4, 1).translate(h.x, ht + 5, -h.y), new THREE.MeshLambertMaterial({color: 0xe0b23c})); scene.add(g); }
    if (lit) { gp.push(h.x, 2.4, -h.y); ga.push(q, delay, clamp(area / 120, .7, 1.7)); }
    if (mine) homeAt = {x: h.x, y: h.y, h: ht + 4};
  }
  const mesh = (pos, colr, mat) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3)); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); scene.add(m); return m; };
  mesh(P, C, new THREE.MeshLambertMaterial({vertexColors: true, side: THREE.DoubleSide}));
  const roofs = mesh(R, roofColors, new THREE.MeshLambertMaterial({vertexColors: true, side: THREE.DoubleSide}));
  roofs.userData.base = Float32Array.from(roofColors); snowRoofs = roofs;

  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wp, 3)); wg.setAttribute('a', new THREE.Float32BufferAttribute(wa, 3)); wg.setAttribute('c', new THREE.Float32BufferAttribute(wc, 2));
  scene.add(new THREE.Mesh(wg, new THREE.ShaderMaterial({uniforms: U, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: `${POWER}attribute vec3 a;attribute vec2 c;varying float on,s,d;void main(){s=a.z;on=a.z<0.?0.:powerOf(a.x,a.y,c);vec4 v=modelViewMatrix*vec4(position,1.);d=-v.z;gl_Position=projectionMatrix*v;}`,
    fragmentShader: `${FOG}uniform float night;varying float on,s,d;void main(){vec3 off=mix(vec3(.3,.38,.46),vec3(.07,.09,.14),night);vec3 w=mix(vec3(1.,.72,.3),vec3(1.,.9,.62),fract(s*7.));
      vec3 c=pow(mix(off,w,on*mix(.5,1.,night)),vec3(2.2));gl_FragColor=vec4(mix(c,fogColor,fogAt(d)*mix(1.,.3,on*night)),1.);gl_FragColor=linearToOutputTexel(gl_FragColor);}`})));
  const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3)); gg.setAttribute('a', new THREE.Float32BufferAttribute(ga, 3));
  const gl = new THREE.Points(gg, new THREE.ShaderMaterial({uniforms: {...U, map: {value: soft}}, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `${POWER}uniform float dpr;attribute vec3 a;varying float o;void main(){vec4 v=modelViewMatrix*vec4(position,1.);float d=-v.z;o=powerOf(a.x,a.y,position.xz)*night*smoothstep(6.,40.,d)*mix(.42,.7,smoothstep(150.,1500.,d));o*=1.+storm*.9;gl_PointSize=clamp(a.z*(11000.+storm*9000.)/max(d,1.),9.,130.)*dpr*.8;gl_Position=projectionMatrix*v;}`,
    fragmentShader: 'uniform sampler2D map;varying float o;void main(){gl_FragColor=vec4(1.,.74,.36,pow(texture2D(map,gl_PointCoord).a,1.4)*o);}'}));
  gl.frustumCulled = false; scene.add(gl);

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
  const tm = paint(0x3d6135, 0xc3d0d8), pine = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 6, 1, true).translate(0, .62, 0), tm, trees.length), trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(.09, .12, .3, 5).translate(0, .1, 0), new THREE.MeshLambertMaterial({color: 0x5b4636}), trees.length);
  tm.onBeforeCompile = s => { s.uniforms.time = U.time; s.uniforms.wind = U.wind; s.vertexShader = 'uniform float time,wind;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat w0=instanceMatrix[3].x*.13+instanceMatrix[3].z*.17;transformed.x+=sin(time*1.6+w0)*position.y*(.015+wind*.007);transformed.z+=cos(time*1.2+w0)*position.y*(.01+wind*.004);'); };
  const Q = new THREE.Quaternion();
  trees.forEach(([x, y, garden], i) => { const h = garden ? 3 + rnd() * 3 : 7 + rnd() * 8; M.compose(V(x, y), Q, new THREE.Vector3(h * .27, h, h * .27)); pine.setMatrixAt(i, M); trunk.setMatrixAt(i, M); });
  pine.frustumCulled = trunk.frustumCulled = false; scene.add(pine, trunk);
  makeCars();
}
const seg = (x, y, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1); return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy); };
function blocked(x, y, pad = .6) {
  for (const [a, b] of [[0, 0], [pad, 0], [-pad, 0], [0, pad], [0, -pad]]) if ((grid.get(cell(x + a, y + b)) || []).some(f => inPoly(x + a, y + b, f))) return true;
  return false;
}

// ---------- машини: просто для життя, не справжні ----------
const cars = [];
function makeCars() {
  const at = new Map(), main = roads.filter(r => r.w >= 5 && r.p.length > 1), key = p => p[0].toFixed(1) + '_' + p[1].toFixed(1);
  main.forEach(r => r.p.forEach((p, i) => { const k = key(p); (at.get(k) || at.set(k, []).get(k)).push([r, i]); }));
  if (!main.length) return;
  for (let n = 0; n < 14; n++) {
    const g = new THREE.Group(), c = new THREE.MeshLambertMaterial({color: [0xc94f3d, 0xe6e6e6, 0x3e6fa8, 0x2f3338, 0xd8b24a][n % 5]});
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.8, .75, 4.2), c); body.position.y = .7; const top = new THREE.Mesh(new THREE.BoxGeometry(1.6, .6, 2.1), new THREE.MeshLambertMaterial({color: 0x26303c})); top.position.set(0, 1.35, .2); g.add(body, top);
    const lamps = [[-.6, -2.2, 0xfff0c8, 3.2], [.6, -2.2, 0xfff0c8, 3.2], [-.6, 2.2, 0xff3322, 1.5], [.6, 2.2, 0xff3322, 1.5]].map(([x, z, k, s]) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({map: soft, color: k, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending})); m.position.set(x, .75, z); m.scale.setScalar(s); g.add(m); return m; });
    const r = main[(n * 37 + 11) % main.length]; scene.add(g);
    cars.push({g, lamps, r, i: 0, dir: 1, t: 0, v: 8 + rnd() * 6, at, key});
  }
}
function drive(c, dt) {
  let a = c.r.p[c.i], b = c.r.p[c.i + c.dir];
  if (!b) { c.dir *= -1; return; }
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || .01; c.t += c.v * dt / L;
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
const dome = new THREE.Mesh(new THREE.SphereGeometry(4900, 32, 16), new THREE.ShaderMaterial({side: THREE.BackSide, depthWrite: false, uniforms: {a: {value: new THREE.Color()}, b: {value: scene.fog.color}},
  vertexShader: 'varying float h;void main(){h=normalize(position).y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform vec3 a,b;varying float h;void main(){gl_FragColor=vec4(mix(b,a,smoothstep(0.,.42,h)),1.);gl_FragColor=linearToOutputTexel(gl_FragColor);}'}));
dome.renderOrder = -20; scene.add(dome);
const disc = new THREE.Sprite(new THREE.SpriteMaterial({map: soft, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending})); scene.add(disc);
const clouds = Array.from({length: 46}, () => { const g = new THREE.Group(); g.userData = {x: rnd() * 7000 - 3500, z: rnd() * 7000 - 3500, y: 620 + rnd() * 260}; for (let k = 0; k < 6; k++) { const m = new THREE.Sprite(new THREE.SpriteMaterial({map: soft, transparent: true, depthWrite: false, fog: false})); m.position.set((k - 2.5) * 130 + rnd() * 60, rnd() * 50, rnd() * 120); m.scale.set(360 + rnd() * 260, 170 + rnd() * 90, 1); g.add(m); } scene.add(g); return g; });
function falling(lines) {
  const N = lines ? 5200 : 7000, p = [], e = []; for (let i = 0; i < N; i++) { const v = [rnd(), rnd(), rnd()], k = i / N; p.push(...v); e.push(0, k); if (lines) { p.push(...v); e.push(1, k); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('e', new THREE.Float32BufferAttribute(e, 2));
  const mat = new THREE.ShaderMaterial({uniforms: {...U, map: {value: soft}}, transparent: true, depthWrite: false,
    vertexShader: `uniform float time,wind,amount,dpr;uniform vec3 cam;attribute vec2 e;varying float o;void main(){float B=${lines ? '70.' : '80.'};vec3 f=vec3(wind*${lines ? '1.2' : '1.0'},-${lines ? '34.' : '3.2'},wind*.4);
      vec3 q=position*B+f*time*(.85+.3*position.x);${lines ? '' : 'q.x+=sin(time*.9+position.y*40.)*1.2;q.z+=cos(time*.7+position.x*40.)*1.2;'}q=mod(q-cam,B)-B*.5+cam;${lines ? 'q-=e.x*normalize(f)*1.5;' : ''}
      vec4 v=modelViewMatrix*vec4(q,1.);float d=-v.z;o=step(e.y,amount)*smoothstep(B*.5,B*.25,d)*step(0.,q.y);${lines ? '' : 'gl_PointSize=clamp(150./max(d,.5),2.,26.)*dpr*.8;'}gl_Position=projectionMatrix*v;}`,
    fragmentShader: lines ? 'uniform vec3 tint;varying float o;void main(){gl_FragColor=vec4(tint*.5+.42,o*.42);}' : 'uniform sampler2D map;uniform vec3 tint;varying float o;void main(){gl_FragColor=vec4(tint*.35+.65,texture2D(map,gl_PointCoord).a*o);}'});
  const m = lines ? new THREE.LineSegments(g, mat) : new THREE.Points(g, mat); m.frustumCulled = false; m.visible = false; scene.add(m); return m;
}
const rain = falling(true), snow = falling(false);
const K = (n) => new THREE.Color(n), NIGHT = [K(0x0a1020), K(0x1c2740)], DUSK = [K(0x34436e), K(0xd98a5e)], DAY = [K(0x3f82c9), K(0xb9d4e8)], GREY = K(0x8e99a8), GREYN = K(0x1b2333);
const now = {cloud: .3, snow: 0, night: 1, wet: 0, flash: 0, day: 0}; const tmp = [new THREE.Color(), new THREE.Color()];
function atmosphere(dt, first) {
  const s = sky(S.min), k = first ? 1 : 1 - Math.exp(-dt * 1.6), w = s ? word(s) : '';
  const day = S.meteo?.daily, mm = t => +t.slice(11, 13) * 60 + +t.slice(14, 16), up = day ? mm(day.sunrise[0]) : 420, down = day ? mm(day.sunset[0]) : 1080;
  const el = S.min > up && S.min < down ? Math.sin(Math.PI * (S.min - up) / (down - up)) : -Math.min(Math.abs(S.min - up), Math.abs(S.min - down), 1440 - Math.max(S.min, 0) + up) / 90;
  const light = smooth(-.45, .35, el), dusk = Math.exp(-((el + .02) ** 2) / .035);
  const wetness = /дощ|мряка|сніг|гроза/.test(w), cl = s ? Math.max(s.cloud / 100, wetness ? .85 : 0) : .2;
  now.cloud = mix(now.cloud, cl, k); now.day = mix(now.day, light, k); now.night = 1 - now.day; now.dusk = mix(now.dusk ?? 0, dusk, k);
  const heavy = {51: .25, 53: .35, 55: .5, 61: .35, 63: .65, 65: 1, 71: .3, 73: .6, 75: 1, 80: .4, 81: .7, 82: 1, 85: .5, 86: 1, 95: .8}[s?.code] ?? .7;
  now.wet = mix(now.wet, wetness ? heavy : 0, k); now.snow = mix(now.snow, s && s.snow >= .01 ? clamp(.55 + s.snow * 4, 0, 1) : 0, k); now.fog = mix(now.fog ?? 0, w === 'туман' ? 1 : wetness ? .35 : 0, k);
  U.wind.value = s?.wind ?? 2; U.amount.value = now.wet; if (wetness) { rain.visible = w !== 'сніг'; snow.visible = w === 'сніг'; } else if (now.wet < .02) rain.visible = snow.visible = false;
  now.flash = Math.max(0, now.flash - dt * 4); if (w === 'гроза' && !calm && Math.random() < dt * .12) now.flash = 1;
  [0, 1].forEach(i => { tmp[i].copy(NIGHT[i]).lerp(DAY[i], now.day).lerp(DUSK[i], now.dusk * .6 * (1 - now.cloud * .8)); tmp[i].lerp(GREYN.clone().lerp(GREY, now.day), smooth(.4, 1, now.cloud) * .8); tmp[i].lerp(K(0xcfd8ff), now.flash * .5); });
  dome.material.uniforms.a.value.copy(tmp[0]); scene.fog.color.copy(tmp[1]); U.tint.value.copy(tmp[1]);
  scene.fog.near = U.fogNear.value = mix(260, 10, now.fog); scene.fog.far = U.fogFar.value = mix(3900, w === 'туман' ? 420 : 2400, now.fog);
  U.night.value = now.night; const bright = 1 - now.cloud * .3;
  hemi.color.copy(tmp[0]).lerp(K(0xffffff), mix(.12, .55, now.day)); hemi.groundColor.copy(K(0x2a3350)).lerp(K(0x5a5f58), now.day); hemi.intensity = mix(world.game ? 4.2 : 3, 1.9, now.day) + now.flash * 3; sun.intensity = mix(.55, 2.4, now.day) * bright * (1 - now.cloud * .55);
  sun.color.copy(K(0x9db4ff)).lerp(K(0xfff1da), now.day).lerp(K(0xffa566), now.dusk * .6);
  const ang = Math.PI * clamp((S.min - up) / (down - up), 0, 1), isDay = el > 0; sun.position.set(isDay ? Math.cos(ang) : .5, isDay ? Math.sin(ang) * .7 + .1 : .8, .6);
  disc.position.copy(sun.position).normalize().multiplyScalar(4200).add(camera.position); disc.material.color.copy(sun.color); disc.scale.setScalar(isDay ? 900 : 260); disc.material.opacity = (1 - now.cloud) * .95;
  stars.material.opacity = now.night * now.night * clamp(1 - now.cloud * 1.25, 0, 1); stars.position.copy(camera.position); dome.position.copy(camera.position);
  const cc = K(0x2c3750).lerp(K(0xffffff), now.day * (1 - now.cloud * .35)); clouds.forEach((g, i) => { const o = clamp(now.cloud * 50 - i, 0, 1), u = g.userData; g.visible = o > .01; u.x += dt * (4 + U.wind.value * 3); if (u.x > 3500) u.x -= 7000; g.position.set(camera.position.x * .9 + u.x, u.y, camera.position.z * .9 + u.z); const e = smooth(3600, 2300, Math.hypot(u.x, u.z)); g.children.forEach(m => { m.material.color.copy(cc); m.material.opacity = o * .62 * e; }); });
  paints.forEach(([m, a, b]) => m.color.copy(a).lerp(b, now.snow)); if (smoke) smoke.visible = (s?.temp ?? 0) < 12;
  if (snowRoofs && Math.abs((snowRoofs.userData.s ?? -1) - now.snow) > .02) { snowRoofs.userData.s = now.snow; const c = snowRoofs.geometry.attributes.color, b = snowRoofs.userData.base; for (let i = 0; i < b.length; i++) c.array[i] = mix(b[i], .88, now.snow * .85); c.needsUpdate = true; }
  cars.forEach(c => c.lamps.forEach(l => l.material.opacity = .15 + now.night * .85));
}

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
const crisp = {ratio: renderer.getPixelRatio(), n: 0, sum: 0, before: 0, off: false};
function pace(ms) {   // чіткість знижуємо, лише якщо кадри повільні й це справді допомагає
  if (crisp.off || ms > 250) return; crisp.sum += ms; if (++crisp.n < 90) return;
  const avg = crisp.sum / crisp.n; crisp.n = crisp.sum = 0;
  const set = r => { crisp.ratio = r; renderer.setPixelRatio(r); U.dpr.value = r; size(); };
  if (crisp.before && avg > crisp.before * .88) { set(crisp.ratio / .8); crisp.off = true; return; }
  if (avg > 24 && crisp.ratio * .8 >= .8) { crisp.before = avg; set(crisp.ratio * .8); } else crisp.before = 0;
}
function frame(ms) {
  pace(ms - last);
  const dt = clamp((ms - last) / 1000, .001, .05); last = ms; U.time.value += dt;
  if ((tick += dt) > .5) { tick = 0; hud(); }
  KINDS.forEach((q, i) => { const on = q.length && q.every(x => state(x, S.min) === '+'), p = U.power.value; p[i] = clamp(p[i] + (on ? 1 : -1) * dt / (calm ? .01 : 2.4), 0, 1); });
  if (world.game) { world.game.frame(dt); S.min = world.game.minute; U.power.value.fill(0); }
  move(dt); atmosphere(dt, false); cars.forEach(c => drive(c, dt)); label(); renderer.render(scene, camera);
}
if (/tgWebApp/.test(location.hash)) {   // відкрито в Telegram: на весь екран, і щоб жест угору-вниз не закривав вікно
  const s = document.createElement('script'); s.src = 'https://telegram.org/js/telegram-web-app.js';
  s.onload = () => { const t = window.Telegram?.WebApp; t?.ready(); t?.expand(); if (t?.isVersionAtLeast?.('7.7')) t.disableVerticalSwipes(); };
  document.head.append(s);
}
async function start() {
  size(); const [D] = await Promise.all([fetch('village.json').then(r => { if (!r.ok) throw r.status; return r.json(); }), loadSchedule(), loadWeather()]);
  build(D); hud(); ui(); atmosphere(.016, true); renderer.setAnimationLoop(frame); $('msg').classList.add('gone');
  if (/[#&]game/.test(location.hash)) $('play').click();
  setInterval(loadSchedule, 300e3); setInterval(loadWeather, 900e3); document.addEventListener('visibilitychange', () => { if (!document.hidden) { loadSchedule(); loadWeather(); } });
}
if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) window.__v = {world, frame, pace, me, S, U, now, renderer, cars, keys};   // лише для перевірки на цьому комп'ютері
start().catch(e => { console.error(e); $('msg').textContent = 'Не вдалося відкрити 3D-карту. Онови сторінку або спробуй інший браузер.'; });
