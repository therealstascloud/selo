// Сервер спільної гри «Аварійна бригада»: показує гравцям одне одного й передає чат.
// Нічого не зберігає: ні повідомлень, ні імен, ні положення. IP потрібен лише як захист від засмічення.
const ORIGINS = ['https://therealstascloud.github.io'];
const MAX = 24, PER_IP = 4, CHAT = 120, CHAT_GAP = 2500, MUTE = 15 * 60e3, REPORTS = 3;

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
  constructor(ctx) { this.ctx = ctx; }

  async fetch(request) {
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
      Object.assign(a, {id, n: nick(m.n), p: Math.floor(num(m.p, 0, 8)), h: Math.floor(num(m.h, 0, 3)), d: null});
      ws.serializeAttachment(a);
      this.send(ws, {t: 'w', id, n: a.n, all: this.ctx.getWebSockets().map(w => w.deserializeAttachment()).filter(o => o?.id && o.id !== id).map(o => [o.id, o.n, o.p, o.h, o.d])});
      this.others(ws, {t: 'j', id, n: a.n, p: a.p, h: a.h}); return;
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
    if (url.pathname !== '/online') return new Response('Сервер гри працює', {headers: {'content-type': 'text/plain; charset=utf-8'}});
    if (!ORIGINS.includes(origin)) return new Response('no', {status: 403});
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('websocket only', {status: 426});
    const room = Math.min(20, Math.max(1, Math.floor(Number(url.searchParams.get('room')) || 1)));
    return env.ROOM.get(env.ROOM.idFromName('kyiliv-' + room)).fetch(request);
  },
};
