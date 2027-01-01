// Спільна гра: з'єднання із сервером. Малює й показує все game.js
export const WHY = {slow: 'Не так швидко, зачекай секунду', contact: 'Посилання, номери й ніки в чаті заборонені', rude: 'Без лайки, будь ласка', mute: 'На тебе поскаржилися. Чат вимкнено на 15 хвилин', empty: ''};
export class Online {
  constructor(on, open = url => new WebSocket(url)) { Object.assign(this, {on, open, url: '', ws: null, id: 0, room: 1, want: false, tries: 0, players: new Map(), muted: new Set(), last: 0, sent: null}); }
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
    const P = this.players, add = (id, n, p, h, d) => { const o = {id, n: String(n).slice(0, 16), p: p | 0, h: h | 0, d: null, to: null, at: 0}; P.set(id, o); if (d) this.move(o, d); return o; };
    if (m.t === 'w') { this.id = m.id; this.name = m.n; P.clear(); m.all.forEach(a => add(...a)); this.sent = null; this.on('state'); }
    else if (m.t === 'j') { this.on('join', add(m.id, m.n, m.p, m.h)); this.sent = null; } else if (m.t === 'q') { const o = P.get(m.id); P.delete(m.id); this.muted.delete(m.id); if (o) this.on('left', o); }
    else if (m.t === 'm') { const o = P.get(m.id); if (o) this.move(o, m.d); } else if (m.t === 'h') { const o = P.get(m.id); if (o) this.on('horn', o); }
    else if (m.t === 'c') { if (!this.muted.has(m.id)) this.on('chat', {id: m.id, n: String(m.n), s: String(m.s), mine: m.id === this.id}); } else if (m.t === 'x') this.on('no', m.why);
  }
  move(o, d) { if (!Array.isArray(d)) { o.to = o.d = null; return; } const [x, y, yaw, v] = d.map(Number); o.to = {x, y, yaw, v}; o.at = performance.now(); if (!o.d || Math.hypot(o.d.x - x, o.d.y - y) > 60) o.d = {...o.to}; }
  say(t, extra) { if (this.live && this.ws?.readyState === 1) this.ws.send(JSON.stringify({t, ...extra})); }
  report(d) {   // шлемо рідко: лише коли є кому дивитися й щось змінилося
    const now = performance.now(), gap = this.players.size ? 260 : 15e3; if (!this.live || now - this.last < gap) return; const s = this.sent;
    if (s !== null && (d === null ? s === 'none' : s !== 'none' && Math.hypot(s[0] - d[0], s[1] - d[1]) < .4 && Math.abs(s[2] - d[2]) < .05)) return; this.last = now; this.sent = d ?? 'none'; this.say('m', {d});
  }
  step(dt) { const now = performance.now(); for (const o of this.players.values()) if (o.to) { const t = Math.min(.6, (now - o.at) / 1000), x = o.to.x + Math.sin(o.to.yaw) * o.to.v * t, y = o.to.y + Math.cos(o.to.yaw) * o.to.v * t, k = 1 - Math.exp(-dt * 7); o.d.x += (x - o.d.x) * k; o.d.y += (y - o.d.y) * k; const a = o.to.yaw - o.d.yaw; o.d.yaw += Math.atan2(Math.sin(a), Math.cos(a)) * k; o.d.v = o.to.v; } }
}
