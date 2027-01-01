// Спільна гра: з'єднання із сервером. Малює й показує все game.js
export const WHY = {slow: 'Не так швидко, зачекай секунду', contact: 'Посилання, номери й ніки в чаті заборонені', rude: 'Без лайки, будь ласка', mute: 'На тебе поскаржилися. Чат вимкнено на 15 хвилин', empty: ''};
export class Online {
  constructor(on, open = url => new WebSocket(url)) { Object.assign(this, {on, open, url: '', ws: null, id: 0, room: 1, want: false, tries: 0, players: new Map(), muted: new Set(), last: 0, sent: null, skew: 0}); }
  now() { return Date.now() + this.skew; }
  get live() { return this.id > 0; }
  start(url, me) { this.url = url; this.me = me; this.want = true; this.tries = 0; this.room = 1; this.dial(); }
  stop() { this.want = false; clearTimeout(this.timer); const w = this.ws; this.ws = null; this.id = 0; this.players.clear(); try { w?.close(1000); } catch {} this.on('state'); }
  dial() {
    if (!this.want || this.ws) return; let greeted = false; const ws = this.ws = this.open(`${this.url}?room=${this.room}`);
    ws.onopen = () => ws.send(JSON.stringify({t: 'hi', ...this.me}));
    ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch { return; } if (this.ws === ws) { if (m.t === 'w') { greeted = true; this.tries = 0; } this.take(m); } };
    ws.onclose = () => { if (this.ws !== ws) return; this.ws = null; this.id = 0; this.players.clear(); this.on('state'); if (!this.want) return; if (!greeted && this.room < 4) this.room++; else this.room = 1; this.tries++; if (this.tries < 9) this.timer = setTimeout(() => this.dial(), Math.min(30e3, 800 * 2 ** this.tries)); };
  }
  take(m) {
    const P = this.players, add = (id, n, p, h, d, r) => { const o = {id, n: String(n).slice(0, 16), p: p | 0, h: h | 0, r: r | 0, d: null, to: null, at: 0}; P.set(id, o); if (d) this.move(o, d); return o; };
    if (m.t === 'w') { this.id = m.id; this.name = m.n; if (Number.isFinite(m.now)) this.skew = m.now - Date.now(); P.clear(); m.all.forEach(a => add(...a)); this.sent = null; this.on('state'); }
    else if (m.t === 'j') { this.on('join', add(m.id, m.n, m.p, m.h, null, m.r)); this.sent = null; } else if (m.t === 'q') { const o = P.get(m.id); P.delete(m.id); this.muted.delete(m.id); if (o) this.on('left', o); }
    else if (m.t === 'm') { const o = P.get(m.id); if (o) this.move(o, m.d); } else if (m.t === 'h') { const o = P.get(m.id); if (o) this.on('horn', o); }
    else if (m.t === 'c') { if (!this.muted.has(m.id)) this.on('chat', {id: m.id, n: String(m.n), s: String(m.s), mine: m.id === this.id}); } else if (m.t === 'x') this.on('no', m.why);
    else if (m.t === 's') this.on('storm', {k: m.k, done: m.done.map(n => n ? String(n) : ''), score: m.score}); else if (m.t === 'f') this.on('fixed', {id: m.id, k: m.k, i: m.i, n: String(m.n), score: m.score});
    else if (m.t === 'g') this.on('race', {at: m.at, all: m.all}); else if (m.t === 'z') this.on('finish', {id: m.id, n: String(m.n), ms: m.ms, place: m.place}); else if (m.t === 'b') this.on('board', m.top); else if (m.t === 'y') this.on('joint', m); else if (m.t === 'v') this.on('village', m); else if (m.t === 'u') this.on('streets', m);
  }
  move(o, d) {   // показуємо із запізненням 0,35 с: так між двома відомими точками рух завжди плавний
    if (!Array.isArray(d)) { o.buf = []; o.d = null; return; } const [x, y, yaw, v] = d.map(Number), at = performance.now(), B = o.buf ||= [], z = B.at(-1); if (z && Math.hypot(z.x - x, z.y - y) > 60) B.length = 0; if (B.length && at - B.at(-1).at > 900) B.push({...B.at(-1), v: 0, at: at - 280}); B.push({x, y, yaw, v, at}); if (B.length > 12) B.shift(); o.d ||= {x, y, yaw, v};
  }
  say(t, extra) { if (this.live && this.ws?.readyState === 1) this.ws.send(JSON.stringify({t, ...extra})); }
  report(d) {   // шлемо рідко: лише коли є кому дивитися й щось змінилося
    const now = performance.now(), gap = this.players.size ? 260 : 15e3; if (!this.live || now - this.last < gap) return; const s = this.sent;
    if (s !== null && (d === null ? s === 'none' : s !== 'none' && Math.hypot(s[0] - d[0], s[1] - d[1]) < .4 && Math.abs(s[2] - d[2]) < .05 && Math.abs(s[3] - d[3]) < .6)) return; this.last = now; this.sent = d ?? 'none'; this.say('m', {d});
  }
  step(dt) {
    const t = performance.now() - 350, near = a => Math.atan2(Math.sin(a), Math.cos(a));
    for (const o of this.players.values()) { const B = o.buf; if (!B?.length || !o.d) continue; while (B.length > 2 && B[1].at <= t) B.shift(); const a = B[0], b = B[1]; let x, y, yaw, v;
      if (b && t >= a.at) { const k = Math.min(1, (t - a.at) / Math.max(1, b.at - a.at)); x = a.x + (b.x - a.x) * k; y = a.y + (b.y - a.y) * k; yaw = a.yaw + near(b.yaw - a.yaw) * k; v = a.v + (b.v - a.v) * k; } else { const e = b ? 0 : Math.min(.35, Math.max(0, t - a.at) / 1000); x = a.x + Math.sin(a.yaw) * a.v * e; y = a.y + Math.cos(a.yaw) * a.v * e; yaw = a.yaw; v = e < .35 ? a.v : 0; }
      const s = 1 - Math.exp(-dt * 14); o.d.x += (x - o.d.x) * s; o.d.y += (y - o.d.y) * s; o.d.yaw += near(yaw - o.d.yaw) * s; o.d.v = v; }
  }
}
