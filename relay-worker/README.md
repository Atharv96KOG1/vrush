# Velocity Rush online relay

A tiny Cloudflare Worker that relays online races over a secure WebSocket on port 443.
It makes rooms work on networks that block direct (WebRTC) connections and the public
fallback relays' ports, such as school, office and mobile networks.

## Deploy (free Cloudflare account)

```bash
cd relay-worker
npx wrangler login     # opens your browser once
npx wrangler deploy
```

Wrangler prints the address, for example `https://vrush-relay.<you>.workers.dev`.
Put it in `src/config.js` as `wss://vrush-relay.<you>.workers.dev`, run `python3 stamp.py`,
then commit and push. Every player on the new version connects through the relay.

The relay only forwards messages between players in the same room. It stores nothing,
and it costs nothing on the free plan at this scale.

## Protection and cost control

- **Allowed origins:** only pages listed in `ALLOWED_ORIGINS` in `wrangler.toml` (plus `localhost`) can connect. If you host the game elsewhere, add its origin there and redeploy.
- **Hibernation:** rooms use the WebSocket Hibernation API, so an idle room sleeps between messages and uses no paid duration.
- **Limits:** messages over 16 KB are dropped. A player sending more than 150 messages a second (the host: 150 per seat) is throttled, and disconnected if it keeps flooding.
- **Idle rooms:** a room with no traffic for 10 minutes is closed and its storage deleted.
- **Logs:** `[observability]` is on, so connections, room open/close and rejected origins show on the dashboard's Observability tab.

## Backup relay

The same code can run under a second name as a backup:

```bash
npx wrangler deploy --name vrush-relay-backup
```
