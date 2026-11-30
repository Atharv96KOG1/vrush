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
