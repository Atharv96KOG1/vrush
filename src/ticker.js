// Browsers pause requestAnimationFrame in background tabs and throttle main-thread
// timers (down to once a minute after a while). Timers inside a Worker keep running,
// so online play uses this to keep simulating, sending state and heartbeats while
// a player's tab is hidden. Otherwise a host switching tabs would freeze the race.

const subs = new Set();
let worker = null;

function start() {
  if (worker) return;
  const src = 'setInterval(() => postMessage(0), 1000 / 30);';
  try {
    worker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
    worker.onmessage = () => { for (const f of subs) f(); };
  } catch {
    worker = setInterval(() => { for (const f of subs) f(); }, 1000 / 30);
  }
}

/** Calls fn about 30 times a second, even in a hidden tab. Returns an unsubscribe function. */
export function onTick(fn) {
  start();
  subs.add(fn);
  return () => subs.delete(fn);
}
