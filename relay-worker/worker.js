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

const CODE = /^[A-Z0-9]{5}$/;
const MAX_CLIENTS = 7;

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const m = url.pathname.match(/^\/room\/([A-Za-z0-9]{5})$/);
    if (!m) return new Response('Velocity Rush relay is running.', { headers: { 'content-type': 'text/plain' } });
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
    const code = m[1].toUpperCase();
    if (!CODE.test(code)) return new Response('Bad room code', { status: 400 });
    return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(req);
  },
};

export class Room {
  constructor(state) {
    this.state = state;
    this.host = null;
    this.clients = new Map();   // cid -> WebSocket
    this.next = 1;
  }

  async fetch(req) {
    const code = new URL(req.url).pathname.split('/').pop().toUpperCase();
    const [client, server] = Object.values(new WebSocketPair());
    server.accept();
    let role = null, cid = null;
    const send = (ws, obj) => { try { ws.send(JSON.stringify(obj)); } catch { /* socket gone */ } };

    server.addEventListener('message', ev => {
      let m;
      try { m = JSON.parse(ev.data); } catch { return; }
      if (!role) {
        if (m.op === 'host') {
          if (this.host) { send(server, { op: 'error', reason: 'Room code already in use.' }); server.close(1000); return; }
          role = 'host';
          this.host = server;
          send(server, { op: 'hosted', code });
        } else if (m.op === 'join') {
          if (!this.host) { send(server, { op: 'error', reason: `Room ${code} not found.` }); server.close(1000); return; }
          if (this.clients.size >= MAX_CLIENTS) { send(server, { op: 'error', reason: 'Room is full.' }); server.close(1000); return; }
          role = 'client';
          cid = 'c' + this.next++;
          this.clients.set(cid, server);
          send(server, { op: 'joined', code, fan: true });
          send(this.host, { op: 'peer', cid });
        }
        return;
      }
      if (role === 'host') {
        if (m.op === 'to') { const c = this.clients.get(m.cid); if (c) send(c, { op: 'data', d: m.d }); }
        else if (m.op === 'all') for (const c of this.clients.values()) send(c, { op: 'data', d: m.d });
      } else if (m.op === 'up' && this.host) {
        send(this.host, { op: 'from', cid, d: m.d });
        if (m.fan) for (const [k, c] of this.clients) if (k !== cid) send(c, { op: 'data', d: m.d });
      }
    });

    const gone = () => {
      if (role === 'host' && this.host === server) {
        this.host = null;
        for (const c of this.clients.values()) { send(c, { op: 'closed' }); try { c.close(1000); } catch { /* closed */ } }
        this.clients.clear();
      } else if (role === 'client' && this.clients.get(cid) === server) {
        this.clients.delete(cid);
        if (this.host) send(this.host, { op: 'gone', cid });
      }
      role = 'done';
    };
    server.addEventListener('close', gone);
    server.addEventListener('error', gone);
    return new Response(null, { status: 101, webSocket: client });
  }
}
