// Address of your deployed relay-worker (see relay-worker/README.md), for example
// 'wss://vrush-relay.yourname.workers.dev'. Leave empty to use direct connections
// with the public fallback relays only.
export const CLOUD_RELAY = 'wss://vrush-relay.idcraftstudio.workers.dev';

// Relays tried in order: if the main one is down or unreachable, rooms are hosted on
// (and joiners look for them on) the backup. Same code, deployed under a second name.
export const CLOUD_RELAYS = [CLOUD_RELAY, 'wss://vrush-relay-backup.idcraftstudio.workers.dev'].filter(Boolean);

// Current graphics quality (set by Game.applyQuality): 2 high, 1 medium, 0 low.
export const QUALITY = { level: 2, lodDist: 35 };

// Render interpolation: how far the current frame sits between the last two physics
// steps (0..1), set by Game.frame. Cars draw between their previous and current pose,
// so motion stays smooth when the display rate is not a multiple of the physics rate.
export const SIM = { alpha: 1 };
