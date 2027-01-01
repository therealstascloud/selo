// Міні-ігри ремонту: дроти, гілка, кіт, щиток, і вудка.
// Кожна отримує місце box і o = {n: складність, tools, ok(), slip(текст), win(дані), tip(текст), beep(висота)}
// і повертає {peek: час стоїть, step(dt, бот)}
const NS = 'http://www.w3.org/2000/svg', clamp = (v, a, b) => Math.min(b, Math.max(a, v)), any = a => a[Math.floor(Math.random() * a.length)];
const el = (name, at = {}, parent) => { const e = document.createElementNS(NS, name); for (const k in at) e.setAttribute(k, at[k]); parent?.append(e); return e; };
const mix = list => list.map(v => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map(v => v[1]);
function board(box, w, h, label) {   // малюнок і дотики в його координатах
  const s = el('svg', {viewBox: `0 0 ${w} ${h}`, role: 'img', 'aria-label': label}); box.replaceChildren(s);
  const at = e => { const r = s.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * w, (e.clientY - r.top) / r.height * h]; };
  const drag = (down, move, up) => { s.addEventListener('pointerdown', e => { e.preventDefault(); try { s.setPointerCapture(e.pointerId); } catch {} down(...at(e)); }); s.addEventListener('pointermove', e => move(...at(e))); for (const n of ['pointerup', 'pointercancel']) s.addEventListener(n, () => up()); };
  return {s, drag};
}

// ---------- з'єднай дроти ----------
const WIRE = ['#ff5a4d', '#4db2ff', '#ffd23f', '#5fe08a', '#d58bff'];
export function lay(n, size) {   // спершу прокладаємо дроти самі, тож розв'язок є завжди
  for (let t = 0; t < 4000; t++) {
    const used = new Set(), out = [];
    while (out.length < n) {
      const free = []; for (let i = 0; i < size * size; i++) if (!used.has(i)) free.push(i); if (free.length < 3) break;
      const p = [any(free)], want = 3 + Math.floor(Math.random() * (size - 1)); while (p.length < want) { const c = near(p.at(-1), size).filter(k => !used.has(k) && !p.includes(k)); if (!c.length) break; p.push(any(c)); }
      const a = p[0], b = p.at(-1), gap = Math.abs(a % size - b % size) + Math.abs(Math.floor(a / size) - Math.floor(b / size)); if (p.length < 3 || gap < 2) break; p.forEach(k => used.add(k)); out.push(p);
    }
    if (out.length === n && used.size >= size * size * .55) return out;
  }
  return Array.from({length: n}, (_, r) => Array.from({length: size}, (_, c) => r * size + c));
}
const near = (k, s) => [k % s ? k - 1 : -1, k % s < s - 1 ? k + 1 : -1, k >= s ? k - s : -1, k < s * (s - 1) ? k + s : -1].filter(v => v >= 0);
export function wires(box, o) {
  const size = o.n < 11 ? 5 : 6, n = o.n < 6 ? 3 : o.n < 11 ? 4 : 5, U = 300 / size, answer = lay(n, size), ends = new Map(), path = answer.map(() => []); answer.forEach((p, i) => { ends.set(p[0], i); ends.set(p.at(-1), i); });
  const {s, drag} = board(box, 300, 300, 'З’єднай кінці дротів одного кольору'), mid = k => [(k % size + .5) * U, (Math.floor(k / size) + .5) * U]; let now = -1, won = 0, wait = 0, next = 0;
  for (let k = 0; k < size * size; k++) { const [x, y] = mid(k); el('rect', {x: x - U / 2 + 2, y: y - U / 2 + 2, width: U - 4, height: U - 4, rx: 9, fill: '#0d1322', stroke: '#26314c'}, s); }
  const lines = answer.map((_, i) => el('polyline', {fill: 'none', stroke: WIRE[i], 'stroke-width': U * .26, 'stroke-linecap': 'round', 'stroke-linejoin': 'round'}, s));
  const plugs = answer.map((p, i) => [p[0], p.at(-1)].map(k => { const [x, y] = mid(k), g = el('g', {}, s); el('circle', {cx: x, cy: y, r: U * .33, fill: WIRE[i]}, g); const q = el('circle', {cx: x, cy: y, r: U * .15, fill: '#0d1322'}, g); return q; }));
  const full = i => path[i].length > 1 && ends.get(path[i].at(-1)) === i, owner = k => path.findIndex(p => p.includes(k));
  const show = () => { path.forEach((p, i) => { lines[i].setAttribute('points', p.map(k => mid(k).join()).join(' ')); plugs[i].forEach(q => q.setAttribute('fill', full(i) ? '#ffffff' : '#0d1322')); }); o.tip(`З’єднано ${path.filter((_, i) => full(i)).length} із ${n}. Без перетинів!`); };
  const cell = (x, y) => x < 0 || y < 0 || x >= 300 || y >= 300 ? -1 : Math.floor(y / U) * size + Math.floor(x / U);
  const enter = k => {   // один крок пальця; чужий дріт не пускає
    const p = path[now], back = p.indexOf(k); if (back >= 0) { p.length = back + 1; return true; } if (full(now) || !near(p.at(-1), size).includes(k)) return false; if (ends.has(k) && ends.get(k) !== now || owner(k) >= 0) return false; p.push(k); if (full(now)) { o.ok(); if (path.every((_, i) => full(i))) won = .4; now = -1; } return true;
  };
  drag((x, y) => { if (won) return; const k = cell(x, y); if (k < 0) return; if (ends.has(k)) { now = ends.get(k); path[now] = [k]; } else { now = owner(k); if (now >= 0) path[now].length = path[now].indexOf(k) + 1; } show(); },
    (x, y) => { for (let i = 0; i < 12 && now >= 0; i++) { const k = cell(clamp(x, 0, 299), clamp(y, 0, 299)), c = path[now].at(-1); if (k === c) break; const dx = k % size - c % size, dy = Math.floor(k / size) - Math.floor(c / size), a = c + Math.sign(dx), b = c + Math.sign(dy) * size; if (!(path[now].includes(k) ? enter(k) : Math.abs(dx) >= Math.abs(dy) ? enter(a) || dy && enter(b) : enter(b) || dx && enter(a))) break; } show(); }, () => { now = -1; });
  show(); return {answer, step(dt, bot) { if (won && (won -= dt) <= 0) { won = 0; return o.win(); } if (bot && !won && (wait += dt) > (bot === 'slow' ? 1.3 : .8)) { wait = 0; if (next < n) { path[next] = [...answer[next]]; next++; o.ok(); show(); if (next === n) won = .3; } } }};
}

// ---------- розпиляй гілку ----------
export function saw(box, o) {
  const {s, drag} = board(box, 300, 190, 'Води пилкою туди й сюди, не зачепи дроти'), need = 1350 * (1 - o.tools * .07), room = clamp(64 - o.n * 1.1 + o.tools * 1.2, 48, 66); let x = 150, want = 150, hold = false, got = 0, t = 0, lock = 0, won = 0, side = 0, dust = 0;
  el('rect', {width: 300, height: 190, rx: 14, fill: '#1b2b4a'}, s); el('path', {d: 'M0 158q75-22 150-8t150-6v46H0z', fill: '#e8f0ff', opacity: .16}, s);
  const wire = [0, 1].map(() => { const g = el('g', {}, s); el('path', {d: 'M0-10v210', stroke: '#0a0e18', 'stroke-width': 7}, g); el('path', {d: 'M0-10v210', stroke: '#ffd23f', 'stroke-width': 3}, g); el('path', {d: 'M-5 22l8 9h-6l7 10', stroke: '#fff3c0', 'stroke-width': 2, fill: 'none'}, g); return g; });
  const falls = el('g', {}, s); el('rect', {x: 122, y: 84, width: 56, height: 130, rx: 9, fill: '#8a5a34'}, s); el('path', {d: 'M134 96v94M150 92v98M165 98v92', stroke: '#6d4426', 'stroke-width': 3}, s);
  el('path', {d: 'M122-10h56v94h-56z', fill: '#95623a'}, falls); el('path', {d: 'M134-6v82M150-6v86M165-6v80', stroke: '#744a2a', 'stroke-width': 3}, falls); el('path', {d: 'M176 30q34-4 42-26M124 48q-30 0-40-24', stroke: '#95623a', 'stroke-width': 10, fill: 'none', 'stroke-linecap': 'round'}, falls); for (const [a, b] of [[222, 2], [206, 22], [80, 18], [96, 40]]) el('circle', {cx: a, cy: b, r: 15, fill: '#4fa35a'}, falls);
  const cut = el('rect', {x: 122, y: 81, width: 0, height: 6, fill: '#2a180c'}, s), blade = el('g', {}, s); el('path', {d: 'M-48 76H48V88' + Array.from({length: 12}, () => 'l-4 7l-4-7').join('') + 'z', fill: '#dfe7f2', stroke: '#7f8ba0', 'stroke-width': 1.5}, blade); for (const a of [-60, 46]) el('rect', {x: a, y: 62, width: 14, height: 38, rx: 7, fill: '#ff8a2a'}, blade);
  const chips = Array.from({length: 7}, () => el('circle', {r: 2.6, fill: '#f0cf96', opacity: 0}, s)); o.tip('Води пальцем ліворуч і праворуч. Не зачепи дроти');
  drag((a) => { hold = true; want = a; }, a => { if (hold) want = a; }, () => hold = false);
  return {step(dt, bot) {
    t += dt; lock -= dt; if (won) { falls.setAttribute('transform', `translate(${won * 30} ${won * won * 420}) rotate(${won * 40} 150 60)`); if ((won += dt) > .7) { won = 0; o.win(); } return; }
    const sway = Math.sin(t * 1.3) * (4 + Math.min(o.n, 12) * .5), L = 150 - room + sway, R = 150 + room + sway; wire[0].setAttribute('transform', `translate(${L - 64})`); wire[1].setAttribute('transform', `translate(${R + 64})`);
    if (bot) { hold = true; want = 150 + sway + Math.sin(t * (bot === 'slow' ? 7 : 10)) * 28; } if (!hold || lock > 0) want = lock > 0 ? 150 : want; const old = x; x += clamp(want - x, -900 * dt, 900 * dt); const d = Math.abs(x - old);
    if (hold && lock <= 0) { if (x < L || x > R) { lock = .55; o.slip(any(['Бзз! Це ж дріт!', 'Обережно, дроти поруч!', 'Іскри! Тримай посередині'])); blade.firstChild.setAttribute('fill', '#ff8d7d'); } else { got += d; dust += d; if (Math.sign(x - old) && Math.sign(x - old) !== side && d > .4) { side = Math.sign(x - old); o.beep(side > 0 ? 210 : 160); } } } if (lock <= 0) blade.firstChild.setAttribute('fill', '#dfe7f2');
    const k = Math.min(1, got / need); cut.setAttribute('width', 56 * k); blade.setAttribute('transform', `translate(${x})`); chips.forEach((c, i) => { const q = (t * 2.2 + i / 7) % 1; c.setAttribute('opacity', d > .6 && lock <= 0 ? 1 - q : 0); c.setAttribute('cx', 150 + (i - 3) * 9 * (1 + q)); c.setAttribute('cy', 90 + q * q * 70); });
    o.bar(k); if (k >= 1) { won = .01; o.ok(); }
  }};
}

// ---------- примани кота ----------
export function lure(box, o) {
  const {s, drag} = board(box, 300, 260, 'Тримай ковбаску біля кота й не смикай'), long = 4.6 - o.tools * .25 + Math.min(o.n, 12) * .08, calm = Math.max(330, 620 - o.n * 18 + o.tools * 20); let x = 236, y = 218, tx = x, ty = y, hold = false, ox = 0, oy = 0, k = 0, t = 0, scare = 0, speed = 0, won = 0, lx = x, ly = y;
  el('rect', {width: 300, height: 260, rx: 14, fill: '#1b2b4a'}, s); for (const [a, b, r] of [[40, 40, 1.6], [90, 24, 1.2], [250, 50, 1.6], [272, 110, 1.2], [30, 130, 1.3]]) el('circle', {cx: a, cy: b, r, fill: '#fff', opacity: .7}, s);
  el('path', {d: 'M0 236q80-16 150-4t150-6v34H0z', fill: '#dfe9ff', opacity: .22}, s); el('rect', {x: 142, y: 20, width: 16, height: 222, rx: 5, fill: '#8a6a4c'}, s); el('rect', {x: 86, y: 30, width: 128, height: 10, rx: 4, fill: '#9b7856'}, s); el('path', {d: 'M0 22q50 12 92 8M208 30q46 4 92-8', stroke: '#0a0e18', 'stroke-width': 3, fill: 'none'}, s);
  const ring = el('circle', {r: 36, fill: '#5fe08a', 'fill-opacity': .13, stroke: '#5fe08a', 'stroke-width': 2.5, 'stroke-dasharray': '7 7'}, s), cat = el('g', {}, s); el('path', {d: 'M8-40q24-12 12-34', stroke: '#e8872e', 'stroke-width': 8, fill: 'none', 'stroke-linecap': 'round'}, cat); el('ellipse', {cx: 0, cy: -24, rx: 19, ry: 26, fill: '#e8872e'}, cat); el('path', {d: 'M-12-32h10M-14-22h11M4-34h10M5-24h11', stroke: '#c56a1c', 'stroke-width': 4, 'stroke-linecap': 'round'}, cat);
  el('path', {d: 'M-18 0l-3-18 14 7h14l14-7-3 18a18 16 0 1 1-36 0z', fill: '#f0963c'}, cat); const eyes = [-7, 7].map(a => el('circle', {cx: a, cy: 1, r: 4, fill: '#1c2b18'}, cat)); for (const a of [-8, 6]) el('circle', {cx: a, cy: -.5, r: 1.3, fill: '#fff'}, cat); el('path', {d: 'M-3 8h6l-3 3zM-20 7l-9-2M-20 11l-9 2M20 7l9-2M20 11l9 2', fill: '#ffb3b3', stroke: '#fff', 'stroke-width': 1}, cat);
  const food = el('g', {style: 'cursor:grab'}, s); el('path', {d: 'M0 14v60', stroke: '#c9a36a', 'stroke-width': 5, 'stroke-linecap': 'round'}, food); el('path', {d: 'M-19-5q19 15 38 0', stroke: '#c9473c', 'stroke-width': 16, fill: 'none', 'stroke-linecap': 'round'}, food); el('path', {d: 'M-13-4q13 9 26 0', stroke: '#ef8d7e', 'stroke-width': 4, fill: 'none', 'stroke-linecap': 'round'}, food); const mew = el('text', {'text-anchor': 'middle', fill: '#fff', 'font-size': 17, 'font-weight': 700}, s);
  drag((a, b) => { hold = true; ox = tx - a; oy = ty - b; if (Math.hypot(ox, oy) > 70) ox = oy = 0; }, (a, b) => { if (hold) { tx = clamp(a + ox, 12, 288); ty = clamp(b + oy, 12, 236); } }, () => hold = false); o.tip('Тягни ковбаску в зелене коло. Повільно!');
  return {step(dt, bot) {
    t += dt; scare -= dt; const cy = 62 + k * 140, gx = 150 + Math.sin(t * .9) * (16 + Math.min(o.n, 12) * 1.5), gy = Math.min(232, cy + 34); if (bot) { const q = 1 - Math.exp(-dt * 3); tx += (gx - tx) * q; ty += (gy - ty) * q; } x += (tx - x) * Math.min(1, dt * 24); y += (ty - y) * Math.min(1, dt * 24); speed += (Math.hypot(x - lx, y - ly) / Math.max(dt, .001) - speed) * Math.min(1, dt * 9); lx = x; ly = y; const d = Math.hypot(x - gx, y - gy), close = d < 36;
    if (won) { if ((won -= dt) <= 0) { won = 0; o.win(); } } else if (scare <= 0) { if (Math.hypot(x - 150, y - cy) < 84 && speed > calm) { scare = 1.1; k = Math.max(0, k - .22); o.slip(any(['Мяв! Не смикай, він злякався!', 'Ш-ш-ш… Повільніше', 'Тепер він образився. Спокійно'])); } else if (close) { k = Math.min(1, k + dt / long); if (k >= 1) { won = .45; o.ok(); } } }
    cat.setAttribute('transform', `translate(150 ${62 + k * 140 + (close && scare <= 0 ? Math.sin(t * 9) * 1.5 : 0)}) ${scare > 0 ? `rotate(${Math.sin(t * 50) * 5})` : ''}`); eyes.forEach(e => e.setAttribute('r', scare > 0 ? 6 : 4)); ring.setAttribute('cx', gx); ring.setAttribute('cy', gy); ring.setAttribute('stroke', scare > 0 ? '#ff6a58' : '#5fe08a'); ring.setAttribute('fill', scare > 0 ? '#ff6a58' : '#5fe08a'); ring.setAttribute('fill-opacity', close ? .28 : .1); food.setAttribute('transform', `translate(${x} ${y})`); mew.setAttribute('x', 150); mew.setAttribute('y', 50 + k * 140 - 36); const say = won ? 'Мур!' : scare > 0 ? '!!!' : ''; if (mew.textContent !== say) mew.textContent = say; o.bar(k);
  }};
}

// ---------- щиток ----------
let lastOrder = '';
export function panel(box, o) {   // запам'ятай порядок, у якому блимали автомати
  const n = o.n < 6 ? 3 : o.n < 11 ? 4 : 5, pace = .62 + o.tools * .03; let order, t, done, lock, won = 0, misses = 0, seen = -1, wait = 0; box.innerHTML = '<div class="sw">' + Array.from({length: 6}, (_, i) => `<button type="button" aria-label="Автомат ${i + 1}"><i></i><b>${i + 1}</b></button>`).join('') + '</div>'; const keys = [...box.querySelectorAll('button')];
  const fresh = () => { do order = mix([0, 1, 2, 3, 4, 5]).slice(0, n); while (order.join() === lastOrder); lastOrder = order.join(); misses = 0; again(); }, again = () => { t = -.35; done = 0; lock = 0; seen = -1; keys.forEach(k => k.className = ''); o.tip('Запам’ятай порядок'); }, ask = () => t > n * pace + .1;
  const press = i => { if (!ask() || lock > 0 || won || keys[i].className === 'on') return; if (order[done] === i) { done++; keys[i].className = 'on'; o.beep(420 + done * 90); if (done === n) { won = .4; o.ok(); } else o.tip(`Вмикай у тому ж порядку: ${done} із ${n}`); } else { keys[i].className = 'bad'; lock = .7; misses++; o.slip(any(['Клац! Не той!', 'Пробки вибило, спочатку'])); } };
  keys.forEach((k, i) => k.addEventListener('pointerdown', e => { e.preventDefault(); press(i); })); keys.forEach((k, i) => k.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); press(i); } })); fresh();
  return {get peek() { return !ask(); }, get order() { return order; }, step(dt, bot) {
    if (won) { if ((won -= dt) <= 0) { won = 0; o.win(); } return; } if (lock > 0) { if ((lock -= dt) <= 0) misses > 1 ? fresh() : again(); return; } const was = ask(); t += dt;
    if (!ask()) { const i = Math.floor(t / pace), lit = t > 0 && i < n && t % pace < pace * .78 ? order[i] : -1; keys.forEach((k, j) => k.className = j === lit ? 'lit' : ''); if (lit >= 0 && i !== seen) { seen = i; o.beep(420 + (i + 1) * 90); } } else { if (!was) { keys.forEach(k => k.className = ''); o.tip(`Вмикай у тому ж порядку: 0 із ${n}`); } if (bot && (wait += dt) > (bot === 'slow' ? .8 : .45)) { wait = 0; press(order[done]); } }
  }};
}

// ---------- вудка ----------
export const FISH = [['Карась', '#c9a24b', 200, 900, 30], ['Окунь', '#7fa35a', 200, 1100, 26], ['Плітка', '#b9c6d6', 100, 500, 20], ['Короп', '#c98a3a', 1200, 7000, 12], ['Щука', '#6f9a63', 1000, 6000, 8], ['Сом', '#6c7184', 4000, 24000, 4]];
export function rod(box, o) {   // чекай, підсічи, веди до берега
  const {s, drag} = board(box, 300, 220, 'Риболовля: дочекайся клювання, тоді тягни'); let phase = 'wait', t = 0, bite = 1.6 + Math.random() * 2.6, pull = 0, k = .25, hold = false, won = 0, jerk = 0, tired = 0, out = 0; const total = FISH.reduce((a, f) => a + f[4], 0); let r = Math.random() * total, id = 0; while ((r -= FISH[id][4]) > 0) id++; const [name, color, lo, hi] = FISH[id], grams = Math.round((lo + (hi - lo) * Math.random() ** 2.2) / 10) * 10, strong = .5 + id * .1;
  el('rect', {width: 300, height: 220, rx: 14, fill: '#22406b'}, s); el('rect', {y: 84, width: 300, height: 136, rx: 14, fill: '#1c5f86'}, s); const waves = [100, 132, 168].map(y => el('path', {d: `M-40 ${y}q20-9 40 0t40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0`, stroke: '#8fd0f0', 'stroke-opacity': .35, 'stroke-width': 3, fill: 'none'}, s));
  const line = el('path', {stroke: '#eef4ff', 'stroke-width': 1.5, fill: 'none'}, s), pole = el('path', {stroke: '#d9a35a', 'stroke-width': 6, 'stroke-linecap': 'round', fill: 'none'}, s), fish = el('g', {opacity: 0}, s); el('path', {d: 'M-26 0q22-20 46-2l16-13-3 15 3 15-16-13q-24 18-46-2z', fill: color, stroke: '#0e2436', 'stroke-width': 2}, fish); el('circle', {cx: -14, cy: -3, r: 3, fill: '#0e1a28'}, fish);
  const bob = el('g', {}, s); el('circle', {r: 10, fill: '#fff'}, bob); el('path', {d: 'M-10 0a10 10 0 0 1 20 0z', fill: '#ff4d3d'}, bob); const note = el('text', {x: 150, y: 40, 'text-anchor': 'middle', fill: '#ffd23f', 'font-size': 30, 'font-weight': 800}, s), meter = el('g', {opacity: 0}, s); el('rect', {x: 20, y: 196, width: 260, height: 12, rx: 6, fill: '#0d1322'}, meter); el('rect', {x: 198, y: 196, width: 82, height: 12, rx: 6, fill: '#7a2a26'}, meter); const bar = el('rect', {x: 20, y: 196, width: 0, height: 12, rx: 6, fill: '#5fe08a'}, meter);
  const reset = text => { phase = 'wait'; t = 0; bite = 1.4 + Math.random() * 2.4; k = .25; pull = 0; fish.setAttribute('opacity', 0); meter.setAttribute('opacity', 0); o.tip(text); }; o.tip('Чекай, поки поплавець пірне');
  drag(() => { hold = true; if (phase === 'wait') { if (t > .25) { o.slip('Зарано! Сполохали рибу'); reset('Чекай, поки поплавець пірне'); } } else if (phase === 'bite') { phase = 'reel'; t = 0; k = .25; pull = .3; fish.setAttribute('opacity', 1); meter.setAttribute('opacity', 1); o.ok(); o.tip('Тримай, щоб тягнути. Червоне: відпусти'); } }, () => {}, () => hold = false);
  return {name, grams, id, get phase() { return phase; }, step(dt, bot) {
    t += dt; waves.forEach((w, i) => w.setAttribute('transform', `translate(${Math.sin(t * .8 + i * 2) * 14})`)); let bx = 96, by = 96 + Math.sin(t * 2.2) * 2.5; note.textContent = '';
    if (phase === 'wait') { if (t > bite) { phase = 'bite'; t = 0; o.beep(880); o.tip('Клює! Тисни!'); } else if (t > bite - .5) by += Math.sin(t * 30) * 2; }
    else if (phase === 'bite') { by = 116; note.textContent = '!'; if (bot && t > .3) { phase = 'reel'; t = 0; pull = .3; fish.setAttribute('opacity', 1); meter.setAttribute('opacity', 1); } if (t > 1.25) { o.slip('Зірвалась! Наступна буде наша'); reset('Чекай, поки поплавець пірне'); } }
    else if (phase === 'reel') {
      if ((tired -= dt) < 0) { tired = .7 + Math.random() * 1.1; jerk = Math.random() < .5 ? strong : 0; } if (bot) hold = pull < .55; pull = clamp(pull + dt * (hold ? .62 + jerk * .75 : -.95), 0, 1); k = clamp(k + dt * (hold ? .34 - jerk * .1 : pull > .2 ? .04 : -.1), 0, 1); bx = 70 + k * 130; by = 158 - k * 50 + Math.sin(t * 9) * 3 * (1 + jerk); fish.setAttribute('transform', `translate(${bx} ${by + 14}) rotate(${Math.sin(t * 12) * (5 + jerk * 14)}) scale(${-(.8 + id * .09)} ${.8 + id * .09})`); bar.setAttribute('width', 260 * pull); bar.setAttribute('fill', pull > .68 ? '#ff5a45' : '#5fe08a'); o.bar(k);
      if (pull >= 1) { o.slip('Ой, волосінь луснула!'); reset('Ще раз: червоне відпускай'); } else if (k <= 0) { o.slip('Втекла!'); reset('Чекай, поки поплавець пірне'); } else if (k >= 1) { phase = 'got'; won = 1.1; o.ok(); o.tip(`${name}, ${grams < 1000 ? grams + ' г' : (grams / 1000).toFixed(1).replace('.', ',') + ' кг'}!`); } }
    else if (phase === 'got') { out += dt; bx = 150; by = 92 - Math.sin(Math.min(1, out / .5) * 1.57) * 30; fish.setAttribute('transform', `translate(150 ${by}) rotate(${Math.sin(out * 20) * 8}) scale(1.7)`); meter.setAttribute('opacity', 0); if ((won -= dt) <= 0) { phase = 'end'; o.win({name, grams, id}); } }
    bob.setAttribute('transform', `translate(${bx} ${by})`); bob.setAttribute('opacity', phase === 'reel' || phase === 'got' || phase === 'end' ? 0 : 1); const bend = phase === 'reel' ? 18 + pull * 30 : 4; pole.setAttribute('d', `M296 190Q270 ${80 + bend * .4} 214 ${34 + bend}`); line.setAttribute('d', `M214 ${34 + bend}Q${(214 + bx) / 2} ${phase === 'reel' ? (by + 40) / 2 : by} ${bx} ${by}`);
  }};
}
export const MINIS = {wires, saw, lure, panel, rod};
