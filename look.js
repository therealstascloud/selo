// Краса: машини з плавними кузовами, відбиття неба, трава довкола глядача й м'які затінення
import * as THREE from 'three';

// ---------- плавні форми ----------
const spline = (k, t) => {   // гладка крива через опорні точки; t від 0 до 1
  const n = k.length - 1, f = Math.min(n - 1e-6, Math.max(0, t * n)), i = Math.floor(f), u = f - i, p = j => k[Math.min(n, Math.max(0, j))];
  return p(i).map((_, c) => { const a = p(i - 1)[c], b = p(i)[c], d = p(i + 1)[c], e = p(i + 2)[c]; return .5 * (2 * b + (d - a) * u + (2 * a - 5 * b + 4 * d - e) * u * u + (3 * b - a - 3 * d + e) * u ** 3); });
};
function loft(keys, steps, round = .5, lean = 0, n = 22) {   // перерізи [z, пів ширини, низ, верх]
  const P = [], I = [];
  for (let s = 0; s <= steps; s++) { const [z, w, lo, hi] = spline(keys, s / steps), mid = (lo + hi) / 2, h = (hi - lo) / 2; for (let j = 0; j < n; j++) { const a = j / n * Math.PI * 2, c = Math.cos(a), q = Math.sin(a), y = Math.sign(q) * Math.abs(q) ** round; P.push(Math.sign(c) * Math.abs(c) ** round * w * (1 - lean * (y + 1) / 2), mid + y * h, z); } }
  for (let s = 0; s < steps; s++) for (let j = 0; j < n; j++) { const a = s * n + j, b = s * n + (j + 1) % n; I.push(a, b, a + n, b, b + n, a + n); }
  for (const [s, flip] of [[0, 0], [steps, 1]]) { const k = spline(keys, s / steps), c = P.length / 3; P.push(0, (k[2] + k[3]) / 2, k[0]); for (let j = 0; j < n; j++) { const a = s * n + j, b = s * n + (j + 1) % n; flip ? I.push(c, a, b) : I.push(c, b, a); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}
function pack(parts) {   // кілька форм в одну, кожна зі своїм кольором
  const P = [], N = [], C = [], c = new THREE.Color(); for (const [g, color, x = 0, y = 0, z = 0] of parts) { const k = (g.index ? g.toNonIndexed() : g).clone(); k.translate(x, y, z); P.push(...k.attributes.position.array); N.push(...k.attributes.normal.array); c.set(color); for (let i = 0; i < k.attributes.position.count; i++) C.push(c.r, c.g, c.b); }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); o.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); return o;
}
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z), cyl = (r, l, n = 20) => new THREE.CylinderGeometry(r, r, l, n).rotateZ(Math.PI / 2);
const bar = (a, b, r) => { const d = new THREE.Vector3().subVectors(b, a), g = new THREE.CylinderGeometry(r, r, d.length(), 8); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())); g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); return g; };

// ---------- машини: седан, хетчбек, позашляховик, мікроавтобус ----------
const LOW = [[-2.17, .55, .44, .66], [-2.1, .74, .33, .78], [-1.85, .83, .27, .87], [-1.2, .87, .25, .95], [-.6, .88, .25, 1], [.3, .88, .25, 1.02], [1.2, .88, .25, 1.02], [1.85, .84, .29, 1], [2.1, .75, .36, .9], [2.18, .56, .47, .74]];
const TYPES = [
  {low: LOW, top: [[-1.05, .7, .86, .96], [-.65, .74, .86, 1.17], [-.15, .73, .86, 1.4], [.25, .72, .86, 1.46], [.75, .72, .86, 1.44], [1.2, .72, .86, 1.24], [1.62, .7, .86, 1]], roof: [-.12, .86, 1.4], axle: [-1.33, 1.33], b: .38},
  {low: LOW.map(([z, ...r]) => [z * .9, ...r]), top: [[-1, .7, .86, .96], [-.6, .74, .86, 1.2], [-.1, .73, .86, 1.44], [.4, .72, .86, 1.5], [1.1, .72, .86, 1.47], [1.6, .72, .86, 1.28], [1.86, .68, .86, .98]], roof: [-.06, 1.35, 1.44], axle: [-1.2, 1.24], b: .42},
  {low: LOW.map(([z, w, a, b]) => [z * 1.02, w * 1.07, a + .15, b + .28]), top: [[-1, .76, 1.14, 1.24], [-.65, .8, 1.14, 1.48], [-.2, .79, 1.14, 1.72], [.3, .78, 1.14, 1.79], [1.3, .78, 1.14, 1.77], [1.85, .78, 1.14, 1.6], [2.1, .74, 1.14, 1.24]], roof: [-.1, 1.6, 1.72], axle: [-1.36, 1.38], b: .44, big: 1.17},
  {low: [[-2.5, .6, .45, .8], [-2.42, .8, .34, 1], [-2.1, .9, .3, 1.16], [-1.5, .94, .28, 1.3], [0, .95, .28, 1.34], [1.6, .95, .28, 1.34], [2.35, .93, .3, 1.32], [2.5, .88, .36, 1.28]], top: [[-2.1, .78, 1.08, 1.16], [-1.75, .84, 1.08, 1.5], [-1.3, .86, 1.08, 1.96], [-.7, .86, 1.08, 2.08], [1.4, .86, 1.08, 2.08], [2.2, .86, 1.08, 2.04], [2.44, .82, 1.0, 1.5]], roof: [-1.18, 2.15, 2], axle: [-1.62, 1.55], b: .46, big: 1.05}];
const cache = new Map(), PAINTS = [0xb5281f, 0xe9ecef, 0x2456a0, 0x23272e, 0xd9a520, 0x3d7a55, 0x9aa3ad];
function shapes(k) {
  if (cache.has(k)) return cache.get(k); const T = TYPES[k], R = .33 * (T.big || 1), v = (x, y, z) => new THREE.Vector3(x, y, z), [r0, r1, ry] = T.roof, at = (keys, z) => { let best = null, d = 9; for (let i = 0; i <= 60; i++) { const q = spline(keys, i / 60), e = Math.abs(q[0] - z); if (e < d) { d = e; best = q; } } return best; };
  const nose = T.low[0][0], tail = T.low.at(-1)[0], belt = at(T.low, 0)[3], F = at(T.low, nose + .16), Z = at(T.low, tail - .12), DARK = 0x14171c, LEAN = .2, paintParts = [[loft(T.low, 34, .46), 0xffffff], [loft([[r0 - .1, .5, ry - .02, ry + .04], [r0 + .12, .6, ry - .02, ry + .085], [(r0 + r1) / 2, .62, ry, ry + .11], [r1 - .1, .6, ry - .02, ry + .085], [r1 + .1, .5, ry - .03, ry + .03]], 12, .5), 0xffffff]];
  for (const s of [-1, 1]) {   // стійки даху
    const w = z => at(T.top, z)[1]; paintParts.push([bar(v(s * (w(T.top[1][0]) - .01), belt - .03, T.top[1][0] - .22), v(s * .6, ry + .02, r0), .035), 0xffffff], [bar(v(s * (w(.3) + .005), belt - .02, k === 3 ? -.5 : .42), v(s * .62, ry + .02, k === 3 ? -.5 : .42), .035), 0xffffff], [bar(v(s * (w(r1) + .005), belt - .02, r1 + (k ? .22 : .5)), v(s * .6, ry + .02, r1 - .02), .055), 0xffffff]);
    if (k === 3) paintParts.push([bar(v(s * .865, belt, .7), v(s * .62, ry + .02, .7), .035), 0xffffff]);
  }
  // де поверхня кузова в точці (x, y), якщо дивитися спереду (-1) чи ззаду (1)
  const surf = (x, y, d) => { const n = 400; for (let i = 0; i <= n; i++) { const [z, w, lo, hi] = spline(T.low, d < 0 ? i / n : 1 - i / n), m = (lo + hi) / 2, h = (hi - lo) / 2; if (Math.abs(x / w) ** (2 / .46) + Math.abs((y - m) / h) ** (2 / .46) <= 1) return z; } return d < 0 ? nose + .3 : tail - .3; };
  const strip = (half, y, h, color, d, deep = .05) => Array.from({length: 12}, (_, i) => { const a = -half + half * i / 6, b = a + half / 6, p = surf(a, y, d), q = surf(b, y, d), len = Math.hypot(b - a, q - p) + .012; return [box(len, h, deep).rotateY(-Math.atan2(q - p, b - a)), color, (a + b) / 2, y, (p + q) / 2 + d * .004]; });
  const fy = F[3] - .2, by = .42 + (k === 2 ? .12 : 0), lx = F[1] * .74, ly = F[3] - .2, rx = Z[1] * .82, ry2 = Z[3] - .2, fz = surf(lx, ly, -1), rz = surf(rx, ry2, 1);
  const trim = []; for (const s of [-1, 1]) {
    for (const a of T.axle) trim.push([cyl(R * 1.24, .05, 24), DARK, s * (at(T.low, a)[1] - .03), R + .04, a]);
    const X = at(T.low, 0)[1]; for (const z of k === 3 ? [-1.05, -.5, .7] : [-.62, .42, 1.14]) trim.push([box(.012, belt - .5, .014), DARK, s * (X - .001), (belt + .42) / 2, z]); trim.push([box(.03, .05, (T.axle[1] - T.axle[0]) - R * 2.7), DARK, s * (X - .005), .4 + (k === 2 ? .12 : 0), 0]);
    for (const z of [.1, .95]) if (k !== 3 || z < .5) trim.push([box(.035, .03, .16), 0xc9ced6, s * (X + .002), belt - .16, k === 3 ? z - .8 : z]);
    trim.push([new THREE.SphereGeometry(.13, 12, 8).scale(1, .72, .62), DARK, s * (X + .1), belt + .07, T.top[1][0] + .02]);
trim.push([new THREE.SphereGeometry(.17, 18, 12).scale(1.05, .58, .5).rotateY(s * -.45), 0xf4f7fb, s * lx, ly, fz + .035], [new THREE.SphereGeometry(.16, 16, 10).scale(.8, .95, .45).rotateY(s * .5), 0xd3201a, s * rx, ry2, rz - .035]);
  }
  trim.push(...strip(F[1] * .48, fy, .13, DARK, -1), ...strip(F[1] * .48, fy + .03, .016, 0xc9ced6, -1, .066), ...strip(F[1] * .48, fy - .03, .016, 0xc9ced6, -1, .066), ...strip(F[1] * .78, by, .1, DARK, -1, .07), ...strip(Z[1] * .8, by, .1, DARK, 1, .07), [box(.52, .12, .03), 0xffffff, 0, by + .13, surf(.2, by + .13, -1) - .022], [box(.05, .12, .032), 0x2456a0, -.24, by + .13, surf(.2, by + .13, -1) - .023], [box(.52, .12, .03), 0xffffff, 0, Z[3] - .34, surf(.2, Z[3] - .34, 1) + .022], [cyl(.035, .1, 10).rotateY(Math.PI / 2), 0x8a9098, .5, .3, tail - .06]);
  const spokes = Array.from({length: 5}, (_, i) => box(.03, R * 1.1, .055).translate(0, 0, 0).rotateX(i * Math.PI / 5)), wheel = [];
  for (const s of [-1, 1]) { const x = s * (at(T.low, 0)[1] - .085); wheel.push([new THREE.TorusGeometry(R * .8, R * .24, 10, 26).rotateY(Math.PI / 2).scale(1.25, 1, 1), 0x17191d, x, 0, 0], [cyl(R * .68, .15, 22), 0x3a3f47, x, 0, 0], ...spokes.map(g => [g, 0xd5dae1, x + s * .085, 0, 0]), [cyl(R * .17, .03, 12), 0xeef1f5, x + s * .095, 0, 0]); }
  const o = {paint: pack(paintParts), glass: loft(T.top, 24, .42, LEAN), trim: pack(trim), wheel: pack(wheel), T, R, at: [lx, ly, fz, rx, ry2, rz]}; cache.set(k, o); return o;
}
let glassMat, trimMat, wheelMat;
export function makeCar(n) {
  glassMat ||= new THREE.MeshStandardMaterial({color: 0x10181f, roughness: .06, metalness: .55, envMapIntensity: 1.5}); trimMat ||= new THREE.MeshStandardMaterial({vertexColors: true, roughness: .38, metalness: .25}); wheelMat ||= new THREE.MeshStandardMaterial({vertexColors: true, roughness: .5, metalness: .35});
  const k = [0, 1, 2, 0, 3, 1, 2][n % 7], S = shapes(k), g = new THREE.Group(), body = new THREE.Mesh(S.paint, new THREE.MeshStandardMaterial({color: PAINTS[(n * 3 + 1) % PAINTS.length], roughness: .24, metalness: .35, envMapIntensity: 1.25})); body.castShadow = body.receiveShadow = true;
  const glass = new THREE.Mesh(S.glass, glassMat); glass.castShadow = true; g.add(body, glass, new THREE.Mesh(S.trim, trimMat)); const axles = S.T.axle.map(z => { const m = new THREE.Mesh(S.wheel, wheelMat); m.position.set(0, S.R, z); m.castShadow = true; g.add(m); return m; });
  return {g, axles, r: S.R, lamps: [[-S.at[0], S.at[1], S.at[2] - .06, 0xfff0c8, 2.2], [S.at[0], S.at[1], S.at[2] - .06, 0xfff0c8, 2.2], [-S.at[3], S.at[4], S.at[5] + .05, 0xff3322, 1.1], [S.at[3], S.at[4], S.at[5] + .05, 0xff3322, 1.1]]};
}

// ---------- відбиття неба ----------
export function mirror(renderer, scene) {
  const gen = new THREE.PMREMGenerator(renderer), stage = new THREE.Scene(), U = {a: {value: new THREE.Color()}, b: {value: new THREE.Color()}, g: {value: new THREE.Color()}, s: {value: new THREE.Color()}, d: {value: new THREE.Vector3(0, 1, 0)}}; let was = null, wait = 0;
  stage.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 24), new THREE.ShaderMaterial({side: THREE.BackSide, uniforms: U, vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform vec3 a,b,g,s,d;varying vec3 p;void main(){vec3 n=normalize(p);vec3 c=mix(b*1.15,a,smoothstep(0.,.55,n.y));c=mix(c,g,smoothstep(.02,-.05,n.y));c+=s*(pow(max(dot(n,d),0.),240.)*9.+pow(max(dot(n,d),0.),14.)*.35);gl_FragColor=vec4(c,1.);}'})));
  return (dt, top, low, ground, sun, dir, key) => { if ((wait -= dt) > 0 || was !== null && Math.abs(was - key) < .05) return; wait = 1.2; was = key; U.a.value.copy(top); U.b.value.copy(low); U.g.value.copy(ground); U.s.value.copy(sun); U.d.value.copy(dir).normalize(); const old = scene.userData.env, t = gen.fromScene(stage, 0, .1, 50); scene.environment = t.texture; scene.userData.env = t; old?.dispose(); };
}

// ---------- трава довкола глядача ----------
export function meadow(renderer, scene, {count, size, U, seasonal}) {
  const N = 256 * 2, rt = new THREE.WebGLRenderTarget(N, N, {depthBuffer: false}), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 900), mask = new THREE.Scene(), W = size * 1.5, mid = new THREE.Vector3(1e9, 0, 0), flat = new THREE.MeshBasicMaterial({color: 0xffffff, side: THREE.DoubleSide, toneMapped: false}); mask.background = new THREE.Color(0); cam.up.set(0, 0, -1); Object.assign(cam, {left: -W, right: W, top: W, bottom: -W}); cam.updateProjectionMatrix(); rt.texture.minFilter = rt.texture.magFilter = THREE.LinearFilter;
  const P = [], K = [], blade = []; for (let b = 0; b < 3; b++) { const a = b * 2.1, x = Math.cos(a) * .07, z = Math.sin(a) * .07, w = .017, c = Math.cos(a + .8) * w, s = Math.sin(a + .8) * w, h = .75 + b * .14; blade.push([x - c, 0, z - s, 0], [x + c, 0, z + s, 0], [x - c * .6 + x * .5, h * .55, z - s * .6 + z * .5, .55], [x + c, 0, z + s, 0], [x + c * .6 + x * .5, h * .55, z + s * .6 + z * .5, .55], [x - c * .6 + x * .5, h * .55, z - s * .6 + z * .5, .55], [x - c * .6 + x * .5, h * .55, z - s * .6 + z * .5, .55], [x + c * .6 + x * .5, h * .55, z + s * .6 + z * .5, .55], [x * 2.4, h, z * 2.4, 1]); }
  for (const [x, y, z, k] of blade) { P.push(x, y, z); K.push(k); } const g = new THREE.InstancedBufferGeometry(), seed = new Float32Array(count * 4); for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setAttribute('tip', new THREE.Float32BufferAttribute(K, 1)); g.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 4)); g.instanceCount = count;
  const V = {mask: {value: rt.texture}, mid: {value: mid}, W: {value: W}, size: {value: size}, time: U.time, wind: U.wind, snowy: U.snowy, cam: U.cam}, m = new THREE.MeshLambertMaterial({color: 0xffffff, side: THREE.DoubleSide});
  m.onBeforeCompile = s => { Object.assign(s.uniforms, V, {dry: {value: new THREE.Color(0xd8c48c)}});
    s.vertexShader = 'uniform sampler2D mask;uniform vec3 mid,cam;uniform float W,size,time,wind,snowy;attribute float tip;attribute vec4 seed;varying vec3 vG;\n' + s.vertexShader.replace('#include <begin_vertex>', `vec2 at=mod(seed.xy*size*2.-cam.xz,size*2.)-size+cam.xz;vec2 q=(at-mid.xz)/(W*2.)+.5;float no=texture2D(mask,vec2(q.x,1.-q.y)).r,far=length(at-cam.xz)/size;
float clump=.5+.5*sin(at.x*.21+sin(at.y*.17)*2.)*sin(at.y*.19+1.3);float grow=step(no,.2)*smoothstep(1.,.72,far)*(.1+.17*seed.z+.15*clump)*smoothstep(1.2,3.5,length(at-cam.xz))*step(seed.w,1.-snowy*.82);float an=seed.z*6.283;vec3 transformed=vec3(position.x*cos(an)-position.z*sin(an),position.y,position.x*sin(an)+position.z*cos(an));
transformed.xz*=1.+far*1.6;transformed*=vec3(.9,1.,.9);transformed.y*=grow;transformed.xz*=step(.001,grow);float sway=sin(time*1.7+at.x*.35+at.y*.27)*.5+sin(time*3.1+at.x*1.1)*.2;transformed.xz+=vec2(sway,sway*.6)*tip*tip*(.04+wind*.018)*grow*2.;transformed.xz+=at;vG=vec3(tip,seed.w,clump);`);
    s.fragmentShader = 'uniform vec3 dry;uniform float snowy;varying vec3 vG;\n' + s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb=mix(diffuseColor.rgb*(.8+.55*vG.x)*(.86+.28*vG.y),dry*(.6+.5*vG.x),max(snowy,step(.93,vG.y)*.5));'); };
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.receiveShadow = true; scene.add(mesh);
  return {mesh, material: m, full: count, block(geometry, matrix) { const o = new THREE.Mesh(geometry, flat); o.frustumCulled = false; if (matrix) o.applyMatrix4(matrix); mask.add(o); },
    step(eye, color) { m.color.copy(color); mesh.visible = eye.y < 45 && g.instanceCount > 0; if (!mesh.visible || Math.hypot(eye.x - mid.x, eye.z - mid.z) < size * .3) return; mid.set(Math.round(eye.x), 0, Math.round(eye.z)); cam.position.set(mid.x, 400, mid.z); cam.lookAt(mid.x, 0, mid.z); const old = renderer.getRenderTarget(), auto = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(rt); renderer.render(mask, cam); renderer.setRenderTarget(old); renderer.shadowMap.autoUpdate = auto; }};
}

// ---------- м'які затінення в кутках і під предметами ----------
export const SHADE = `uniform sampler2D z;uniform vec2 e;uniform mat4 ip;uniform float seed;varying vec2 v;
vec3 at(vec2 u){vec4 p=ip*vec4(vec3(u,texture2D(z,u).r)*2.-1.,1.);return p.xyz/p.w;}
void main(){vec3 p=at(v);float d=-p.z;if(d>150.){gl_FragColor=vec4(1.,d/400.,0.,1.);return;}vec2 h=1./e;vec3 r=at(v+vec2(h.x,0.))-p,l=p-at(v-vec2(h.x,0.)),t=at(v+vec2(0.,h.y))-p,b=p-at(v-vec2(0.,h.y));vec3 X=abs(r.z)<abs(l.z)?r:l,Y=abs(t.z)<abs(b.z)?t:b,n=normalize(cross(X,Y));
float a=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2831,o=0.,R=1.1+d*.012,s=min(.14,R*.62/d);
for(int i=0;i<10;i++){float k=(float(i)+.6)/10.;float q=a+float(i)*2.39996;vec2 u=v+vec2(cos(q),sin(q)*e.x/e.y)*s*sqrt(k)*k;vec3 w=at(u)-p;float L=length(w);o+=max(0.,dot(w/max(L,.001),n)-.12)*smoothstep(R*1.5,R*.3,L);}
gl_FragColor=vec4(mix(1.-clamp(o*.26,0.,.85),1.,smoothstep(70.,150.,d)),min(1.,d/400.),0.,1.);}`;
export const SMOOTH = 'uniform sampler2D t;uniform vec2 d;varying vec2 v;void main(){vec2 c=texture2D(t,v).rg;float s=c.r,w=1.;for(int i=-3;i<4;i++){if(i==0)continue;vec2 q=texture2D(t,v+d*float(i)).rg;float k=exp(-abs(q.g-c.g)*1400.*(.02/(c.g+.02)))*exp(-float(i*i)*.12);s+=q.r*k;w+=k;}gl_FragColor=vec4(s/w,c.g,0.,1.);}';
