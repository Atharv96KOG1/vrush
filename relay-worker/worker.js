// Velocity Rush online relay for Cloudflare Workers (free plan).
//
// Players connect over a secure WebSocket on port 443, which almost every network
// allows, so rooms work where direct WebRTC connections are blocked. Each room is a
// Durable Object; the protocol is the same as serve.py's LAN relay:
//   host -> {op:'host'}                 relay -> {op:'hosted', code}
//   join -> {op:'join', code}           relay -> {op:'joined'} / {op:'error', reason}
//   host -> {op:'to', cid, d} | {op:'all', d}    client <- {op:'data', d}
//   client -> {op:'up', d}              host <- {op:'from', cid, d}
//   client -> {op:'up', d, fan:true}    host <- from, and every other client <- {op:'data', d}
//     (race state goes straight to the other players instead of waiting for the host to relay it)
//   relay -> host {op:'peer', cid} on join, {op:'gone', cid} on leave; clients <- {op:'closed'}
//
// Protection and cost control:
//   - only pages from ALLOWED_ORIGINS (wrangler.toml) and localhost may connect
//   - WebSocket hibernation: idle rooms sleep between messages and cost nothing
//   - messages over 16 KB are dropped; a player sending more than 150 messages a
//     second (the host: 150 per seat) is throttled, and closed if it keeps flooding
//   - a room with no traffic for 10 minutes is closed and its storage deleted

const CODE = /^[A-Z0-9]{5}$/;
const MAX_CLIENTS = 7;
const MAX_BYTES = 16 * 1024;
const RATE = 150;             // messages per second per socket
const IDLE_MS = 10 * 60 * 1000;

function originAllowed(origin, env) {
  if (!origin) return false;
  let u;
  try { u = new URL(origin); } catch { return false; }
  if (['localhost', '127.0.0.1', '[::1]'].includes(u.hostname)) return true;
  const list = String(env.ALLOWED_ORIGINS ?? '').split(',').map(s => s.trim()).filter(Boolean);
  return list.includes(u.origin);
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname.startsWith('/me/')) {
      if (!originAllowed(req.headers.get('Origin'), env)) return new Response('Origin not allowed', { status: 403 });
      return socialFetch(req, env, url);
    }
    const m = url.pathname.match(/^\/room\/([A-Za-z0-9]{5})$/);
    if (!m) return new Response('Velocity Rush relay is running.', { headers: { 'content-type': 'text/plain' } });
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
    // Other websites can't use this relay (and its free quota).
    if (!originAllowed(req.headers.get('Origin'), env)) {
      console.log(JSON.stringify({ event: 'rejected-origin', origin: req.headers.get('Origin') ?? null }));
      return new Response('Origin not allowed', { status: 403 });
    }
    const code = m[1].toUpperCase();
    if (!CODE.test(code)) return new Response('Bad room code', { status: 400 });
    return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(req);
  },
};

// The friends service lives at /me/<friend code>; see social.js.
export { Player } from './social.js';
import { socialFetch } from './social.js';

export class Room {
  constructor(state) {
    this.state = state;
    this.rate = new Map();      // socket -> { t, n, strikes } (in memory only; resets after hibernation)
    this.lastWrite = 0;
  }

  /** Every open socket in the room with its saved role. Survives hibernation. */
  sockets() {
    return this.state.getWebSockets().map(ws => ({ ws, a: ws.deserializeAttachment() ?? {} }));
  }
  host() { return this.sockets().find(s => s.a.role === 'host')?.ws ?? null; }
  clients() { return this.sockets().filter(s => s.a.role === 'client'); }

  send(ws, obj) { try { ws.send(JSON.stringify(obj)); } catch { /* socket gone */ } }

  async fetch(req) {
    const code = new URL(req.url).pathname.split('/').pop().toUpperCase();
    const [client, server] = Object.values(new WebSocketPair());
    // Hibernatable accept: the room can sleep while sockets stay connected.
    this.state.acceptWebSocket(server);
    server.serializeAttachment({ role: null, code });
    await this.touch();
    return new Response(null, { status: 101, webSocket: client });
  }

  /** Records activity (at most once a minute) and keeps the idle alarm armed. */
  async touch() {
    const now = Date.now();
    if (now - this.lastWrite < 60000) return;
    this.lastWrite = now;
    await this.state.storage.put('last', now);
    if (!(await this.state.storage.getAlarm())) await this.state.storage.setAlarm(now + IDLE_MS);
  }

  throttled(ws, role) {
    const now = Date.now();
    // The host sends one copy per player, so its allowance scales with the room size.
    const limit = role === 'host' ? RATE * (1 + MAX_CLIENTS) : RATE;
    let r = this.rate.get(ws);
    if (!r || now - r.t >= 1000) { r = { t: now, n: 0, strikes: r?.strikes ?? 0 }; this.rate.set(ws, r); }
    if (++r.n <= limit) return false;
    if (r.n === limit + 1 && ++r.strikes >= 5) {
      console.log(JSON.stringify({ event: 'flood-close' }));
      try { ws.close(1008, 'Too many messages'); } catch { /* closed */ }
    }
    return true;
  }

  async webSocketMessage(ws, raw) {
    const size = typeof raw === 'string' ? raw.length : raw.byteLength;
    const a = ws.deserializeAttachment() ?? {};
    if (size > MAX_BYTES || this.throttled(ws, a.role)) return;
    let m;
    try { m = JSON.parse(raw); } catch { return; }
    if (!a.role) {
      if (m.op === 'host') {
        if (this.host()) { this.send(ws, { op: 'error', reason: 'Room code already in use.' }); ws.close(1000); return; }
        ws.serializeAttachment({ ...a, role: 'host' });
        this.send(ws, { op: 'hosted', code: a.code });
        console.log(JSON.stringify({ event: 'room-open', code: a.code }));
      } else if (m.op === 'join') {
        const host = this.host();
        if (!host) { this.send(ws, { op: 'error', reason: `Room ${a.code} not found.` }); ws.close(1000); return; }
        if (this.clients().length >= MAX_CLIENTS) { this.send(ws, { op: 'error', reason: 'Room is full.' }); ws.close(1000); return; }
        const next = ((await this.state.storage.get('next')) ?? 0) + 1;
        await this.state.storage.put('next', next);
        const cid = 'c' + next;
        ws.serializeAttachment({ ...a, role: 'client', cid });
        this.send(ws, { op: 'joined', code: a.code, fan: true });
        this.send(host, { op: 'peer', cid });
      }
      return;
    }
    await this.touch();
    if (a.role === 'host') {
      if (m.op === 'to') { const c = this.clients().find(s => s.a.cid === m.cid); if (c) this.send(c.ws, { op: 'data', d: m.d }); }
      else if (m.op === 'all') for (const c of this.clients()) this.send(c.ws, { op: 'data', d: m.d });
    } else if (m.op === 'up') {
      const host = this.host();
      if (!host) return;
      this.send(host, { op: 'from', cid: a.cid, d: m.d });
      if (m.fan) for (const c of this.clients()) if (c.a.cid !== a.cid) this.send(c.ws, { op: 'data', d: m.d });
    }
  }

  async webSocketClose(ws) { await this.gone(ws); }
  async webSocketError(ws) { await this.gone(ws); }

  async gone(ws) {
    this.rate.delete(ws);
    const a = ws.deserializeAttachment() ?? {};
    if (a.left) return;
    ws.serializeAttachment({ ...a, left: true });
    if (a.role === 'host') {
      for (const c of this.clients()) { this.send(c.ws, { op: 'closed' }); try { c.ws.close(1000); } catch { /* closed */ } }
      console.log(JSON.stringify({ event: 'room-close', code: a.code }));
    } else if (a.role === 'client') {
      const host = this.host();
      if (host) this.send(host, { op: 'gone', cid: a.cid });
    }
    if (!this.sockets().some(s => s.ws !== ws && !s.a.left)) await this.state.storage.deleteAll();
  }

  /** Idle check: close a room nobody has used for 10 minutes and free its storage. */
  async alarm() {
    const last = (await this.state.storage.get('last')) ?? 0;
    const open = this.sockets().filter(s => !s.a.left);
    if (!open.length) { await this.state.storage.deleteAll(); return; }
    if (Date.now() - last >= IDLE_MS) {
      console.log(JSON.stringify({ event: 'room-idle-close', code: open[0].a.code }));
      for (const s of open) { this.send(s.ws, { op: 'closed' }); try { s.ws.close(1000, 'Idle'); } catch { /* closed */ } }
      await this.state.storage.deleteAll();
    } else await this.state.storage.setAlarm(last + IDLE_MS);
  }
}
