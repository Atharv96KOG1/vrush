import { CLOUD_RELAYS } from './config.js';
import { save, persist } from './save.js';

// Friends: your friend code, requests, who's online and race invites. Talks to the
// friends service on the main relay over one live WebSocket that reconnects by itself.
// Your friend code and its private key are kept in this browser's save data.

const CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const rand = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => CHARS[b % CHARS.length]).join('');

/** 'ABCDEFGHJK' -> 'ABCDE-FGHJK' for display; accepts either form back. */
export const prettyCode = c => (c ? `${c.slice(0, 5)}-${c.slice(5)}` : '');
export const parseCode = s => String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');

class Social {
  constructor() {
    this.state = { friends: [], incoming: [], outgoing: [] };
    this.status = 'offline';           // offline | connecting | online
    this.handlers = {};
    this.base = CLOUD_RELAYS[0];
    this.retry = 1000;
  }

  on(type, fn) { (this.handlers[type] ??= []).push(fn); return () => { this.handlers[type] = this.handlers[type].filter(f => f !== fn); }; }
  emit(type, ...a) { for (const f of [...(this.handlers[type] ?? [])]) f(...a); }

  get code() {
    if (!save.friendId) { save.friendId = rand(10); save.friendKey = rand(32); persist(); }
    return save.friendId;
  }

  start(profile) {
    this.profile = profile;
    if (this.ws || !this.base || typeof WebSocket === 'undefined') return;
    this.connect();
  }

  connect() {
    this.status = 'connecting';
    this.emit('change');
    let ws;
    try { ws = new WebSocket(`${this.base.replace(/\/$/, '')}/me/${this.code}?key=${encodeURIComponent(save.friendKey)}`); } catch { return this.later(); }
    this.ws = ws;
    ws.onopen = () => { this.status = 'online'; this.retry = 1000; this.send({ op: 'profile', ...this.profile }); this.emit('change'); };
    ws.onmessage = e => {
      let m;
      try { m = JSON.parse(e.data); } catch { return; }
      if (m.op === 'state') { this.state = m; this.emit('change'); }
      else if (m.op === 'presence') {
        const f = this.state.friends.find(x => x.id === m.id);
        if (f) { f.online = m.online; this.emit('change'); }
        if (m.online) this.emit('notice', `🟢 ${m.name} is online`);
      } else if (m.op === 'request') this.emit('request', m);
      else if (m.op === 'invite') this.emit('invite', m);
      else if (m.op === 'notice') this.emit('notice', m.text);
      else if (m.op === 'error') this.emit('error', m.reason);
    };
    ws.onclose = () => { if (this.ws === ws) { this.ws = null; this.status = 'offline'; this.emit('change'); this.later(); } };
    ws.onerror = () => {};
  }

  later() {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.connect(), this.retry);
    this.retry = Math.min(30000, this.retry * 2);
  }

  send(m) { if (this.ws?.readyState === 1) { this.ws.send(JSON.stringify(m)); return true; } return false; }

  setProfile(profile) { this.profile = profile; this.send({ op: 'profile', ...profile }); }
  request(code) { return this.send({ op: 'request', to: parseCode(code) }); }
  accept(id) { this.send({ op: 'accept', id }); }
  decline(id) { this.send({ op: 'decline', id }); }
  cancel(id) { this.send({ op: 'cancel', id }); }
  remove(id) { this.send({ op: 'remove', id }); }
  invite(id, room) { this.send({ op: 'invite', to: id, room }); }

  get onlineCount() { return this.state.friends.filter(f => f.online).length; }
}

export const social = new Social();
