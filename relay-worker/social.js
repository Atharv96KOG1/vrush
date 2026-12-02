// Friends service: friend codes, requests, online status and race invites.
//
// No accounts: each player has a friend code (10 letters/digits) and a private key that
// stays in their browser. The first connection with a code claims it; after that only
// the same key can use it. Each player is one Durable Object holding their friend list
// and pending requests, with a hibernating WebSocket for live updates.
//
//   connect   wss://<relay>/me/<CODE>?key=<secret>
//   client -> {op:'profile', name, car}
//             {op:'request', to}  {op:'accept', id}  {op:'decline', id}  {op:'cancel', id}
//             {op:'remove', id}   {op:'invite', to, room}
//   server -> {op:'state', me, friends:[{id,name,car,online}], incoming:[{id,name}], outgoing:[{id,name}]}
//             {op:'request', id, name}  {op:'invite', id, name, room}  {op:'presence', id, online}
//             {op:'notice', text}  {op:'error', reason}
//
// Player objects talk to each other with internal POST requests; the public router only
// ever forwards WebSocket upgrades, so those internal calls can't be made from outside.

export const FRIEND_CODE = /^[A-Z0-9]{10}$/;
const MAX_FRIENDS = 100, MAX_PENDING = 50, RATE = 20;

const clean = n => String(n ?? 'Racer').replace(/[^\w \-]/g, '').trim().slice(0, 12) || 'Racer';

async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}

export async function socialFetch(req, env, url) {
  const m = url.pathname.match(/^\/me\/([A-Za-z0-9]{10})$/);
  if (!m) return new Response('Bad friend code', { status: 400 });
  if (req.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
  const id = m[1].toUpperCase();
  return env.PLAYERS.get(env.PLAYERS.idFromName(id)).fetch(new Request(`https://player/${id}?key=${encodeURIComponent(url.searchParams.get('key') ?? '')}`, req));
}

export class Player {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.rate = new Map();
  }

  // ---------- storage helpers ----------
  get(k, d) { return this.state.storage.get(k).then(v => v ?? d); }
  put(k, v) { return this.state.storage.put(k, v); }
  sockets() { return this.state.getWebSockets(); }
  push(obj) { const s = JSON.stringify(obj); for (const ws of this.sockets()) { try { ws.send(s); } catch { /* gone */ } } }

  /** Calls another player's object. */
  async call(id, body) {
    if (!FRIEND_CODE.test(id)) return { ok: false };
    const stub = this.env.PLAYERS.get(this.env.PLAYERS.idFromName(id));
    const res = await stub.fetch('https://player/internal', { method: 'POST', body: JSON.stringify(body) });
    return res.json();
  }

  async me() { return { id: await this.get('id', ''), ...(await this.get('profile', { name: 'Racer' })) }; }

  async fetch(req) {
    // Internal calls from other players' objects.
    if (req.method === 'POST') return Response.json(await this.internal(await req.json()));
    const url = new URL(req.url), id = url.pathname.split('/').pop().toUpperCase(), key = url.searchParams.get('key') ?? '';
    const [client, server] = Object.values(new WebSocketPair());
    if (key.length < 20) { server.accept(); server.send(JSON.stringify({ op: 'error', reason: 'Missing key' })); server.close(1008); return new Response(null, { status: 101, webSocket: client }); }
    // First use claims the code; afterwards the key must match.
    const hash = await sha256(key), auth = await this.get('auth', null);
    if (auth && auth !== hash) { server.accept(); server.send(JSON.stringify({ op: 'error', reason: 'This friend code belongs to someone else.' })); server.close(1008); return new Response(null, { status: 101, webSocket: client }); }
    if (!auth) { await this.put('auth', hash); await this.put('id', id); }
    const wasOnline = this.sockets().length > 0;
    this.state.acceptWebSocket(server);
    if (!wasOnline) await this.tellFriends({ op: 'presence', online: true });
    queueMicrotask(() => this.sendState().catch(() => {}));
    return new Response(null, { status: 101, webSocket: client });
  }

  async tellFriends(body) {
    const me = await this.me(), friends = await this.get('friends', {});
    await Promise.all(Object.keys(friends).map(fid => this.call(fid, { ...body, from: me.id, name: me.name }).catch(() => null)));
  }

  async sendState() {
    const me = await this.me(), friends = await this.get('friends', {}), inc = await this.get('in', {}), out = await this.get('out', {});
    const list = await Promise.all(Object.entries(friends).map(async ([fid, f]) => {
      const r = await this.call(fid, { op: 'status' }).catch(() => ({}));
      return { id: fid, name: r.name ?? f.name, car: r.car ?? null, online: !!r.online };
    }));
    list.sort((a, b) => b.online - a.online || a.name.localeCompare(b.name));
    this.push({
      op: 'state', me,
      friends: list,
      incoming: Object.entries(inc).map(([fid, r]) => ({ id: fid, name: r.name })),
      outgoing: Object.entries(out).map(([fid, r]) => ({ id: fid, name: r.name })),
    });
  }

  /** Requests from other players' objects. */
  async internal(b) {
    const friends = await this.get('friends', {}), inc = await this.get('in', {}), out = await this.get('out', {});
    const claimed = !!(await this.get('auth', null));
    switch (b.op) {
      case 'status': {
        const p = await this.get('profile', {});
        return { ok: claimed, online: this.sockets().length > 0, name: p.name, car: p.car };
      }
      case 'request': {
        if (!claimed) return { ok: false, reason: 'No player has that friend code.' };
        if (friends[b.from]) return { ok: true, already: true };
        // They asked me while I'd already asked them: that's a match, become friends.
        if (out[b.from]) {
          delete out[b.from]; friends[b.from] = { name: clean(b.name) };
          await this.put('out', out); await this.put('friends', friends);
          this.push({ op: 'notice', text: `${clean(b.name)} is now your friend` });
          await this.sendState();
          return { ok: true, matched: true };
        }
        if (Object.keys(inc).length >= MAX_PENDING) return { ok: false, reason: 'They have too many pending requests.' };
        inc[b.from] = { name: clean(b.name), at: Date.now() };
        await this.put('in', inc);
        this.push({ op: 'request', id: b.from, name: clean(b.name) });
        await this.sendState();
        return { ok: true };
      }
      case 'accepted': {
        if (!out[b.from] && !inc[b.from]) return { ok: false };
        delete out[b.from]; delete inc[b.from];
        friends[b.from] = { name: clean(b.name) };
        await this.put('out', out); await this.put('in', inc); await this.put('friends', friends);
        this.push({ op: 'notice', text: `${clean(b.name)} accepted your friend request` });
        await this.sendState();
        return { ok: true };
      }
      case 'declined': case 'cancelled': {
        delete out[b.from]; delete inc[b.from];
        await this.put('out', out); await this.put('in', inc);
        await this.sendState();
        return { ok: true };
      }
      case 'removed': {
        delete friends[b.from];
        await this.put('friends', friends);
        await this.sendState();
        return { ok: true };
      }
      case 'presence': {
        if (!friends[b.from]) return { ok: false };
        this.push({ op: 'presence', id: b.from, online: b.online, name: clean(b.name) });
        return { ok: true };
      }
      case 'invite': {
        if (!friends[b.from]) return { ok: false, reason: 'Not friends.' };
        const online = this.sockets().length > 0;
        if (online) this.push({ op: 'invite', id: b.from, name: clean(b.name), room: String(b.room).slice(0, 5).toUpperCase() });
        return { ok: true, online };
      }
    }
    return { ok: false };
  }

  throttled(ws) {
    const now = Date.now();
    let r = this.rate.get(ws);
    if (!r || now - r.t >= 1000) { r = { t: now, n: 0 }; this.rate.set(ws, r); }
    return ++r.n > RATE;
  }

  async webSocketMessage(ws, raw) {
    if ((typeof raw === 'string' ? raw.length : raw.byteLength) > 2048 || this.throttled(ws)) return;
    let m;
    try { m = JSON.parse(raw); } catch { return; }
    const me = await this.me(), reply = o => { try { ws.send(JSON.stringify(o)); } catch { /* gone */ } };
    const friends = await this.get('friends', {}), inc = await this.get('in', {}), out = await this.get('out', {});
    const target = String(m.to ?? m.id ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    switch (m.op) {
      case 'profile': {
        const changed = (await this.get('profile', {})).name !== clean(m.name);
        await this.put('profile', { name: clean(m.name), car: String(m.car ?? '').slice(0, 20) });
        if (changed) await this.sendState();
        return;
      }
      case 'request': {
        if (!FRIEND_CODE.test(target)) return reply({ op: 'error', reason: 'Friend codes are 10 letters and numbers.' });
        if (target === me.id) return reply({ op: 'error', reason: "That's your own friend code." });
        if (friends[target]) return reply({ op: 'notice', text: 'You are already friends.' });
        if (Object.keys(friends).length >= MAX_FRIENDS) return reply({ op: 'error', reason: 'Your friends list is full.' });
        if (Object.keys(out).length >= MAX_PENDING) return reply({ op: 'error', reason: 'Too many requests waiting for an answer.' });
        const r = await this.call(target, { op: 'request', from: me.id, name: me.name });
        if (!r.ok) return reply({ op: 'error', reason: r.reason ?? 'Could not send the request.' });
        if (r.matched) { friends[target] = { name: (await this.call(target, { op: 'status' })).name ?? 'Racer' }; delete inc[target]; await this.put('friends', friends); await this.put('in', inc); }
        else if (!r.already) { out[target] = { name: (await this.call(target, { op: 'status' })).name ?? 'Racer', at: Date.now() }; await this.put('out', out); }
        reply({ op: 'notice', text: r.matched ? 'You are now friends!' : 'Friend request sent' });
        return this.sendState();
      }
      case 'accept': {
        if (!inc[target]) return;
        const name = inc[target].name;
        delete inc[target]; friends[target] = { name };
        await this.put('in', inc); await this.put('friends', friends);
        await this.call(target, { op: 'accepted', from: me.id, name: me.name });
        return this.sendState();
      }
      case 'decline': {
        if (!inc[target]) return;
        delete inc[target]; await this.put('in', inc);
        await this.call(target, { op: 'declined', from: me.id });
        return this.sendState();
      }
      case 'cancel': {
        if (!out[target]) return;
        delete out[target]; await this.put('out', out);
        await this.call(target, { op: 'cancelled', from: me.id });
        return this.sendState();
      }
      case 'remove': {
        if (!friends[target]) return;
        delete friends[target]; await this.put('friends', friends);
        await this.call(target, { op: 'removed', from: me.id });
        return this.sendState();
      }
      case 'invite': {
        if (!friends[target] || !/^[A-Z0-9]{5}$/i.test(String(m.room))) return;
        const r = await this.call(target, { op: 'invite', from: me.id, name: me.name, room: m.room });
        reply({ op: 'notice', text: r.online ? `Invite sent to ${friends[target].name}` : `${friends[target].name} is offline` });
        return;
      }
      case 'refresh': return this.sendState();
    }
  }

  async webSocketClose(ws) { await this.left(ws); }
  async webSocketError(ws) { await this.left(ws); }
  async left(ws) {
    this.rate.delete(ws);
    if (!this.sockets().some(s => s !== ws)) await this.tellFriends({ op: 'presence', online: false });
  }
}
