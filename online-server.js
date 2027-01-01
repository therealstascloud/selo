// Сервер спільної гри «Аварійна бригада»: показує гравцям одне одного й передає чат.
// Повідомлень і положення не зберігає. Тримає таблицю тижня (прізвисько й рахунок), суму на відбудову з денними внесками, очки вулиць і перебіг поточної бурі чи виклику.
const ORIGINS = ['https://therealstascloud.github.io', 'http://localhost:8123'];
const MAX = 24, PER_IP = 4, CHAT = 120, CHAT_GAP = 2500, MUTE = 15 * 60e3, REPORTS = 3, STORM_EVERY = 20 * 60e3, STORM_LONG = 5 * 60e3, NODES = 10, JOINT = 5 * 60e3, JOINT_LONG = 4 * 60e3, GIVE = [20, 50, 100], GIVE_DAY = 300, STREETS = 8;
export const week = t => Math.floor((t / 864e5 + 3) / 7);   // тижні рахуємо від понеділка, UTC

const num = (v, a, b) => typeof v === 'number' && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : 0;
const plain = (s, n) => String(s ?? '').normalize('NFKC').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
// Лайку впізнаємо й тоді, коли літери замінено схожими чи розбито крапками
const SAME = {a: 'а', b: 'в', c: 'с', e: 'е', h: 'н', i: 'і', k: 'к', m: 'м', o: 'о', p: 'р', t: 'т', x: 'х', y: 'у', 0: 'о', 1: 'і', 3: 'з', 4: 'ч', 6: 'б', '@': 'а', и: 'и', ё: 'е', ы: 'и', э: 'е'};
const BAD = [/(^|[^а-яіїєґ])(на|ні|ни|по|а|о|от)?ху[йїєяеюілє]/, /п[иіе]зд/, /(^|[^а-яіїєґ])(за|від|ви|на|до|роз|раз|от|об|у|по|при|йо)?[єї]б[аиеулн]/, /(^|[^а-яіїєґ])(за|от|ви|на|до|раз|об|у|по|при)?[ьъ]?еб[аиу][тнлшч]/, /(^|[^а-яіїєґ])бля([тд]|$|[^а-яіїєґ])/, /бл[ая]т[ьи]/, /муд[аоі][кч]/, /г[ао]ндон/, /(^|[^а-яіїєґ])п[иіе]д[оа]р([аиоу]?с|[аиу]?($|[^а-яіїєґ]))/, /залуп/, /шлюх/, /курв/, /(^|[^а-яіїєґ])сук[аиоу]($|[^а-яіїєґ])/, /(^|[^а-яіїєґ])дроч/, /fuck|shit|bitch|cunt|nigg|faggot/];
const fold = s => [...s.toLowerCase()].map(c => SAME[c] ?? c).join('');
export function rude(text) {
  const low = text.toLowerCase(), f = fold(text), tight = f.replace(/[^а-яіїєґ]+/g, ' ').split(' ').reduce((a, w) => w.length === 1 && a.length && a.at(-1).one ? (a.at(-1).s += w, a) : (a.push({s: w, one: w.length === 1}), a), []).map(w => w.s).join(' ');
  return BAD.some(r => r.test(low) || r.test(f) || r.test(tight));
}
export const contact = text => /(https?:|www\.|t\.me|\b[\w-]+\.(com|net|org|ua|ru|me|io|gg|link|xyz|info)\b|@[\w]{4,})/i.test(text) || /(?:\d[\s().-]*){9,}/.test(text);
export const nick = s => { const n = plain(s, 16).replace(/[<>@#/\\:.]/g, ''); return n.length < 2 || rude(n) || contact(n) ? 'Бригада ' + (1 + Math.floor(Math.random() * 99)) : n; };

export class Room {
  constructor(ctx, env) { this.ctx = ctx; this.env = env; }
  count() { return this.ctx.getWebSockets().filter(w => w.deserializeAttachment()?.id).length; }
  all(msg) { this.others(null, msg); }

  // ---------- таблиця тижня: один окремий об'єкт на всіх
  async table(url) {
    const now = Date.now(), w = week(now), P = `w${w}:`, key = (url.searchParams.get('key') || '').slice(0, 40), add = Math.min(3, Math.max(0, Number(url.searchParams.get('add')) || 0)), S = this.ctx.storage;
    if (add && key) { const st = url.searchParams.get('st'); if (/^[0-7]$/.test(st || '')) { const t = await this.streets(now); t.now[+st] += add; await S.put('streets', t); } const old = await S.get(P + key); await S.put(P + key, [nick(url.searchParams.get('n')), (old?.[1] || 0) + add]); this.top = null; if (!old && this.clean !== w) { this.clean = w; for (const k of (await S.list({prefix: `w${w - 1}:`, limit: 500})).keys()) await S.delete(k); } return new Response('ok'); }
    if (!this.top || now - this.topAt > 15e3 || this.topWeek !== w) { this.top = [...(await S.list({prefix: P, limit: 2000})).entries()].map(([k, v]) => [k.slice(P.length), ...v]).sort((a, b) => b[2] - a[2]); this.topAt = now; this.topWeek = w; }
    const mine = this.top.findIndex(r => r[0] === key), rows = this.top.slice(0, 15).map(r => [r[1], r[2], r[0] === key]); if (mine >= 15) rows.push([`${mine + 1}. ${this.top[mine][1]}`, this.top[mine][2], true]); return Response.json(rows);
  }
  // ---------- вулиця проти вулиці: очки цього й минулого тижня
  async streets(now) {
    const w = week(now), zero = () => Array(STREETS).fill(0), t = (await this.ctx.storage.get('streets')) || {w, now: zero(), last: zero()}; if (t.w === w) return t;
    return {w, now: zero(), last: t.w === w - 1 ? t.now : zero()};
  }
  async street() { const r = this.env?.ROOM && await this.env.ROOM.get(this.env.ROOM.idFromName('board')).fetch('https://board/streets'); return r ? r.json() : null; }
  // ---------- відбудова: одна сума на всіх, за день від гравця не більше GIVE_DAY
  async village(url) {
    const S = this.ctx.storage, day = Math.floor(Date.now() / 864e5), P = `d${day}:`, key = (url.searchParams.get('key') || '').slice(0, 40), add = GIVE.find(n => n === Number(url.searchParams.get('add'))) || 0; let sum = (await S.get('build')) || 0, used = key ? (await S.get(P + key)) || 0 : 0; const ok = !!(add && key && used + add <= GIVE_DAY);
    if (ok) { sum += add; used += add; await S.put('build', sum); await S.put(P + key, used); if (this.tidy !== day) { this.tidy = day; for (const k of (await S.list({prefix: 'd', limit: 1000})).keys()) if (!k.startsWith(P)) await S.delete(k); } }
    return Response.json({sum, left: GIVE_DAY - used, ok});
  }
  async build(q = {}) { const r = this.env?.ROOM && await this.env.ROOM.get(this.env.ROOM.idFromName('board')).fetch('https://board/village?' + new URLSearchParams(q)); return r ? r.json() : null; }

  // ---------- спільний виклик: між бурями, разом лагодимо одну велику аварію
  async joint(now) {
    const k = Math.floor(now / JOINT); if (k % 4 === 0 || now - k * JOINT >= JOINT_LONG) return null; if (!this.jt) this.jt = await this.ctx.storage.get('joint');
    if (this.jt?.k !== k) { this.jt = {k, got: 0, need: Math.min(40, 10 + 5 * this.count()), who: []}; await this.ctx.storage.put('joint', this.jt); } return this.jt;
  }
  board(q) { return this.env?.ROOM ? this.env.ROOM.get(this.env.ROOM.idFromName('board')).fetch('https://board/table?' + new URLSearchParams(q)) : null; }

  // ---------- спільна буря: час рахують усі однаково, сервер лише відмічає полагоджене
  async storm(now) {
    const k = Math.floor(now / STORM_EVERY); if (now - k * STORM_EVERY >= STORM_LONG) return null; if (!this.st) this.st = await this.ctx.storage.get('storm'); if (this.st?.k !== k) { this.st = {k, done: Array(Math.min(NODES, 3 + 2 * this.count())).fill(''), score: {}}; await this.ctx.storage.put('storm', this.st); } return this.st;
  }

  async fetch(request) {
    const at = new URL(request.url); if (at.pathname === '/table') return this.table(at); if (at.pathname === '/village') return this.village(at); if (at.pathname === '/streets') return Response.json(await this.streets(Date.now()));
    const all = this.ctx.getWebSockets(), ip = request.headers.get('CF-Connecting-IP') || '?';
    if (all.length >= MAX) return new Response('full', {status: 503});
    if (all.filter(w => w.deserializeAttachment()?.ip === ip).length >= PER_IP) return new Response('too many', {status: 429});
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ip, id: 0, tokens: 20, at: Date.now(), chat: 0, mute: 0, by: []});
    return new Response(null, {status: 101, webSocket: client});
  }

  send(ws, msg) { try { ws.send(JSON.stringify(msg)); } catch {} }
  others(ws, msg) { const s = JSON.stringify(msg); for (const w of this.ctx.getWebSockets()) if (w !== ws && w.deserializeAttachment()?.id) try { w.send(s); } catch {} }

  async webSocketMessage(ws, raw) {
    const a = ws.deserializeAttachment(); if (!a) return;
    const now = Date.now(); a.tokens = Math.min(20, a.tokens + (now - a.at) / 1000 * 8) - 1; a.at = now;
    if (a.tokens < -40) { ws.close(1008, 'flood'); return; }
    if (a.tokens < 0 || typeof raw !== 'string' || raw.length > 600) { ws.serializeAttachment(a); return; }
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object') return;

    if (m.t === 'hi' && !a.id) {
      const used = new Set(this.ctx.getWebSockets().map(w => w.deserializeAttachment()?.id)); let id = 1; while (used.has(id)) id++;
      Object.assign(a, {id, n: nick(m.n), p: Math.floor(num(m.p, 0, 8)), h: Math.floor(num(m.h, 0, 3)), d: null, r: Math.floor(num(m.r, 0, 3)), u: Number.isInteger(m.u) && m.u >= 0 && m.u < STREETS ? m.u : -1, key: /^[0-9a-f]{24}$/.test(m.k) ? m.k : '', fix: 0, race: 0, fin: 0});
      ws.serializeAttachment(a);
      this.send(ws, {t: 'w', id, n: a.n, now, all: this.ctx.getWebSockets().map(w => w.deserializeAttachment()).filter(o => o?.id && o.id !== id).map(o => [o.id, o.n, o.p, o.h, o.d, o.r])});
      this.others(ws, {t: 'j', id, n: a.n, p: a.p, h: a.h, r: a.r}); return;
    }
    if (!a.id) return;
    if (m.t === 'm') {   // положення; null, коли гравець його приховує
      a.d = Array.isArray(m.d) ? [num(m.d[0], -2600, 3200), num(m.d[1], -2100, 3600), num(m.d[2], -7, 7), num(m.d[3], -10, 70)].map(v => Math.round(v * 100) / 100) : null;
      ws.serializeAttachment(a); this.others(ws, {t: 'm', id: a.id, d: a.d}); return;
    }
    if (m.t === 'h') { ws.serializeAttachment(a); this.others(ws, {t: 'h', id: a.id}); return; }
    if (m.t === 'c') {
      const text = plain(m.s, CHAT), no = why => { ws.serializeAttachment(a); this.send(ws, {t: 'x', why}); };
      if (!text) return no('empty'); if (a.mute > now) return no('mute'); if (now - a.chat < CHAT_GAP) return no('slow'); if (contact(text)) return no('contact'); if (rude(text)) { a.chat = now + 6000; return no('rude'); }
      a.chat = now; ws.serializeAttachment(a); const msg = {t: 'c', id: a.id, n: a.n, s: text}; this.others(ws, msg); this.send(ws, msg); return;
    }
    if (m.t === 'w') { if (now - a.fix >= 8000 && a.key) { a.fix = now; await this.board({key: a.key, n: a.n, add: 1, st: a.u}); } ws.serializeAttachment(a); return; }
    if (m.t === 'b') { ws.serializeAttachment(a); const r = await this.board({key: a.key}); if (r) this.send(ws, {t: 'b', top: await r.json()}); return; }
    if (m.t === 's') { ws.serializeAttachment(a); const s = await this.storm(now); if (s) this.send(ws, {t: 's', ...s}); return; }
    if (m.t === 'f') {
      const s = await this.storm(now), i = m.i; if (!s || m.k !== s.k || !Number.isInteger(i) || i < 0 || i >= s.done.length || s.done[i] || now - a.fix < 5000) { ws.serializeAttachment(a); if (s) this.send(ws, {t: 's', ...s}); return; }
      a.fix = now; ws.serializeAttachment(a); s.done[i] = a.n; const r = s.score[a.id] ||= [a.n, 0]; r[1]++; await this.ctx.storage.put('storm', s); this.all({t: 'f', id: a.id, k: s.k, i, n: a.n, score: s.score}); if (a.key) await this.board({key: a.key, n: a.n, add: 2, st: a.u}); return;
    }
    if (m.t === 'y') {   // удар ключем; якщо поруч напарник, рахуємо за два
      const j = await this.joint(now); if (!j) { ws.serializeAttachment(a); return; }
      if (m.q || m.k !== j.k || j.got >= j.need || now - (a.hit || 0) < 250) { ws.serializeAttachment(a); this.send(ws, {t: 'y', ...j}); return; }
      const pal = a.d && this.ctx.getWebSockets().some(w => { const o = w.deserializeAttachment(); return o?.id && o.id !== a.id && o.d && Math.hypot(o.d[0] - a.d[0], o.d[1] - a.d[1]) < 60; }), x = pal ? 2 : 1;
      a.hit = now; a.jk = j.k; ws.serializeAttachment(a); j.got = Math.min(j.need, j.got + x); if (!j.who.includes(a.n) && j.who.length < MAX) j.who.push(a.n); await this.ctx.storage.put('joint', j); this.all({t: 'y', ...j, id: a.id, x});
      if (j.got >= j.need) for (const w of this.ctx.getWebSockets()) { const o = w.deserializeAttachment(); if (o?.id && o.key && o.jk === j.k) await this.board({key: o.key, n: o.n, add: 2, st: o.u}); } return;
    }
    if (m.t === 'v') {   // внесок у відбудову; без суми лише питає, як справи
      const add = GIVE.includes(m.n) && a.key && now - (a.give || 0) > 600 ? m.n : 0; if (add) a.give = now; ws.serializeAttachment(a); const r = await this.build({key: a.key, ...(add && {add})}); if (!r) return;
      this.send(ws, {t: 'v', sum: r.sum, left: r.left, add: r.ok ? add : 0, want: m.n || 0}); if (r.ok) this.others(ws, {t: 'v', sum: r.sum, n: a.n, add}); return;
    }
    if (m.t === 'u') {   // обрати вулицю або лише подивитися рахунок
      if (Number.isInteger(m.s) && m.s >= 0 && m.s < STREETS) a.u = m.s; ws.serializeAttachment(a); const t = await this.street(); if (t) this.send(ws, {t: 'u', ...t}); return;
    }
    if (m.t === 'g') {   // перегони: хто натиснув за 20 секунд до старту, ті й їдуть
      const list = this.ctx.getWebSockets(), open = list.map(w => w.deserializeAttachment()?.race || 0).find(t => t - now > 4000); a.race = open || now + 20e3; a.fin = 0; ws.serializeAttachment(a); const crew = list.filter(w => w.deserializeAttachment()?.race === a.race), msg = {t: 'g', at: a.race, all: crew.map(w => w.deserializeAttachment()).map(o => [o.id, o.n])}; crew.forEach(w => this.send(w, msg)); return;
    }
    if (m.t === 'z') {
      const ms = num(m.ms, 0, 9e5), real = now - a.race; ws.serializeAttachment(a); if (!a.race || a.fin || ms < 25e3 || Math.abs(real - ms) > 4000) return; a.fin = ms; ws.serializeAttachment(a);
      const crew = this.ctx.getWebSockets().filter(w => w.deserializeAttachment()?.race === a.race), place = crew.filter(w => w.deserializeAttachment().fin).length; crew.forEach(w => this.send(w, {t: 'z', id: a.id, n: a.n, ms, place})); return;
    }
    if (m.t === 'r') {   // скарга: три різні адреси, і людина мовчить 15 хвилин
      ws.serializeAttachment(a); const bad = this.ctx.getWebSockets().find(w => w.deserializeAttachment()?.id === m.id), b = bad?.deserializeAttachment();
      if (!b || b.ip === a.ip) return; if (!b.by.includes(a.ip)) b.by.push(a.ip);
      if (b.by.length >= REPORTS) { b.mute = now + MUTE; b.by = []; this.send(bad, {t: 'x', why: 'mute'}); } bad.serializeAttachment(b); return;
    }
    ws.serializeAttachment(a);
  }

  async webSocketClose(ws, code) { this.gone(ws); try { ws.close([1004, 1005, 1006, 1015].includes(code) ? 1000 : code); } catch {} }
  async webSocketError(ws) { this.gone(ws); }
  gone(ws) { const a = ws.deserializeAttachment(); if (a?.id) { this.others(ws, {t: 'q', id: a.id}); a.id = 0; ws.serializeAttachment(a); } }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url), origin = request.headers.get('Origin');
    if (url.pathname === '/village') {   // видно всім, навіть без онлайну
      if (!ORIGINS.includes(origin)) return new Response('no', {status: 403}); const r = await env.ROOM.get(env.ROOM.idFromName('board')).fetch('https://board/village'), {sum} = await r.json(), st = await env.ROOM.get(env.ROOM.idFromName('board')).fetch('https://board/streets').then(q => q.json()).catch(() => null); return Response.json({sum, st}, {headers: {'Access-Control-Allow-Origin': origin, 'Cache-Control': 'max-age=30', Vary: 'Origin'}});
    }
    if (url.pathname !== '/online') return new Response('Сервер гри працює', {headers: {'content-type': 'text/plain; charset=utf-8'}});
    if (!ORIGINS.includes(origin)) return new Response('no', {status: 403});
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('websocket only', {status: 426});
    const room = Math.min(20, Math.max(1, Math.floor(Number(url.searchParams.get('room')) || 1)));
    return env.ROOM.get(env.ROOM.idFromName('kyiliv-' + room)).fetch(request);
  },
};
