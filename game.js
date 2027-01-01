// Гра «Аварійна бригада»: їздиш справжніми вулицями Кийлова й повертаєш людям світло
import * as THREE from 'three';
import {world} from './app.js';
import {Online, WHY} from './online.js';
import {dayNow, easter, feastOf, FEASTS, FRUIT, SKIES, PROJECTS, progress, models} from './life.js';
import {MINIS, FISH} from './minis.js';
import {RIDES, STREETS, FOLK, TREATS, folkModels} from './folk.js';
import {makeCar} from './look.js';

const $ = id => document.getElementById(id), {U, mix, clamp, scene, V, seg, roads, blocked} = world;
const SEASON = world.season, FEAST = feastOf(dayNow()), FR = FRUIT[FEAST === 'easter' ? 'easter' : SEASON], big = t => t[0].toUpperCase() + t.slice(1);
const KEY = 'selo-brigade', START = {coins: 0, shift: 1, motor: 0, tyres: 0, tools: 0, heat: 0, pump: 0, gun: 0, drones: 0, fires: 0, hungry: true, armor: 0, tank: 0, lights: 0, nose: 0, bark: 0, luck: 0, xp: -1, medals: [], storms: 0, gifts: 0, politeDone: 0, meals: 0, streakBest: 0, legend: false, nick: '', online: false, veil: null, at: 0, key: '', raceBest: 0, joints: 0, gave: 0, chests: 0, sum: 0, feast: '', coopFixes: 0, coopWins: 0, races: 0, cats: 0, fixed: 0, sound: true, shelter: [], ride: 0, fish: 0, caught: 0, bigFish: 0, kinds: [], pals: {}, favors: 0, tows: 0, snows: 0, street: -1, team: null, own: ['paint0', 'light0', 'hat0'], look: {paint: 0, light: 0, hat: 0, garland: false}, daily: null, best: 0};
const any = a => a[Math.floor(Math.random() * a.length)], turn = a => Math.atan2(Math.sin(a), Math.cos(a));
let save = {...START};
try { save = {...START, ...JSON.parse(localStorage.getItem(KEY) || '{}')}; } catch {}
if (save.xp < 0) save.xp = save.fixed * 12 + save.drones * 15 + (save.shift - 1) * 30; save.medals = (Array.isArray(save.medals) ? save.medals : []).filter(m => m !== 'duel');
const tidy = () => { if (!Array.isArray(save.kinds)) save.kinds = []; if (!save.pals || typeof save.pals !== 'object' || Array.isArray(save.pals)) save.pals = {}; if (!RIDES[save.ride] || save.ride && !save.own?.includes?.('ride' + save.ride)) save.ride = 0; if (!STREETS[save.street]) save.street = -1; };
save.look = {...START.look, ...save.look}; save.own = Array.isArray(save.own) ? save.own : [...START.own]; save.shelter = Array.isArray(save.shelter) ? save.shelter : []; tidy();
const store = () => { save.at = Date.now(); try { localStorage.setItem(KEY, JSON.stringify(save)); } catch {} clearTimeout(cloudTimer); cloudTimer = setTimeout(cloudSave, 2500); };
// Прогрес зберігаємо ще й у хмарі Telegram: новий телефон чи очищення не зітруть його
let cloudTimer = 0, cloudOk = false; const PARTS = 6, cloudStore = () => { const t = window.Telegram?.WebApp; return t?.initData && t.isVersionAtLeast?.('6.9') ? t.CloudStorage : null; };
function cloudSave() { const c = cloudStore(); if (!c || !cloudOk) return; const t = JSON.stringify(save), n = 1300; for (let i = 0; i < PARTS; i++) c.setItem('save' + i, t.slice(i * n, (i + 1) * n) || '-', () => {}); }
const ahead = (a, b) => (a.xp || 0) > (b.xp || 0) || (a.xp || 0) === (b.xp || 0) && (a.at || 0) > (b.at || 0);
async function cloudLoad() {
  for (let i = 0; i < 20 && /tgWebApp/.test(location.hash) && !cloudStore(); i++) await new Promise(r => setTimeout(r, 200)); const c = cloudStore(); if (!c) return false;
  const got = await new Promise(r => { const t = setTimeout(() => r(null), 5000); c.getItems(Array.from({length: PARTS}, (_, i) => 'save' + i), (e, v) => { clearTimeout(t); r(e ? null : v); }); }); if (!got) return false; cloudOk = true; let old = null; try { old = JSON.parse(Object.keys(got).sort().map(k => got[k]).filter(v => v && v !== '-').join('')); } catch {}
  if (old && typeof old === 'object' && Number.isFinite(old.shift) && ahead(old, save)) { Object.assign(save, {...START, ...old, look: {...START.look, ...old.look}}); for (const k of ['own', 'shelter', 'medals']) if (!Array.isArray(save[k])) save[k] = [...(START[k] || [])]; tidy(); try { localStorage.setItem(KEY, JSON.stringify(save)); } catch {} return true; }
  cloudSave(); return false;
}

// ---------- дороги: мережа, маршрут ----------
const START_AT = {x: 150, y: 700}, START_XY = [150, 700];
const nodes = [], edges = [], cells = new Map(), waters = world.water.map(r => ({r, b: world.box(r[0])}));
const wet = (x, y) => waters.some(({r, b}) => x > b[0] && x < b[2] && y > b[1] && y < b[3] && world.inPoly(x, y, r[0]) && !r.slice(1).some(h => world.inPoly(x, y, h)));
(() => {
  const at = new Map(), node = p => { const k = p[0].toFixed(1) + '_' + p[1].toFixed(1); if (!at.has(k)) { at.set(k, nodes.length); nodes.push({x: p[0], y: p[1], to: []}); } return at.get(k); };
  for (const r of roads) if (r.w > 3) for (let i = 1; i < r.p.length; i++) {
    const a = node(r.p[i - 1]), b = node(r.p[i]), l = Math.hypot(nodes[a].x - nodes[b].x, nodes[a].y - nodes[b].y); if (a === b) continue;
    nodes[a].to.push([b, l]); nodes[b].to.push([a, l]); edges.push({a, b, l, w: r.w, name: r.name});
  }
  let best = [], seen = new Set();   // найбільша зв'язана частина: лише туди шлемо виклики
  nodes.forEach((_, s) => { if (seen.has(s)) return; const q = [s]; seen.add(s); for (let i = 0; i < q.length; i++) for (const [n] of nodes[q[i]].to) if (!seen.has(n)) { seen.add(n); q.push(n); } if (q.length > best.length) best = q; });
  best.forEach(i => nodes[i].main = true);
  for (const e of edges) { const a = nodes[e.a], b = nodes[e.b], n = Math.ceil(e.l / 15); e.main = !!a.main; const put = new Set(); for (let i = 0; i <= n; i++) put.add(Math.floor(mix(a.x, b.x, i / n) / 40) + ',' + Math.floor(mix(a.y, b.y, i / n) / 40)); put.forEach(k => (cells.get(k) || cells.set(k, []).get(k)).push(e)); }
})();
function road(x, y, main = false) {   // найближча дорога в межах ~40 м
  let best = null, d = 1e9; const cx = Math.floor(x / 40), cy = Math.floor(y / 40);
  for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const e of cells.get((cx + i) + ',' + (cy + j)) || []) {
    if (main && !e.main) continue; const a = nodes[e.a], b = nodes[e.b], t = clamp(((x - a.x) * (b.x - a.x) + (y - a.y) * (b.y - a.y)) / (e.l * e.l), 0, 1), px = mix(a.x, b.x, t), py = mix(a.y, b.y, t), q = Math.hypot(x - px, y - py);
    if (q < d) { d = q; best = {e, d: q, x: px, y: py, t}; }
  }
  return best;
}
function field(s) {   // відстань від кожного перехрестя до місця виклику
  const D = new Float64Array(nodes.length).fill(1e9), heap = [], up = (v, k) => { heap.push([v, k]); let i = heap.length - 1; while (i && heap[(i - 1) >> 1][0] > heap[i][0]) { const p = (i - 1) >> 1; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const r = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= heap[i][0]) break; [heap[c], heap[i]] = [heap[i], heap[c]]; i = c; } } return r; };
  for (const [n, d] of [[s.e.a, s.t * s.e.l], [s.e.b, (1 - s.t) * s.e.l]]) { D[n] = d; up(d, n); }
  while (heap.length) { const [d, n] = pop(); if (d > D[n]) continue; for (const [m, l] of nodes[n].to) if (d + l < D[m]) { D[m] = d + l; up(d + l, m); } }
  return D;
}
function route(job, x, y) {
  const s = road(x, y, true); if (!s) return {pts: [[x, y], [job.x, job.y]], len: Math.hypot(job.x - x, job.y - y)};
  const pts = [[x, y], [s.x, s.y]], S = job.spot; let len = s.d;
  if (s.e === S.e) { pts.push([S.x, S.y]); return {pts, len: len + Math.hypot(S.x - s.x, S.y - s.y)}; }
  const da = s.t * s.e.l + job.D[s.e.a], db = (1 - s.t) * s.e.l + job.D[s.e.b]; let n = da < db ? s.e.a : s.e.b; len += Math.min(da, db);
  for (let i = 0; i < 900; i++) {
    pts.push([nodes[n].x, nodes[n].y]); if (n === S.e.a && Math.abs(job.D[n] - S.t * S.e.l) < .01 || n === S.e.b && Math.abs(job.D[n] - (1 - S.t) * S.e.l) < .01) break;
    let m = -1, v = job.D[n]; for (const [k] of nodes[n].to) if (job.D[k] < v) { v = job.D[k]; m = k; } if (m < 0) break; n = m;
  }
  pts.push([S.x, S.y]); return {pts, len};
}
const spots = world.houses.filter(h => h.known).map(h => { const r = road(h.x, h.y, true); return r && r.d < 34 && r.e.name ? {h, r} : null; }).filter(Boolean);

const boards = [];

// ---------- моделі ----------
const group = new THREE.Group(); group.visible = false; scene.add(group);
function solid(parts) {   // кілька простих форм в одну з кольорами
  const P = [], N = [], C = [], c = new THREE.Color();
  for (const [g, color, x = 0, y = 0, z = 0] of parts) { const k = g.index ? g.toNonIndexed() : g; k.translate(x, y, z); P.push(...k.attributes.position.array); N.push(...k.attributes.normal.array); c.set(color); for (let i = 0; i < k.attributes.position.count; i++) C.push(c.r, c.g, c.b); }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); o.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); return o;
}
const B = (x, y, z) => new THREE.BoxGeometry(x, y, z), paint = new THREE.MeshLambertMaterial({vertexColors: true});
const glow = (color, size) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({map: world.soft, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending})); m.scale.setScalar(size); return m; };
const van = new THREE.Group();
function pill(x, y, z, r) {   // паралелепіпед із заокругленими краями
  const w = x / 2 - r, h = y / 2 - r, f = new THREE.Shape(); f.moveTo(-w, -y / 2); f.lineTo(w, -y / 2); f.quadraticCurveTo(x / 2, -y / 2, x / 2, -h); f.lineTo(x / 2, h); f.quadraticCurveTo(x / 2, y / 2, w, y / 2); f.lineTo(-w, y / 2); f.quadraticCurveTo(-x / 2, y / 2, -x / 2, h); f.lineTo(-x / 2, -h); f.quadraticCurveTo(-x / 2, -y / 2, -w, -y / 2);
  const g = new THREE.ExtrudeGeometry(f, {depth: z - r * 1.2, bevelThickness: r * .6, bevelSize: r * .5, bevelOffset: -r * .5, bevelSegments: 5, curveSegments: 8}); g.translate(0, 0, -(z - r * 1.2) / 2); return g;
}
const wheelSpots = [[-1, -1.5], [1, -1.5], [-1, 1.6], [1, 1.6]], chassis = new THREE.Mesh(solid([[pill(2.34, .3, 3.3, .1), 0xfff4dc, 0, 1.52, 1], [pill(2.16, .4, 5.1, .12), 0x343a46, 0, .62, 0],
  [B(.12, .12, 3.6), 0xe3e8ee, -.4, 2.95, .9], [B(.12, .12, 3.6), 0xe3e8ee, .4, 2.95, .9], ...[-.6, .1, .8, 1.5, 2.3].map(z => [B(.9, .08, .1), 0xe3e8ee, 0, 2.95, z]),
  [pill(1.5, .34, .14, .06), 0x20252e, 0, 1.02, -2.52], ...[-.1, 0, .1].map(y => [B(1.3, .03, .17), 0xaeb6c0, 0, 1.02 + y, -2.53]), [pill(2.36, .3, .3, .1), 0xe9edf2, 0, .6, -2.62], [pill(2.36, .3, .26, .1), 0xe9edf2, 0, .6, 2.72], [B(.62, .2, .05), 0xffffff, 0, .62, 2.87],
  ...[-1, 1].flatMap(k => [[new THREE.CylinderGeometry(.23, .23, .14, 16).rotateX(Math.PI / 2), 0xfff6d8, k * .78, 1.04, -2.54], [new THREE.TorusGeometry(.24, .045, 8, 18), 0xe9edf2, k * .78, 1.04, -2.6], [pill(.3, .22, .1, .05), 0xff5140, k * .82, 1.22, 2.73], [pill(.14, .36, .24, .05), 0x2b3038, k * 1.25, 1.9, -1.72]]),
  ...[-1, 1].flatMap(k => [-1.5, 1.6].map(z => [new THREE.TorusGeometry(.58, .09, 8, 16, Math.PI).rotateY(Math.PI / 2), 0x232831, k * 1.08, .5, z]))]), new THREE.MeshStandardMaterial({vertexColors: true, emissive: 0x1a1712, roughness: .4, metalness: .25})); van.add(chassis);
const glass = new THREE.Mesh(solid([[pill(1.78, .7, .08, .1), 0xa9dcf5, 0, 2.02, -1.79], [B(.06, .56, .8), 0xa9dcf5, -1.045, 2.03, -1.12], [B(.06, .56, .8), 0xa9dcf5, 1.045, 2.03, -1.12]]), new THREE.MeshStandardMaterial({vertexColors: true, emissive: 0x1d3342, roughness: .05, metalness: .4, envMapIntensity: 1.6})); van.add(glass);
const tyre = solid([[new THREE.CylinderGeometry(.48, .48, .34, 16).rotateZ(Math.PI / 2), 0x15181d], [new THREE.CylinderGeometry(.27, .27, .37, 10).rotateZ(Math.PI / 2), 0xaeb6c0], [B(.38, .44, .1), 0x737b86], [B(.38, .1, .44), 0x737b86]]), wheels = [[-1, -1.5], [1, -1.5], [-1, 1.6], [1, 1.6]].map(([x, z]) => { const m = new THREE.Mesh(tyre, new THREE.MeshLambertMaterial({vertexColors: true})); m.position.set(x, .48, z); m.castShadow = true; van.add(m); return m; });
const body = new THREE.Mesh(solid([[pill(2.24, 1.95, 3.3, .26), 0xffffff, 0, 1.78, 1], [pill(2.14, .78, 1.75, .24), 0xffffff, 0, 1.12, -1.62], [pill(2.08, 1.05, 1.15, .24), 0xffffff, 0, 1.95, -1.15]]), new THREE.MeshStandardMaterial({color: 0xf2b632, roughness: .3, metalness: .2, envMapIntensity: 1.2})); body.castShadow = true; van.add(body);
const rays = new THREE.Mesh(new THREE.ConeGeometry(3.6, 15, 20, 1, true).translate(0, -7.5, 0).rotateX(Math.PI / 2 + .07), new THREE.ShaderMaterial({transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: {k: {value: 1}}, vertexShader: 'varying float z;void main(){z=uv.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform float k;varying float z;void main(){gl_FragColor=vec4(1.,.93,.75,z*z*z*.11*k);}'})); rays.position.set(0, 1.15, -2.5); van.add(rays);
const ball = (r, color, x, y, z, sx = 1, sy = 1, sz = 1) => [new THREE.SphereGeometry(r, 12, 9).scale(sx, sy, sz), color, x, y, z];
const dog = new THREE.Mesh(solid([ball(.38, 0xd9b184, 0, 0, 0, 1.08, .95, .9), ball(.24, 0x2a2223, 0, -.1, -.25, 1.15, .8, .7), ball(.06, 0x0d0a0a, 0, -.01, -.43, 1.3, .8, .8),
  ...[-1, 1].flatMap(k => [ball(.1, 0x2a2223, k * .19, .07, -.25, 1, 1, .6), ball(.075, 0xf6f2ea, k * .19, .08, -.3, 1, 1, .6), ball(.055, 0x160f0c, k * .185, .08, -.34, 1, 1, .5), ball(.018, 0xffffff, k * .17, .1, -.372)]),
  ball(.1, 0xb98f63, 0, .2, -.28, 1.5, .25, .5), ball(.1, 0xb98f63, 0, .28, -.22, 1.2, .22, .5)]), paint); dog.position.set(1.22, 2.12, -1.08); van.add(dog);
[-.75, .75].forEach(x => { const a = glow(0xfff0c8, 2.2), b = glow(0xff3322, 1.3); a.position.set(x, 1.05, -2.9); b.position.set(x, 1.2, 2.85); van.add(a, b); });
const beacon = glow(0xffa01e, 3); beacon.position.set(0, 2.75, -1.1); van.add(beacon);
const ears = [-1, 1].map(k => { const e = new THREE.Mesh(solid([ball(.17, 0x2a2223, k * .05, -.1, 0, .42, 1.15, .85)]), paint); e.position.set(k * .36, .24, -.02); dog.add(e); return e; }), tongue = new THREE.Mesh(solid([ball(.07, 0xff7f95, 0, -.09, 0, .95, 1.6, .5)]), paint), paw = new THREE.Mesh(solid([ball(.12, 0xd9b184, 0, 0, 0, 1, .7, 1.2), ball(.05, 0x2a2223, 0, -.02, -.12, 1.6, .6, .6)]), paint); tongue.position.set(.03, -.2, -.37); dog.add(tongue); paw.position.set(1.2, 1.74, -1.12); van.add(paw);
const hats = [null, solid([[new THREE.ConeGeometry(.25, .5, 10), 0xd6332e, 0, .5, .02], [new THREE.TorusGeometry(.25, .07, 6, 12).rotateX(Math.PI / 2), 0xffffff, 0, .28, .02], [new THREE.SphereGeometry(.09, 7, 6), 0xffffff, 0, .78, .02]]),
  solid([[new THREE.SphereGeometry(.34, 10, 6, 0, 6.3, 0, 1.5), 0x3b74c4, 0, .1, .02], [new THREE.SphereGeometry(.1, 7, 6), 0xffd34d, 0, .48, .02]]), solid([[new THREE.CylinderGeometry(.24, .2, .2, 8, 1, true), 0xffc83d, 0, .34, 0], ...[0, 1, 2, 3, 4].map(i => [new THREE.ConeGeometry(.06, .2, 5), 0xffc83d, Math.cos(i * 1.257) * .21, .5, Math.sin(i * 1.257) * .21])])];
const hat = new THREE.Mesh(hats[1], new THREE.MeshLambertMaterial({vertexColors: true, side: THREE.DoubleSide, emissive: 0x222222})); hat.visible = false; dog.add(hat);
const garland = new THREE.Group(); for (let i = 0; i < 16; i++) { const b = glow([0xff4d4d, 0x4dff88, 0x5aa9ff, 0xffd34d][i % 4], .75), side = i % 2 ? 1 : -1; b.position.set(side * 1.13, 2.5 - Math.abs(Math.sin(i * .9)) * .22, -.6 + (i >> 1) * .46); garland.add(b); } garland.visible = false; van.add(garland);
const kitMat = new THREE.MeshPhongMaterial({vertexColors: true, shininess: 70, specular: 0x778899, emissive: 0x1a1a1a}), kit = new THREE.Mesh(new THREE.BufferGeometry(), kitMat), gunKit = new THREE.Mesh(new THREE.BufferGeometry(), kitMat), dogKit = new THREE.Mesh(new THREE.BufferGeometry(), kitMat), jets = [-1, 1].map(k => { const j = glow(0x5ab8ff, 1); j.position.set(k * .78, .5, 3.1); j.visible = false; van.add(j); return j; }); kit.castShadow = true; van.add(kit); dog.add(dogKit);
const cyl = (r, l, color, x, y, z, axis = 'z', r2 = r) => { const g = new THREE.CylinderGeometry(r, r2, l, 14); if (axis === 'z') g.rotateX(Math.PI / 2); if (axis === 'x') g.rotateZ(Math.PI / 2); return [g, color, x, y, z]; };
function outfit() {   // кожен рівень додає щось помітне
  const S = save, gold = 0xffc93c, steel = 0xdfe5ec, dark = 0x2a2f38, P = [[B(.01, .01, .01), dark, 0, 1, 0]], both = f => [-1, 1].forEach(f);
  if (S.motor > 0) P.push([pill(.9, .22, .8, .08), dark, 0, 1.6, -1.95], [B(.7, .12, .05), steel, 0, 1.62, -2.36]);
  if (S.motor > 1) both(k => P.push(cyl(.11, 1.2, steel, k * .78, .48, 2.5), cyl(.14, .16, dark, k * .78, .48, 3.05)));
  if (S.motor > 2) { both(k => P.push([B(.1, .5, .12), dark, k * .8, 2.95, 2.5])); P.push([pill(2.5, .1, .6, .04), 0xe23b2e, 0, 3.24, 2.56]); }
  if (S.motor > 3) both(k => P.push([B(.26, .02, 1.5), 0xffffff, k * .32, 1.525, -1.72]));
  if (S.motor > 4) { both(k => P.push(cyl(.09, .9, gold, k * 1.16, 1.02, -1.7), [B(.06, .5, .6), gold, k * 1.22, 3.3, 2.56])); }
  if (S.tools > 0) both(k => P.push([pill(.22, .55, 1.1, .05), 0xffc02e, k * 1.2, 1.02, .05]));
  if (S.tools > 1) P.push([new THREE.ConeGeometry(.2, .5, 12), 0xff7a22, 0, 1.2, 2.86], [new THREE.CylinderGeometry(.14, .17, .1, 12), 0xffffff, 0, 1.2, 2.86]);
  if (S.tools > 2) P.push(cyl(.3, .22, 0xff7a22, 1.24, 1.95, 2, 'x'), cyl(.12, .28, steel, 1.24, 1.95, 2, 'x'));
  if (S.tools > 3) P.push([B(.22, .5, .22), 0xffc02e, -.78, 3.1, 2.1], [B(.16, .16, 2.6), 0xffc02e, -.78, 3.42, .95], [B(.05, .5, .05), dark, -.78, 3.15, -.25], cyl(.09, .1, steel, -.78, 2.88, -.25, 'x'));
  if (S.tools > 4) P.push([B(.12, .95, .1), gold, -1.24, 2.05, 1.2], [new THREE.TorusGeometry(.2, .075, 8, 14, 4.6).rotateY(Math.PI / 2), gold, -1.24, 2.62, 1.2]);
  for (let i = 0; i < S.heat; i++) P.push(cyl(.19, .8, [0xe2574a, 0x4f8fd6, 0xf0c34e, 0x59b36a, 0xb06ad0][i], (i % 3 - 1) * .42, 2.98 + (i > 2 ? .33 : 0), 1.55 - .9, 'x'));
  if (S.pump > 0) P.push(cyl(.2 + S.pump * .035, 1.5 + S.pump * .12, 0x3f97e8, -1.2, 1.5, 1.35), cyl(.21 + S.pump * .035, .12, steel, -1.2, 1.5, .8), cyl(.21 + S.pump * .035, .12, steel, -1.2, 1.5, 1.9));
  if (S.pump > 2) P.push(cyl(.34, .2, 0xe23b2e, 0, 1.75, 2.78), cyl(.14, .3, steel, 0, 1.75, 2.8)); if (S.pump > 4) P.push(cyl(.1, .6, gold, .62, 1.68, -2.3, 'z', .16));
  if (S.armor > 0) P.push([pill(2.5, .2 + S.armor * .05, .2, .07), S.armor > 4 ? gold : steel, 0, .72, -2.86]); if (S.armor > 1) both(k => P.push([B(.1, .8, .1), steel, k * .62, 1.05, -2.84]));
  if (S.armor > 2) P.push([B(1.34, .1, .1), steel, 0, 1.42, -2.84]); if (S.armor > 3) both(k => P.push([pill(.1, .3, 2.1, .04), steel, k * 1.19, .62, .05]));
  for (let i = 0; i < S.tank; i++) P.push(cyl(.12, .7, i === 4 ? gold : 0x38c6ff, .42 - i * .21, .98, 2.72, 'y'), [new THREE.SphereGeometry(.12, 8, 6), steel, .42 - i * .21, 1.34, 2.72]);
  if (S.lights > 0) for (let i = 0; i < Math.min(5, S.lights + 1); i++) { const x = (i - Math.min(4, S.lights) / 2) * .42; P.push(cyl(.17, .16, dark, x, 2.62, -1.52), cyl(.14, .04, S.lights > 4 ? 0xbfe6ff : 0xfff3c4, x, 2.62, -1.62)); }
  kit.geometry.dispose(); kit.geometry = solid(P);
  const r = 1 + S.tyres * .05, rim = [0xaeb6c0, 0xdfe5ec, 0x58a6ff, 0xff5a4a, 0xb07cff, gold][S.tyres]; wheels.forEach(w => { w.scale.set(1 + S.tyres * .14, r, r); w.position.y = .48 * r; w.geometry = solid([[new THREE.CylinderGeometry(.48, .48, .34, 16).rotateZ(Math.PI / 2), 0x15181d], [new THREE.CylinderGeometry(.27 + S.tyres * .012, .27 + S.tyres * .012, .37, 10).rotateZ(Math.PI / 2), rim], [B(.38, .44, .1), 0x737b86], [B(.38, .1, .44), 0x737b86], ...(S.tyres > 2 ? Array.from({length: 12}, (_, i) => [B(.36, .07, .07), 0x3a404a, 0, Math.cos(i * .5236) * .48, Math.sin(i * .5236) * .48]) : [])]); });
  const g = S.gun, K = [[B(.01, .01, .01), dark]], metal = g > 4 ? gold : 0x8d99a8; if (g > 0) both(k => K.push([pill(.1, .7, .6, .04), 0x5b6b54, k * .36, .42, -.25])); if (g > 1) both(k => K.push(cyl(.075, 1.9, metal, k * .24, .5, -1.2))); if (g > 2) K.push(cyl(.16, .24, dark, 0, .74, -.25), cyl(.13, .05, 0xbfe6ff, 0, .74, -.39)); if (g > 3) both(k => K.push([pill(.3, .32, .5, .06), 0x6b7a5f, k * .34, .2, .3], cyl(.11, .22, metal, k * .24, .5, -2.1)));
  gunKit.geometry.dispose(); gunKit.geometry = solid(K);
  const D = [[B(.01, .01, .01), dark]]; if (S.nose > 0) both(k => D.push([new THREE.TorusGeometry(.115, .03, 8, 16), S.nose > 3 ? gold : 0x8a5a34, k * .19, .1, -.37], [new THREE.CircleGeometry(.1, 14).rotateY(Math.PI), S.nose > 1 ? 0xffb13d : 0x9fd8ff, k * .19, .1, -.385])); if (S.nose > 0) D.push([B(.12, .035, .03), dark, 0, .12, -.38]);
  if (S.bark > 0) { D.push([new THREE.TorusGeometry(.29, .055, 8, 18).rotateX(Math.PI / 2), [0, 0xe23b2e, 0x2f7fe0, 0x8a4fd0, 0x22262e, gold][S.bark], 0, -.31, .03]); if (S.bark > 2) for (let i = 0; i < 9; i++) D.push([new THREE.ConeGeometry(.035, .11, 6).rotateX(-Math.PI / 2).rotateY(-i * .7), steel, Math.sin(i * .7) * .36, -.31, .03 - Math.cos(i * .7) * .36]); }
  if (S.luck > 0) D.push([new THREE.CylinderGeometry(.06 + S.luck * .014, .06 + S.luck * .014, .03, 14).rotateX(Math.PI / 2), gold, 0, -.42, -.3], [new THREE.CylinderGeometry(.035, .035, .04, 5).rotateX(Math.PI / 2), 0xfff3c4, 0, -.42, -.305]);
  dogKit.geometry.dispose(); dogKit.geometry = solid(D); lamp.intensity = 230 * (1 + S.lights * .28); lamp.angle = .46 + S.lights * .035; lamp.distance = 95 + S.lights * 14;
}
const PAINT = [['Жовта', 0xffc02e, 0], ['Червона', 0xe23b2e, 40], ['Синя', 0x2f7fe0, 40], ['Зелена', 0x3fb563, 40], ['Рожева', 0xff7fb5, 60], ['Чорна', 0x30343f, 80], ['Неонова', 0x25e6b8, 0, 30], ['Космічна', 0x7146ff, 0, 60], ['Золота', 0xffc21c, 0, 100]], LIGHT = [['Помаранчева', [0xffa01e], 0], ['Синя', [0x3f8cff], 50], ['Диско', [0xff3b6b, 0x3bff8f, 0x3f8cff, 0xffd34d], 90]], HAT = [['Без шапки', 0, 0], ['Ковпак', 1, 50], ['Шапка', 2, 50], ['Корона', 3, 120]], GARLAND = 70;
function dress() { const L = save.look; outfit(); body.material.metalness = L.paint > 5 ? .8 : .2; body.material.roughness = L.paint > 5 ? .18 : .3; statue.visible = save.legend; body.material.color.set(PAINT[L.paint][1]); body.material.emissive.set(PAINT[L.paint][1]).multiplyScalar(.14); hat.visible = L.hat > 0; if (L.hat) hat.geometry = hats[L.hat]; garland.visible = L.garland; mount(); beacon.material.color.set(LIGHT[L.light][1][0]); }
const lamp = new THREE.SpotLight(0xfff0cf, 230, 95, .46, .9, 1.25); lamp.position.set(0, 2.6, -1.5); lamp.target.position.set(0, -.5, -30); van.add(lamp, lamp.target); group.add(van);

const turret = new THREE.Group(); turret.add(new THREE.Mesh(solid([[new THREE.CylinderGeometry(.34, .42, .28, 10), 0x3a4636, 0, 0, 0], [B(.34, .34, .8), 0x4b5a45, 0, .3, 0], [new THREE.CylinderGeometry(.06, .06, 1.7, 8).rotateX(Math.PI / 2), 0x22262b, -.1, .34, -1.1], [new THREE.CylinderGeometry(.06, .06, 1.7, 8).rotateX(Math.PI / 2), 0x22262b, .1, .34, -1.1]]), paint)); turret.position.set(0, 2.95, 1.9); turret.add(gunKit); van.add(turret);
const art = draw => { const c = document.createElement('canvas'); c.width = c.height = 128; draw(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
const tear = (x, s, col) => { x.fillStyle = col; x.beginPath(); x.moveTo(64, 120 - 108 * s); x.bezierCurveTo(64 + 14 * s, 120 - 74 * s, 64 + 44 * s, 120 - 62 * s, 64 + 42 * s, 120 - 30 * s); x.bezierCurveTo(64 + 40 * s, 120, 64 - 40 * s, 120, 64 - 42 * s, 120 - 30 * s); x.bezierCurveTo(64 - 44 * s, 120 - 58 * s, 64 - 20 * s, 120 - 60 * s, 64, 120 - 108 * s); x.fill(); };
const flameArt = art(x => { tear(x, 1, '#ff5a1f'); tear(x, .76, '#ff9a24'); tear(x, .52, '#ffd84a'); tear(x, .28, '#fffbe0'); }), puffArt = art(x => { for (const [a, b, r] of [[64, 66, 44], [36, 76, 26], [92, 76, 26], [50, 42, 26], [82, 44, 24]]) { const g = x.createRadialGradient(a - r * .2, b - r * .25, r * .2, a, b, r); g.addColorStop(0, '#ffffff'); g.addColorStop(.86, '#c9ccd6'); g.addColorStop(1, 'rgba(190,194,206,0)'); x.fillStyle = g; x.fillRect(a - r, b - r, r * 2, r * 2); } }), starArt = art(x => { for (const [r, k, col] of [[62, .62, '#ff6a24'], [48, .6, '#ffb52e'], [32, .6, '#fff3b0']]) { x.fillStyle = col; x.beginPath(); for (let i = 0; i < 22; i++) { const a = i * Math.PI / 11, q = i % 2 ? r * k : r; x.lineTo(64 + Math.cos(a) * q, 64 + Math.sin(a) * q); } x.fill(); } });
const puffy = (map, color, o = 1) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({map, color, transparent: true, opacity: o, depthWrite: false})); return m; };
const wingShape = new THREE.Shape([new THREE.Vector2(0, 1.9), new THREE.Vector2(1.55, -1.1), new THREE.Vector2(-1.55, -1.1)]);
const drone = new THREE.Group(), prop = new THREE.Mesh(B(1.1, .1, .05), new THREE.MeshBasicMaterial({color: 0xcfd6de, transparent: true, opacity: .7, fog: false})), tail = glow(0xff8a3c, 3.2); prop.position.z = tail.position.z = 1.55;
drone.add(new THREE.Mesh(solid([[new THREE.ExtrudeGeometry(wingShape, {depth: .14, bevelEnabled: false}).rotateX(-Math.PI / 2), 0xc9cfd6, 0, 0, 0], [new THREE.CylinderGeometry(.24, .24, 2.9, 10).rotateX(Math.PI / 2), 0xe3e7ec, 0, .08, -.15], [B(.06, .7, .6), 0xaab2bc, -1.45, .2, .95], [B(.06, .7, .6), 0xaab2bc, 1.45, .2, .95]]), new THREE.MeshLambertMaterial({vertexColors: true, emissive: 0x4a5260, fog: false, side: THREE.DoubleSide})), prop, tail); tail.material.fog = false; const halo = glow(0xdfe9ff, 7); halo.material.fog = false; halo.material.opacity = .32; drone.add(halo); drone.scale.setScalar(4.6); drone.visible = false; group.add(drone);
const boom = glow(0xffc46b, 1); boom.visible = false; boom.material.fog = false; group.add(boom);
const blast = puffy(starArt, 0xffffff), cloudlets = Array.from({length: 12}, () => puffy(puffArt, 0x8b909c, 0)); blast.visible = false; blast.material.fog = false; cloudlets.forEach(m => { m.material.fog = false; m.visible = false; group.add(m); }); group.add(blast);
const drops = new THREE.InstancedMesh(new THREE.SphereGeometry(.13, 6, 5), new THREE.MeshBasicMaterial({color: 0xbfe2ff, transparent: true, opacity: .8}), 90); drops.frustumCulled = false; drops.visible = false; group.add(drops); const wetDrops = Array.from({length: 90}, () => ({t: 9}));
const tracers = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(14 * 6), 3)), new THREE.LineBasicMaterial({color: 0xffe08a, fog: false, transparent: true, opacity: .95})); tracers.frustumCulled = false; tracers.visible = false; group.add(tracers); const shots = Array.from({length: 14}, () => ({t: 9}));
const gooseMesh = new THREE.InstancedMesh(solid([[new THREE.SphereGeometry(.42, 9, 7).scale(.8, .75, 1.25), 0xf5f4ee, 0, .62, 0], [new THREE.CylinderGeometry(.08, .11, .75, 6), 0xf5f4ee, 0, 1.1, -.42], [new THREE.SphereGeometry(.15, 7, 6), 0xf5f4ee, 0, 1.5, -.46], [new THREE.ConeGeometry(.07, .26, 6).rotateX(-Math.PI / 2), 0xf08a24, 0, 1.47, -.7], [B(.07, .32, .07), 0xf08a24, -.15, .16, 0], [B(.07, .32, .07), 0xf08a24, .15, .16, 0]]), paint, 14); gooseMesh.frustumCulled = false; gooseMesh.castShadow = true; group.add(gooseMesh);
const fruit = new THREE.InstancedMesh(solid([[new THREE.SphereGeometry(.55, 20, 14), FR[2]], [B(.45, .06, .2), 0x58b04a, .15, .58, 0]]), (m => { m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=diffuseColor.rgb*.42;'); }; return m; })(new THREE.MeshStandardMaterial({vertexColors: true, roughness: .35})), 30); fruit.frustumCulled = false; group.add(fruit);
const spark = new THREE.MeshBasicMaterial({color: 0xffb13d, transparent: true, opacity: .22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide});
const thin = m => { m.onBeforeCompile = s => { s.vertexShader = 'varying float vNear;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvNear=length((modelViewMatrix*vec4(0.,1.,0.,1.)).xyz);'); s.fragmentShader = 'varying float vNear;\n' + s.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a*=smoothstep(7.,24.,vNear);'); }; return m; };   // зблизька промінь тане, щоб не затуляв огляд
const poleShape = solid([[new THREE.CylinderGeometry(.13, .18, 8, 7), 0x8a6a4c, 0, 4, 0], [B(2.2, .16, .16), 0x8a6a4c, 0, 7.3, 0], ...[-.9, 0, .9].map(x => [new THREE.CylinderGeometry(.08, .08, .3, 6), 0xdfe7ee, x, 7.5, 0])]);
const catShape = solid([[new THREE.SphereGeometry(.34, 9, 7).scale(1, .9, 1.3), 0xe8872e, 0, 8.05, 0], [new THREE.SphereGeometry(.26, 9, 7), 0xe8872e, 0, 8.45, -.4], [new THREE.ConeGeometry(.09, .22, 5), 0xe8872e, -.14, 8.72, -.4], [new THREE.ConeGeometry(.09, .22, 5), 0xe8872e, .14, 8.72, -.4], [new THREE.CylinderGeometry(.05, .05, .8, 5), 0xf6d3a4, 0, 8.5, .45]]);
const statue = new THREE.Group(), goldMat = new THREE.MeshPhongMaterial({color: 0xffc21c, emissive: 0x2e1f00, shininess: 110, specular: 0xfff2c0}); { const head = new THREE.Mesh(dog.geometry, goldMat); head.scale.setScalar(4.2); head.position.y = 5.2; statue.add(head, ...[-1, 1].map(k => { const e = new THREE.Mesh(new THREE.SphereGeometry(.62, 12, 9).scale(.45, 1.15, .85), goldMat); e.position.set(k * 1.6, 5.9, 0); return e; }), new THREE.Mesh(new THREE.SphereGeometry(1.35, 14, 10).scale(1, 1.25, .95).translate(0, 3.1, .25), goldMat), new THREE.Mesh(solid([[pill(4, .7, 4, .15), 0xb9bec8, 0, .35, 0], [pill(3.1, 1.3, 3.1, .15), 0xd9dde4, 0, 1.3, 0], [B(1.9, .6, .06), 0xffc93c, 0, 1.35, -1.58]]), paint)); statue.traverse(o => o.castShadow = true); statue.visible = false; group.add(statue); }
const lanterns = Array.from({length: 46}, () => { const g = new THREE.Group(), b = new THREE.Mesh(new THREE.CylinderGeometry(.9, .65, 1.7, 10), new THREE.MeshBasicMaterial({color: 0xffb45a, fog: false})), h = glow(0xff9a3c, 7); h.material.fog = false; h.material.opacity = .55; g.add(b, h); g.visible = false; group.add(g); return g; });
(() => {   // білборди вздовж вулиць: власний дизайн, не офіційна реклама
  const sheet = (back, draw) => { const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const x = c.getContext('2d'); x.fillStyle = back; x.fillRect(0, 0, 1024, 512); x.textAlign = 'center'; x.textBaseline = 'middle'; draw(x); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }, F = (x, text, size, y, col, px = 512, w = 800) => { x.font = `${w} ${size}px system-ui,-apple-system,"Segoe UI",Roboto,sans-serif`; x.fillStyle = col; x.fillText(text, px, y, 940); };
  const art = [
    sheet('#16181d', x => { x.fillStyle = '#ffe11f'; x.fillRect(0, 400, 1024, 112); x.beginPath(); x.moveTo(150, 60); x.lineTo(70, 220); x.lineTo(140, 220); x.lineTo(110, 350); x.lineTo(230, 170); x.lineTo(155, 170); x.lineTo(200, 60); x.fill(); F(x, 'ДТЕК', 210, 205, '#ffe11f', 600); F(x, 'Бережіть світло!', 76, 458, '#16181d'); }),
    sheet('#e3262e', x => { x.fillStyle = '#fff'; x.fillRect(0, 392, 1024, 120); F(x, 'НОВА', 150, 130, '#fff', 400); F(x, 'ПОШТА', 150, 285, '#fff', 440); x.fillStyle = '#c98b4b'; x.fillRect(760, 120, 200, 190); x.fillStyle = '#e8b574'; x.fillRect(760, 120, 200, 56); x.fillStyle = '#fff'; x.fillRect(842, 120, 36, 190); F(x, 'Посилка вже їде в Кийлів', 66, 454, '#e3262e'); }),
    sheet('#2f7fe0', x => { F(x, 'КОТЯЧИЙ ПРИТУЛОК', 88, 110, '#fff'); F(x, '🐈 🐈 🐈', 150, 265, '#fff'); F(x, 'Шукаємо добрі руки й рибку', 62, 420, '#ffe27a'); }),
    sheet('#3fb563', x => { F(x, 'ВОЛЬТ', 170, 135, '#fff', 400); F(x, '🐶', 190, 160, '#fff', 840); F(x, 'найкращий пес Кийлова', 76, 330, '#fff'); F(x, 'за версією Вольта', 52, 430, '#d9ffe2', 512, 600); })];
  const places2 = []; for (const r of roads) if (r.w >= 5) { let rest = 70; for (let i = 1; i < r.p.length; i++) { const a = r.p[i - 1], b = r.p[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]); while (rest < L) { const ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L, off = r.w / 2 + 5, x = mix(a[0], b[0], rest / L) + uy * off, y = mix(a[1], b[1], rest / L) - ux * off; rest += 45; if ([[0, 0], [3.6, 0], [-3.6, 0], [0, 3.6], [0, -3.6]].some(([p, q]) => blocked(x + p, y + q, 1) || world.leafy(x + p, y + q)) || road(x, y)?.d < r.w / 2 + 3.4 || wet(x, y) || places2.some(q => Math.hypot(q.x - x, q.y - y) < 260)) continue; places2.push({x, y, a: Math.atan2(ux, uy)}); } rest -= L; } }
  const frame = solid([[B(.3, 4, .3), 0x5c6470, -2.3, 2, 0], [B(.3, 4, .3), 0x5c6470, 2.3, 2, 0], [pill(7.5, 3.95, .3, .12), 0x434b57, 0, 5.1, 0], ...[-2.4, 0, 2.4].map(k => [B(.12, .12, .9), 0x434b57, k, 7.2, .45])]);
  places2.slice(0, 26).forEach((q, i) => { const g = new THREE.Group(), mats = [art[i % 2 ? (i % 4 === 1 ? 1 : 2 + (i >> 2) % 2) : (i % 4 ? 1 : 0)], art[i % 2 ? 0 : 1]].map(map => new THREE.MeshLambertMaterial({map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: .55})), f = new THREE.Mesh(frame, paint); f.castShadow = true; g.add(f); mats.forEach((m, k) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(7.1, 3.55), m); p.position.set(0, 5.1, k ? -.17 : .17); p.rotation.y = k ? Math.PI : 0; g.add(p); }); g.position.copy(V(q.x, q.y)); g.rotation.y = -q.a; group.add(g); }); boards.push(...places2.slice(0, 26));
})();
const FUR = [0xe8872e, 0x8d8f96, 0x2c2c33, 0xf1e6d3, 0xb0793f, 0xd9a066], NAMES = ['Ампер', 'Іскра', 'Кіловат', 'Розетка', 'Діод', 'Лампочка', 'Ом', 'Фаза', 'Штекер', 'Ізолентик', 'Мандаринка', 'Борщик', 'Вареник', 'Пиріжок', 'Мурчик', 'Кабель', 'Нулик', 'Грілка', 'Пробка', 'Сніжок', 'Генератор', 'Пампушка', 'Хмарка', 'Гудзик'];
while (save.shelter.length < Math.min(24, save.cats)) { const i = save.shelter.length + 1; save.shelter.push({n: NAMES[i * 7 % NAMES.length], c: i % FUR.length}); }   // коти, врятовані до появи притулку
const sitter = solid([[new THREE.SphereGeometry(.34, 9, 7).scale(1, 1.15, 1.1), 0xffffff, 0, .38, 0], [new THREE.SphereGeometry(.26, 9, 7), 0xffffff, 0, .92, -.16], [new THREE.ConeGeometry(.09, .22, 5), 0xffffff, -.14, 1.18, -.16], [new THREE.ConeGeometry(.09, .22, 5), 0xffffff, .14, 1.18, -.16], [new THREE.SphereGeometry(.045, 5, 4), 0x1d3b1f, -.1, .95, -.4], [new THREE.SphereGeometry(.045, 5, 4), 0x1d3b1f, .1, .95, -.4], [new THREE.CylinderGeometry(.05, .05, .7, 5).rotateX(.9), 0xffffff, 0, .25, .5]]);
const family = new THREE.InstancedMesh(sitter, new THREE.MeshLambertMaterial({vertexColors: true, emissive: 0x1a1a1a}), 24); family.count = 0; family.frustumCulled = false; family.castShadow = true; group.add(family);
const tags = Array.from({length: 24}, () => { const e = document.createElement('div'); e.className = 'pin'; e.style.display = 'none'; $('gPins').append(e); return e; }); let cats = [];
function settle() {   // коти сидять на подвір'ї біля дому
  const c = world.mark() || spots[Math.floor(spots.length / 2)].h; cats = [];
  for (let i = 0; i < Math.min(24, save.shelter.length); i++) for (let k = 0; k < 60; k++) { const a = i * 2.4 + k * .7, r = 9 + (i % 4) * 2.2 + k * .25, x = c.x + Math.cos(a) * r, y = c.y + Math.sin(a) * r; if (!blocked(x, y, .8) && !(road(x, y)?.d < 3.5)) { cats.push({x, y, a: a, hop: 0, ...save.shelter[i]}); break; } }
  family.count = cats.length; cats.forEach((q, i) => family.setColorAt(i, new THREE.Color(FUR[q.c % FUR.length]))); if (family.instanceColor) family.instanceColor.needsUpdate = true; if (statue.visible || save.legend) { let best = null; for (let k = 0; k < 90 && !best; k++) { const a = k * .7, r = 13 + k * .3, x = c.x + Math.cos(a) * r, y = c.y + Math.sin(a) * r; if (!blocked(x, y, 2.6) && !(road(x, y)?.d < 6) && !world.leafy(x, y)) best = [x, y]; } if (best) { statue.position.copy(V(...best)); const q = road(c.x, c.y); statue.rotation.y = q ? -Math.atan2(q.x - best[0], q.y - best[1]) : 0; } } return c;
}
const bowl = new THREE.Mesh(solid([[new THREE.CylinderGeometry(.75, .6, .35, 14), 0xe0574a, 0, .18, 0], [new THREE.CylinderGeometry(.62, .62, .1, 14), 0x9a6a3c, 0, .36, 0]]), paint); bowl.visible = false; group.add(bowl);
const places = Array.from({length: 6}, () => { const g = new THREE.Group(), cat = new THREE.Mesh(catShape, paint), flash = glow(0xa9d4ff, 3), beam = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 150, 18, 1, true).translate(0, 75, 0), thin(spark.clone())); flash.position.y = 7.4; const pole = new THREE.Mesh(poleShape, paint); g.add(pole, cat, flash, beam); const fire = new THREE.Group(); for (let i = 0; i < 10; i++) { const a = puffy(flameArt, 0xffffff), b = glow(0xff8a2e, 1); a.center.set(.5, .06); fire.add(a, b); } const fume = Array.from({length: 5}, () => { const m = puffy(puffArt, 0x5d626e, .8); fire.add(m); return m; }); fire.visible = false; group.add(fire); g.visible = false; group.add(g); const pin = document.createElement('div'); pin.className = 'pin'; $('gPins').append(pin); return {g, pole, cat, flash, beam, pin, fire, fume, job: null}; });
(() => {   // звичайні стовпи вздовж вулиць
  const at = [], wire = []; for (const r of roads) if (r.w >= 5) { let rest = 20, last = null; for (let i = 1; i < r.p.length; i++) { const a = r.p[i - 1], b = r.p[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]); while (rest < L) { const x = mix(a[0], b[0], rest / L) - (b[1] - a[1]) / L * (r.w / 2 + 1.8), y = mix(a[1], b[1], rest / L) + (b[0] - a[0]) / L * (r.w / 2 + 1.8); if (!blocked(x, y, .5) && !(road(x, y)?.d < 2.6)) { const q = [x, y, Math.atan2(b[0] - a[0], b[1] - a[1])]; at.push(q); if (last && Math.hypot(last[0] - x, last[1] - y) < 62) wire.push([last, q]); last = q; } else last = null; rest += 48; } rest -= L; } }
  const m = new THREE.InstancedMesh(poleShape, paint, at.length), M = new THREE.Matrix4(); at.forEach(([x, y, a], i) => m.setMatrixAt(i, M.makeRotationY(-a).setPosition(x, 0, -y))); m.frustumCulled = false; m.castShadow = true; group.add(m);
  const W = [], tip = (q, k, e, t) => [mix(q[0], e[0], t) + Math.cos(mix(0, 1, 0) + q[2]) * k * (1 - t) + Math.cos(e[2]) * k * t, 7.62 - Math.sin(t * Math.PI) * .95, -(mix(q[1], e[1], t) - Math.sin(q[2]) * k * (1 - t) - Math.sin(e[2]) * k * t)];
  for (const [a, b] of wire) for (const k of [-.9, 0, .9]) for (let i = 0; i < 6; i++) W.push(...tip(a, k, b, i / 6), ...tip(a, k, b, (i + 1) / 6));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(W, 3)); const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({color: 0x14181f, transparent: true, opacity: .75})); l.frustumCulled = false; group.add(l);
})();
const ribbon = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({color: 0xffc83d, transparent: true, opacity: .55, depthWrite: false, side: THREE.DoubleSide})); ribbon.frustumCulled = false; ribbon.renderOrder = 1; group.add(ribbon);
const RB = new Float32Array(1000 * 18); ribbon.geometry.setAttribute('position', new THREE.BufferAttribute(RB, 3)); ribbon.geometry.setDrawRange(0, 0);
function drawRoute(pts) {
  let j = 0; for (let i = 1; i < pts.length && j < RB.length - 18; i++) { const a = pts[i - 1], b = pts[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < .1) continue; const x = (b[1] - a[1]) / L * .7, y = (a[0] - b[0]) / L * .7, q = [a[0] + x, a[1] + y, b[0] + x, b[1] + y, b[0] - x, b[1] - y, a[0] - x, a[1] - y]; for (const k of [0, 1, 2, 0, 2, 3]) { RB[j++] = q[k * 2]; RB[j++] = .12; RB[j++] = -q[k * 2 + 1]; } }
  ribbon.geometry.attributes.position.needsUpdate = true; ribbon.geometry.setDrawRange(0, j / 3);
}

const TR = 220, trail = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({color: 0x10141c, transparent: true, opacity: .2, depthWrite: false, side: THREE.DoubleSide})), marks = []; let markAt = null;
trail.geometry.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(TR * 36), 3)); trail.frustumCulled = false; trail.renderOrder = 1; group.add(trail);
const puffs = Array.from({length: 26}, () => { const m = new THREE.Sprite(new THREE.SpriteMaterial({map: puffArt, color: 0xe8eefb, transparent: true, opacity: 0, depthWrite: false})); m.visible = false; m.userData = {t: 9}; group.add(m); return m; }); let puffAt = 0;
const COAT = [0xb5443a, 0x3f6db0, 0x4b8a58, 0xd09a3c, 0x8757a0], person = i => { const g = new THREE.Group(), arm = new THREE.Mesh(solid([[new THREE.CylinderGeometry(.09, .08, .62, 7), COAT[i % 5], 0, .3, 0], ball(.1, 0xf0c7a2, 0, .66, 0)]), paint), other = arm.clone(); g.add(new THREE.Mesh(solid([[new THREE.CylinderGeometry(.2, .3, .85, 9), COAT[i % 5], 0, .98, 0], [new THREE.CylinderGeometry(.1, .1, .6, 7), 0x2b303a, -.12, .3, 0], [new THREE.CylinderGeometry(.1, .1, .6, 7), 0x2b303a, .12, .3, 0], ball(.2, 0xf0c7a2, 0, 1.6, 0), ball(.215, COAT[(i + 2) % 5], 0, 1.68, .02, 1, .8, 1), ball(.07, 0xffffff, 0, 1.89, 0)]), paint), arm, other); arm.position.set(.26, 1.32, 0); other.position.set(-.26, 1.32, 0); g.userData = {arm, other}; g.traverse(o => o.castShadow = true); g.visible = false; group.add(g); return g; }, crowd = Array.from({length: 4}, (_, i) => person(i)); let cheer = 0;
function thank(job) {   // люди виходять подякувати
  const dx = car.x - job.x, dy = car.y - job.y, l = Math.hypot(dx, dy) || 1; cheer = 9; crowd.forEach((g, i) => { let x = job.x - dx / l * 1.5 + (i - 1.5) * 1.25 * dy / l, y = job.y - dy / l * 1.5 - (i - 1.5) * 1.25 * dx / l; g.visible = !blocked(x, y, .5); g.position.copy(V(x, y)); g.rotation.y = -Math.atan2(car.x - x, car.y - y); });
}
function roadside(dt, t) {
  if (!paused && Math.abs(car.v) > .6) {   // дві смужки за задніми колесами
    const c = Math.cos(car.yaw), s = Math.sin(car.yaw), rx = car.x - s * 1.6, ry = car.y - c * 1.6, now = [rx - c, ry + s, rx + c, ry - s];
    if (!markAt || Math.hypot(now[0] - markAt[0], now[1] - markAt[1]) > 6) markAt = now; else if (Math.hypot(now[0] - markAt[0], now[1] - markAt[1]) > .7) {
      const P = trail.geometry.attributes.position, n = (marks.n = ((marks.n ?? -1) + 1) % TR) * 12; let j = n; for (const o of [0, 2]) { const ax = markAt[o], ay = markAt[o + 1], bx = now[o], by = now[o + 1], w = .17, px = c * w, py = -s * w; for (const [x, y] of [[ax + px, ay + py], [bx + px, by + py], [bx - px, by - py], [ax + px, ay + py], [bx - px, by - py], [ax - px, ay - py]]) P.setXYZ(j++, x, .07, -y); } P.needsUpdate = true; markAt = now;
    }
    puffAt -= dt * Math.min(1.6, Math.abs(car.v) / 12); if (Math.abs(car.v) > 7 && puffAt <= 0) { puffAt = .05; const q = puffs.find(p => p.userData.t > .9); if (q) { const k = Math.random() < .5 ? -1 : 1; q.userData = {t: 0, x: rx + c * k, y: ry - s * k, vx: (Math.random() - .5) * 1.5 - s * 1.5, vy: (Math.random() - .5) * 1.5 - c * 1.5}; } }
  }
  const white = SKY[G.weather].snow > 0; puffs.forEach(p => { const u = p.userData; if (!paused) u.t += dt; p.visible = u.t < .9 && u.x !== undefined; if (!p.visible) return; const k = u.t / .9; p.position.copy(V(u.x + u.vx * u.t, u.y + u.vy * u.t, .35 + k * 1.1)); p.scale.setScalar(.5 + k * 1.7); p.material.opacity = (1 - k) * (white ? .7 : .3); p.material.color.set(white ? 0xdfe7f8 : 0x8b8577); });
  if (cheer > 0) { if (!paused) cheer -= dt; crowd.forEach((g, i) => { if (cheer <= 0) { g.visible = false; return; } const w = Math.sin(t * 9 + i * 1.7) * .45; g.userData.arm.rotation.z = -.35 + w; g.userData.other.rotation.z = i % 2 ? .35 - w : 2.9; g.position.y = Math.max(0, Math.sin(t * 7 + i)) * .13; }); }
}

// ---------- площа, свята, відбудова ----------
const village = {sum: save.sum || 0, left: null, busy: false}, K3 = models({THREE, solid, B, ball, glow, paint}), bumps = [], lively = [], sites = [];
const plots = (() => {   // вільні місця біля доріг; рахуємо лише з карти, щоб у всіх були однакові
  const out = [], all = edges.filter(e => e.main && e.w >= 4).flatMap(e => { const a = nodes[e.a], b = nodes[e.b], n = Math.max(1, Math.floor(e.l / 14)); return Array.from({length: n}, (_, i) => { const t = (i + .5) / n; return {e, x: mix(a.x, b.x, t), y: mix(a.y, b.y, t), ux: (b.x - a.x) / e.l, uy: (b.y - a.y) / e.l}; }); }).sort((a, b) => Math.hypot(a.x - START_XY[0], a.y - START_XY[1]) - Math.hypot(b.x - START_XY[0], b.y - START_XY[1]));
  const free = (x, y, r) => { if (out.some(q => Math.hypot(q.x - x, q.y - y) < q.r + r + 10) || world.houses.some(h => Math.hypot(h.x - x, h.y - y) < r + 19) || boards.some(b => Math.hypot(b.x - x, b.y - y) < r + 6)) return false; for (let i = 0; i < 12; i++) for (const k of [.5, 1]) { const px = x + Math.cos(i * .5236) * r * k, py = y + Math.sin(i * .5236) * r * k; if (blocked(px, py, 1) || wet(px, py) || world.wood.some(w => world.inPoly(px, py, w[0]))) return false; } const q = road(x, y); return !q || q.d > r + q.e.w / 2 + .8; };
  for (const P of PROJECTS) for (const c of all) { const off = c.e.w / 2 + P.r + 1.6, s = [1, -1].find(s => free(c.x + c.uy * off * s, c.y - c.ux * off * s, P.r)); if (!s) continue; const x = c.x + c.uy * off * s, y = c.y - c.ux * off * s; out.push({x, y, r: P.r, a: Math.atan2(c.x - x, c.y - y), rx: c.x, ry: c.y}); break; }
  return out;
})();
const stand = (o, q) => { o.position.copy(V(q.x, q.y)); o.rotation.y = -q.a; group.add(o); if (o.userData.live) lively.push(o.userData.live); return o; };
function town() {   // показуємо збудоване й риштування навколо наступного
  const p = progress(village.sum); PROJECTS.forEach((P, i) => { const want = i < p.done ? 'done' : i === p.done ? 'site' : ''; const s = sites[i] ||= {}; if (!plots[i] || s.kind === want) return; if (s.g) { group.remove(s.g); s.g.traverse(o => o.geometry && !o.isSprite && o.geometry.dispose()); } s.kind = want; s.g = want ? stand(want === 'done' ? K3.MAKE[P.id]() : K3.site(P.r), plots[i]) : null; });
  bumps.length = 0; plots.forEach((q, i) => { if (sites[i]?.kind && i) bumps.push({x: q.x, y: q.y, r: q.r * (sites[i].kind === 'done' ? .6 : .65)}); }); if (plots[0]) bumps.push({x: plots[0].x, y: plots[0].y, r: FEAST === 'xmas' ? 3 : 2.2}); heart.visible = !!FEAST || p.done > 0;
}
plots.forEach((q, i) => { if (i === 0 || i === 2 || i === 5) world.lawn?.block(new THREE.CircleGeometry([8, 0, 6.4, 0, 0, 2.8][i], 24).rotateX(-Math.PI / 2).translate(q.x, 0, -q.y)); });
const heart = new THREE.Group(); let party = null;
if (plots[0]) {
  party = K3.PARTY[FEAST](heart); heart.traverse(o => { if (o.isMesh) o.castShadow = true; }); stand(heart, plots[0]);
  if (FEAST === 'xmas' || FEAST === 'kupala') for (let i = 0; i < 4; i++) { const a = plots[0].a + (i - 1.5) * .42, g = person(i + 1), x = plots[0].x + Math.sin(a) * 5, y = plots[0].y + Math.cos(a) * 5; g.visible = true; g.position.copy(V(x, y)); g.rotation.y = -plots[0].a; lively.push(t => { const w = Math.sin(t * 3 + i * 1.6); g.userData.arm.rotation.z = -.4 + w * .2; g.userData.other.rotation.z = i === 1 && FEAST === 'xmas' ? 2.9 : .4 - w * .2; g.position.y = Math.abs(Math.sin(t * 2.2 + i)) * .09; }); if (i === 1 && FEAST === 'xmas') { const s = K3.star(); s.position.set(-.3, .4, 0); g.add(s); } }
}
(() => {   // сніговики, тюльпани, соняшники чи гарбузи вздовж вулиць
  const [count, clump, make] = K3.DECOR[SEASON], R = dice(4217), near = edges.filter(e => e.main && e.l > 6 && Math.hypot(nodes[e.a].x - 250, nodes[e.a].y - 550) < 1500), at = []; if (!near.length) return;
  for (let n = 0; n < count * 12 && at.length < count; n++) { const e = near[Math.floor(R() * near.length)], a = nodes[e.a], b = nodes[e.b], t = R(), s = R() < .5 ? 1 : -1, off = e.w / 2 + 3.2 + R() * 4, cx = mix(a.x, b.x, t) + (b.y - a.y) / e.l * off * s, cy = mix(a.y, b.y, t) - (b.x - a.x) / e.l * off * s; for (let i = 0; i < clump && at.length < count; i++) { const x = cx + (clump > 1 ? R() * 4.4 - 2.2 : 0), y = cy + (clump > 1 ? R() * 4.4 - 2.2 : 0), q = road(x, y); if (blocked(x, y, 1) || wet(x, y) || q && q.d < q.e.w / 2 + 1.2 || plots.some(p => Math.hypot(p.x - x, p.y - y) < p.r + 1)) continue; at.push([x, y, Math.atan2(mix(a.x, b.x, t) - x, mix(a.y, b.y, t) - y) + R() * .8 - .4, .8 + R() * .45]); } }
  const m = new THREE.InstancedMesh(make(), paint, at.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0); at.forEach(([x, y, a, k], i) => m.setMatrixAt(i, M.compose(V(x, y), Q.setFromAxisAngle(Y, -a), new THREE.Vector3(k, k, k)))); m.frustumCulled = false; m.castShadow = true; group.add(m);
})();
// ---------- транспорт ----------
const K4 = folkModels({THREE, solid, B, ball, pill, glow, paint, metal: kitMat}), keep = new Set([dog, turret, beacon, lamp, lamp.target, rays, ...jets]), hull = van.children.filter(o => !keep.has(o)), rigs = [], rideNow = () => G?.race ? 0 : save.ride;
function rig(i, look = body.material) { const R = K4.MAKE[i](look); R.g.traverse(o => { if (o.isMesh && !o.material.transparent) o.castShadow = true; }); const a = glow(0xfff0c8, 2.4), b = glow(0xff3322, 1.1); a.position.set(R.light[0], R.light[1], R.light[2] - .2); b.position.set(R.light[0], .95, [0, 1.75, 2.1, 3.3][i]); R.g.add(a, b); return R; }
function mount() {
  const i = rideNow(), R = i ? rigs[i] ||= rig(i) : null; if (R && !R.g.parent) van.add(R.g); hull.forEach(o => o.visible = !i); garland.visible = !i && save.look.garland; rigs.forEach(q => q && (q.g.visible = q === R));
  dog.position.set(...(R ? R.dog : [1.22, 2.12, -1.08])); turret.position.set(...(R ? R.gun.slice(0, 3) : [0, 2.95, 1.9])); turret.scale.setScalar(R ? R.gun[3] : 1); beacon.position.set(...(R ? R.beacon : [0, 2.75, -1.1])); rays.position.set(...(R ? R.light : [0, 1.15, -2.5])); jets.forEach((j, k) => j.position.set((k ? 1 : -1) * (i === 1 ? .12 : .78) - (i === 1 ? .6 : 0), .5, [3.1, 1.9, 2.3, 3.7][i]));
}
const moveJob = (job, r, x, y) => { Object.assign(job, {spot: r, x, y, D: field(r)}); const p = places.find(q => q.job === job); p.g.position.copy(V(x, y)); G.tick = 9; };
const rope = new THREE.Mesh(new THREE.CylinderGeometry(.045, .045, 1, 6).rotateX(Math.PI / 2), new THREE.MeshLambertMaterial({color: 0xffc93c})); rope.visible = false; group.add(rope); let wrecks = 0;
function ditch(p, job) {   // машина носом у кюветі
  if (!p.wreck) { p.wreck = makeCar(wrecks++ * 2 + 1).g; group.add(p.wreck); } const e = job.spot.e, a = nodes[e.a], b = nodes[e.b], yaw = Math.atan2(b.x - a.x, b.y - a.y) + .75; job.tow = {x: job.x, y: job.y, yaw}; p.wreck.visible = true; p.wreck.position.copy(V(job.x, job.y, .12)); p.wreck.rotation.set(-.13, -yaw, .2);
}
function hitch(job) {
  const D = field(job.spot), ahead = s => { const p = route({spot: s.r, D: field(s.r)}, car.x, car.y).pts.find(q => Math.hypot(q[0] - car.x, q[1] - car.y) > 9); return p ? Math.cos(Math.atan2(p[0] - car.x, p[1] - car.y) - car.yaw) : 0; };
  const list = spots.filter(s => Math.abs(between(D, s.r) - 360) < 110), few = list.filter((_, i) => i % Math.ceil(list.length / 24) === 0).map(s => [ahead(s), s]).sort((a, b) => b[0] - a[0]), s = few[0]?.[1] || spots.reduce((a, b) => Math.abs(between(D, a.r) - 360) <= Math.abs(between(D, b.r) - 360) ? a : b), l = Math.hypot(s.h.x - s.r.x, s.h.y - s.r.y) || 1, off = s.r.e.w / 2 + 1.7; job.kind = 'haul'; job.name = 'СТО'; G.near = null; moveJob(job, s.r, s.r.x + (s.h.x - s.r.x) / l * off, s.r.y + (s.h.y - s.r.y) / l * off);
  job.full = job.time = route(job, car.x, car.y).len / 7.5 + 26; pickJob(job); SND.hit(); buzz(); say('Є зачеп! Тягнемо на СТО, плавно', true);
}
// ---------- завали: трактором не прибереш, а лопатою так ----------
const HEAPS = 12, heapAt = Array.from({length: 3 * HEAPS}, () => null), heaps = new THREE.InstancedMesh(SEASON === 'winter' ? solid([ball(1, 0xc3d2ea, 0, 0, 0, 1.5, .8, 1.1), ball(.7, 0xb2c4e2, .9, 0, .5), ball(.6, 0xcfdcf2, -.9, 0, -.4)]) : solid([ball(1, SEASON === 'autumn' ? 0xc8702c : 0x8a6b45, 0, 0, 0, 1.5, .62, 1.1), ball(.7, SEASON === 'autumn' ? 0xe0a032 : 0x6f8f45, .8, 0, .5), [B(2.6, .16, .16).rotateY(.5), 0x6b4a2e, 0, .55, 0], [B(1.9, .13, .13).rotateY(-.8), 0x7d5836, .2, .62, .1]]), paint, 3 * HEAPS); heaps.frustumCulled = false; heaps.castShadow = true; heaps.count = 0; group.add(heaps);
function heap(job) {   // купи лежать уздовж однієї вулиці, одна за одною
  let e = job.spot.e, to = e.b, x = job.spot.x, y = job.spot.y, rest = 9; const out = [{x, y, r: job.spot}], seen = new Set([e]);
  for (let i = 0; i < 80 && out.length < HEAPS - 2; i++) { const n = nodes[to], L = Math.hypot(n.x - x, n.y - y); if (L >= rest) { const k = rest / L, px = mix(x, n.x, k), py = mix(y, n.y, k); x = px; y = py; rest = 9; const r = road(x, y, true); if (r) out.push({x, y, r}); continue; } rest -= L; x = n.x; y = n.y; const go = edges.filter(q => q.main && !seen.has(q) && (q.a === to || q.b === to)).sort((a, b) => (b.name === e.name) - (a.name === e.name))[0]; if (!go) break; seen.add(go); e = go; to = go.a === to ? go.b : go.a; }
  job.piles = out; job.all = out.length;
}
function workers(dt) {   // трос і купи
  rope.visible = false; for (const j of G.jobs) {
    if (j.kind === 'haul' && j.tow) { const w = j.tow, hx = car.x - Math.sin(car.yaw) * 2.5, hy = car.y - Math.cos(car.yaw) * 2.5, dx = hx - w.x, dy = hy - w.y, d = Math.hypot(dx, dy) || 1, L = 4.4; if (d > L) { w.x += dx / d * (d - L); w.y += dy / d * (d - L); w.yaw += turn(Math.atan2(dx, dy) - w.yaw) * (1 - Math.exp(-dt * 6)); } const q = places.find(p => p.job === j).wreck; q.position.copy(V(w.x, w.y)); q.rotation.set(0, -w.yaw, 0); const fx = w.x + Math.sin(w.yaw) * 2, fy = w.y + Math.cos(w.yaw) * 2, a = V(hx, hy, .72), b = V(fx, fy, .5); rope.visible = true; rope.position.copy(a).lerp(b, .5); rope.scale.set(1, 1, Math.max(.1, a.distanceTo(b))); rope.lookAt(b); }
    if (j.piles) { const nx = car.x + Math.sin(car.yaw) * 2.6, ny = car.y + Math.cos(car.yaw) * 2.6, left = j.piles.filter(p => Math.hypot(p.x - nx, p.y - ny) > 2.9 && Math.hypot(p.x - car.x, p.y - car.y) > 2.4); if (left.length < j.piles.length) { j.piles = left; SND.bump(); SND.coin(); buzz(); for (let n = 0; n < 5; n++) { const q = puffs.find(p => p.userData.t > .9); if (q) q.userData = {t: 0, x: nx, y: ny, vx: (Math.random() - .5) * 7, vy: (Math.random() - .5) * 7}; } if (!left.length) return done(j); j.name = `${j.all - left.length}/${j.all}`; jobsView(); }
      const c = j.piles.reduce((a, b) => Math.hypot(a.x - car.x, a.y - car.y) <= Math.hypot(b.x - car.x, b.y - car.y) ? a : b); if (c.x !== j.x || c.y !== j.y) moveJob(j, c.r, c.x, c.y); }
  }
}
// ---------- мешканці й містки ----------
const walkable = (x, y) => !blocked(x, y, 1.2) && !world.leafy(x, y) && !wet(x, y) && !plots.some(p => Math.hypot(p.x - x, p.y - y) < p.r + 3) && !boards.some(b => Math.hypot(b.x - x, b.y - y) < 5), home0 = (a, b) => Math.hypot(a.r.x - START_XY[0], a.r.y - START_XY[1]) - Math.hypot(b.r.x - START_XY[0], b.r.y - START_XY[1]);
const folkAt = (() => { const out = []; for (const s of [...spots].sort(home0)) { if (out.length === FOLK.length) break; const l = Math.hypot(s.h.x - s.r.x, s.h.y - s.r.y) || 1, off = s.r.e.w / 2 + 1, x = s.r.x + (s.h.x - s.r.x) / l * off, y = s.r.y + (s.h.y - s.r.y) / l * off; if (!s.r.e.main || !walkable(x, y) || road(x, y)?.d < s.r.e.w / 2 + .3 || out.some(q => Math.hypot(q.x - x, q.y - y) < 260)) continue; const g = K4.person(FOLK[out.length]); g.position.copy(V(x, y)); group.add(g); out.push({P: FOLK[out.length], s, x, y, g, a: Math.atan2(s.r.x - x, s.r.y - y)}); } return out; })();
const ponds = (() => { const out = [], list = edges.filter(e => e.main && e.w >= 4 && e.l > 5).map(e => { const a = nodes[e.a], b = nodes[e.b]; return {r: {e, t: .5, d: 0, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2}, ux: (b.x - a.x) / e.l, uy: (b.y - a.y) / e.l}; }).sort(home0);
  for (const q of list) { if (out.length === 5) break; if (out.some(o => Math.hypot(o.r.x - q.r.x, o.r.y - q.r.y) < 330)) continue; for (const s of [1, -1]) { const nx = q.uy * s, ny = -q.ux * s, at = d => [q.r.x + nx * d, q.r.y + ny * d]; let d = q.r.e.w / 2 + 2; while (d < 24 && !wet(...at(d)) && !blocked(...at(d), 1.2)) d += 1; if (d >= 24 || !wet(...at(d)) || ![2, 4, 6, 8].every(k => wet(...at(d + k)))) continue; const [x, y] = at(d + 1.6), m = K4.pier(); m.position.copy(V(x, y)); m.rotation.y = -Math.atan2(nx, ny); group.add(m); out.push({...q, x, y, h: {x, y}, i: out.length, a: Math.atan2(nx, ny)}); break; } } return out; })();
const folkPins = [...folkAt, ...ponds].map(() => { const e = document.createElement('div'); e.className = 'pin folk'; e.style.display = 'none'; $('gPins').append(e); return e; });
const shy = () => !G || G.menu || G.race || G.coop || G.storm || G.see || G.finale > 0;
function folkFrame(dt, t) {
  let pal = null, pond = null; const open = !shy() && !G.talking && !G.scope && !G.repair && Math.abs(car.v) < 5;
  folkAt.forEach((q, i) => { const d = Math.hypot(q.x - car.x, q.y - car.y), near = d < 45; if (near && G) { q.g.rotation.y += turn((G.talking === q ? -q.a : -Math.atan2(car.x - q.x, car.y - q.y)) - q.g.rotation.y) * (1 - Math.exp(-dt * 4)); q.g.userData.arm.rotation.z = -.5 + Math.sin(t * 8) * .4; } else { q.g.rotation.y = -q.a + Math.sin(t * .5 + i) * .25; q.g.userData.arm.rotation.z = -2.7; } q.g.position.y = near ? Math.abs(Math.sin(t * 4 + i)) * .07 : 0; if (open && d < 12) pal = q; pinAt(folkPins[i], q, d, 2.9, `${q.P.icon} ${q.P.name}${G?.helped.has(q.P.id) ? ' 💛' : ''}`); });
  ponds.forEach((q, i) => { const d = Math.hypot(q.r.x - car.x, q.r.y - car.y); if (open && d < 11 && !G.fished.has(q.i)) pond = q; pinAt(folkPins[folkAt.length + i], q, d, 3.9, '🎣 Місток'); });
  if (!G) return; G.pal = pal && !G.helped.has(pal.P.id) ? Object.assign(pal, {icon: pal.P.icon}) : null; G.pond = pond;
  const list = G.jobs.filter(j => j.piles), n = list.length * HEAPS; if (heaps.count !== n || G.heapKey !== (G.heapKey = list.map(j => j.piles.length).join())) { let k = 0; for (const j of list) for (const p of j.piles) heaps.setMatrixAt(k++, M.compose(V(p.x, p.y, 0), Q.setFromAxisAngle(Y, p.x), ONE)); heaps.count = k; heaps.instanceMatrix.needsUpdate = true; }
}
function pinAt(e, q, d, z, text) { const at = d < 170 && !shy() && !G.scope && !G.repair && world.project(q.x, q.y, z); e.style.display = at ? 'block' : 'none'; if (!at) return; set(e, text); e.style.transform = `translate(${at[0]}px,${at[1]}px) translate(-50%,-100%)`; }
const back = () => { hide(); if (G) G.talking = null; paused = false; }, love = P => { const n = Math.min(5, Math.ceil((save.pals[P.id]?.[0] || 0) / 2)); return '💛'.repeat(n) + '🤍'.repeat(5 - n); };
function talk(q) {
  const P = q.P, [n, last] = save.pals[P.id] || [0, -1], ask = P.asks[n % P.asks.length], memo = P.asks[last]?.memo, busy = G.jobs.some(j => j.favor); car.v = 0; paused = true; hush(); G.talking = q;
  const hello = !n ? P.hi : n > 7 ? `Ти нам уже як рідня! І за ${memo} дякую.` : `О, знову ви з Вольтом! Дякую ще раз за ${memo}.`;
  card(`<div class="who"><em>${P.icon}</em><div><h2>${P.name}</h2><span>${love(P)}</span></div></div><p>${hello}</p><p class="ask">${busy ? 'Бачу, вже комусь допомагаєш. Приїзди потім!' : ask.say}</p>${busy ? '' : `<p class="small">Подяка: ${P.treat[0]} ${P.treat[1]} (${TREATS[P.treat[2]]}) і монети</p>`}`, busy ? [['Гаразд', back]] : [['Допоможу!', () => { back(); accept(q, ask); }], ['Іншим разом', back]], 'low');
}
const sideJob = () => ({kind: 'favor', calm: true, side: true, time: 99, full: 0});
function accept(q, ask) {
  const favor = {q, ask, leg: 0}; if (ask.do === 'fetch') { const D = field(q.s.r), s = spots.reduce((a, b) => Math.abs(between(D, a.r) - 300) <= Math.abs(between(D, b.r) - 300) ? a : b); addJob(true, {s, kind: 'favor', favor, name: ask.at}); return say(`Їдемо по ${ask.thing}! Це недалеко`, true); }
  if (ask.do !== 'fish') return play(ask.do, sideJob(), q.P.name, () => thanks(q, ask)); if (save.fish > 0) { save.fish--; return thanks(q, ask); }
  const p = [...ponds].sort((a, b) => Math.hypot(a.x - q.x, a.y - q.y) - Math.hypot(b.x - q.x, b.y - q.y))[0]; if (!p) return thanks(q, ask); favor.leg = 'rod'; favor.pond = p; addJob(true, {s: {h: p.h, r: p.r}, kind: 'favor', favor, name: 'Місток'}); say('Вудка в кузові. Їдемо по рибку!', true);
}
const favorLabel = f => f.leg === 'rod' ? '🎣 Порибалити' : f.leg ? `${f.q.P.icon} Віддати` : `📦 Забрати ${f.ask.thing}`;
function favorStep(job) {
  const f = job.favor, close = () => { const p = places.find(q => q.job === job); p.beam.visible = false; job.fading = true; drop(job); }, home = () => addJob(true, {s: f.q.s, kind: 'favor', favor: {...f, leg: 1}, name: f.q.P.name});
  if (f.leg === 'rod') return fishing(f.pond, () => { save.fish--; close(); home(); say(`Є рибка! Веземо: ${f.q.P.name}`, true); }); close(); if (f.leg) return thanks(f.q, f.ask); SND.coin(); home(); say(`Забрали ${f.ask.thing}. Веземо!`, true);
}
function thanks(q, ask) {
  const P = q.P, pay = 14 * double(), [icon, what, fx] = P.treat; save.pals[P.id] = [(save.pals[P.id]?.[0] || 0) + 1, P.asks.indexOf(ask)]; save.favors++; G.helped.add(P.id); gain(pay); if (fx === 'coins' || fx === 'heart' && (G.free || G.hearts > 2)) gain(15); else if (fx === 'heart') G.hearts++; else if (fx === 'nitro') G.nitro = 1; else { G.slow = 1.25; G.jobs.forEach(j => { if (!j.calm) { j.full *= 1.25; j.time *= 1.25; } }); }
  cheer = 0; SND.win(); buzz(); task('favor'); learn(12); medals(); store(); say(any([`${P.name} пригощає: ${what}! Мені половину`, `Ням! ${what[0].toUpperCase() + what.slice(1)}. +${pay} монет`]), true); toast(icon, P.name, `Пригощає: ${what} · +${pay}`);
}
function fishing(p, then) {
  play('rod', {...sideJob(), kind: 'rod', pond: p}, '🎣 Риболовля', (_, f) => { const pay = (2 + f.id * 3) * double(), best = f.grams > save.bigFish; save.fish = Math.min(99, save.fish + 1); save.caught++; if (best) save.bigFish = f.grams; if (!save.kinds.includes(f.id)) save.kinds.push(f.id); if (!then && !G.free) G.fished.add(p.i); gain(pay); task('catch'); learn(5); medals(); store(); SND.win(); toast('🐟', `${f.name}, ${kilo(f.grams)}`, best ? `Твій рекорд! +${pay} монет` : `+${pay} монет, коти зрадіють`); then?.(); });
}
const kilo = g => g < 1000 ? g + ' г' : (g / 1000).toFixed(1).replace('.', ',') + ' кг';
function goFish() { const p = ponds[0]; if (p) go({free: true, at: {x: p.r.x, y: p.r.y}, title: 'Риболовля', hello: 'Тихо… Тут клює. Тисни «Порибалити»'}); }
function treatCats() {   // риба замість корму
  const n = save.fish, at = {x: car.x + Math.cos(car.yaw) * 4.5, y: car.y - Math.sin(car.yaw) * 4.5}; if (!n) return; save.fish = 0; bowl.visible = true; bowl.position.copy(V(at.x, at.y)); cats.forEach((c, i) => { const a = i * 2.4, r = 1.5 + (i % 3) * .75; c.go = {x: at.x + Math.cos(a) * r, y: at.y + Math.sin(a) * r, cx: at.x, cy: at.y}; }); const pay = n * 5 * double(); gain(pay); SND.meow(); learn(4); store(); say(`Свіжа рибка! Коти в захваті, +${pay} монет`, true);
}
function folkCard() {
  card(`${corner(1)}<h2>Сусіди</h2><div class="shop">${folkAt.map((q, i) => `<div><span><b>${q.P.icon} ${q.P.name}</b><small>${love(q.P)}</small></span><button data-i="${i}">В гості</button></div>`).join('')}</div><p class="small">Сусіди стоять уздовж вулиць. Побачиш дорогою, зупинись поговорити.</p>`, [], 'low tallish'); wire(folkCard, menu); document.querySelectorAll('.shop [data-i]').forEach(b => b.onclick = () => { wake(); const q = folkAt[+b.dataset.i]; go({free: true, at: {x: q.s.r.x, y: q.s.r.y}, title: q.P.name, hello: `${q.P.name} вже чекає. Тисни «Поговорити»`}); });
}
// ---------- вулиця проти вулиці ----------
let streets = null; const shineMat = new THREE.PointsMaterial({map: world.soft, size: 9, color: 0xffd27a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending}), shineAt = new THREE.Points(new THREE.BufferGeometry(), shineMat), posts = new THREE.InstancedMesh(solid([[new THREE.CylinderGeometry(.07, .12, 4.2, 8), 0x2f3a4a, 0, 2.1, 0], [new THREE.SphereGeometry(.34, 12, 9), 0xffe9a8, 0, 4.4, 0], [new THREE.ConeGeometry(.3, .25, 8), 0xffc93c, 0, 4.8, 0]]), (m => { m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=diffuseColor.rgb*.8;'); }; return m; })(new THREE.MeshLambertMaterial({vertexColors: true})), 220); shineAt.frustumCulled = posts.frustumCulled = false; posts.castShadow = true; posts.count = 0; group.add(shineAt, posts);
function shine(i) {   // переможниця минулого тижня світиться золотими ліхтарями
  const at = [], name = STREETS[i]; if (name) for (const q of roads) if (q.w > 3 && q.name?.includes(name)) { let rest = 8, side = 1; for (let n = 1; n < q.p.length; n++) { const a = q.p[n - 1], b = q.p[n], L = Math.hypot(b[0] - a[0], b[1] - a[1]); while (rest < L) { side = -side; const x = mix(a[0], b[0], rest / L) + (b[1] - a[1]) / L * (q.w / 2 + 1.1) * side, y = mix(a[1], b[1], rest / L) - (b[0] - a[0]) / L * (q.w / 2 + 1.1) * side; rest += 22; if (at.length < 220 && !blocked(x, y, .5) && !(road(x, y)?.d < 2)) at.push([x, y]); } rest -= L; } }
  at.forEach(([x, y], n) => posts.setMatrixAt(n, M.makeTranslation(x, 0, -y))); posts.count = at.length; posts.instanceMatrix.needsUpdate = true; shineAt.geometry.dispose(); shineAt.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(at.flatMap(([x, y]) => [x, 4.5, -y]), 3)); shineAt.visible = at.length > 0; return at.length;
}
const winner = a => { const m = Math.max(0, ...a || []); return m > 0 ? a.indexOf(m) : -1; };
function streetsTake(o) {
  if (!Array.isArray(o?.now) || !Array.isArray(o.last)) return; const old = streets; streets = o; const w = winner(o.last); if (!old || winner(old.last) !== w) shine(w);
  if (save.team && save.team[0] < o.w) { if (save.team[0] === o.w - 1 && save.team[1] === w) { save.coins += 100; toast('🏆', `${STREETS[w]} перемогла!`, 'Твоя вулиця тижня: +100 монет'); } save.team = null; store(); } if (net.live && save.street >= 0 && (!save.team || save.team[1] !== save.street)) { save.team = [o.w, save.street]; store(); } if ($('mStreets')) streetCard(true);
}
function streetCard(kept) {
  if (!kept) net.say('u', save.street >= 0 ? {s: save.street} : {}); const now = streets?.now || STREETS.map(() => 0), top = Math.max(1, ...now), w = winner(streets?.last), order = STREETS.map((_, i) => i).sort((a, b) => now[b] - now[a] || a - b), old = $('mStreets')?.parentElement.scrollTop || 0;
  card(`${corner(1)}<h2>🏘 Битва вулиць</h2><p class="small">${w >= 0 ? `Минулого тижня сяяла <b>${STREETS[w]}</b>. Там золоті ліхтарі!` : 'Щопонеділка найактивніша вулиця отримує золоті ліхтарі.'} Обери команду, і кожен твій ремонт онлайн дає їй очко.</p><div class="streets" id="mStreets">${order.map(i => `<button data-i="${i}" aria-pressed="${save.street === i}"><i style="width:${now[i] / top * 100}%"></i><span>${STREETS[i]}</span><b>${now[i]}</b></button>`).join('')}</div><p class="small">Обирай будь-яку, не обов’язково свою.</p>`, [], 'low tallish'); $('mStreets').parentElement.scrollTop = old; wire(() => streetCard(true), onlineCard);
  document.querySelectorAll('.streets button').forEach(b => b.onclick = () => { wake(); save.street = +b.dataset.i; if (net.me) net.me.u = save.street; store(); SND.coin(); net.say('u', {s: save.street}); streetCard(true); });
}
const buildPin = document.createElement('div'); buildPin.className = 'pin build'; $('gPins').append(buildPin);
function townFrame(dt, t) {
  lively.forEach(f => f(t)); party?.(t); const p = progress(village.sum), q = p.now && plots[p.done], at = q && !G.menu && !G.scope && !G.repair && Math.hypot(q.x - car.x, q.y - car.y) < 130 && world.project(q.x, q.y, 4.5); buildPin.style.display = at ? 'block' : 'none'; if (at) { set(buildPin, `🏗 ${p.now.name} · ${Math.floor(p.part * 100)}%`); buildPin.style.transform = `translate(${at[0]}px,${at[1]}px) translate(-50%,-100%)`; }
  if (!paused) for (const b of bumps) { const dx = car.x - b.x, dy = car.y - b.y, d = Math.hypot(dx, dy); if (d < b.r + 1.2 && d > .01) { car.x += dx / d * (b.r + 1.2 - d); car.y += dy / d * (b.r + 1.2 - d); if (Math.abs(car.v) > 4) { car.v *= .4; car.shake = .3; SND.bump(); say('Обережно, це ж наше, спільне!'); } } }
}
function villageTake(o) {   // нова сума від сервера
  const was = progress(village.sum).done; if (Number.isFinite(o.sum)) { village.sum = save.sum = o.sum; town(); } if (o.left !== undefined) { village.left = o.left; village.busy = false; }
  if (o.add && !o.n) { save.coins -= o.add; save.gave += o.add; SND.coin(); medals(); store(); } const p = progress(village.sum); if (p.done > was && (o.add || o.n)) { const P = PROJECTS[p.done - 1]; toast(P.icon, 'Збудовано разом!', P.name); store(); } else if (o.n && !paused) say(`${o.n} вкладає ${o.add} монет у село!`);
  if ($('mPlots')) buildCard(o.want && !o.add ? 'На сьогодні досить, продовжимо завтра' : o.add && !o.n ? 'Дякуємо! Село стає кращим' : '');
}
function askVillage() { if (ONLINE_URL) fetch(ONLINE_URL.replace(/^ws/, 'http').replace(/\/online$/, '/village')).then(r => r.ok ? r.json() : null).then(j => { if (!j) return; villageTake({sum: j.sum}); if (j.st) streetsTake(j.st); }).catch(() => {}); }
function buildCard(note = '') {
  const p = progress(village.sum), n = p.now; if (net.live && village.left === null && !village.busy) { village.busy = true; net.say('v'); }
  card(`${corner(1)}<h2>🏡 Відбудова села</h2>${n ? `<p class="next">${n.icon} ${n.name}</p><div class="meter"><i style="width:${p.part * 100}%"></i></div><p class="small">${p.have} із ${n.cost} монет</p>` : '<p>Усе збудовано! Дякуємо кожному.</p>'}<div class="plots" id="mPlots">${PROJECTS.map((P, i) => `<span class="${i < p.done ? 'has' : i === p.done ? 'now' : ''}" role="img" aria-label="${P.name}${i < p.done ? ', збудовано' : ''}">${P.icon}</span>`).join('')}</div>${!n ? '' : net.live ? `<div class="gives">${[20, 50, 100].map(k => `<button data-n="${k}" ${save.coins < k || village.left !== null && village.left < k ? 'disabled' : ''}>+${k} 🟡</button>`).join('')}</div>` : '<button class="wide" id="mJoin">👥 Увійди в онлайн, щоб допомогти</button>'}<p class="small" id="mBuildNote" role="status"></p>`, [['Подивитися на місці', () => go({free: true, see: true})]], 'low');
  $('mBuildNote').textContent = note || (net.live ? `У тебе ${save.coins} монет${village.left === null ? '' : `, сьогодні можна вкласти ще ${village.left}`}` : 'Збудоване бачать усі гравці'); document.querySelectorAll('.gives button').forEach(b => b.onclick = () => { wake(); if (village.busy) return; village.busy = true; setTimeout(() => village.busy = false, 4000); net.say('v', {n: +b.dataset.n}); }); on('mJoin', onlineCard); wire(() => buildCard(), menu);
}

// ---------- спільна гра ----------
let ONLINE_URL = ''; const chatLog = [], fleet = new Map(); let chatSeen = 0;
if (!save.veil) save.veil = [Math.random() * 130 - 65, Math.random() * 130 - 65];
const onlineReady = fetch('online.json', {cache: 'no-store'}).then(r => r.ok ? r.json() : {}).then(j => { if (/^wss:\/\//.test(j.url || '')) ONLINE_URL = j.url; }).catch(() => {});
const net = new Online((what, o) => {
  if (what === 'chat') { chatLog.push({...o, at: performance.now()}); if (chatLog.length > 40) chatLog.shift(); chatView(); if (!o.mine) { SND.hit(); if (!$('mChatList')) chatSeen++; } if ($('mChatList')) chatCard(true); }
  else if (what === 'storm') { shared = o; if (G?.coop) syncStorm(); } else if (what === 'fixed') { if (shared && o.k === shared.k) { shared.done[o.i] = o.n; shared.score = o.score; } if (G?.coop) { syncStorm(); if (o.id !== net.id) say(`${o.n} повертає світло!`); } } else if (what === 'race') raceOn(o); else if (what === 'finish') { race?.out.push(o); if (G?.race && !G.over) say(`${o.place}. ${o.n}: ${(o.ms / 1000).toFixed(1)} с`, true); if ($('mRaceOut')) raceCard(); } else if (what === 'joint') jointTake(o); else if (what === 'village') villageTake(o); else if (what === 'streets') streetsTake(o); else if (what === 'board') { board = o; if ($('mBoard')) boardCard(true); }
  else if (what === 'no' && WHY[o]) { const e = $('mChatNo'); if (e) e.textContent = WHY[o]; } else if (what === 'horn' && o.d && Math.hypot(o.d.x - car.x, o.d.y - car.y) < 90) SND.horn();
  else if (what === 'join' && !paused) say(`${o.n} теж на зміні!`); else if (what === 'left') retire(o.id);
  if (['state', 'join', 'left'].includes(what)) { if (what === 'state') for (const id of [...fleet.keys()]) if (!net.players.has(id)) retire(id); onlineBadge(); if ($('mChatList')) chatCard(true); else if ($('mMates')) onlineCard(); else if (what === 'state' && G?.menu && $('mGo') && !$('mLater')) menu(); }
});
// вузли спільної бурі в усіх однакові: рахуємо їх із карти
const coopNodes = (() => { const [x, y] = world.source, out = [spots.reduce((a, b) => Math.hypot(a.r.x - x, a.r.y - y) <= Math.hypot(b.r.x - x, b.r.y - y) ? a : b)], area = spots.filter(s => Math.hypot(s.r.x - 250, s.r.y - 550) < 1150); while (out.length < 10) out.push(area.reduce((a, b) => { const far = s => Math.min(...out.map(g => Math.hypot(g.r.x - s.r.x, g.r.y - s.r.y))); return far(a) >= far(b) ? a : b; })); return out; })();
const STORM = {every: 20 * 60e3, long: 5 * 60e3}; let shared = null, race = null, board = [];
const stormNow = () => { const t = net.now(), k = Math.floor(t / STORM.every), p = t - k * STORM.every; return {k, on: p < STORM.long, left: p < STORM.long ? STORM.long - p : STORM.every - p}; };
const JOINT = {every: 5 * 60e3, long: 4 * 60e3}, TROUBLE = ['Зламана опора', 'Дерево на дорозі', 'Велика аварія']; let joint = null, jointMine = {k: 0, n: 0}, jointDone = 0, jointAt = 0;
const jointNow = () => { const t = net.now(), k = Math.floor(t / JOINT.every), p = t - k * JOINT.every; return {k, on: k % 4 !== 0 && p < JOINT.long, left: JOINT.long - p}; };   // кожна четверта п'ятихвилинка: спільна буря
function syncJoint(dt) {   // спільний виклик додається до звичайної зміни й нікого не змушує
  if ((jointAt -= dt) > 0) return; jointAt = .5; if (!G || G.over || paused) return; const s = jointNow(), j = G.jobs.find(j => j.joint), plain = net.live && !G.menu && !G.free && !G.coop && !G.race && !G.storm;
  if (j) { if (!s.on || j.joint !== s.k || !net.live) jointEnd(j, false); return; }
  if (!plain || !s.on || s.left < 40e3 || jointDone === s.k || !net.players.size || G.left + G.jobs.length < 1 || !places.some(p => !p.job)) return;
  joint = null; net.say('y', {q: 1}); addJob(true, {s: coopNodes[(s.k * 7 + 3) % coopNodes.length], kind: 'joint', mine: false, joint: s.k}); toast('🤝', 'Спільний виклик', 'Поруч удвох лагодиться вдвічі швидше'); 
}
function jointTake(o) {
  joint = o; if (o.id === net.id) { if (jointMine.k !== o.k) jointMine = {k: o.k, n: 0}; jointMine.n++; } const j = G?.jobs.find(j => j.joint === o.k); if (!j) return; if (o.got >= o.need) return jointEnd(j, true);
  if (G.repair?.job === j) jointView(); const mate = o.id && o.id !== net.id && net.players.get(o.id); if (mate) say(`${mate.n} теж лагодить!`);
}
function jointView() { const o = joint, n = Math.round(10 * (o ? o.got / o.need : 0)); $('gWhat').textContent = `🤝 ${TROUBLE[G.repair.job.joint % 3]}${o ? ` · ${o.got}/${o.need}` : ''}${o?.id === net.id && o.x > 1 ? ' · удвох ×2' : ''}`; $('gDots').textContent = '🟩'.repeat(n) + '▫️'.repeat(10 - n); }
function jointEnd(j, won) {
  if (G.repair?.job === j) endRepair(); const p = places.find(q => q.job === j); if (p) p.beam.visible = false; j.fading = true; jointDone = j.joint; drop(j); const mine = jointMine.k === j.joint ? jointMine.n : 0;
  if (!won) return; if (G.dim) G.lit.push({x: j.x, y: j.y, r: 0, R: 420}); if (!mine) return say('Спільну аварію вже полагодили інші. Молодці!', true);
  const pay = (30 + joint.need) * double(); gain(pay); save.joints++; learn(25); thank(j); SND.win(); buzz(); store(); say(`Разом упоралися! +${pay} монет`, true); const all = joint.who.filter(n => n !== net.name); if (all.length) toast('🤝', 'Разом сила!', `Допомогли: ${all.slice(0, 3).join(', ')}`);
}
const clock = ms => `${Math.floor(ms / 60e3)}:${String(Math.floor(ms / 1e3) % 60).padStart(2, '0')}`;
function joinStorm() { if (!net.live || !stormNow().on) return; net.say('s'); go({coop: true}); }
const raceRoute = (() => { let r = null; return () => { if (r) return r; const from = coopNodes[0].r, D = field(from), end = spots.filter(s => between(D, s.r) < 1e8).reduce((a, b) => Math.abs(between(D, a.r) - 1700) <= Math.abs(between(D, b.r) - 1700) ? a : b); return r = {from, end}; }; })();
function joinRace() { if (!net.live) return; net.say('g'); }
function raceOn(m) {   // сервер призначив старт
  race = {at: m.at, names: m.all.map(a => a[1]), out: [], mine: 0}; const i = Math.max(0, m.all.findIndex(a => a[0] === net.id)); if (!G?.race || G.race.at !== m.at) go({race: {at: m.at, lane: i}});
}
const online = () => { if (save.online && save.nick && ONLINE_URL && !net.want) { if (!save.key) { save.key = [...crypto.getRandomValues(new Uint8Array(12))].map(b => b.toString(16).padStart(2, '0')).join(''); store(); } net.start(ONLINE_URL, {n: save.nick, p: save.look.paint, h: save.look.hat, k: save.key, r: save.ride, u: save.street}); } };
function retire(id) { const f = fleet.get(id); if (f) { group.remove(f.g); if (!f.own) f.g.traverse(o => o.isMesh && o.material.dispose?.()); f.tag.remove(); fleet.delete(id); } }
function guest(o) {
  if (o.r) { const q = rig(clamp(o.r, 0, 3), new THREE.MeshStandardMaterial({color: PAINT[clamp(o.p, 0, PAINT.length - 1)][1], roughness: .3, metalness: .2, envMapIntensity: 1.2})), tag = document.createElement('div'); group.add(q.g); tag.className = 'pin mate'; tag.textContent = o.n; $('gPins').append(tag); return {g: q.g, w: q.wheels.map(w => w.m), tag, own: true}; }   // спрощена машина іншого гравця
  const g = new THREE.Group(), paintJob = new THREE.MeshStandardMaterial({color: PAINT[clamp(o.p, 0, PAINT.length - 1)][1], roughness: .3, metalness: .2, envMapIntensity: 1.2}), b = new THREE.Mesh(body.geometry, paintJob), w = wheelSpots.map(([x, z]) => { const m = new THREE.Mesh(wheels[0].geometry, new THREE.MeshLambertMaterial({vertexColors: true})); m.position.set(x, .48, z); return m; }), l = glow(0xffa01e, 2.4), tl = [-.75, .75].map(x => { const r = glow(0xff3322, 1.2); r.position.set(x, 1.2, 2.85); return r; });
  l.position.set(0, 2.75, -1.1); b.castShadow = true; g.add(b, new THREE.Mesh(glass.geometry, glass.material.clone()), new THREE.Mesh(chassis.geometry, chassis.material.clone()), ...w, l, ...tl); group.add(g); const tag = document.createElement('div'); tag.className = 'pin mate'; tag.textContent = o.n; $('gPins').append(tag); return {g, w, tag};
}
function mates(dt) {
  net.step(dt); const h = world.mark(); let d = null; if (G && !G.menu) { d = [car.x, car.y, turn(car.yaw), car.v]; if (h && Math.hypot(car.x - h.x - save.veil[0], car.y - h.y - save.veil[1]) < 190) d = null; } net.report(d);   // біля власного дому положення не передаємо
  for (const o of net.players.values()) { let f = fleet.get(o.id); if (!o.d) { if (f) { f.g.visible = false; f.tag.style.display = 'none'; } continue; } if (!f) fleet.set(o.id, f = guest(o)); f.g.visible = true; f.g.position.copy(V(o.d.x, o.d.y)); f.g.rotation.y = -o.d.yaw; f.w.forEach(m => m.rotation.x -= o.d.v * dt / .48);
    const far = Math.hypot(o.d.x - car.x, o.d.y - car.y), at = far < 260 && !G?.menu && !G?.scope && !G?.repair && world.project(o.d.x, o.d.y, 4.2); f.tag.style.display = at ? 'block' : 'none'; if (at) { f.tag.style.transform = `translate(${at[0]}px,${at[1]}px) translate(-50%,-100%)`; f.tag.style.opacity = clamp(1.25 - far / 260, .35, 1); } }
}
function onlineBadge() { const e = $('gOnline'); e.classList.toggle('on', net.live); e.textContent = `👥 ${net.players.size + 1}`; $('gTalk').classList.toggle('on', net.live); $('gTalk').dataset.n = chatSeen || ''; const m = $('mOnlineN'); if (m) m.textContent = net.live ? `Онлайн: ${net.players.size + 1}` : 'Онлайн'; }
function chatView() { const now = performance.now(), box = $('gChat'); box.replaceChildren(...chatLog.filter(c => now - c.at < 14e3).slice(-4).map(c => { const p = document.createElement('p'), b = document.createElement('b'); b.textContent = c.n + ': '; p.append(b, c.s); return p; })); $('gTalk').dataset.n = chatSeen || ''; }
setInterval(() => $('gChat').childElementCount && chatView(), 2000);
function chatCard(keep) {
  const old = $('mChatText'), draft = keep && old ? old.value : '', focus = keep && document.activeElement === old; paused = true; hush(); chatSeen = 0;
  const back = chatCard.back || (() => { hide(); paused = false; }); card(`${corner(1)}<h2>Чат <small class="n">${net.live ? net.players.size + 1 : 0} онлайн</small></h2><div id="mChatList" class="chat"></div><p class="small no" id="mChatNo" role="status"></p><div class="quick">${['Привіт! 👋', 'Дякую!', 'Хто на перегони?', 'Гарної зміни!'].map(t => `<button>${t}</button>`).join('')}</div><form id="mChatForm"><input id="mChatText" maxlength="120" autocomplete="off" enterkeyhint="send" placeholder="Повідомлення" aria-label="Повідомлення"><button class="main">➤</button></form><p class="small">Чат бачать усі гравці. Не пиши адресу, телефон чи паролі.</p>`, [], 'low');
  const list = $('mChatList'); if (!chatLog.length) { const p = document.createElement('p'); p.textContent = net.live ? 'Поки тихо. Привітайся першим!' : 'Немає зв\'язку із сервером'; list.append(p); }
  chatLog.forEach(c => { const p = document.createElement('p'), b = document.createElement('b'); b.textContent = c.n + ': '; p.append(b, c.s); if (!c.mine && net.players.has(c.id)) { const x = document.createElement('button'); x.textContent = '⋯'; x.setAttribute('aria-label', `Дії: ${c.n}`); x.onclick = () => person2(c); p.append(x); } list.append(p); }); list.scrollTop = 1e6;
  const send = t => { t = t.trim(); if (t) { $('mChatNo').textContent = ''; net.say('c', {s: t}); } }; $('mChatForm').onsubmit = e => { e.preventDefault(); const i = $('mChatText'); send(i.value); i.value = ''; }; document.querySelectorAll('.quick button').forEach(b => b.onclick = () => send(b.textContent)); $('mChatText').value = draft; if (focus) $('mChatText').focus(); wire(() => chatCard(true), back); $('gTalk').dataset.n = '';
}
function boardCard(keep) {
  if (!keep) net.say('b'); card(`${corner(1)}<h2>🏆 Таблиця тижня</h2><p class="small">Лагодиш онлайн, і рахунок росте. У понеділок усе спочатку.</p><ol id="mBoard" class="board"></ol>`, [], 'low tallish'); const l = $('mBoard'); if (!board.length) l.textContent = 'Поки порожньо. Стань першим!'; board.forEach(([n, v, me]) => { const li = document.createElement('li'), b = document.createElement('b'); b.textContent = v; li.append(n, b); if (me) li.className = 'me'; l.append(li); }); wire(() => boardCard(true), onlineCard);
}
function raceCard() {
  const r = G?.race; card(`<h2>🏁 ${race?.mine ? `Фініш: ${(race.mine / 1000).toFixed(1)} с` : 'Перегони'}</h2><p>${race?.mine && race.mine <= save.raceBest ? 'Твій новий рекорд!' : save.raceBest ? `Твій рекорд: ${(save.raceBest / 1000).toFixed(1)} с` : ''}</p><ol id="mRaceOut" class="board"></ol>`, [['Ще раз', () => { hide(); joinRace(); }], ['Меню', menu]]); (race?.out || []).forEach(o => { const li = document.createElement('li'), b = document.createElement('b'); b.textContent = (o.ms / 1000).toFixed(1) + ' с'; li.append(o.n, b); if (o.id === net.id) li.className = 'me'; $('mRaceOut').append(li); });
}
function syncStorm() {   // показуємо три найближчі темні вузли
  if (!G?.coop || !shared || G.over) return; for (const j of [...G.jobs]) if (shared.done[j.node]) { const p = places.find(q => q.job === j); if (G.repair?.job === j) endRepair(); p.beam.visible = false; j.fading = true; drop(j); }
  shared.done.forEach((n, i) => { if (n && !G.lit.some(l => l.node === i)) { const r = coopNodes[i].r; G.lit.push({x: r.x, y: r.y, r: 0, R: 430, node: i}); } });
  const left = shared.done.map((n, i) => n ? -1 : i).filter(i => i >= 0 && !G.jobs.some(j => j.node === i)).sort((a, b) => Math.hypot(coopNodes[a].r.x - car.x, coopNodes[a].r.y - car.y) - Math.hypot(coopNodes[b].r.x - car.x, coopNodes[b].r.y - car.y)); while (G.jobs.length < 3 && left.length && places.some(p => !p.job)) addJob(true, {s: coopNodes[left[0]], kind: 'hub', mine: false, node: left.shift()});
  if (shared.done.every(Boolean) && !G.lit.all) { G.lit.all = true; G.lit.push({x: car.x, y: car.y, r: 0, R: 6000}); G.finale = 6.5; car.v = 0; SND.win(); say('Разом впоралися! Усе село світиться!', true); }
}
function stormEnd(won) {
  G.over = true; paused = true; endRepair(); closeScope(); hush(); const mine = G.fixed, pay = Math.round(((won ? 40 : 10) + 0) * double()); gain(pay); if (won) { save.coopWins++; learn(40); } medals(); store(); const top = Object.values(shared?.score || {}).sort((a, b) => b[1] - a[1]);
  card(`<h2>${won ? '🌟 Село сяє!' : '🌧 Буря вщухла'}</h2><p>${won ? 'Ви впоралися разом.' : 'Частину села полагодили. Наступного разу вийде все!'}</p><div class="stats"><span><b>${shared ? shared.done.filter(Boolean).length : 0}/${shared?.done.length || 0}</b>вузлів</span><span><b>${mine}</b>твоїх</span><span><b>+${G.earned}</b>монет</span></div><ol id="mTop" class="board"></ol>`, [['Меню', menu], ['💬 Чат', () => { chatCard.back = menu; chatCard(); }]]); top.slice(0, 6).forEach(([n, v]) => { const li = document.createElement('li'), b = document.createElement('b'); b.textContent = v; li.append(n, b); $('mTop').append(li); });
}
function person2(c) {
  card(`<h2></h2><p>«<span id="mSaid"></span>»</p>`, [['Не бачити цього гравця', () => { net.muted.add(c.id); for (let i = chatLog.length; i--;) if (chatLog[i].id === c.id) chatLog.splice(i, 1); chatView(); chatCard(); }], ['Поскаржитися', () => { net.say('r', {id: c.id}); net.muted.add(c.id); chatCard(); $('mChatNo').textContent = 'Скаргу надіслано, його повідомлень ти більше не побачиш'; }], ['Назад', () => chatCard()]]); $('gCard').querySelector('h2').textContent = c.n; $('mSaid').textContent = c.s;
}
function onlineCard() {
  if (save.online && net.want) {
    const st = stormNow(); chatCard.back = () => { chatCard.back = null; menu(); };
    card(`${corner(1)}<h2>Спільна гра</h2><p class="big">${net.live ? net.players.size + 1 : '…'} <small>${net.live ? 'онлайн разом із тобою' : 'з\'єднуюся'}</small></p><p id="mMates"></p>${net.live ? `<button class="wide${st.on ? ' main' : ''}" id="mStorm" ${st.on ? '' : 'disabled'}>🌩 <span id="mStormT"></span></button><div class="two"><button id="mRace">🏁 Перегони</button><button id="mBoardB">🏆 Таблиця тижня</button><button id="mStreet">🏘 Вулиці</button><button id="mChatB">💬 Чат</button><button class="span" id="mOff">Вийти з онлайну</button></div>` : '<button class="wide" id="mOff">Вийти з онлайну</button>'}`, [], 'low');
    $('mMates').textContent = [...net.players.values()].map(o => o.n).join(', '); on('mStorm', joinStorm); on('mRace', joinRace); on('mBoardB', () => boardCard()); on('mStreet', () => streetCard()); on('mChatB', () => chatCard()); on('mOff', () => { save.online = false; store(); net.stop(); menu(); });
    const tell = () => { const e = $('mStormT'); if (!e) return; const s = stormNow(); if (s.on !== st.on) return onlineCard(); e.textContent = s.on ? `Спільна буря: приєднатися (${clock(s.left)})` : `Спільна буря за ${clock(s.left)}`; setTimeout(tell, 1000); }; tell(); return wire(onlineCard, menu);
  }
  card(`${corner(1)}<h2>Спільна гра</h2><p>Побачиш на вулицях машини інших гравців і зможеш поговорити в чаті.</p>${ONLINE_URL ? '<form id="mNickForm"><input id="mNick" maxlength="16" autocomplete="off" placeholder="Прізвисько" aria-label="Прізвисько"><button class="main">Увійти</button></form><p class="small no" id="mChatNo" role="status"></p><p class="small">Обери прізвисько, а не справжнє ім\'я з прізвищем: його бачитимуть усі. Біля власного дому тебе на карті не видно. Сервер тримає лише таблицю тижня й відбудову: прізвисько, рахунок і внески у відбудову за день.</p>' : '<p class="small">Сервер ще не підключено. Скоро буде!</p>'}`, [], 'low'); wire(onlineCard, menu);
  const f = $('mNickForm'); if (f) { $('mNick').value = save.nick; f.onsubmit = e => { e.preventDefault(); const n = $('mNick').value.trim(); if (n.length < 2) { $('mChatNo').textContent = 'Хоча б дві літери'; return; } save.nick = n; save.online = true; store(); wake(); online(); onlineCard(); }; }
}

// ---------- звук ----------
let audio, motor;
function wake() {
  if (!save.sound) return; try {
    if (!audio) { audio = new (window.AudioContext || window.webkitAudioContext)(); const o = audio.createOscillator(), f = audio.createBiquadFilter(), g = audio.createGain(); o.type = 'sawtooth'; f.type = 'lowpass'; f.frequency.value = 260; g.gain.value = 0; o.connect(f).connect(g).connect(audio.destination); o.start(); motor = {o, g}; }
    if (audio.state === 'suspended') audio.resume();
  } catch {}
}
function note(from, to, sec, type = 'sine', vol = .12, wait = 0) {
  if (!audio || !save.sound) return; const t = audio.currentTime + wait, o = audio.createOscillator(), g = audio.createGain(); o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + sec); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + sec); o.connect(g).connect(audio.destination); o.start(t); o.stop(t + sec);
}
const SND = {bark: () => { note(420, 190, .12, 'square', .09); note(460, 200, .13, 'square', .09, .17); }, horn: () => { note(370, 365, .35, 'square', .07); note(466, 460, .35, 'square', .06); }, goose: () => { note(560, 330, .16, 'sawtooth', .07); note(600, 340, .18, 'sawtooth', .07, .2); }, coin: () => { note(880, 1320, .12, 'sine', .1); }, hit: () => note(620, 940, .1, 'triangle', .16), miss: () => note(140, 60, .22, 'sawtooth', .14), win: () => [523, 659, 784, 1047].forEach((f, i) => note(f, f, .2, 'triangle', .13, i * .1)), bad: () => note(300, 110, .6, 'triangle', .14), bump: () => note(110, 50, .16, 'square', .12), meow: () => { note(620, 900, .18, 'triangle', .1); note(900, 480, .3, 'triangle', .1, .18); }, shot: () => note(210, 70, .07, 'square', .05), splash: () => note(900, 300, .09, 'sine', .025), boom: () => { note(120, 32, .8, 'sawtooth', .16); note(70, 28, 1, 'triangle', .2); }, call: () => { note(740, 740, .12, 'square', .05); note(988, 988, .16, 'square', .05, .14); }};
const buzz = bad => { try { const h = window.Telegram?.WebApp?.initData && window.Telegram.WebApp.HapticFeedback; if (h) bad ? h.notificationOccurred('error') : h.impactOccurred('light'); else if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(bad ? 90 : 15); } catch {} };

// ---------- стан ----------
const KINDS = {line: ['Обрив лінії', 3, 12, 120], tree: ['Гілка на дротах', 4, 16, 130], cat: ['Кіт на стовпі', 2, 14, 70], box: ['Згорів трансформатор', 4, 24, 230], gift: ['Термінова доставка', 0, 8, 34], fire: ['Пожежа', 0, 24, 0], food: ['Забрати корм', 0, 0, 0], bowl: ['Нагодувати котів', 0, 0, 0], hub: ['Вузол мережі', 3, 20, 560], joint: ['Спільний виклик', 0, 0, 220], tow: ['Машина в кюветі', 0, 26, 0], haul: ['Тягнемо на СТО', 0, 26, 0], snow: [SEASON === 'winter' ? 'Замело дорогу' : 'Завал на дорозі', 0, 22, 0], favor: ['Прохання', 0, 0, 0]};
const ICON = {line: '⚡', tree: '🌿', cat: '🐈', box: '💥', gift: '📦', fire: '🔥', food: '🥫', bowl: '🐈', hub: '⛈', joint: '🤝', tow: '🚜', haul: '🚜', snow: SEASON === 'winter' ? '❄️' : '🍂', favor: '💛'};
const UP = {motor: ['🏎 Мотор', 'швидша машина'], tyres: ['🛞 Шини', 'краще тримають, не бояться поля'], tools: ['🧰 Інструменти', 'ремонт легший'], heat: ['🧣 Ковдри', 'люди мерзнуть повільніше'], pump: ['🚒 Помпа', 'сильніший струмінь води'], gun: ['🎯 Кулемет', 'влучніший і менше гріється'], armor: ['🛡 Бампер', 'удари менше шкодять вантажу'], tank: ['🧪 Бак турбо', 'турбо працює довше'], lights: ['💡 Фари', 'світять далі й ширше']}, PET = {nose: [`${FR[0]} Нюх`, `${FR[1]} самі котяться до машини`], bark: ['📣 Гавкіт', 'Вольт сам розганяє гусей'], luck: ['🍀 Талісман', 'більше монет за кожен виклик']}, PRICE = [30, 60, 100, 160, 240];
const car = {x: 0, y: 0, yaw: 0, dir: 0, v: 0, shake: 0, lift: 0}, view = {yaw: 0}, keys = new Set();
let G = null, paused = true, bot = false, volt = {t: 0, wait: 0}, held = {turbo: false};
const say = (text, force) => { if (!force && (volt.t > 0 || volt.wait > 0)) return; volt = {t: clamp(text.length * .065, 2, 4.5), wait: 8}; $('gVolt').lastElementChild.textContent = text; $('gVolt').classList.add('on'); if (force || Math.random() < .4) SND.bark(); };
const double = () => world.real() === '-' ? 2 : 1;
const darkNow = () => world.real() === '-'; let lightAt = 0;
function light(dt) {   // графік змінився посеред зміни
  if ((lightAt -= dt) > 0 || !G || G.over) return; lightAt = 2; const d = darkNow(); if (G.storm || G.race || G.free || G.dim === d) return; G.dim = d; G.lit = []; U.cut.value.forEach(c => c.z = 0); U.storm.value = d ? 1 : 0; if (!G.menu) say(d ? 'За графіком світло вимкнули! Монети ×2' : 'За графіком світло повернулося!', true); else if ($('mGo') && !$('mLater')) menu();
}
const level = () => save.shift;
const gear = k => G?.race ? 3 : save[k];
const gain = n => { save.coins += n; if (G) G.earned += n; };

// складність росте повільніше після 12-ї зміни, щоб і сота була чесною
const hard = () => { const n = level(); return n <= 12 ? n : 12 + Math.sqrt(n - 12) * 1.1; };
const CHAPTERS = [['Перші виклики'], ['Хвостата смуга', 'cat'], ['Гарячі голови', 'fire'], [SEASON === 'winter' ? 'Заметіль' : 'Довгі рейси', 'line', 'snow'], ['Термінова пошта', 'gift'], ['Небесна варта', 'line', null, 1], ['Туманний Дніпро', 'box', 'fog'], ['Вітролом', 'tree', 'storm'], ['Велика напруга', 'box'], ['Шлях легенди', 'fire', null, 1]];
const chapter = n => Math.min(9, Math.floor((n - 1) / 10));
const RANKS = [[1, 'Новачок'], [3, 'Помічник'], [6, 'Електрик'], [10, 'Майстер'], [15, 'Бригадир'], [20, 'Інженер'], [26, 'Головний інженер'], [32, 'Герой громади'], [40, 'Легенда мереж']];
const need = r => Math.round(40 * Math.pow(r - 1, 1 / .6)), rank = () => { let r = 1; while (r < 50 && save.xp >= need(r + 1)) r++; return r; }, title = r => RANKS.filter(q => q[0] <= r).at(-1)[1];
const MEDALS = [
  ['first', '🔧', 'Перше світло', 'Полагодь першу лінію', () => save.fixed > 0, 10], ['fix50', '⚡', 'Повний струм', 'Виконай 50 викликів', () => save.fixed >= 50, 50], ['fix250', '🔌', 'Тримає мережу', 'Виконай 250 викликів', () => save.fixed >= 250, 150], ['fix700', '🏭', 'Людина-підстанція', 'Виконай 700 викликів', () => save.fixed >= 700, 400],
  ['s5', '⛈', 'Буря позаду', 'Подолай велику бурю', () => save.storms > 0 || save.shift > 5, 40], ['s10', '📗', 'Перший розділ', 'Закрий 10 змін', () => save.shift > 10, 60], ['s25', '📘', 'Чверть шляху', 'Закрий 25 змін', () => save.shift > 25, 120], ['s50', '📙', 'Екватор', 'Закрий 50 змін', () => save.shift > 50, 250], ['s75', '📕', 'Фінішна пряма', 'Закрий 75 змін', () => save.shift > 75, 400], ['s100', '🏆', 'Легенда Кийлова', 'Закрий 100 змін', () => save.shift > 100, 0],
  ['r5', '🥉', 'Рівень 5', 'Досягни 5 рівня', () => rank() >= 5, 30], ['r10', '🥈', 'Рівень 10', 'Досягни 10 рівня', () => rank() >= 10, 80], ['r20', '🥇', 'Рівень 20', 'Досягни 20 рівня', () => rank() >= 20, 200], ['r35', '💎', 'Рівень 35', 'Досягни 35 рівня', () => rank() >= 35, 500],
  ['c5', '🐈', 'Котячий друг', 'Врятуй 5 котів', () => save.cats >= 5, 30], ['c24', '🐾', 'Повний притулок', 'Врятуй 24 коти', () => save.cats >= 24, 200], ['m10', '🥫', 'Шеф-кухар', 'Нагодуй котів 10 разів', () => save.meals >= 10, 80],
  ['f5', '🧯', 'Вогнеборець', 'Загаси 5 пожеж', () => save.fires >= 5, 40], ['f40', '🚒', 'Гроза вогню', 'Загаси 40 пожеж', () => save.fires >= 40, 200], ['d1', '🎯', 'Чисте небо', 'Збий перший шахед', () => save.drones >= 1, 30], ['d15', '🛡', 'Щит Кийлова', 'Збий 15 шахедів', () => save.drones >= 15, 120], ['d60', '🦅', 'Небесна варта', 'Збий 60 шахедів', () => save.drones >= 60, 400],
  ['g10', '📦', 'Надійна доставка', 'Довези 10 вантажів цілими', () => save.gifts >= 10, 80], ['p10', '🪿', 'Гусяча дипломатія', '10 змін без образ', () => save.politeDone >= 10, 100], ['t3', '📅', 'Три дні поспіль', 'Виконай завдання дня 3 дні поспіль', () => save.streakBest >= 3, 60], ['t7', '🗓', 'Залізний тиждень', 'Виконай завдання дня 7 днів поспіль', () => save.streakBest >= 7, 200],
  ['fav1', '💛', 'Добрі сусіди', 'Виконай прохання мешканця', () => save.favors >= 1, 30], ['fav20', '🏡', 'Своя людина', 'Виконай 20 прохань', () => save.favors >= 20, 200], ['pals', '🫶', 'Усі мене знають', 'Допоможи кожному з п’ятьох сусідів', () => FOLK.every(P => save.pals[P.id]?.[0] > 0), 100], ['fish1', '🎣', 'Перша рибка', 'Злови рибу', () => save.caught >= 1, 20], ['fish6', '🐟', 'Уся річка', 'Злови кожен із шести видів', () => save.kinds.length >= FISH.length, 250], ['rides', '🚜', 'Автопарк', 'Збери весь транспорт', () => [1, 2, 3].every(i => save.own.includes('ride' + i)), 150], ['tow10', '🪝', 'Тягне все', 'Витягни 10 машин', () => save.tows >= 10, 120], ['snow10', '🧹', 'Чисті дороги', 'Розчисти 10 доріг', () => save.snows >= 10, 120],
  ['co1', '🌩', 'Разом сильніші', 'Переможіть спільну бурю', () => save.coopWins >= 1, 80], ['co20', '🤝', 'Душа компанії', 'Полагодь 20 вузлів у спільних бурях', () => save.coopFixes >= 20, 150], ['joint1', '🫂', 'Плече до плеча', 'Полагодь спільний виклик', () => save.joints >= 1, 50], ['joint15', '🦾', 'Надійний напарник', 'Полагодь 15 спільних викликів', () => save.joints >= 15, 200], ['brick', '🧱', 'Перша цеглина', 'Вклади 100 монет у відбудову', () => save.gave >= 100, 30], ['build', '🏗', 'Будівничий Кийлова', 'Вклади 1500 монет у відбудову', () => save.gave >= 1500, 200], ['chest', '🎁', 'Скарбничка', 'Відкрий 7 скринь дня', () => save.chests >= 7, 150], ['race', '🏁', 'Перший фініш', 'Закінчи перегони', () => save.races >= 1, 40], ['up1', '🧰', 'Тюнінг', 'Прокачай щось до максимуму', () => [...Object.keys(UP), ...Object.keys(PET)].some(k => save[k] >= 5), 80], ['upall', '👑', 'Мрія механіка', 'Прокачай усе до максимуму', () => [...Object.keys(UP), ...Object.keys(PET)].every(k => save[k] >= 5), 600], ['look', '🎨', 'Стиляга', 'Купи 5 прикрас', () => save.own.filter(k => !k.startsWith('ride')).length >= 8, 60]];
const toasts = []; let toastAt = 0;
const toast = (icon, name, text) => toasts.push([icon, name, text]);
function callStorm() { const s = net.live && stormNow(), show = s && s.on && G && !G.coop && !G.race && !G.menu && !G.repair && !G.scope && !G.near && shared?.k !== -s.k && save.fixed > 0; $('gStorm').classList.toggle('on', !!show); if (show) set($('gStorm'), `🌩 Спільна буря · ${clock(s.left)}`); }
function toastView(dt) { const e = $('gToast'); if (toastAt > 0) { if ((toastAt -= dt) <= 0) e.classList.remove('on'); return; } if (toastAt > -.35) { toastAt -= dt; return; } const t = toasts.shift(); if (!t) return; const [a, b, c] = e.children; a.textContent = t[0]; b.textContent = t[1]; c.textContent = t[2]; e.classList.add('on'); toastAt = 3; SND.win(); }
function medals() { save.medals = save.medals.filter(m => m !== 'duel'); const got = MEDALS.filter(([id, , , , ok]) => !save.medals.includes(id) && ok()); if (!got.length) return; const pay = got.reduce((n, m) => n + m[5], 0); save.medals.push(...got.map(m => m[0])); save.coins += pay; if (got.length > 2) toast('🏅', `Нові очівки: ${got.length}`, `+${pay} монет`); else got.forEach(([, icon, name, , , p]) => toast(icon, name, p ? `Очівка! +${p} монет` : 'Очівка!')); }
function learn(n) { const was = rank(); save.xp += n; const r = rank(); if (r > was) { save.coins += r * 10; toast('⭐', `Рівень ${r}`, `${title(r)} · +${r * 10} монет`); } medals(); }

// щоденне завдання
const TASKS = {cats: ['Зніми зі стовпів котів', 2], fix: ['Полагодь лінії', 6], polite: ['Закрий зміну, не образивши гусей', 1], fruit: [`Збери ${FR[1]}`, 20], clean: ['Полагодь без промахів', 4], horn: ['Розжени гусей гудком', 3], gift: ['Довези вантаж неушкодженим', 1], fire: ['Загаси пожежі', 2], drone: ['Збий шахед', 1], favor: ['Допоможи сусідам', 1], catch: ['Злови рибу', 2]};
const today = (shift = 0) => new Intl.DateTimeFormat('en-CA', {timeZone: 'Europe/Kyiv'}).format(new Date(Date.now() + shift * 864e5));
function daily() {
  const d = today(); if (save.daily?.day !== d || !Array.isArray(save.daily.list)) {
    const old = save.daily, same = old?.day === d, ids = Object.keys(TASKS).filter(k => !['gift', 'fire', 'drone'].includes(k) || save.shift > 1), list = same && TASKS[old.id] ? [{id: old.id, got: old.got, done: old.done}] : []; let h = 7; for (const c of d) h = (h * 31 + c.charCodeAt(0)) % 9973;
    while (list.length < 3) { const id = ids[h % ids.length]; h = (h * 31 + 11) % 9973; if (!list.some(t => t.id === id)) list.push({id, got: 0, done: false}); else h++; }
    save.daily = {day: d, list, done: same && !!old.done, chest: false, streak: same ? old.streak || 0 : old?.done && old.day === today(-1) ? old.streak : 0}; store();
  }
  return save.daily;
}
const prize = (d, first = !d.done) => first ? 30 + 10 * Math.min(d.streak, 7) : 25, chest = d => 60 + 10 * Math.min(d.streak, 7);
function task(id, n = 1) {
  const d = daily(), t = d.list.find(t => t.id === id); if (!t || t.done) return; t.got = Math.min(TASKS[id][1], t.got + n); if (t.got < TASKS[id][1]) return store();
  const p = prize(d); t.done = true; if (!d.done) { d.done = true; d.streak++; save.streakBest = Math.max(save.streakBest, d.streak); } gain(p); toast('✅', TASKS[id][0], `Завдання дня! +${p} монет`);
  if (d.list.every(t => t.done) && !d.chest) { const c = chest(d); d.chest = true; save.chests++; gain(c); toast('🎁', 'Скриня дня!', `Усі три завдання: +${c} монет`); } medals(); store();
}
function todayCard() {
  const d = daily(); card(`${corner(1)}<h2>🎁 Завдання дня</h2><div class="quests">${d.list.map(t => `<div class="${t.done ? 'ok' : ''}"><span>${t.done ? '✅ ' : ''}${TASKS[t.id][0]}</span><b>${t.got}/${TASKS[t.id][1]}</b><i><u style="width:${t.got / TASKS[t.id][1] * 100}%"></u></i></div>`).join('')}</div><p class="chestline">${d.chest ? '🎁 Скриню відкрито! Завтра буде нова.' : `🎁 Скриня за всі три: <b>+${chest(d)}</b>`}</p><p class="small">${'🔥'.repeat(Math.min(d.streak, 7))}${'▫️'.repeat(Math.max(0, 7 - d.streak))} ${d.streak ? `${d.streak} дн. поспіль` : 'Щодня хоч одне, і нагорода росте'}</p>`, [['Поїхали!', () => go()]], 'low'); wire(todayCard, menu);
}

// план зміни: виклики відомі наперед
function dice(s) { return () => ((s = s * 16807 % 2147483647) - 1) / 2147483646; }
const between = (D, r) => Math.min(D[r.e.a] + r.t * r.e.l, D[r.e.b] + (1 - r.t) * r.e.l);

function makePlan(n, R, from) {
  const out = [], home = world.mark(), count = Math.min(3 + n, 10), reach = Math.min(380 + n * 45, 850), at = home && R() < .6 ? 1 + Math.floor(R() * (count - 1)) : -1;
  for (let i = 0; i < count; i++) {
    const D = field(from), last = out.slice(-3).map(o => o.s.r), good = spots.filter(({r}) => { const d = between(D, r); return d > 170 && d < reach && last.every(q => Math.hypot(q.x - r.x, q.y - r.y) > 200); });
    let s = good.length ? good[Math.floor(R() * good.length)] : spots.reduce((a, b) => Math.abs(between(D, a.r) - 450) <= Math.abs(between(D, b.r) - 450) ? a : b), mine = false; const k = R();
    if (i === at) { const r = road(home.x, home.y, true), d = r && between(D, r); if (r && d > 170 && d < 1300) { s = {h: home, r}; mine = true; } }
    const C = CHAPTERS[chapter(n)], twist = C[1] && R() < .24 ? C[1] : null;
    out.push({s, mine, kind: mine ? 'line' : save.ride > 1 && (!i || R() < .32) ? save.ride === 2 ? 'tow' : 'snow' : twist ? twist : k < .2 ? 'cat' : k < .34 && n > 1 ? 'gift' : k < .54 && n > 1 ? 'fire' : k < .68 && n > 1 ? 'tree' : k < .78 && n > 2 ? 'box' : 'line'}); from = s.r;
  }
  return out;
}
function stormPlan() {   // від підстанції й далі, щоб кола світла накрили все село
  const [x, y] = world.source, first = spots.reduce((a, b) => Math.hypot(a.r.x - x, a.r.y - y) <= Math.hypot(b.r.x - x, b.r.y - y) ? a : b), out = [first];
  while (out.length < 5) { const D = field(out.at(-1).r), far = s => Math.min(...out.map(g => Math.hypot(g.r.x - s.r.x, g.r.y - s.r.y))), near = spots.filter(s => { const d = between(D, s.r); return d > 300 && d < 720; }); out.push((near.length ? near : spots).reduce((a, b) => far(a) >= far(b) ? a : b)); }
  return out.map(s => ({s, kind: 'hub', mine: false}));
}
function foodPlan(s, h) {   // крамниця недалеко, потім назад до котів
  const D = field(s), shop = spots.reduce((a, b) => Math.abs(between(D, a.r) - 420) <= Math.abs(between(D, b.r) - 420) ? a : b); return [{s: shop, kind: 'food', mine: false}, {s: {h, r: s}, kind: 'bowl', mine: false}];
}
function newShift(mode = {}) {
  const coop = !!mode.coop, rc = mode.race || null, n = save.shift, storm = coop || !rc && !mode.menu && !mode.free && n % 5 === 0, home = save.online && !mode.menu && !mode.free ? null : world.mark(), q = mode.at ? mode.at : mode.see ? (i => ({x: plots[i].rx, y: plots[i].ry}))(Math.min(progress(village.sum).done, plots.length - 1)) : rc ? raceRoute().from : coop ? START_AT : home || (mode.free ? spots[Math.floor(spots.length / 2)].h : START_AT);
  G = {jobs: [], plan: [], left: 0, total: 0, hearts: 3, nitro: .4, earned: 0, cats: 0, fixed: 0, points: 0, scope: null, drone: null, drones: storm || rc || mode.menu || mode.free || n < 2 || (n % 7 === 6 || CHAPTERS[chapter(n)][2] === 'fog' && n % 2) ? 0 : (n > 8 ? 3 : n > 4 ? 2 : 1) + (CHAPTERS[chapter(n)][3] || 0), nextDrone: 22 + Math.random() * 16, geeseHit: 0, next: 0, pick: null, near: null, repair: null, t: 0, path: null, tick: 0, over: false, geese: [], fruit: [], lit: [], helped: new Set(), fished: new Set(), slow: 1, title: mode.title || '', storm, dim: storm || darkNow() && !rc && !mode.free, see: !!mode.see, dawn: !storm && !rc && n % 4 === 3, menu: !!mode.menu, free: !!mode.free, coop, race: rc, hints: {}, weather: storm ? 'storm' : rc ? 'clear' : n % 4 === 3 ? n % 8 === 3 ? 'clear' : 'snow' : CHAPTERS[chapter(n)][2] && n % 2 ? CHAPTERS[chapter(n)][2] : ['snow', 'clear', 'rain', 'snow', 'storm', 'fog', 'clear'][(n - 1) % 7]};
  const s = mode.menu && openRoad(q) || road(q.x, q.y, true) || {x: nodes[edges[0].a].x, y: nodes[edges[0].a].y, e: edges[0], t: 0}, a = nodes[s.e.a], b = nodes[s.e.b];
  Object.assign(car, {x: s.x, y: s.y, yaw: Math.atan2(b.x - a.x, b.y - a.y), v: 0, shake: 0}); car.dir = view.yaw = car.yaw; G.safe = [s.x, s.y];
  if (!G.menu && !G.free && !coop && !rc) G.plan = storm ? stormPlan() : makePlan(n, Math.random, s); if (mode.feed && s.e.main) G.plan = foodPlan(s, {x: q.x, y: q.y}); bowl.visible = false; G.left = G.total = G.plan.length;
  places.forEach(p => { p.job = null; p.g.visible = p.fire.visible = false; p.pin.style.display = 'none'; if (p.wreck) p.wreck.visible = false; }); rope.visible = false; drone.visible = boom.visible = false; closeScope(); cheer = 0; crowd.forEach(g => g.visible = false); markAt = null; marks.n = -1; trail.geometry.attributes.position.array.fill(0); trail.geometry.attributes.position.needsUpdate = true; U.cut.value.forEach(c => c.z = 0); U.storm.value = G.dim ? 1 : 0; held.turbo = false; keys.clear(); dress(); settle(); drawRoute([]); endRepairView(); volt = {t: 0, wait: 0}; $('gVolt').classList.remove('on');
  for (let i = 0; i < 30; i++) G.fruit.push(dropFruit(40)); flock(); jobsView();
  if (rc) { const e = raceRoute(), D = field(e.end.r), t = route({spot: e.end.r, D, x: e.end.r.x, y: e.end.r.y}, car.x, car.y).pts.find(p => Math.hypot(p[0] - car.x, p[1] - car.y) > 3) || [car.x, car.y + 1]; car.yaw = car.dir = view.yaw = Math.atan2(t[0] - car.x, t[1] - car.y); const side = (rc.lane % 2 ? 1 : -1) * 1.5, back = Math.floor(rc.lane / 2) * 6; car.x += Math.cos(car.yaw) * side - Math.sin(car.yaw) * back; car.y += -Math.sin(car.yaw) * side - Math.cos(car.yaw) * back; G.nitro = .6; addJob(true, {s: e.end, kind: 'hub', mine: false}); G.pick.name = 'Фініш'; G.jobs[0].name = 'Фініш'; jobsView(); say('Перегони від підстанції! Готуйся', true); }
  if (coop) { say('Спільна буря! Лагодимо село разом', true); if (shared) syncStorm(); }
  if (G.left) { if (storm) say('Велика буря! Темно в усьому селі. Починаємо з підстанції', true); const tell = G.dim && !storm; addJob(storm || tell); if (tell) say('За графіком у селі темно. Кожен виклик засвічує свій край, монети ×2!', true); }
  if (G.see) { car.v = 0; say('Ось що ми будуємо всі разом!', true); } else if (mode.treat) treatCats(); else if (mode.hello) say(mode.hello, true); else if (G.free && !mode.feed) say(cats.length ? 'Привіт, хвостаті! Тільки без подряпин' : 'Тут поки порожньо. Знімай котів зі стовпів!', true);
}
let parking;
function openRoad(q) {   // місце для меню: дорога, де довкола нема ні хат, ні лісу
  if (parking !== undefined) return parking; const all = edges.filter(e => e.main && e.l > 8 && e.w >= 5).map(e => { const a = nodes[e.a], b = nodes[e.b]; return {e, t: .5, d: 0, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2}; }).sort((a, b) => Math.hypot(a.x - q.x, a.y - q.y) - Math.hypot(b.x - q.x, b.y - q.y));
  return parking = all.slice(0, 250).find(p => { for (let i = 0; i < 16; i++) for (const r of [5, 9, 13, 17]) { const x = p.x + Math.cos(i * .3927) * r, y = p.y + Math.sin(i * .3927) * r; if (blocked(x, y, 2) || world.wood.some(w => world.inPoly(x, y, w[0]))) return false; } return true; }) || null;
}
function dropFruit(min = 90) {
  for (let i = 0; i < 40; i++) { const e = any(edges); if (!e.main) continue; const a = nodes[e.a], b = nodes[e.b], t = Math.random(), x = mix(a.x, b.x, t), y = mix(a.y, b.y, t), d = Math.hypot(x - car.x, y - car.y); if (d > min && d < 650) return {x, y}; }
  return {x: 1e5, y: 1e5};
}
function flock() {
  const p = G.path?.pts, far = []; if (p) { let d = 0; for (let i = 1; i < p.length - 1; i++) { d += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); if (d > 110 && d < 420) far.push(p[i]); } }
  const c = far.length ? any(far) : (q => [q.x, q.y])(dropFruit(140));
  G.geese = Array.from({length: 7}, () => ({x: c[0] + (Math.random() - .5) * 6, y: c[1] + (Math.random() - .5) * 6, a: Math.random() * 6.28, run: 0, hop: 0})); G.flock = {x: c[0], y: c[1], done: false};
}
function addJob(quiet, extra) {
  const free = places.find(p => !p.job); if (!free || !extra && G.left <= 0) return; const n = level(), {s: {h, r}, kind: want, mine} = extra || G.plan[G.total - G.left], flames = want === 'fire' ? ignite(h, r, n) : null, kind = flames && clearView({flames, hx: h.x, hy: h.y}).bad ? 'line' : want, gift = kind === 'gift', food = kind === 'food' || kind === 'bowl', off = kind === 'snow' ? 0 : r.e.w / 2 + 1.7;
  const l = Math.hypot(h.x - r.x, h.y - r.y) || 1, job = {kind, mine, name: extra?.name || mine ? extra?.name || 'Твій дім' : kind === 'food' ? 'Крамниця' : kind === 'bowl' ? 'Притулок' : kind === 'hub' && !extra && G.left === G.total ? 'Підстанція' : r.e.name.replace(/\s*вулиця\s*/i, ''), x: r.x + (h.x - r.x) / l * off, y: r.y + (h.y - r.y) / l * off, hx: h.x, hy: h.y, spot: r, r: 0, R: KINDS[kind][3], cargo: 100, node: extra?.node, favor: extra?.favor}; if (kind === 'fire') job.flames = flames; if (extra?.node === 0) job.name = 'Підстанція';
  job.D = field(r); const len = route(job, car.x, car.y).len; job.full = (len / 8.5 + 24) * (G.storm ? 1.15 : Math.max(.68, 1.3 - hard() * .045)) * (1 + gear('heat') * .1) / Math.min(1, RIDES[rideNow()].top) ** 1.5 * (kind === 'box' ? 1.1 : kind === 'snow' ? 1.35 : 1) * G.slow + G.jobs.length * 14; job.time = job.full;
  free.job = job; free.g.position.copy(V(job.x, job.y)); free.g.rotation.y = -Math.atan2(nodes[r.e.b].x - nodes[r.e.a].x, nodes[r.e.b].y - nodes[r.e.a].y); free.g.visible = free.beam.visible = true; free.cat.visible = kind === 'cat'; job.calm = food || !!extra; job.joint = extra?.joint || 0; free.pole.visible = !gift && !food && !/^(fire|tow|snow|favor)$/.test(kind); if (kind === 'tow') ditch(free, job); if (kind === 'snow') heap(job); free.fire.visible = kind === 'fire'; free.beam.material.color.set(gift || food ? 0x6fe08f : kind === 'fire' ? 0xff5a3c : kind === 'hub' ? 0x8fc7ff : kind === 'joint' ? 0xc08bff : kind === 'favor' ? 0xff9ccf : 0xffb13d);
  G.jobs.push(job); if (!extra) G.left--; if (!G.pick && !job.joint || job.favor) pickJob(job); else jobsView(); SND.call(); if (quiet) return;
  say(kind === 'food' ? 'Коти голодні! Їдемо до крамниці' : kind === 'bowl' ? 'Корм у кузові. Везем у притулок, поки я сам не з\'їв' : mine ? 'Гав! Це ж наш дім! Мчимо!' : kind === 'cat' ? `Кіт заліз на стовп, ${job.name}! Я з ним не розмовляю, але поїхали` : gift ? any(['Бабусі потрібен генератор! Веземо обережно', 'Термінові ліки! Їдь без ударів', 'Гарячий борщ для сусідів. Не розхлюпай!']) : kind === 'fire' ? any([`Пожежа, ${job.name}! Люди вийшли, дім ще врятуємо`, `Гірлянда загорілася! ${job.name}, мчимо!`, `Іскра з пічки! ${job.name}, вода в нас є`]) : kind === 'tow' ? `Машина в кюветі, ${job.name}! Це робота для трактора` : kind === 'snow' ? `${KINDS.snow[0]}, ${job.name}! Проїдь по всіх купах` : kind === 'hub' ? `Далі ${job.name}. Засвітимо й цей край!` : `Виклик: ${job.name}. ${KINDS[kind][0]}!`, true);
}
function pickJob(j) { G.pick = j; G.tick = 9; jobsView(); }
function drop(job) { G.jobs.splice(G.jobs.indexOf(job), 1); if (G.near === job) G.near = null; if (G.pick === job) { G.pick = null; const rest = G.jobs.filter(j => !j.joint).sort((a, b) => a.time - b.time); if (rest.length) pickJob(rest[0]); else jobsView(); } else jobsView(); G.next = 1.6; }
const hurt = (n0) => { const n = Math.round(n0 * (1 - gear('armor') * .15) * RIDES[rideNow()].hit); for (const j of G.jobs) if (j.kind === 'gift' && j.cargo > 0) { j.cargo = Math.max(0, j.cargo - n); say(any(['Обережно, вантаж!', 'Щось дзенькнуло в кузові…']), true); } };

// ---------- ремонт ----------
function beginRepair() { if (paused || !G || G.repair || G.scope) return; if (!G.near) { if (G.pal) talk(G.pal); else if (G.pond) fishing(G.pond); return; } car.v = 0; held.turbo = false; if (G.near.favor) return favorStep(G.near); if (G.near.kind === 'tow') return hitch(G.near); if (G.near.kind === 'gift' || G.near.kind === 'haul' || G.near.calm && !G.coop && !G.near.joint) return done(G.near); if (G.near.kind === 'fire') return openScope('water', G.near); G.repair = {job: G.near, slips: 0, hits: Math.max(2, KINDS[G.near.kind][1] - (gear('tools') > 2 ? 1 : 0)), got: 0, p: 0, way: 1, lock: .25}; const job = G.near, name = G.race || job.joint ? '' : pickGame(job.kind); $('gRepair').classList.remove('mini', 'pal'); $('gRepair').classList.toggle('mem', name === 'bolts'); if (name === 'bolts') return recall(); if (name) return play(name, job, KINDS[job.kind][0], slips => done(job, slips)); zone(); $('gWhat').textContent = KINDS[G.near.kind][0]; $('gRepair').classList.add('on'); $('gRepair').classList.toggle('pal', !!G.near.joint); if (G.near.joint) jointView(); if (G.near.kind === 'cat') SND.meow(); }
function zone() { const R = G.repair, w = clamp(.2 + gear('tools') * .035 - hard() * .006, .13, .4); R.w = w; R.at = Math.random() * (1 - w); const [z] = $('gRepair').querySelector('.track').children; z.style.left = R.at * 100 + '%'; z.style.width = w * 100 + '%'; if (!R.job.joint) $('gDots').textContent = '⚡'.repeat(R.got) + '▫️'.repeat(R.hits - R.got); }
const GAMES = {line: ['bolts', 'wires'], box: ['panel', 'bolts'], hub: ['wires', 'panel'], tree: ['saw'], cat: ['lure']}; let lastGame = '';
function pickGame(kind) { const list = GAMES[kind]; if (!list) return ''; return lastGame = any(list.length > 1 ? list.filter(x => x !== lastGame) : list); }   // двічі поспіль те саме не випадає
function play(name, job, title, win) {
  const R = G.repair = {job, slips: 0, lock: 0}, box = $('gRepair'); car.v = 0; held.turbo = false; box.classList.remove('mem', 'gauge'); box.classList.add('on', 'mini'); box.classList.toggle('pal', !!job.side); $('gWhat').textContent = title; if (name === 'lure') SND.meow();
  R.play = MINIS[name]($('gMini'), {n: hard(), tools: gear('tools'), ok: () => { SND.hit(); buzz(); }, tip: t => set($('gMemTip'), t), beep: f => note(f, f * 1.05, .08, 'triangle', .09), bar: k => { box.classList.add('gauge'); $('gBar').style.width = k * 100 + '%'; },
    slip: t => { R.slips++; SND.miss(); buzz(true); if (!job.calm && job.full) job.time = Math.max(.5, job.time - job.full * .04); box.classList.add('bad'); setTimeout(() => box.classList.remove('bad'), 300); say(t, true); }, win: x => { if (G?.repair !== R) return; endRepair(); win(R.slips, x); }});
}
// ---------- електрика: запам'ятай, де спалахнули блискавки
let lastSet = '';
function recall() {   // 12 блискавок, щоразу інші місця; що далі зміна, то більше
  const R = G.repair, n = hard() < 6 ? 4 : hard() < 11 ? 5 : 6; let set; do set = Array.from({length: 12}, (_, i) => [Math.random(), i]).sort((a, b) => a[0] - b[0]).slice(0, n).map(x => x[1]); while ([...set].sort().join() === lastSet); lastSet = [...set].sort().join();
  R.mem = {set, found: [], wrong: [], t: 0, show: 3 + gear('tools') * .15, misses: 0, bot: 0}; $('gWhat').textContent = KINDS[R.job.kind][0]; $('gRepair').classList.add('on'); $('gRepair').classList.remove('pal'); memView();
}
function memView() {
  const m = G.repair.mem, up = m.t < m.show + .1 * m.set.length, lit = up ? m.set.filter((_, k) => m.t > k * .1) : m.found, key = [up, lit, m.wrong].join('|'); if (m.key === key) return; m.key = key; if (up && lit.length && m.seen !== lit.length) { m.seen = lit.length; note(500 + lit.length * 90, 560 + lit.length * 90, .07, 'triangle', .08); }
  [...$('gMem').children].forEach((c, i) => c.className = lit.includes(i) ? 'lit' : m.wrong.includes(i) ? 'no' : ''); $('gMem').classList.toggle('ask', !up); $('gMemTip').textContent = up ? 'Запам’ятай, де світяться' : `Де були блискавки? ${m.found.length} із ${m.set.length}`;
}
function guess(i) {
  const R = G?.repair, m = R?.mem; if (!m || paused || R.lock > 0 || !$('gMem').classList.contains('ask') || m.found.includes(i) || m.wrong.includes(i)) return;
  if (m.set.includes(i)) { m.found.push(i); SND.hit(); buzz(); memView(); if (m.found.length === m.set.length) { m.won = .35; R.lock = 9; } return; }
  m.wrong.push(i); R.slips++; SND.miss(); buzz(true); R.job.time = Math.max(.5, R.job.time - R.job.full * .04); $('gRepair').classList.add('bad'); setTimeout(() => $('gRepair').classList.remove('bad'), 300); memView(); if (++m.misses > 2) { say('Забулось? Дивись, ось нові!'); m.again = .7; R.lock = .8; } else say(any(['Бзз! Не тут!', 'Ні, поруч десь…', 'Мене аж струмом смикнуло!']));
}
function memStep(dt) {
  const R = G.repair, m = R.mem; m.t += dt; if (m.won && (m.won -= dt) <= 0) return done(R.job, R.slips); if (m.again && (m.again -= dt) <= 0) return recall(); memView();
  if (bot && $('gMem').classList.contains('ask') && R.lock < 0 && (m.bot += dt) > (bot === 'slow' ? .9 : .5)) { m.bot = 0; const left = m.set.filter(i => !m.found.includes(i)); guess(Math.random() < .08 ? Math.random() * 12 | 0 : left[0]); }
}
function strike() {
  const R = G?.repair; if (!R || R.mem || R.play || paused || R.lock > 0) return;
  if (R.p >= R.at - .012 && R.p <= R.at + R.w + .012) { R.got++; SND.hit(); buzz(); if (R.job.joint) { net.say('y', {k: R.job.joint}); zone(); R.lock = .28; return; } if (R.got >= R.hits) return done(R.job, R.slips); zone(); R.lock = .12; }
  else { SND.miss(); buzz(true); R.slips++; R.lock = .45; R.job.time = Math.max(.5, R.job.time - R.job.full * .05); $('gRepair').classList.add('bad'); setTimeout(() => $('gRepair').classList.remove('bad'), 300); say(any(['Бзз! Не туди!', 'Обережно, пальці!', 'Мене аж струмом смикнуло!'])); }
}
function endRepair() { G.repair = null; $('gRepair').classList.remove('on', 'bad', 'mini', 'mem', 'gauge'); $('gMini').replaceChildren(); }
function done(job, slips = 0) {
  if (G.coop) { net.say('f', {k: shared.k, i: job.node}); shared.done[job.node] = net.name; save.coopFixes++; }
  if (job.calm && !G.coop) {
    const p = places.find(q => q.job === job), at = {x: job.x, y: job.y}; p.beam.visible = false; job.fading = true; drop(job); G.next = .8; buzz();
    if (job.kind === 'food') return SND.coin();
    bowl.visible = true; bowl.position.copy(V(at.x, at.y)); cats.forEach((c, i) => { const a = i * 2.4, r = 1.5 + (i % 3) * .75; c.go = {x: at.x + Math.cos(a) * r, y: at.y + Math.sin(a) * r, cx: at.x, cy: at.y}; }); SND.meow(); SND.win();
    const pay = save.hungry ? (10 + 3 * cats.length) * double() : 0; save.hungry = false; if (pay) { gain(pay); save.meals++; medals(); } store(); return say(pay ? `Мур-р-р! Усі ситі, +${pay} монет` : 'Вони вже їли, але хто ж відмовиться від добавки', true);
  }
  const gift = job.kind === 'gift', base = Math.round((KINDS[job.kind][2] + 12 * (job.calm ? .6 : job.time / job.full) + (job.mine ? 10 : 0)) * (gift ? .2 + 1.3 * job.cargo / 100 : 1)), pay = Math.round(base * double() * (1 + save.luck * .08)); endRepair(); gain(pay); G.points += base; G.fixed++; save.fixed++;
  const p = places.find(q => q.job === job); p.beam.visible = p.cat.visible = p.fire.visible = false; job.fading = true; drop(job); SND.win();
  if (G.coop) setTimeout(syncStorm, 0); else if (G.dim) G.lit.push({x: job.x, y: job.y, r: 0, R: G.storm ? job.R : 330}); if (net.live && !G.coop) net.say('w');
  if (job.kind !== 'cat') thank(job);
  let text = job.kind === 'fire' ? any([`Загасили! Дім урятовано, +${pay} монет`, `Ні іскринки! +${pay}. Я теж трохи мокрий`]) : job.mine ? `Вдома світло! +${pay} монет. Хто хороший пес? Я!` : gift ? job.cargo > 99 ? `Довезли цілим! +${pay} монет і пиріжок` : `Привезли, хоч і пом'яте. +${pay}` : job.kind === 'hub' ? `Цей край світиться! +${pay} монет` : any([`Є світло! +${pay} монет`, `Вікна горять! +${pay}`, `Нам махають! +${pay} монет`]);
  if (job.kind === 'haul') { save.tows++; text = `Машина на СТО! +${pay} монет`; } if (job.kind === 'snow') { save.snows++; text = `Дорога чиста! +${pay} монет`; }
  if (job.kind === 'cat') { G.cats++; { save.cats++; const c = {n: NAMES[(save.cats * 7) % NAMES.length], c: Math.floor(Math.random() * FUR.length)}; if (save.shelter.length < 24) save.shelter.push(c); text = `Знайомся: ${c.n}! Житиме в нас. +${pay}`; } }
  say(text, true); if (job.kind === 'cat') task('cats'); else if (gift) { if (job.cargo > 99) { save.gifts++; task('gift'); } } else if (job.kind === 'fire') { save.fires++; task('fire'); } else { task('fix'); if (!slips) task('clean'); } learn({line: 10, tree: 12, cat: 12, box: 15, gift: 12, fire: 16, hub: 18, haul: 18, snow: 15}[job.kind] || 10); store();
}
function lose(job) {
  if (G.repair?.job === job) endRepair(); if (G.scope?.job === job) closeScope(); G.hearts--; G.points = Math.max(0, G.points - 10); const p = places.find(q => q.job === job); p.beam.visible = p.cat.visible = p.fire.visible = false; job.fading = true; drop(job); SND.bad(); buzz(true);
  say(job.kind === 'gift' ? 'Запізнилися з доставкою…' : job.kind === 'fire' ? 'Не встигли, догасила інша бригада' : `${job.name}: люди ${SEASON === 'winter' ? 'змерзли' : 'зачекалися'}, поїхала інша бригада`, true); if (G.hearts <= 0) finish(false);
}

// ---------- приціл: вода або кулемет ----------
const aim = {x: 0, y: 0, hold: false, seen: false};
function ignite(h, r, n) {   // вогники на стінах, які видно з дороги
  const P = h.poly, out = [], walls = []; P.forEach((a, i) => { const b = P[(i + 1) % P.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); const mx = r.x - (a[0] + b[0]) / 2, my = r.y - (a[1] + b[1]) / 2; if (L > 2) walls.push([a, b, L, ((b[1] - a[1]) * mx + (a[0] - b[0]) * my) / L / (Math.hypot(mx, my) || 1)]); });
  walls.sort((a, b) => b[3] - a[3]); while (walls.length > 1 && walls.at(-1)[3] < .6) walls.pop();
  const count = Math.min(10, 5 + Math.floor(n / 2)); for (let i = 0; i < count; i++) { const [a, b, L] = walls.length ? walls[i % walls.length] : [P[0], P[1], 1], t = .1 + Math.random() * .8, o = .25 / L; out.push({x: mix(a[0], b[0], t) + (b[1] - a[1]) * o, y: mix(a[1], b[1], t) + (a[0] - b[0]) * o, z: i % 3 === 2 ? 4 + Math.random() * .8 : .9 + Math.random() * 2, hp: 1, k: .8 + Math.random() * .5}); } return out;
}
function openScope(kind, job) {
  car.v = 0; held.turbo = false; G.scope = {kind, job, hot: 0, jam: 0, tick: 0, t: 0, yaw: view.yaw, pitch: kind === 'gun' ? .2 : -.05}; if (kind === 'water') G.scope.cam = clearView(job); aim.hold = false; aim.x = innerWidth / 2; aim.y = innerHeight * (kind === 'gun' ? .4 : .5);
  $('gScope').className = 'on ' + kind; $('g').classList.add('aiming'); set($('gTip'), kind === 'gun' ? 'Тримай приціл на шахеді' : 'Веди воду на вогники'); drops.visible = kind === 'water'; tracers.visible = kind === 'gun'; wetDrops.concat(shots).forEach(d => d.t = 9);
}
function clearView(job) {   // місце навпроти вогню, звідки його не затуляють ні дерева, ні хати
  const n = job.flames.length, x = job.flames.reduce((a, f) => a + f.x, 0) / n, y = job.flames.reduce((a, f) => a + f.y, 0) / n, base = Math.atan2(x - job.hx, y - job.hy), need = innerHeight > innerWidth ? 20 : 14; let pick = null;
  for (const k of [1, .85, .7, .55, .42]) for (const a of [0, .25, -.25, .5, -.5, .8, -.8, 1.05, -1.05]) { const R = need * k, s = Math.sin(base + a), c = Math.cos(base + a); let ok = true; for (let r = 1.6; r <= R + 1 && ok; r += .9) ok = !blocked(x + s * r, y + c * r, .5) && !world.leafy(x + s * r, y + c * r); if (ok) return {x: x + s * R, y: y + c * R, yaw: base + a + Math.PI}; }
  return {x: x + Math.sin(base) * 7, y: y + Math.cos(base) * 7, yaw: base + Math.PI, bad: true};
}
function closeScope() { if (G) G.scope = null; aim.hold = false; $('gScope').className = ''; $('g').classList.remove('aiming'); drops.visible = tracers.visible = false; }
function scopeStep(dt) {
  const S = G.scope, s = world.stick, on = (...k) => k.some(x => keys.has(x)) ? 1 : 0, gun = S.kind === 'gun'; S.t += dt; S.tick -= dt; S.jam = Math.max(0, S.jam - dt);
  aim.x = clamp(aim.x + (on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft') + s.x) * dt * 430, 20, innerWidth - 20); aim.y = clamp(aim.y + (on('KeyS', 'ArrowDown') - on('KeyW', 'ArrowUp') + s.y) * dt * 430, 60, innerHeight - 40);
  const fire = bot || aim.hold || keys.has('Space'), touch = matchMedia('(pointer: coarse)').matches ? 12 : 0, hit = (x, y, z, r) => { if (bot) return Math.random() < (bot === 'slow' ? .3 : .5); const p = world.project(x, y, z); return p && Math.hypot(p[0] - aim.x, p[1] - aim.y) < r; };
  if (gun) {
    const d = G.drone; if (!d || d.dead) { if (S.t > 1.5 && (!d || d.fall > 1.6)) closeScope(); return; }
    const far = Math.hypot(d.x - car.x, d.y - car.y); if (far > 690 && d.gone) { closeScope(); return; }
    S.hot = clamp(S.hot + (fire && !S.jam ? dt * (.34 - gear('gun') * .035) : -dt * .42), 0, 1); if (S.hot >= 1 && !S.jam) { S.jam = 1.6; say('Кулемет перегрівся, дай йому видихнути', true); }
    const near = hit(d.x, d.y, d.z, 34 + gear('gun') * 4 + touch + 2600 / Math.max(far, 60)); $('gScope').classList.toggle('lock', !!near && !bot);
    if (fire && !S.jam && S.tick <= 0) { S.tick = .1; SND.shot(); shoot(near ? d : null); if (near) { d.hp -= .5 + gear('gun') * .16; d.flash = .12; if (d.hp <= 0) downed(d); } }
  } else {
    const J = S.job, left = J.flames.filter(f => f.hp > 0); let any1 = false; left.forEach(f => { if (fire && hit(f.x, f.y, f.z, 36 + gear('pump') * 4 + touch)) { any1 = true; f.hp -= dt * (bot ? 1.6 : 1) * (.62 + gear('pump') * .2); if (f.hp <= 0) { f.hp = 0; SND.hit(); buzz(); } } else f.hp = Math.min(1, f.hp + dt * .1); });
    $('gScope').classList.toggle('lock', any1); if (fire && S.tick <= 0) { S.tick = .035; if (Math.random() < .25) SND.splash(); pour(J); } if (!left.length || left.every(f => f.hp <= 0)) { closeScope(); done(J); return; }
  }
  $('gHot').style.transform = `scaleX(${gun ? S.jam ? 1 : S.hot : 1 - S.job.flames.reduce((a, f) => a + f.hp, 0) / S.job.flames.length})`; $('gScope').classList.toggle('jam', S.jam > 0); $('gCross').style.transform = `translate(${aim.x}px,${aim.y}px) translate(-50%,-50%)`;
}
function pour(J) { const d = wetDrops.find(q => q.t > q.life || q.t >= 9); if (!d || bot) return; const {o, d: r} = world.ray(aim.x, aim.y), D = Math.hypot(J.hx - o.x, -J.hy - o.z), from = V(G.scope.cam.x + Math.cos(G.scope.cam.yaw) * .9, G.scope.cam.y - Math.sin(G.scope.cam.yaw) * .9, 1.5); d.a = from; d.b = o.clone().addScaledVector(r, D * .93).add(new THREE.Vector3((Math.random() - .5) * .8, (Math.random() - .5) * .8, (Math.random() - .5) * .8)); d.life = clamp(from.distanceTo(d.b) / 34, .18, .9); d.t = 0; }
function shoot(d) { if (bot) return; const q = shots.find(q => q.t > .22) || shots[0], {o, d: r} = world.ray(aim.x, aim.y); q.a = V(car.x, car.y, 3.4); q.b = d ? V(d.x, d.y, d.z) : o.clone().addScaledVector(r, 420); q.t = 0; }
// Шахед ніколи не влучає в село: не збили, то полетів далі
function launch() {
  const a = Math.random() * 6.283, side = (Math.random() < .5 ? -1 : 1) * (60 + Math.random() * 70); G.drones--; G.drone = {a, x: car.x - Math.sin(a) * 620 + Math.cos(a) * side, y: car.y - Math.cos(a) * 620 - Math.sin(a) * side, z: 85 + Math.random() * 25, hp: 13 + Math.min(level(), 14) * .9, t: 0, dead: false, fall: 0, flash: 0, gone: false}; drone.visible = true;
  say('Гав! Шахед над селом! Зупинись і тисни 🎯', true); SND.call();
}
function fly(dt) {
  const d = G.drone; if (!d) { if (G.drones > 0 && !G.repair && !G.scope && (G.nextDrone -= dt) <= 0) launch(); return; }
  d.t += dt; d.flash = Math.max(0, d.flash - dt);
  if (d.dead) { d.fall += dt; d.vz -= dt * 26; d.z = Math.max(1, d.z + d.vz * dt); d.x += Math.sin(d.a) * 26 * dt; d.y += Math.cos(d.a) * 26 * dt; if (d.fall > 2.6) { drone.visible = boom.visible = false; G.drone = null; G.nextDrone = 30 + Math.random() * 25; } return; }
  d.x += Math.sin(d.a) * 25 * dt + Math.cos(d.a) * Math.sin(d.t * 1.3) * 9 * dt; d.y += Math.cos(d.a) * 25 * dt - Math.sin(d.a) * Math.sin(d.t * 1.3) * 9 * dt; d.z += Math.cos(d.t * .9) * 5 * dt;
  const far = Math.hypot(d.x - car.x, d.y - car.y); d.gone = (d.x - car.x) * Math.sin(d.a) + (d.y - car.y) * Math.cos(d.a) > 0;
  if (d.gone && far > 700 || d.t > 75) { drone.visible = false; G.drone = null; G.nextDrone = 30 + Math.random() * 25; if (G.scope?.kind === 'gun') closeScope(); say('Полетів далі. Його зустрінуть інші', true); } else if (bot && !G.scope && !G.repair && far < 420) openScope('gun');
}
function downed(d) { d.dead = true; d.vz = 4; G.scope.t = 0; const pay = (22 + Math.min(level(), 12) * 2) * double(); gain(pay); save.drones++; SND.boom(); buzz(true); task('drone'); learn(15); store(); boom.visible = true; say(any([`Збито! +${pay} монет. Небо чисте`, `Є влучання! +${pay}. Упав у чистому полі`, `Мінус один! +${pay} монет`]), true); }

// ---------- їзда ----------
function control() {
  if (bot) return autopilot(); const on = (...k) => k.some(x => keys.has(x)) ? 1 : 0, s = world.stick;
  return {gas: clamp(on('KeyW', 'ArrowUp') - on('KeyS', 'ArrowDown') - (Math.abs(s.y) > .18 ? s.y * 1.25 : 0) + (Math.abs(s.x) > .55 && s.y < .25 ? .55 : 0), -1, 1), steer: clamp(on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft') + (Math.abs(s.x) > .12 ? s.x : 0), -1, 1), turbo: held.turbo || on('ShiftLeft', 'ShiftRight') > 0};
}
function autopilot() {   // лише для перевірки складності
  if (G.near) return {gas: car.v > 1 ? -1 : 0, steer: 0}; const p = G.path?.pts; if (!p || !G.pick) return {gas: 0, steer: 0};
  let need = 9 + Math.abs(car.v) * .55, x = car.x, y = car.y, aim = p.at(-1); for (let i = 1; i < p.length; i++) { const d = Math.hypot(p[i][0] - x, p[i][1] - y); if (d >= need) { aim = [mix(x, p[i][0], need / d), mix(y, p[i][1], need / d)]; break; } need -= d; [x, y] = p[i]; }
  const a = turn(Math.atan2(aim[0] - car.x, aim[1] - car.y) - car.yaw), close = Math.hypot(G.pick.x - car.x, G.pick.y - car.y); G.lost = Math.abs(a) > 1.1 ? (G.lost || 0) + 1 / 30 : 0; if (G.lost > 2.5) G.back = 1.6, G.lost = 0; if (G.back > 0) { G.back -= 1 / 30; return {gas: -1, steer: -Math.sign(a), turbo: false}; } return {gas: close < 26 && car.v > 7 || Math.abs(a) > .5 && car.v > 9 ? -1 : bot === 'slow' ? .6 : 1, steer: clamp(a * 2.2, -1, 1), turbo: false};
}
function ride(dt) {
  const c = G.repair || G.scope || G.hold ? {gas: 0, steer: 0, turbo: false} : control(), r = road(car.x, car.y), hard = r && r.d < r.e.w / 2 + 1.6; G.road = r;
  const soft = k => 1 - Math.exp(-dt * k); car.st = mix(car.st || 0, c.steer, soft(9)); car.grip = mix(car.grip ?? 1, hard ? 1 : 0, soft(4));   // кермо й дорога змінюються плавно
  const fast = c.turbo && G.nitro > 0 && car.v > 2; if (fast) G.nitro = Math.max(0, G.nitro - dt * .3 / (1 + gear('tank') * .3));
  const rd = RIDES[rideNow()], top = (17 + gear('motor') * 2.4) * rd.top * mix(Math.max(rd.field, .45 + gear('tyres') * .08), 1, car.grip) * (fast ? 1.5 : 1);
  if (c.gas > .05) { if (car.v < top * Math.max(.5, c.gas)) car.v += dt * (car.v < 0 ? 24 : ((9 + gear('motor')) * rd.push + (fast ? 9 : 0)) * c.gas); } else if (c.gas < -.05) car.v = car.v > .5 ? car.v - dt * 24 : Math.max(-6, car.v - dt * 7); else car.v *= Math.exp(-dt * .9);
  if (car.v > top) car.v = Math.max(top, car.v - dt * 16);
  if (G.repair || G.scope) car.v *= Math.exp(-dt * 8);
  let want = car.st * rd.turn * (1.9 + gear('tyres') * .08) * clamp(car.v / 6, -1, 1) * (1 - .32 * clamp(car.v / 34, 0, 1));
  if (hard && Math.abs(c.steer) < .1 && car.v > 3) { const q = road(car.x + Math.sin(car.yaw) * (4 + car.v * .35), car.y + Math.cos(car.yaw) * (4 + car.v * .35)) || r, a = nodes[q.e.a], b = nodes[q.e.b]; let d = turn(Math.atan2(b.x - a.x, b.y - a.y) - car.yaw); if (Math.abs(d) > Math.PI / 2) d = turn(d + Math.PI); if (Math.abs(d) < .55) want += d * 1.9; }   // легка допомога: дивиться трохи вперед і тримає вздовж вулиці
  car.w = mix(car.w || 0, want, soft(11)); car.yaw += car.w * dt;
  car.dir += turn(car.yaw - car.dir) * (1 - Math.exp(-dt * (5.5 + gear('tyres') * 1.2)));
  const x = clamp(car.x + Math.sin(car.dir) * car.v * dt, -2400, 3000), y = clamp(car.y + Math.cos(car.dir) * car.v * dt, -1900, 3400), side = Math.sign(car.v) || 1, nose = [x + Math.sin(car.yaw) * 1.7 * side, y + Math.cos(car.yaw) * 1.7 * side];
  if (blocked(...nose, .8) && !blocked(car.x + Math.sin(car.yaw) * 1.7 * side, car.y + Math.cos(car.yaw) * 1.7 * side, .8) || blocked(x, y, .9) && !blocked(car.x, car.y, .9)) { if (Math.abs(car.v) > 5) { SND.bump(); buzz(true); car.shake = .5; hurt(25); say(any(['Ай! Це був чийсь паркан', 'Дім нас не пропустить', 'Я все бачу, водію…'])); } if (!blocked(x, car.y, .9)) car.x = x; else if (!blocked(car.x, y, .9)) car.y = y; car.v = Math.abs(car.v) > 5 ? car.v * -.22 : car.v * .4; }
  else { car.x = x; car.y = y; }
  G.stuck = Math.abs(c.gas) > .3 && Math.hypot(car.x - (G.from?.[0] ?? 1e9), car.y - (G.from?.[1] ?? 1e9)) < 2.5 ? (G.stuck || 0) + dt : 0; if (!G.stuck) G.from = [car.x, car.y];
  if (G.stuck > 2.5 && !G.repair) {   // застрягли: повертаємо на дорогу носом до виклику
    const s = road(car.x, car.y, true); G.stuck = 0; if (s) { Object.assign(car, {x: s.x, y: s.y, v: 0}); const p = G.pick && route(G.pick, s.x, s.y).pts.find(q => Math.hypot(q[0] - s.x, q[1] - s.y) > 1); if (p) car.yaw = car.dir = Math.atan2(p[0] - s.x, p[1] - s.y); say('Підштовхнули! Їдемо далі', true); }
  }
  if (!hard && wet(car.x, car.y) || blocked(car.x, car.y, .2)) { const s = road(car.x, car.y, true) || road(G.safe[0], G.safe[1], true); if (s) { Object.assign(car, {x: s.x, y: s.y, v: 0}); const a = nodes[s.e.a], b = nodes[s.e.b]; car.yaw = car.dir = Math.atan2(b.x - a.x, b.y - a.y); say('Буль! Плавати я вмію, а машина ні', true); SND.bump(); } } else if (hard) G.safe = [car.x, car.y];
  for (const o of world.cars) { const p = o.g.position, dx = car.x - p.x, dy = car.y + p.z, d = Math.hypot(dx, dy); if (d < 3.4 && d > .01) { car.x += dx / d * (3.4 - d); car.y += dy / d * (3.4 - d); if (Math.abs(car.v) > 4) { car.v *= .35; car.shake = .4; SND.bump(); hurt(25); say('Вибачте! Ми поспішаємо!'); } } }
}
function horn() { if (paused || !G) return; SND.horn(); net.say('h'); cats.forEach(c => { if (Math.hypot(c.x - car.x, c.y - car.y) < 40) c.hop = 1 + Math.random() * .5; }); const d = Math.hypot(G.flock.x - car.x, G.flock.y - car.y); if (d < 45 && !G.flock.done) { G.flock.done = true; scare(); const pay = 3 * double(); gain(pay); task('horn'); say(`Гуси розбіглися. +${pay} монети за ввічливість`, true); } }
const scare = () => { SND.goose(); G.geese.forEach(g => { g.run = 3 + Math.random(); const r = Math.atan2(g.x - car.x, g.y - car.y) + (Math.random() - .5) * 1.4; g.a = r; }); };
function animals(dt) {
  let hit = false; for (const g of G.geese) { const d = Math.hypot(g.x - car.x, g.y - car.y); if (g.run > 0) { g.run -= dt; g.hop += dt * 14; g.x += Math.sin(g.a) * 8 * dt; g.y += Math.cos(g.a) * 8 * dt; } else { g.a += (Math.random() - .5) * dt * 3; g.x += Math.sin(g.a) * .5 * dt; g.y += Math.cos(g.a) * .5 * dt; if (d < 5 + Math.abs(car.v) * .18 && Math.abs(car.v) > 2) hit = true; } }
  G.woof = Math.max(0, (G.woof || 0) - dt); if (gear('bark') && !G.flock.done && !G.woof && Math.abs(car.v) > 3 && Math.hypot(G.flock.x - car.x, G.flock.y - car.y) < 16 + gear('bark') * 5) { G.woof = 62 - gear('bark') * 10; G.flock.done = true; hit = false; scare(); SND.bark(); say('ГАВ! Дорогу аварійній!', true); }
  if (hit && !G.flock.done) { G.flock.done = true; G.geeseHit++; scare(); hurt(15); car.v *= .35; const pay = Math.min(5, save.coins); save.coins -= pay; say(`Га-га-га! Гуси образилися: −${pay} монет. Сигналь їм здалеку!`, true); }
  if (Math.hypot(G.flock.x - car.x, G.flock.y - car.y) > 480 || G.flock.done && G.geese.every(g => g.run <= 0) && Math.hypot(G.flock.x - car.x, G.flock.y - car.y) > 150) flock();
  G.fruit.forEach((f, i) => { const d = Math.hypot(f.x - car.x, f.y - car.y); const grab = 3.4 + gear('nose') * .5; if (gear('nose') && d < 6 + gear('nose') * 3.2 && d > 1) { const pull = dt * (8 + Math.abs(car.v)); f.x += (car.x - f.x) / d * pull; f.y += (car.y - f.y) / d * pull; } if (d < grab) { gain(double()); task('fruit'); G.nitro = Math.min(1, G.nitro + .22); SND.coin(); G.fruit[i] = dropFruit(150); } else if (d > 800) G.fruit[i] = dropFruit(150); });
}
function step(dt) {
  if (G.finale > 0) { if ((G.finale -= dt) <= 0) G.coop ? stormEnd(true) : finish(true); return; }
  if (G.coop) { const s = stormNow(); G.clock = s.left; if (!s.on || shared && shared.k !== s.k) return stormEnd(false); }
  if (G.race) { const left = G.race.at - net.now(); G.hold = left > 0; if (G.hold) { car.v = 0; const n = Math.ceil(left / 1000); if (n !== G.count) { G.count = n; if (n <= 3) { toastAt = 0; say(n + '…', true); note(520, 520, .14, 'square', .06); } } } else if (G.count) { G.count = 0; say('Руш! 🏁', true); note(880, 880, .4, 'square', .07); }
    if (!G.hold && G.pick && Math.hypot(G.pick.spot.x - car.x, G.pick.spot.y - car.y) < 15) { race.mine = Math.round(-left); if (!save.raceBest || race.mine < save.raceBest) save.raceBest = race.mine; save.races++; G.over = true; paused = true; hush(); net.say('z', {ms: race.mine}); gain(20); learn(20); store(); SND.win(); return raceCard(); } }
  G.t += dt; ride(dt); animals(dt); workers(dt); if (!G || G.over) return; fly(dt); if (G.scope) { scopeStep(dt); if (!G || G.over) return; } hints();
  const peek = G.repair?.play ? G.repair.play.peek || G.repair.job.side : G.repair?.mem && !$('gMem').classList.contains('ask'); for (const j of [...G.jobs]) { if (!j.calm && !peek) j.time -= dt * (G.scope ? G.scope.kind === 'gun' ? 0 : .5 : G.repair?.job === j ? .5 : G.repair?.job.joint ? .1 : j.kind !== 'haul' && G.jobs.some(q => q.kind === 'haul') ? .5 : 1); if (j.time <= 0) lose(j); if (!G || G.over) return; }
  const near = G.jobs.find(j => j.kind !== 'snow' && Math.hypot(j.x - car.x, j.y - car.y) < 17) || null; G.near = near && !G.race && !G.scope && Math.abs(car.v) < 11 ? near : null;
  if (G.repair?.play) G.repair.play.step(dt, bot); else if (G.repair?.mem) { G.repair.lock -= dt; memStep(dt); } else if (G.repair) { const R = G.repair; R.lock -= dt; R.p += R.way * dt * (.62 + Math.min(R.got, 4) * .1 + hard() * .02); if (R.p > 1) { R.p = 1; R.way = -1; } if (R.p < 0) { R.p = 0; R.way = 1; } if (bot && R.lock < 0 && Math.abs(R.p - R.at - R.w / 2) < R.w * (bot === 'slow' ? .7 : .4) && Math.random() < .25) strike(); } else if (bot && G.near && !G.scope) beginRepair();
  if (G.path && G.road) { G.path.pts[0] = [car.x, car.y]; if (G.path.pts.length > 2) G.path.pts[1] = [G.road.x + Math.sin(car.yaw) * 2, G.road.y + Math.cos(car.yaw) * 2]; drawRoute(G.path.pts); }
  if ((G.tick += dt) > .25) { G.tick = 0; if (G.pick) { G.path = route(G.pick, car.x, car.y); drawRoute(G.path.pts); G.path.len = Math.round(G.path.len); } else { G.path = null; drawRoute([]); } }
  const many = G.storm ? 1 : level() > 5 ? 3 : level() > 2 ? 2 : 1;
  const busy = G.jobs.filter(j => !j.joint && !j.favor).length; if (G.race || G.coop) {} else if (G.free) { if (G.left > 0 && !G.jobs.length && (G.next -= dt) <= 0) addJob(); } else if (G.scope) {} else if (!busy && G.left <= 0 && (G.pick?.joint || G.pick?.favor || G.repair)) {} else if (!busy && G.left <= 0) { if (G.storm && !G.lit.all) { G.lit.all = true; G.lit.push({x: car.x, y: car.y, r: 0, R: 6000}); G.finale = 6.5; car.v = 0; SND.win(); say('Дивись! Усе село світиться!', true); return; } if ((G.next -= dt) <= -1) return finish(true); } else if (G.left > 0 && (!busy || busy < many && G.t > (G.last || 0) + 20) && (G.next -= dt) <= 0) { addJob(); G.last = G.t; }
  volt.wait -= dt; if (volt.t > 0 && (volt.t -= dt) <= 0) $('gVolt').classList.remove('on');
  if (G.t > 12 && Math.random() < dt * .02) say(any(['Люблю, коли вікно відкрите!', 'А в когось вечеря… чуєш запах?', 'Якщо що, я сторожу ізоленту', 'Кийлів вночі гарний, правда?', `${big(FR[1])} не лише гарні, вони ще й для турбо`, 'Праворуч була калюжа. Просто кажу']));
}

// ---------- підказки в дорозі замість довгої інструкції ----------
function hints() {
  if (save.fixed > 1 || G.free || G.race) return; const H = G.hints, touch = matchMedia('(pointer: coarse)').matches, once = (k, text) => { if (!H[k] && volt.t <= 0) { H[k] = true; say(text, true); } };
  if (G.t > 3 && Math.abs(car.v) < 1 && !G.near) once('go', touch ? 'Тягни джойстик угору, і поїдемо' : 'Тисни W або стрілку вгору, і поїдемо'); if (G.t > 6 && car.v > 4) once('way', 'Їдь жовтою смугою, я покажу'); if (G.near) once('fix', 'Приїхали! Тисни «Лагодити»');
  if (!G.flock.done && Math.hypot(G.flock.x - car.x, G.flock.y - car.y) < 55) once('geese', 'Гуси попереду! Сигналь 📯');
}

// ---------- картки ----------
function card(html, buttons = [], look = '') { const box = $('gCard').firstElementChild; box.innerHTML = html; if (buttons.length) { const bar = document.createElement('div'); bar.className = 'bar'; buttons.forEach(([t, f], i) => { const b = document.createElement('button'); b.textContent = t; if (!i) b.className = 'main'; b.onclick = () => { wake(); f(b); }; bar.append(b); }); box.append(bar); } $('gCard').className = 'show ' + look; $('g').classList.add('idle'); }
const hide = () => { $('gCard').className = ''; $('g').classList.remove('idle'); };
const on = (id, f) => { const b = $(id); if (b) b.onclick = () => { wake(); f(b); }; };
const go = mode => { hide(); newShift(mode?.free || mode?.coop || mode?.race ? mode : {}); paused = false; draw(); };
const hush = () => { if (motor) motor.g.gain.value = 0; };
const sound = () => { save.sound = !save.sound; store(); save.sound ? wake() : hush(); };
const corner = back => `<div class="corner"><button id="mSound" aria-label="Звук">${save.sound ? '🔊' : '🔇'}</button><button id="mOut" aria-label="${back ? 'Назад' : 'Вийти з гри'}">${back ? '‹' : '✕'}</button></div>`;
const wire = (again, out) => { on('mSound', () => { sound(); again(); }); on('mOut', out); };

const OPENS = [['mGarage', '🧰', 'Гараж'], ['mFolk', '👵', 'Сусіди'], ['mCats', '🐈', 'Коти'], ['mRod', '🎣', 'Рибалка'], ['mOnline', '👥', 'Онлайн'], ['mIdea', '💬', 'Ідея'], ['mMedals', '🏅', 'Очівки'], ['mHelp', '❔', 'Як грати']];
function menu() {
  paused = true; hush(); newShift({menu: true}); const d = daily(), A = world.ahead(), B0 = progress(village.sum), storm = save.shift % 5 === 0;
  medals(); store(); const lv = rank(), part = clamp((save.xp - need(lv)) / (need(lv + 1) - need(lv)), 0, 1), ch = chapter(save.shift);
  card(`${corner()}<h2>Аварійна бригада</h2>
    <div class="stats"><span><b>${save.shift}</b>зміна</span><span><b>${save.coins}</b>монет</span><span><b>${save.cats}</b>${save.shelter.length && save.hungry ? 'котів 🥫' : 'котів'}</span></div>
    <div class="rank"><span>${save.legend ? '🏆 ' : '⭐ '}Рівень ${lv} · ${title(lv)}</span><i><u style="width:${part * 100}%"></u></i></div>
    <p class="small where">${save.shift > 100 ? 'Легенда Кийлова. Далі лише за покликом серця' : `Розділ ${ch + 1}: ${CHAPTERS[ch][0]} · до Легенди ${101 - save.shift}`}</p>${A?.off ? `<p class="small where"><b>🌑 За графіком темно до ${A.at} · монети ×2</b></p>` : A?.at ? `<p class="small where">💡 Темна година о ${A.at}: монети ×2</p>` : ''}
    <div class="duo"><button id="mToday"><b>${d.chest ? '✅' : '🎁'} Завдання дня</b><small>${d.chest ? 'Скриню відкрито' : `Виконано ${d.list.filter(t => t.done).length} із 3`}</small></button><button id="mBuild"><b>🏡 Відбудова</b><small>${B0.now ? `${B0.now.icon} ${Math.floor(B0.part * 100)}%` : 'Усе збудовано'}</small></button></div>
    <button class="main wide" id="mGo">${storm ? '⛈ Велика буря' : 'Поїхали!'}</button>
    <div class="four six">${OPENS.map(([id, icon, name]) => `<button id="${id}">${icon}<span${id === 'mOnline' ? ' id="mOnlineN"' : ''}>${id === 'mMedals' ? `${save.medals.length}/${MEDALS.length}` : name}</span></button>`).join('')}</div>`, [], 'low');
  on('mPet', () => garage('pet')); on('mMedals', medalsView); on('mIdea', idea); on('mOnline', onlineCard); onlineBadge(); onlineReady.then(online);
  wire(menu, exit); on('mToday', todayCard); on('mBuild', () => buildCard()); on('mGo', () => go()); on('mGarage', () => garage()); on('mCats', shelter); on('mFolk', folkCard); on('mRod', goFish); on('mHelp', help);
}
function idea() {   // пише боту, а бот передає власникові
  const url = 'https://t.me/Kyiliv_svitlo_bot?start=idea', tg = window.Telegram?.WebApp; if (tg?.initData) { tg.openTelegramLink(url); tg.close?.(); } else window.open(url, '_blank', 'noopener');
}
function help() {
  const touch = matchMedia('(pointer: coarse)').matches;
  card(`${corner(1)}<h2>Як грати</h2><dl><dt>🕹</dt><dd>${touch ? 'Джойстик: угору газ, убік поворот, униз гальма' : 'Кермо: W A S D, стрілки або джойстик мишею'}</dd><dt>🔧</dt><dd>Зупинись біля стовпа й лагодь${touch ? '' : ' (пробіл)'}. Міні-гра щоразу підкаже, що робити</dd><dt>👵</dt><dd>Сусіди просять дрібниць і смачно дякують</dd><dt>🎣</dt><dd>Зупинись біля містка й рибаль. Час викликів стоїть</dd><dt>🚜</dt><dd>У гаражі є мотоцикл, трактор і снігоприбиральна</dd><dt>📯</dt><dd>Сигналь гусям здалеку${touch ? '' : ' (H)'}</dd><dt>🚀</dt><dd>Турбо${touch ? '' : ' (Shift)'} заряджають ${FR[1]}</dd><dt>📦</dt><dd>Вантаж вези без ударів</dd><dt>🔥</dt><dd>На пожежі веди приціл і тримай${touch ? ' палець' : ' кнопку миші'}</dd><dt>🎯</dt><dd>Почув про шахед? Зупинись і збий${touch ? '' : ' (G)'}</dd><dt>⛈</dt><dd>Кожна п'ята зміна: велика буря</dd></dl><p class="small">Темрява в грі йде за графіком черги 2.2, а не за реальним станом світла.</p>`, [['Зрозуміло', menu], [world.quality() ? '✨ Графіка: краса' : '⚡ Графіка: швидкість', () => { world.quality(!world.quality()); help(); }]]); wire(help, menu);
}
function garage(tab = 'parts') {
  paused = true; if (!G?.menu) newShift({menu: true}); G.close = tab === 'pet'; if (tab === 'pet') G.orbit = car.yaw - 2.35; const keep = $('gCard').firstElementChild.scrollTop; card(`${corner(1)}<h2>Гараж</h2><p class="purse">${save.coins} монет${save.drones ? ` · збито шахедів: ${save.drones}` : ''}</p><div class="tabs"><button id="tRide" aria-pressed="${tab === 'ride'}">Транспорт</button><button id="tParts" aria-pressed="${tab === 'parts'}">Деталі</button><button id="tPet" aria-pressed="${tab === 'pet'}">Вольт</button><button id="tLook" aria-pressed="${tab === 'look'}">Вигляд</button></div><div class="shop"></div>`, [], 'low tallish'); wire(() => garage(tab), menu); on('tParts', () => garage('parts')); on('tRide', () => garage('ride')); on('tPet', () => garage('pet')); on('tLook', () => garage('look'));
  const list = $('gCard').querySelector('.shop'), line = (html, btn) => { const d = document.createElement('div'); d.innerHTML = `<span>${html}</span>`; d.append(...[btn].flat()); list.append(d); }, buy = n => { if (save.coins < n) return false; save.coins -= n; SND.win(); return true; };
  if (tab === 'ride') RIDES.forEach((q, i) => { const has = !i || save.own.includes('ride' + i), b = document.createElement('button'), now = save.ride === i; b.textContent = now ? 'Їдемо' : has ? 'Обрати' : `${q.cost} 🟡`; b.disabled = now || !has && save.coins < q.cost; if (now) b.className = 'main'; b.onclick = () => { wake(); if (!has) { if (!buy(q.cost)) return; save.own.push('ride' + i); } save.ride = i; if (net.me) net.me.r = i; medals(); store(); dress(); garage('ride'); }; line(`<b>${q.icon} ${q.name}</b><small>${q.what}</small>`, b); });
  else if (tab !== 'look') for (const [k, [name, what]] of Object.entries(tab === 'pet' ? PET : UP)) { const b = document.createElement('button'), n = save[k], max = n >= PRICE.length; b.textContent = max ? 'Є все' : `${PRICE[n]} 🟡`; b.disabled = max || save.coins < PRICE[n]; b.onclick = () => { wake(); if (buy(PRICE[n])) { save[k]++; medals(); store(); dress(); garage(tab); } }; line(`<b>${name}</b> <i class="dots">${'●'.repeat(n)}${'○'.repeat(PRICE.length - n)}</i><small>${what}</small>`, b); }
  else {
    const pickers = (title, kind, items) => { const t = document.createElement('div'); t.className = 'picks'; items.forEach(([name, val, cost, lock], i) => { const id = kind + i, has = save.own.includes(id), b = document.createElement('button'); b.setAttribute('aria-pressed', save.look[kind] === i); b.disabled = !has && (!!lock || save.coins < cost); b.innerHTML = `${kind === 'paint' ? `<em style="background:#${val.toString(16).padStart(6, '0')}"></em>` : ''}${name}${has ? '' : lock ? `<small>🔒 ${lock} змін</small>` : `<small>${cost} 🟡</small>`}`; b.onclick = () => { wake(); if (!has) { if (!buy(cost)) return; save.own.push(id); } save.look[kind] = i; store(); dress(); garage('look'); }; t.append(b); }); const h = document.createElement('b'); h.textContent = title; list.append(h, t); };
    pickers('Колір', 'paint', PAINT); pickers('Мигалка', 'light', LIGHT); pickers('Вольт', 'hat', HAT);
    const has = save.own.includes('garland'), b = document.createElement('button'); b.textContent = has ? save.look.garland ? 'Зняти' : 'Одягти' : `${GARLAND} 🟡`; b.disabled = !has && save.coins < GARLAND; b.onclick = () => { wake(); if (!has) { if (!buy(GARLAND)) return; save.own.push('garland'); } save.look.garland = !save.look.garland; store(); dress(); garage('look'); }; line('<b>🎄 Гірлянда</b>', b);
  }
  $('gCard').firstElementChild.scrollTop = keep;
}
function medalsView() {
  card(`${corner(1)}<h2>Очівки ${save.medals.length}/${MEDALS.length}</h2>${save.legend ? '<button class="wide" id="mPaper">🏆 Моя грамота</button>' : ''}<div class="medals">${[...MEDALS].sort((a, b) => save.medals.includes(b[0]) - save.medals.includes(a[0])).map(([id, icon, name, text, , pay]) => { const has = save.medals.includes(id); return `<div class="${has ? 'has' : ''}"><em>${has ? icon : '🔒'}</em><span><b>${name}</b><small>${text}${!has && pay ? ` · +${pay}` : ''}</small></span></div>`; }).join('')}</div>`, [], 'low tallish'); wire(medalsView, menu); on('mPaper', legend);
}
function paper() {   // грамота легенди
  const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = 900; c.height = 1180; const g = x.createLinearGradient(0, 0, 0, 1180); g.addColorStop(0, '#1b2547'); g.addColorStop(1, '#0c1226'); x.fillStyle = g; x.fillRect(0, 0, 900, 1180); x.strokeStyle = '#ffc93c'; x.lineWidth = 12; x.strokeRect(34, 34, 832, 1112); x.lineWidth = 3; x.strokeRect(56, 56, 788, 1068); x.textAlign = 'center';
  const T = (t, size, y, col, w = 700) => { x.font = `${w} ${size}px system-ui,-apple-system,"Segoe UI",Roboto,sans-serif`; x.fillStyle = col; x.fillText(t, 450, y, 760); }; T('ГРАМОТА', 92, 190, '#ffc93c', 800); T('Аварійна бригада Кийлова', 38, 250, '#c3cde0', 500); T('🐶', 200, 480, '#fff'); T('🏆', 90, 590, '#fff'); T('Легенда Кийлова', 76, 690, '#ffffff', 800); T('100 змін на варті світла', 42, 750, '#ffe08a', 500);
  [[`Викликів виконано: ${save.fixed}`, 850], [`Котів урятовано: ${save.cats}`, 905], [`Пожеж загашено: ${save.fires} · шахедів збито: ${save.drones}`, 960]].forEach(([t, y]) => T(t, 36, y, '#dfe6f3', 500)); T(`Вольт засвідчує особисто 🐾  ${new Date().toLocaleDateString('uk-UA')}`, 32, 1065, '#aab6cd', 500); return c.toDataURL('image/png');
}
function legend() {
  card(`<h2>🏆 Легенда Кийлова!</h2><p>Сто змін. Село світиться завдяки тобі.</p><img class="paper" alt="Грамота: Легенда Кийлова, 100 змін" src="${paper()}"><ul><li>Золота машина й корона для Вольта</li><li>Золотий пам'ятник Вольту біля дому</li><li>+1000 монет</li></ul><p class="small">Затримай палець на грамоті, щоб зберегти її.</p>`, [['Меню', menu]]);
}
function shelter() {
  card(`${corner(1)}<h2>Котячий притулок</h2>${save.shelter.length ? `<p>Вони живуть біля ${world.mark() ? 'твого дому' : 'притулку в селі'}. ${save.hungry ? 'Зараз голодні.' : 'Ситі до наступної зміни.'}</p><div class="cats">${save.shelter.map(c => `<span><em style="background:#${FUR[c.c % FUR.length].toString(16).padStart(6, '0')}"></em>${NAMES.includes(c.n) ? c.n : 'Кіт'}</span>`).join('')}</div>` : '<p>Поки нікого. Шукай виклики «Кіт на стовпі».</p>'}`, save.shelter.length ? [[save.hungry ? '🥫 Нагодувати котів' : 'Привезти добавки', () => go({free: true, feed: true})], ['Просто в гості', () => go({free: true})], ...(save.fish ? [[`🐟 Дати рибу (${save.fish})`, () => go({free: true, treat: true})]] : []), ['🎣 На риболовлю', () => goFish()]] : [['Шукати котів', () => go()], ['🎣 На риболовлю', () => goFish()]]); wire(shelter, menu);
}
function finish(good) {
  if (good && !G.geeseHit) { task('polite'); save.politeDone++; } G.over = true; paused = true; endRepair(); closeScope(); hush();
  const storm = G.storm && good; if (good) { if (storm) { gain(60); save.storms++; } save.shift++; save.hungry = true; learn(storm ? 70 : 35); if ((save.shift - 1) % 10 === 0) { const c = (save.shift - 1) / 10; if (c <= 10) { save.coins += c * 50; toast('📖', `Розділ ${c} пройдено`, `+${c * 50} монет`); } } for (const i of [6, 7, 8]) if (save.shift > PAINT[i][3] && !save.own.includes('paint' + i)) { save.own.push('paint' + i); toast('🎨', `${PAINT[i][0]} фарба`, 'Відкрито в гаражі'); } medals(); if (save.shift > 100 && !save.legend) { save.legend = true; save.coins += 1000; if (!save.own.includes('hat3')) save.own.push('hat3'); save.look.paint = 8; save.look.hat = 3; store(); dress(); return legend(); } } store();
  card(`<h2>${storm ? '🌟 Село сяє!' : good ? '🎉 Зміну закрито!' : '🥶 Не встигли'}</h2><p>${storm ? 'Бурю подолано. Премія за героїзм: +60.' : good ? 'Вольт отримує кісточку.' : 'Зароблене лишається, спробуй ще.'}</p><div class="stats"><span><b>${G.fixed}/${G.total}</b>виклики</span><span><b>+${G.earned}</b>монет</span><span><b>${G.cats}</b>котів</span></div>`, [[good ? 'Наступна зміна' : 'Ще раз', () => go()], ['Гараж', () => garage()], ['Меню', menu]]);
}
function pause() { if (paused || !G || G.over) return; paused = true; hush(); const show = () => { card(`<div class="corner"><button id="mSound" aria-label="Звук">${save.sound ? '🔊' : '🔇'}</button></div><h2>${G.free && !G.see ? G.title || 'У гостях у котів' : 'Пауза'}</h2>`, [['Їдемо далі', () => { hide(); paused = false; }], ['Меню', menu]]); on('mSound', () => { sound(); show(); }); }; show(); }
function exit() { paused = true; net.stop(); closeScope(); G = null; hide(); endRepairView(); hush(); group.visible = false; U.cut.value.forEach(c => c.z = 0); places.forEach(p => p.pin.style.display = 'none'); tags.forEach(t => t.style.display = 'none'); world.leave(); }
const endRepairView = () => $('gRepair').classList.remove('on', 'bad');

// ---------- показ ----------
const set = (e, v) => { if (e.textContent !== v) e.textContent = v; };
function jobsView() { const box = $('gJobs'); box.replaceChildren(...G.jobs.map(j => { const b = document.createElement('button'), s = document.createElement('small'), i = document.createElement('i'); b.append(ICON[j.kind] + ' ' + (j.mine ? '🏠 ' : '') + j.name, s, i); b.setAttribute('aria-pressed', G.pick === j); b.onclick = () => pickJob(j); j.ui = {s, i}; return b; })); }
function draw() {
  const m = double(); set($('gShift'), G.coop ? `Буря ${shared ? shared.done.filter(Boolean).length + '/' + shared.done.length : ''} · ${clock(G.clock || 0)}` : G.race ? G.hold ? `Старт за ${Math.ceil((G.race.at - net.now()) / 1000)}` : `🏁 ${((net.now() - G.race.at) / 1000).toFixed(1)} с` : G.free ? G.see ? 'Відбудова' : G.title || 'Притулок' : `${G.storm ? 'Буря' : 'Зміна ' + level()} · ще ${G.left + G.jobs.length}`); set($('gHearts'), G.free || G.coop || G.race ? '' : '❤️'.repeat(Math.max(0, G.hearts)) + '🖤'.repeat(3 - Math.max(0, G.hearts))); set($('gCoins'), `${save.coins} 🟡${m > 1 ? ' ×2' : ''}`); $('gCoins').classList.toggle('x2', m > 1);
  for (const j of G.jobs) if (j.ui) { const k = clamp(j.time / j.full, 0, 1); set(j.ui.s, j.calm ? `${j.joint && joint?.k === j.joint ? `${joint.got}/${joint.need} · ` : ''}${Math.round((G.pick === j && G.path ? G.path.len : Math.hypot(j.x - car.x, j.y - car.y)) / 10) * 10} м` : `${j.kind === 'gift' ? `📦 ${j.cargo}% · ` : ''}${Math.ceil(j.time)} с${G.pick === j && G.path ? ` · ${Math.round(G.path.len / 10) * 10} м` : ''}`); j.ui.i.style.transform = `scaleX(${k})`; j.ui.i.style.background = k > .5 ? '#ff9a4d' : k > .25 ? '#e5483d' : '#7cc4ff'; }
  const sp = $('gSpeed'); if (!sp.firstChild) sp.append('', document.createElement('small')); set(sp.firstChild, `${Math.round(Math.abs(car.v) * 3.6)} км/год`); set(sp.lastChild, G.road?.d < 25 && G.road.e.name || 'Без дороги');
  $('gTurbo').style.setProperty('--n', G.nitro * 100 + '%'); $('gFix').classList.toggle('on', !!(G.near || G.pal || G.pond) && !G.repair && !G.scope); if (!G.near && (G.pal || G.pond)) set($('gFix'), G.pal ? `${G.pal.icon} Поговорити` : '🎣 Порибалити'); { const d = G.drone, ok = d && !d.dead && !G.scope && !G.repair && Math.hypot(d.x - car.x, d.y - car.y) < 560; $('gGun').classList.toggle('on', !!ok); } if (G.near) set($('gFix'), G.near.joint ? '🤝 Допомогти' : G.near.favor ? favorLabel(G.near.favor) : G.near.kind === 'tow' ? '🚜 Причепити' : G.near.kind === 'haul' ? '🚜 Відчепити' : G.near.kind === 'food' ? '🥫 Забрати корм' : G.near.kind === 'bowl' ? '🐈 Насипати корм' : G.near.kind === 'gift' ? '📦 Віддати' : G.near.kind === 'fire' ? '🔥 Гасити' : G.near.kind === 'cat' ? '🐈 Зняти кота' : '🔧 Лагодити'); if (G.repair && !G.repair.mem && !G.repair.play) $('gRepair').querySelector('.track b').style.left = G.repair.p * 100 + '%';
}
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), ONE = new THREE.Vector3(1, 1, 1);
const SKY = SKIES[SEASON];
function burn(p, j, t) {
  j.flames.forEach((f, i) => { const a = p.fire.children[i * 2], b = p.fire.children[i * 2 + 1], k = f.k * (.35 + f.hp * .9) * (f.hp > 0 ? 1 : 0), w = Math.sin(t * 11 + i * 2.3) * .18 + Math.sin(t * 17 + i) * .1; a.visible = b.visible = f.hp > 0; a.position.copy(V(f.x, f.y, f.z - .45)); b.position.copy(V(f.x, f.y, f.z + .3)); a.scale.set(1.75 * k * (1 - w * .4), 2.7 * k * (1 + w), 1); a.material.rotation = Math.sin(t * 8 + i) * .1; b.scale.setScalar(4.2 * k); b.material.opacity = .5; });
  for (let i = j.flames.length * 2; i < 20; i++) p.fire.children[i].visible = false; const heat = j.flames.reduce((a, f) => a + f.hp, 0) / j.flames.length;
  p.fume.forEach((m, i) => { const k = (t * .16 + i / 5) % 1; m.position.copy(V(j.hx + k * 5, j.hy, 5 + k * 20)); m.scale.setScalar(2.4 + k * 8); m.material.rotation = i + k * 1.5; m.material.opacity = .85 * Math.min(1, k * 8) * (1 - k) * heat; });
}
function sights(dt, t) {   // шахед, трасери, вода
  const d = G.drone; if (d) { drone.position.copy(V(d.x, d.y, d.z)); drone.rotation.set(d.dead ? -d.fall * .9 : 0, -d.a, d.dead ? d.fall * 3 : Math.sin(d.t * 1.3) * .25); prop.rotation.z = t * 38; tail.material.opacity = d.flash > 0 ? 1 : .55; tail.scale.setScalar(d.flash > 0 ? 4.5 : d.dead ? 5 : 2.2); if (d.dead) { boom.position.copy(drone.position); boom.scale.setScalar(d.fall < .5 ? 20 + d.fall * 90 : 14); boom.material.opacity = d.fall < .5 ? 1 - d.fall : .5 * Math.max(0, 1 - (d.fall - .5) / 2); } }
  const D2 = d?.dead ? d : null; blast.visible = !!D2 && D2.fall < .55; if (D2) { D2.hit ||= drone.position.clone(); blast.position.copy(D2.hit); blast.scale.setScalar(10 + Math.sin(Math.min(1, D2.fall / .3) * 1.57) * 34); blast.material.opacity = 1 - Math.max(0, D2.fall - .25) / .3; blast.material.rotation = D2.fall * 1.2; }
  cloudlets.forEach((m, i) => { m.visible = !!D2; if (!D2) return; const k = Math.min(1, D2.fall / 2.4), a = i * 2.4, r = 9 + i % 4 * 5; m.position.copy(D2.hit).add(new THREE.Vector3(Math.cos(a) * r * Math.sqrt(k), Math.sin(a * 1.7) * r * .7 * Math.sqrt(k) + k * 5, Math.sin(a) * r * Math.sqrt(k))); m.scale.setScalar(7 + k * 15); m.material.opacity = .9 * (1 - k); m.material.rotation = a; });
  const S = G.scope; turret.rotation.y = S?.kind === 'gun' ? -(S.yaw - car.yaw) : Math.sin(t * .4) * .2; turret.rotation.x = 0; if (!S) return;
  if (S.kind === 'gun') { const a = tracers.geometry.attributes.position; shots.forEach((q, i) => { if (!paused) q.t += dt; const k = q.t / .22; if (k >= 1 || !q.a) { for (let n = 0; n < 2; n++) a.setXYZ(i * 2 + n, 0, -50, 0); return; } const p = q.a.clone().lerp(q.b, k), e = q.a.clone().lerp(q.b, Math.min(1, k + .16)); a.setXYZ(i * 2, p.x, p.y, p.z); a.setXYZ(i * 2 + 1, e.x, e.y, e.z); }); a.needsUpdate = true; }
  else { wetDrops.forEach((q, i) => { if (!paused) q.t += dt; if (!q.a || q.t > q.life) { drops.setMatrixAt(i, M.makeScale(0, 0, 0)); return; } const k = q.t / q.life, p = q.a.clone().lerp(q.b, k), z = .3 + k * .9; p.y += Math.sin(k * Math.PI) * q.a.distanceTo(q.b) * .07; drops.setMatrixAt(i, M.makeScale(z, z, z).setPosition(p.x, p.y, p.z)); }); drops.instanceMatrix.needsUpdate = true; }
}
const game = {
  sky: SKY.snow, minute: 1170,
  frame(dt) {
    const t = U.time.value; this.sky = SKY[G?.weather || 'snow']; if (G && !paused) { step(dt); if (G && !G.over) draw(); } if (!G) return;
    van.visible = !G.talking; van.position.copy(V(car.x, car.y, Math.sin(t * 7) * .0022 * Math.min(Math.abs(car.v), 10))); car.roll = mix(car.roll || 0, clamp((car.w || 0) * car.v * .0035, -.06, .06), 1 - Math.exp(-dt * 6)); car.dive = mix(car.dive || 0, clamp(((car.v - (car.pv ?? car.v)) / Math.max(dt, .004)) * .0016, -.028, .028), 1 - Math.exp(-dt * 5)); car.pv = car.v; van.rotation.order = 'YXZ'; van.rotation.set(car.dive, -car.yaw, car.roll); wheels.forEach((w, i) => { w.rotation.order = 'YXZ'; w.rotation.x -= paused ? 0 : car.v * dt / .48; w.rotation.y = i < 2 ? -clamp(turn(car.yaw - (car.was ?? car.yaw)) / Math.max(dt, .001) * .25, -.5, .5) : 0; }); rigs[rideNow()]?.wheels.forEach(w => { w.m.rotation.order = 'YXZ'; w.m.rotation.x -= paused ? 0 : car.v * dt / w.r; if (w.front) w.m.rotation.y = -clamp(turn(car.yaw - (car.was ?? car.yaw)) / Math.max(dt, .001) * .25, -.5, .5); }); car.was = car.yaw; rays.material.uniforms.k.value = .7 + (this.sky.code === 45 || this.sky.code > 60 ? .9 : 0); beacon.material.opacity = .35 + .65 * Math.max(0, Math.sin(t * 9)); ears.forEach((e, i) => e.rotation.z = (i ? 1 : -1) * (.12 + Math.min(1, Math.abs(car.v) / 16) * (.55 + Math.sin(t * 17 + i) * .22))); tongue.scale.y = .75 + Math.sin(t * 9) * .22 + Math.min(.6, Math.abs(car.v) / 30); dog.rotation.y = -Math.sin(t * .8) * .5; dog.rotation.z = Math.sin(t * 5) * .06 * Math.min(1, Math.abs(car.v) / 8);
    places.forEach((p, i) => { const j = p.job, c = U.cut.value[i]; if (!j) { if (!G.dim) c.z = 0; p.pin.style.display = 'none'; return; } j.r = j.fading ? j.r - dt * 130 : Math.min(j.R, j.r + dt * 160); if (!G.dim) c.set(j.kind === 'gift' ? j.hx : j.x, j.kind === 'gift' ? -j.hy : -j.y, Math.max(0, j.r)); p.flash.material.opacity = j.fading || j.kind === 'cat' || j.kind === 'gift' || j.kind === 'fire' || !p.pole.visible || j.calm ? 0 : Math.random() < .25 ? 1 : .1; if (j.fading && (j.r <= 0 || G.dim && (j.gone = (j.gone || 0) + dt) > 1)) { p.job = null; p.g.visible = false; p.pin.style.display = 'none'; if (p.wreck) p.wreck.visible = false; return; }
      if (!j.fading) p.beam.visible = !G.scope; if (j.flames && !j.fading) burn(p, j, t); const at = !j.fading && !G.repair && !G.scope && world.project(j.x, j.y, 10.5); p.pin.style.display = at ? 'block' : 'none'; if (at) { p.pin.style.transform = `translate(${at[0]}px,${at[1]}px) translate(-50%,-100%)`; p.pin.className = 'pin' + (G.pick === j ? ' on' : ''); set(p.pin, (j.mine ? '🏠 ' : j.kind === 'cat' ? '🐈 ' : j.kind === 'gift' ? '📦 ' : j.kind === 'fire' ? '🔥 ' : j.calm || /^(tow|haul|snow)$/.test(j.kind) ? ICON[j.kind] + ' ' : '🔧 ') + Math.round(Math.hypot(j.x - car.x, j.y - car.y)) + ' м'); } });
    sights(dt, t); roadside(dt, t); toastView(dt); mates(dt); callStorm(); syncJoint(dt); light(dt); townFrame(dt, t); folkFrame(dt, t);
    jets.forEach(j => { j.visible = save.motor > 1 && !paused && (held.turbo || keys.has('ShiftLeft')) && G.nitro > 0 && car.v > 2; j.scale.setScalar(1.2 + Math.random() * .9); });
    lanterns.forEach((g, i) => { const on = G.finale > 0; g.visible = on; if (!on) { g.userData.y = null; return; } const u = g.userData; u.y ??= -(i % 9) * 5; u.y += dt * (9 + i % 5); const a = i * 2.4, r = 18 + i * 3.3; g.position.set(car.x + Math.cos(a) * r + Math.sin(t * .7 + i) * 2, Math.max(-5, u.y), -car.y + Math.sin(a) * r); });
    if (G.dim) G.lit.slice(-10).forEach((c, i) => { c.r = Math.min(c.R, c.r + dt * (c.R > 1000 ? 620 : 190)); U.cut.value[i].set(c.x, -c.y, c.r); });
    if (save.look.light === 2) beacon.material.color.set(LIGHT[2][1][Math.floor(t * 4) % 4]); if (garland.visible) garland.children.forEach((b, i) => b.material.opacity = .25 + .75 * Math.max(0, Math.sin(t * 5 + i * 1.7)));
    cats.forEach((c, i) => { const d = Math.hypot(c.x - car.x, c.y - car.y); if (c.hop > 0) c.hop -= dt; if (c.go) { const dx = c.go.x - c.x, dy = c.go.y - c.y, l = Math.hypot(dx, dy); if (l > .15) { const v = Math.min(l, dt * 5); c.x += dx / l * v; c.y += dy / l * v; c.hop = .35; c.a = Math.atan2(dx, dy); } else c.a = Math.atan2(c.go.cx - c.x, c.go.cy - c.y); } family.setMatrixAt(i, M.compose(V(c.x, c.y, c.hop > 0 ? Math.abs(Math.sin(c.hop * 9)) * .7 : 0), Q.setFromAxisAngle(Y, d < 60 && !c.go ? -Math.atan2(car.x - c.x, car.y - c.y) + Math.sin(t + i) * .15 : c.a), ONE)); const at = d < 32 && !G.repair && !G.menu && world.project(c.x, c.y, 1.9); tags[i].style.display = at ? 'block' : 'none'; if (at) { set(tags[i], c.n); tags[i].style.transform = `translate(${at[0]}px,${at[1]}px) translate(-50%,-100%)`; } }); for (let i = cats.length; i < tags.length; i++) tags[i].style.display = 'none'; family.instanceMatrix.needsUpdate = true;
    G.geese.forEach((g, i) => gooseMesh.setMatrixAt(i, M.compose(V(g.x, g.y, g.run > 0 ? Math.abs(Math.sin(g.hop)) * .9 : 0), Q.setFromAxisAngle(Y, -g.a), ONE))); for (let i = G.geese.length; i < 14; i++) gooseMesh.setMatrixAt(i, M.makeScale(0, 0, 0)); gooseMesh.instanceMatrix.needsUpdate = true;
    G.fruit.forEach((f, i) => fruit.setMatrixAt(i, M.compose(V(f.x, f.y, 1.1 + Math.sin(t * 2.5 + i) * .18), Q.setFromAxisAngle(Y, t * 2 + i), ONE))); fruit.instanceMatrix.needsUpdate = true; ribbon.material.opacity = .45 + Math.sin(t * 4) * .12;
    if (motor) { const v = Math.abs(car.v); motor.g.gain.setTargetAtTime(paused || !save.sound ? 0 : .025 + v * .0011, audio.currentTime, .1); motor.o.frequency.setTargetAtTime(48 + v * 4.2, audio.currentTime, .08); }
    this.minute = G.dawn ? Math.min(560, 448 + G.t * .6) : 1170 + Math.min(240, G.t * .8);
  },
  aim(me, dt) {
    if (G?.see && (G.tour = (G.tour || 0) + dt) < 7) { const q = plots[Math.min(progress(village.sum).done, plots.length - 1)], a = q.a + .5 + G.tour * .12, R = 15 + q.r; me.x = q.x + Math.sin(a) * R; me.y = q.y + Math.cos(a) * R; me.z = 8; me.yaw = a + Math.PI; me.pitch = -.3; view.yaw = car.yaw; return; }
    const F = G?.talking ? {q: G.talking, a: G.talking.a + Math.PI, R: 5.4, z: 1.75, p: innerHeight > innerWidth ? -.3 : -.22} : G?.repair?.job.pond ? {q: G.repair.job.pond, a: G.repair.job.pond.a, R: 13, z: 6.5, p: innerHeight > innerWidth ? -.62 : -.5} : null;
    if (F) { const s = F.q; Object.assign(me, {x: s.x - Math.sin(F.a) * F.R, y: s.y - Math.cos(F.a) * F.R, z: F.z, yaw: F.a, pitch: F.p}); world.zoom(1, 1); view.yaw = car.yaw; return; }
    if (G?.menu || G?.finale > 0) {   // меню: камера кружляє навколо машини; кінець бурі: злітаємо над селом
      const up = G.finale > 0, tall = innerHeight > innerWidth; G.orbit = (G.orbit ?? (up ? view.yaw : car.yaw - 2.1)) + (world.calm ? 0 : dt * (up ? .12 : .1)); G.rise = Math.min(1, (G.rise || 0) + dt / (world.calm ? .01 : up ? 5 : .01)); const a = G.orbit, R = up ? mix(15, 260, world.smooth(0, 1, G.rise)) : G.close ? tall ? 8.5 : 7 : tall ? 13 : 10.5;
      me.x = car.x - Math.sin(a) * R; me.y = car.y - Math.cos(a) * R; me.z = up ? mix(8, 190, world.smooth(0, 1, G.rise)) : tall ? 4.6 : 4.2; me.yaw = a; me.pitch = up ? mix(-.3, -.42, G.rise) : tall ? -.52 : -.42; return;
    }
    if (G?.scope?.cam) { const S = G.scope, c = S.cam, e = 1 - Math.exp(-dt * 5); S.at ||= {x: me.x, y: me.y, z: me.z, yaw: me.yaw, pitch: me.pitch}; const A = S.at; A.x = mix(A.x, c.x, e); A.y = mix(A.y, c.y, e); A.z = mix(A.z, 3.6, e); A.yaw += turn(c.yaw - A.yaw) * e; A.pitch = mix(A.pitch, -.05, e); world.zoom(1, e); Object.assign(me, A); view.yaw = car.yaw; return; }
    if (G?.scope) {   // приціл: дивимось на шахед
      const S = G.scope, d = G.drone, gun = S.kind === 'gun', c = gun ? null : S.mid ||= ['x', 'y'].map(k => S.job.flames.reduce((a, f) => a + f[k], 0) / S.job.flames.length), tx = gun ? d?.x ?? car.x : c[0], ty = gun ? d?.y ?? car.y + 1 : c[1], D = Math.hypot(tx - car.x, ty - car.y) || 1, e = 1 - Math.exp(-dt * (gun ? 2.2 : 4)), w = gun && !world.calm ? 1 : 0;
      const yaw = Math.atan2(tx - car.x, ty - car.y) + w * Math.sin(S.t * .9) * .09, pitch = gun ? Math.min(1.2, Math.atan2((d?.z ?? 80) - 5, D)) - .06 + w * Math.cos(S.t * 1.25) * .06 : -.07; S.yaw += turn(yaw - S.yaw) * e; S.pitch = mix(S.pitch, pitch, e);
      const need = innerHeight > innerWidth ? 21 : 14; world.zoom(gun ? .58 : clamp(need / Math.max(D, need), .42, 1), e); let back = gun ? 0 : Math.max(0, need - D); while (back > 1 && blocked(car.x - Math.sin(S.yaw) * back, car.y - Math.cos(S.yaw) * back, 1)) back -= 1; me.x = car.x - Math.sin(S.yaw) * back; me.y = car.y - Math.cos(S.yaw) * back; me.z = gun ? 11 : 4; me.yaw = S.yaw; me.pitch = S.pitch; view.yaw = car.yaw; return;
    }
    world.zoom(1, 1 - Math.exp(-dt * 6));
    const k = 1 - Math.exp(-dt * 3.4), tall = innerHeight > innerWidth, far = (G?.repair ? 13 : 15) + Math.max(0, view.v = mix(view.v || 0, car.v, 1 - Math.exp(-dt * 3))) * .12; view.yaw += turn(car.yaw - view.yaw) * k; car.shake = Math.max(0, car.shake - dt);
    const j = car.shake * (world.calm ? 0 : .5), a = view.yaw, hidden = [.3, .5, .7, .9, 1.05].some(t => blocked(car.x - Math.sin(a) * far * t, car.y - Math.cos(a) * far * t, 1)); view.up = mix(view.up || 0, hidden ? 1 : 0, 1 - Math.exp(-dt * 4)); const R = mix(far, 9, view.up);   // дім затуляє: камера піднімається
    me.x = car.x - Math.sin(a) * R + (Math.random() - .5) * j; me.y = car.y - Math.cos(a) * R + (Math.random() - .5) * j; me.z = mix(tall ? 8.2 : 7, 16, view.up); me.yaw = a; me.pitch = mix(tall ? -.3 : -.24, -.82, view.up);
  },
};
let ready = false;
export function open() {
  if (!ready) {
    ready = true; $('gPause').onclick = pause; $('gFix').onclick = beginRepair; $('gRepair').addEventListener('pointerdown', e => { if (e.target.id === 'gQuit' || e.target.closest('#gMini')) return; e.preventDefault(); const c = e.target.closest('#gMem>span'); if (c) return guess([...$('gMem').children].indexOf(c)); strike(); }); $('gQuit').onclick = () => { if (G?.repair?.job.joint || G?.repair?.job.side) endRepair(); };
    $('gHorn').onclick = horn; $('gGun').onclick = () => { if (!paused && G?.drone && !G.scope && !G.repair) openScope('gun'); }; $('gStorm').onclick = () => { if (!paused) joinStorm(); }; $('gTalk').onclick = () => { if (!paused && net.live) { chatCard.back = null; chatCard(); } }; $('gLeave').onclick = () => { if (!paused) closeScope(); };
    const Z = $('gScope'), point = e => { aim.x = e.clientX; aim.y = e.clientY - (e.pointerType === 'touch' ? 70 : 0); };   // на телефоні приціл трохи вище пальця
    Z.addEventListener('pointerdown', e => { if (e.target.id === 'gLeave') return; e.preventDefault(); Z.setPointerCapture(e.pointerId); wake(); point(e); aim.hold = true; }); Z.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' || aim.hold) point(e); }); for (const n of ['pointerup', 'pointercancel']) Z.addEventListener(n, () => aim.hold = false); const T = $('gTurbo'); T.addEventListener('pointerdown', e => { T.setPointerCapture(e.pointerId); held.turbo = true; T.classList.add('held'); }); for (const n of ['pointerup', 'pointercancel']) T.addEventListener(n, () => { held.turbo = false; T.classList.remove('held'); });
    addEventListener('keydown', e => { if (!world.game || e.ctrlKey || e.metaKey) return; if (e.code === 'Escape' || e.code === 'KeyP') return pause(); if (paused) return; if (/^(Key[WASD]|Arrow|Shift)/.test(e.code)) { keys.add(e.code); e.preventDefault(); } else if (e.code === 'KeyG') $('gGun').click(); else if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); if (G.scope) keys.add('Space'); else if (!e.repeat) G.repair ? strike() : beginRepair(); } else if (e.code === 'KeyH' && !e.repeat) horn(); });
    addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => { keys.clear(); held.turbo = false; }); document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); clearTimeout(cloudTimer); cloudSave(); } });
  }
  world.enter(game); group.visible = true; town(); menu(); onlineReady.then(askVillage); const F = FEASTS[FEAST], year = FEAST + dayNow().slice(0, 7); if (F && save.feast !== year) { save.feast = year; save.coins += 50; store(); toast(F[0], F[1], F[2]); toast('🎁', 'Подарунок від Вольта', '+50 монет'); menu(); } cloudLoad().then(yes => { if (yes && G?.menu && $('mGo')) { toast('☁️', 'Прогрес відновлено', 'з хмари Telegram'); menu(); } });
}
if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) window.__g = {play, talk, fishing, folkAt, ponds, rigs, mount, heaps, favorStep, folkCard, streetCard, streetsTake, get streets() { return streets; }, shine, plots, sites, village, villageTake, buildCard, todayCard, town, jointNow, get joint() { return joint; }, syncJoint, toasts, FR, FEAST, SEASON, TASKS, coopNodes, raceRoute, stormNow, joinStorm, joinRace, cloudLoad, cloudSave, get shared() { return shared; }, get race() { return race; }, get board() { return board; }, net, chatCard, onlineCard, chatLog, fleet, set url(v) { ONLINE_URL = v; }, get url() { return ONLINE_URL; }, online, boards, rank, medals, legend, medalsView, outfit, dress, MEDALS, car, places, nodes, edges, spots, save, step, set bot(v) { bot = v; }, get G() { return G; }, set paused(v) { paused = v; }, newShift, go, menu, garage, hide, settle, task, daily, makePlan, dice, route, strike, beginRepair, horn, addJob, KINDS, openScope, launch, aim};   // для перевірки на цьому комп'ютері
