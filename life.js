// Життя села: пори року, свята й те, що гравці відбудовують разом
const local = /^(localhost|127\.0\.0\.1)$/.test(globalThis.location?.hostname || '');
export function dayNow() {   // на цьому комп'ютері день можна підставити для перевірки: #day=2027-05-02
  const t = local && location.hash.match(/day=(\d{4}-\d\d-\d\d)/); if (t) return t[1];
  return new Intl.DateTimeFormat('en-CA', {timeZone: 'Europe/Kyiv'}).format(new Date());
}
export const seasonOf = day => ['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter'][+day.slice(5, 7) - 1];
export function easter(y) {   // Великдень за юліанським календарем, дата за звичайним
  const d = (19 * (y % 19) + 15) % 30, e = (2 * (y % 4) + 4 * (y % 7) - d + 34) % 7, m = Math.floor((d + e + 114) / 31), n = (d + e + 114) % 31 + 1;
  return new Date(Date.UTC(y, m - 1, n + 13)).toISOString().slice(0, 10);
}
export function feastOf(day) {
  const md = day.slice(5), gap = (Date.parse(day) - Date.parse(easter(+day.slice(0, 4)))) / 864e5;
  if (md >= '12-20' || md <= '01-08') return 'xmas'; if (md === '12-05' || md === '12-06') return 'nick'; if (gap >= -2 && gap <= 7) return 'easter';
  if (md >= '06-23' && md <= '06-25') return 'kupala'; if (md === '08-23' || md === '08-24' || md === '10-01') return 'flag'; return '';
}
export const FEASTS = {xmas: ['🎄', 'Веселих свят!', 'На площі ялинка й колядники'], nick: ['🎁', 'Миколай у Кийлові!', 'Подарунки чекають на площі'], easter: ['🥚', 'З Великоднем!', 'Збирай писанки на вулицях'], kupala: ['🔥', 'Івана Купала!', 'На площі велике багаття'], flag: ['🇺🇦', 'Зі святом, Україно!', 'Прапори по всій площі']};

// літо, весна й осінь для землі, дерев і трави (літній колір уже в app.js)
export const TINT = {
  ground: {spring: 0x7fb04e, autumn: 0x94894a}, land: {spring: 0x98c95c, autumn: 0xb89b52}, wood: {spring: 0x5f9a48, autumn: 0x86693a},
  round: {spring: 0xf6c3d8, autumn: 0xe0832c}, bush: {spring: 0x8ecb50, autumn: 0xc8602e}, straw: {spring: 0x8ccc52, autumn: 0xcfae58}, pine: {spring: 0x55a257, autumn: 0x5b8746},
};
const mild = (t, wind = 3) => ({snow: {temp: t, code: 1, cloud: 35, snow: 0, wind}, clear: {temp: t + 2, code: 0, cloud: 8, snow: 0, wind: 1}, storm: {temp: t, code: 95, cloud: 100, snow: 0, wind: 8}, rain: {temp: t - 2, code: 63, cloud: 95, snow: 0, wind: 5}, fog: {temp: t - 4, code: 45, cloud: 80, snow: 0, wind: 1}});
export const SKIES = {
  winter: {snow: {temp: -6, code: 73, cloud: 90, snow: .1, wind: 3}, clear: {temp: -3, code: 1, cloud: 15, snow: .04, wind: 1}, storm: {temp: 2, code: 95, cloud: 100, snow: 0, wind: 8}, rain: {temp: 5, code: 63, cloud: 95, snow: 0, wind: 5}, fog: {temp: 0, code: 45, cloud: 80, snow: 0, wind: 1}},
  spring: mild(14), summer: mild(23, 2), autumn: mild(10, 5)};
// що лежить на дорогах і заряджає турбо
export const FRUIT = {winter: ['🍊', 'мандарини', 0xff8a1f], spring: ['🍒', 'черешні', 0xe0263f], summer: ['🍉', 'кавуни', 0x3da34a], autumn: ['🎃', 'гарбузи', 0xf07818], easter: ['🥚', 'писанки', 0xd93a3a]};

// ---------- відбудова ----------
export const PROJECTS = [
  {id: 'square', icon: '🪑', name: 'Площа з ліхтарями', cost: 500, r: 9}, {id: 'stop', icon: '🚏', name: 'Автобусна зупинка', cost: 1000, r: 5},
  {id: 'play', icon: '🛝', name: 'Дитячий майданчик', cost: 1500, r: 8}, {id: 'well', icon: '🪣', name: 'Криниця-журавель', cost: 2000, r: 6},
  {id: 'solar', icon: '🔆', name: 'Сонячна станція', cost: 2500, r: 9}, {id: 'bulb', icon: '💡', name: 'Велика лампа', cost: 3000, r: 7}];
export function progress(sum) {   // скільки збудовано і що зараз
  let rest = Math.max(0, sum || 0), done = 0; while (done < PROJECTS.length && rest >= PROJECTS[done].cost) rest -= PROJECTS[done++].cost;
  const now = PROJECTS[done] || null; return {done, now, have: now ? rest : 0, part: now ? rest / now.cost : 1};
}

// Моделі. Перед споруди дивиться на дорогу (-z). kit дає game.js
export function models({THREE, solid, B, ball, glow, paint}) {
  const C = (r, r2, h, n = 10) => new THREE.CylinderGeometry(r, r2, h, n), cone = (r, h, n = 10) => new THREE.ConeGeometry(r, h, n);
  const WOOD = 0xa8743f, DARK = 0x5c6470, mesh = parts => { const m = new THREE.Mesh(solid(parts), paint); m.castShadow = true; return m; };
  const wrap = (...o) => { const g = new THREE.Group(); g.add(...o.flat()); return g; }, put = (o, x, y, z, a = 0) => { o.position.set(x, y, z); o.rotation.y = a; return o; };
  const bench = () => mesh([[B(2, .12, .55), WOOD, 0, .55, 0], [B(2, .5, .1), WOOD, 0, .95, .27], [B(.12, .55, .5), DARK, -.8, .27, 0], [B(.12, .55, .5), DARK, .8, .27, 0]]);
  const lampost = () => { const l = glow(0xffd68a, 4.5); l.position.y = 4.3; return wrap(mesh([[C(.08, .13, 4), 0x2f3a4a, 0, 2, 0], [C(.3, .2, .5, 8), 0xffe9b0, 0, 4.25, 0], [cone(.42, .3, 8), 0x2f3a4a, 0, 4.65, 0]]), l); };
  const MAKE = {
    square() { const o = [mesh([[C(8, 8, .1, 32), 0xc9bda6, 0, .05, 0], [C(6.6, 6.6, .12, 32), 0xddd2bc, 0, .06, 0]])]; for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + .3; o.push(put(lampost(), Math.sin(a) * 7.3, 0, Math.cos(a) * 7.3)); if (i % 2) o.push(put(bench(), Math.sin(a + .5) * 6, .1, Math.cos(a + .5) * 6, a + .5)); } return wrap(o); },
    stop() { const l = glow(0xfff0c0, 4); l.position.set(0, 2.5, 0); return wrap(mesh([[B(5, .12, 2.4), 0xb9bec8, 0, .06, 0], [B(5, 2.5, .12), 0x3f8fd6, 0, 1.35, 1.1], [B(.12, 2.5, 1.8), 0x3f8fd6, -2.4, 1.35, .25], [B(.12, 2.5, 1.8), 0x3f8fd6, 2.4, 1.35, .25], [B(5.5, .18, 2.8), 0xffc93c, 0, 2.7, -.05], [B(.1, 3.3, .1), DARK, 3.5, 1.65, -.8], [B(.9, .9, .08), 0xffffff, 3.5, 3.1, -.8], [B(.6, .45, .1), 0x2f6fd0, 3.5, 3.1, -.82]]), put(bench(), 0, .1, .5), l); },
    play() {
      const swing = wrap(mesh([[B(.05, 1.9, .05), 0xdddddd, -.35, -.95, 0], [B(.05, 1.9, .05), 0xdddddd, .35, -.95, 0], [B(.9, .1, .4), 0xe23b2e, 0, -1.9, 0]])); swing.position.set(-3.6, 2.7, 0);
      const slide = mesh([[B(1, .12, 3.8).rotateX(.62), 0xffc02e]]); slide.position.set(2.2, 1.25, -1.9);
      const g = wrap(mesh([[C(6.4, 6.4, .08, 28), 0xe8cf94, 0, .04, 0], [B(.16, 2.8, .16), 0x2f7fe0, -4.8, 1.4, 0], [B(.16, 2.8, .16), 0x2f7fe0, -2.4, 1.4, 0], [B(2.7, .16, .16), 0x2f7fe0, -3.6, 2.75, 0], [B(1.6, .15, 1.6), WOOD, 2.2, 2.3, .6], ...[[-.7, -.7], [.7, -.7], [-.7, .7], [.7, .7]].map(([x, z]) => [B(.15, 3.3, .15), 0x3fb563, 2.2 + x, 1.65, .6 + z]), [cone(1.5, 1.1, 4).rotateY(Math.PI / 4), 0xe23b2e, 2.2, 3.85, .6], [B(1.8, .3, 1.8), 0xd9a860, 0, .2, 3.6], [B(1.4, .32, 1.4), 0xf3dfa8, 0, .22, 3.6]]), swing, slide); g.userData.live = t => swing.rotation.x = Math.sin(t * 1.8) * .45; return g;
    },
    well() { const arm = mesh([[B(.16, .16, 6.4), WOOD, 0, 0, -.6], [B(.5, .5, .5), 0x777d88, 0, 0, 2.5], [B(.04, 2.6, .04), 0xd8cfb8, 0, -1.3, -3.6], [C(.28, .22, .42), DARK, 0, -2.7, -3.6]]); arm.position.set(0, 4, 2.4); const g = wrap(mesh([[C(1.15, 1.25, 1, 14), 0x9aa0aa, 0, .5, -1.2], [C(.9, .9, 1.04, 14), 0x1d2b3a, 0, .5, -1.2], [B(.3, 4.1, .3), WOOD, 0, 2.05, 2.4]]), arm); g.userData.live = t => arm.rotation.x = -.06 + Math.sin(t * .5) * .09; return g; },
    solar() { const p = []; for (const z of [-3, 0, 3]) for (const x of [-3.4, 0, 3.4]) { const a = B(3, .1, 2).rotateX(.5), b = B(2.8, .12, 1.8).rotateX(.5); p.push([a, 0xdfe5ee, x, 1.3, z], [b, 0x1f3f86, x, 1.31, z], [B(.14, 1.2, .14), DARK, x, .6, z]); } const l = glow(0x7fe0a0, 2.5); l.position.set(5.6, 1.7, -2); return wrap(mesh([...p, [B(1, 1.8, 1), 0xf0f3f7, 5.6, .9, -2], [B(.5, .5, 1.04), 0x3fb563, 5.6, 1.2, -2]]), l); },
    bulb() { const glass = new THREE.Mesh(new THREE.SphereGeometry(1.9, 20, 16), new THREE.MeshBasicMaterial({color: 0xffe08a, transparent: true, opacity: .85})), l = glow(0xffc85a, 15); glass.position.y = l.position.y = 6.4; const g = wrap(mesh([[C(2.4, 2.8, .7, 18), 0x9aa0aa, 0, .35, 0], [C(1.5, 1.9, 1.2, 16), 0xc9cdd6, 0, 1.3, 0], [C(.95, 1.05, .5, 16), 0xb8912f, 0, 2.6, 0], [C(1.05, 1.05, .22, 16), 0x8f6d1d, 0, 3, 0], [C(.95, .95, .5, 16), 0xb8912f, 0, 3.35, 0], [C(1.35, .95, 1.1, 16), 0xe7cf86, 0, 4.1, 0]]), glass, l); g.userData.live = t => l.material.opacity = .75 + Math.sin(t * 1.6) * .15; return g; },
  };
  const site = r => { const w = r * .55, p = []; for (const s of [-1, 1]) p.push([B(w * 2, .25, .1), 0xffc02e, 0, 1, s * w], [B(w * 2, .25, .1), 0xe8e8e8, 0, .55, s * w], [B(.1, .25, w * 2), 0xffc02e, s * w, 1, 0], [B(.1, .25, w * 2), 0xe8e8e8, s * w, .55, 0], [B(.15, 1.3, .15), DARK, s * w, .65, w], [B(.15, 1.3, .15), DARK, s * w, .65, -w]); return mesh([...p, [B(1.9, .5, 1), 0xb5563a, -.8, .25, .4], [B(1.4, .4, .8), 0xc4664a, -.7, .7, .4], [B(3, .15, .3), WOOD, 1, .1, -1], [B(3, .15, .3), WOOD, 1.1, .25, -.9], [cone(1, .9, 9), 0xd9c08a, 1.4, .45, 1.2]]); };
  const PARTY = {   // прикраси на площі
    xmas(g) { const b = []; g.add(mesh([[C(.35, .45, 1.2), 0x6b4a2e, 0, .6, 0], [cone(2.7, 3, 12), 0x2f8a4c, 0, 2.5, 0], [cone(2.1, 2.7, 12), 0x35975a, 0, 4.1, 0], [cone(1.4, 2.3, 12), 0x3fa866, 0, 5.6, 0]])); for (let i = 0; i < 22; i++) { const h = 1.5 + i * .22, a = i * 2.4, r = (6.9 - h) * .5, s = glow([0xff5a4d, 0xffd34d, 0x5ab4ff, 0x6dff9a][i % 4], 1); s.position.set(Math.sin(a) * r, h, Math.cos(a) * r); b.push(s); } const star = glow(0xffe27a, 4); star.position.y = 7; g.add(...b, star); return t => { b.forEach((s, i) => s.material.opacity = .35 + .65 * Math.max(0, Math.sin(t * 3 + i * 1.3))); star.material.rotation = t * .5; }; },
    nick(g) { const p = []; [[0, 0, 1.5, 0xe23b2e], [1.7, .5, 1.1, 0x2f7fe0], [-1.5, .7, 1.2, 0x3fb563], [.3, -1.6, 1, 0xffc02e], [-.2, .1, .9, 0xff7fb5, 1.5]].forEach(([x, z, s, c, y = 0]) => p.push([B(s, s, s), c, x, y + s / 2, z], [B(s * 1.02, s * 1.02, s * .2), 0xffffff, x, y + s / 2, z])); g.add(mesh(p)); },
    easter(g) { const bands = [[0xffd34d, 1.1], [0xffffff, 1.7], [0x2f7fe0, 2.3], [0xffffff, 2.9], [0x3fb563, 3.5]]; g.add(mesh([ball(1.75, 0xd93a3a, 0, 2.3, 0, 1, 1.32, 1), ...bands.map(([c, y]) => { const r = 1.77 * Math.sqrt(Math.max(.05, 1 - ((y - 2.3) / 2.31) ** 2)); return [C(r, r, .2, 24), c, 0, y, 0]; }), [C(1.5, 1.8, .4, 18), WOOD, 0, .2, 0]])); },
    kupala(g) { const f = [0, 1, 2].map(i => glow([0xff6a1f, 0xff9a2e, 0xffd34d][i], 6 - i * 1.5)); f.forEach((s, i) => s.position.y = 1.2 + i * .7); g.add(mesh([0, 1, 2, 3, 4].map(i => [C(.14, .14, 2.6, 7).rotateZ(.5).rotateY(i * 1.256), 0x6b4a2e, 0, .9, 0])), ...f); return t => f.forEach((s, i) => s.scale.setScalar((6 - i * 1.5) * (1 + Math.sin(t * 9 + i * 2) * .14))); },
    flag(g) { const flags = [[0, 0, 7, 1.5], [-4.5, 2, 4.5, .9], [4.5, 2, 4.5, .9], [0, 4.8, 4.5, .9]].map(([x, z, h, s]) => { g.add(mesh([[C(.06, .09, h, 8), 0xd8dde6, x, h / 2, z]])); const f = mesh([[B(2 * s, .66 * s, .05), 0x2f7fe0, s, .33 * s, 0], [B(2 * s, .66 * s, .05), 0xffd21f, s, -.33 * s, 0]]); f.position.set(x, h - .75 * s, z); g.add(f); return f; }); return t => flags.forEach((f, i) => f.rotation.y = Math.sin(t * 1.7 + i) * .3); },
    ''(g) { g.add(mesh([[C(1.5, 1.7, .5, 16), 0x9aa0aa, 0, .25, 0], ...Array.from({length: 12}, (_, i) => ball(.3, [0xff6f91, 0xffc93c, 0xffffff, 0xb07cff][i % 4], Math.sin(i * 2.4) * (i % 3) * .5, .75, Math.cos(i * 2.4) * (i % 3) * .5))])); },
  };
  const star = () => { const s = glow(0xffd34d, 3); s.position.y = 3.1; return wrap(mesh([[C(.04, .04, 2.2, 6), WOOD, 0, 1.9, 0], [C(.5, .5, .12, 5).rotateX(Math.PI / 2), 0xffc02e, 0, 3.1, 0]]), s); };
  // дрібнота обабіч доріг: сніговики, тюльпани, соняшники, гарбузи
  const DECOR = {
    winter: [26, 1, () => solid([ball(.62, 0xf6f9ff, 0, .5, 0), ball(.45, 0xf6f9ff, 0, 1.3, 0), ball(.32, 0xf6f9ff, 0, 1.95, 0), ball(.05, 0x1a1a1a, -.11, 2.02, -.28), ball(.05, 0x1a1a1a, .11, 2.02, -.28), [cone(.07, .36, 6).rotateX(-Math.PI / 2), 0xf08a24, 0, 1.92, -.45], [C(.24, .28, .34, 10), 0xe23b2e, 0, 2.35, 0]])],
    spring: [420, 5, () => solid([-.25, 0, .22].flatMap((x, i) => [[C(.025, .03, .6, 5), 0x4f9a43, x, .3, i * .16 - .16], [new THREE.SphereGeometry(.13, 7, 6).scale(1, 1.35, 1), [0xff4f6d, 0xffc93c, 0xb86bff][i], x, .68, i * .16 - .16]]))],
    summer: [360, 6, () => solid([[C(.05, .06, 2, 6), 0x4f9a43, 0, 1, 0], [C(.5, .5, .08, 14).rotateX(Math.PI / 2 - .25), 0xffc81f, 0, 2.05, -.05], [C(.26, .26, .12, 12).rotateX(Math.PI / 2 - .25), 0x5a3a1c, 0, 2.05, -.08], [B(.6, .04, .26), 0x58a84a, .25, .9, 0], [B(.6, .04, .26), 0x58a84a, -.25, 1.25, 0]])],
    autumn: [150, 3, () => solid([ball(.42, 0xf07818, 0, .32, 0, 1.1, .8, 1.1), ball(.26, 0xff9a33, .65, .2, .2, 1.1, .8, 1.1), [C(.04, .06, .2, 5), 0x4f7a33, 0, .7, 0]])],
  };
  return {MAKE, site, PARTY, star, DECOR};
}
