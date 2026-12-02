<div align="center">

# 🏁 Velocity Rush

**A fast 3D arcade racer that runs in your browser.**
Story campaign · Meteor Storm · Mega Car · weapons & mystery boxes · jumps & flips · police chases · online multiplayer

![JavaScript](https://img.shields.io/badge/JavaScript-ES2022-f7df1e?logo=javascript&logoColor=black)
![Three.js](https://img.shields.io/badge/Three.js-r169-000000?logo=threedotjs&logoColor=white)
![WebRTC](https://img.shields.io/badge/Multiplayer-WebRTC%20%2B%20WebSocket-08d9d6)
![No build step](https://img.shields.io/badge/build-none-3ddc84)
![Platform](https://img.shields.io/badge/platform-desktop%20browser-ff2e63)

### [▶ Play now in your browser](https://atharv96kog1.github.io/vrush/)

<img src="docs/screenshots/harbor-loop.jpg" alt="Racing through Harbor Loop" width="100%">

</div>

---

## Contents

- [Highlights](#highlights)
- [Screenshots](#screenshots)
- [Quick start](#quick-start)
- [Game modes](#game-modes)
- [Sim Racing](#sim-racing)
- [Super powers](#super-powers)
- [Jumps, flips and mystery boxes](#jumps-flips-and-mystery-boxes)
- [Takedowns, stunts and police](#takedowns-stunts-and-police)
- [Style, weather and ghosts](#style-weather-and-ghosts)
- [Rewind, photo mode and soundtrack](#rewind-photo-mode-and-soundtrack)
- [Controls](#controls)
- [Online multiplayer](#online-multiplayer)
- [Architecture](#architecture)
- [Roadmap](#roadmap)

## Highlights

- **Realistic cars.** A detailed concept supercar with a modelled cabin, real materials and LED lights, repainted per car, with distance level-of-detail so full grids stay smooth. Plus code-built bodies for the GT3 racer, classic and police cars, and a **monster truck** on 1.9 m tyres.
- **Showcase scenarios with a festival intro.** Pick *Coastal Showdown*, *Storm Chaser*, *Monster Mayhem*, *Neon Heist*, *Alpine Rush* or *Golden Hour GP*: each opens with a drone sweep, title card and hero shot, and some change the race as it runs (a storm rolls in, fog lifts, the sun sets).
- **Sunset Coast.** A beachfront circuit with an animated ocean, surf, sand and palms, pine forest and snow-capped mountains.
- **Realistic speed and nitro.** A force model where engine pull falls with speed and aero drag grows with its square, balancing at each car's top speed: about 2.4–3.1 s to 100 km/h and 7–12 s to 200 km/h, with short torque cuts on every upshift that the engine sound follows. Nitrous ramps in like a real solenoid, adds thrust and top speed, and shows twin exhaust flames with shock diamonds, a hiss and purge, a camera surge with wider field of view, and wind streaks at speed.
- **Damage, smoke and nitro.** Hard hits scuff the paint, cost top speed and make the engine smoke and catch fire. Exhaust smoke on launch, glowing nitro and boost.
- **Live gameplay trailer** behind the main menu: AI cars race while a director cuts between drone, trackside, orbit, wheel and head-on cameras.
- **Runs anywhere, installs nothing.** Plain ES modules and Three.js from a CDN. No bundler, no `npm install`.
- **Tuned arcade handling.** 120 Hz fixed-step physics with grip, slip-angle limited drifting, nitro and slope gravity.
- **Sim Racing mode.** A separate simulation model at 480 Hz: Pacejka tyres, friction circle, load transfer, downforce, a real gearbox, ABS / TC, tyre temperatures and wear, plus live delta, sectors and a telemetry HUD. Three cars, two Grand Prix circuits, hotlaps against your ghost or single-class races, online too.
- **Eight modes.** Story campaign, quick race, knockout, challenges, open world, split-screen and online play.
- **1v1, 2v2, 3v3 and 6-car free-for-all**, with team scoring and AI teammates or rivals.
- **Jump and flip.** Press `F` to jump. In the air, flip, spin and barrel-roll with your own keys, and land wheels-down or crash.
- **Mystery boxes and weapons.** Rows of glowing **?** boxes hand out homing missiles, mines, oil slicks, bubble shields, rocket boosts, and two wild ones: **🍄 Mega Car** (grow giant and flatten everyone) and **⚡ Lightning** (zap every rival ahead down to toy size).
- **☄️ Meteor Storm.** Chaos mode rains flaming meteors onto the track; red circles show where they'll land.
- **Takedowns.** Slam a rival into the wall and the game drops into a slow-motion crash cam while the wreck tumbles and scatters debris.
- **Police in races.** Cop cars with glowing lightbars and sirens hunt you down. They ram you, block your lane, and BUST you if you get pinned.
- **Ramps and stunts.** Every circuit has jumps. Hit them for BIG AIR, barrel rolls and flat spins.
- **Shockwave nitro.** Double-tap nitro for a huge burst with a sonic-boom ring and a camera kick.
- **Six unlockable super powers**, used by AI rivals too.
- **Style system.** Near misses, slipstreaming, overtakes and drift chains build a combo of up to x5 that refills nitro and pays credits.
- **Dynamic weather.** Clear, sunset, fog or rain. Rain brings a wet, reflective track, lower grip, spray and lightning.
- **Ghost racer.** Time trials save your best run, and next time you race against its replay.
- **Paint shop, achievements and daily challenges.** Ten paint colors per car, 12 achievements with rewards, and a new event every day.
- **Online multiplayer for up to 6 players** with room codes, over the internet (WebRTC) or a built-in LAN relay.
- **A 2 km × 2 km open world** with downtown, a coastal highway, ridge roads, lakes, traffic and collectibles.
- **Modern visuals.** Smooth sculpted car bodies with clear-coat paint reflecting the sky, bloom, light trails, sparks, shockwaves and a dynamic sky with clouds.
- **Cinematic post-processing.** Speed-reactive motion blur and chromatic aberration, a vignette, and camera shake on impacts.
- **Rewind.** Hold `Q` to roll the race back up to 8 seconds, 3 times per race.
- **Photo mode.** Freeze the action, orbit the camera, apply film looks and save a PNG.
- **In-game radio.** Five original stations composed live in the browser: *Vice Phonk* (drift phonk), *Bass Rush* (drum & bass), *Low City* (trap), *Sunset House* (tropical house) and *Nightdrive* (synthwave). Songs build, drop and break down, and hooks are regenerated every phrase, so nothing loops the same way. Each scenario tunes to a station that suits it. Press `N` to change station.
- **My Music.** Add your own songs (MP3, M4A, OGG, WAV) on the Radio screen. They're stored only in your browser and play shuffled with crossfades.
- **Engine sound built like a real engine.** The exhaust note follows the cylinder firing frequency for each car (V8, V12, flat-6, turbo four, big-block truck, F1-style V6), with load-sensitive tone, gear shifts, a rev limiter, turbo whistle and blow-off, exhaust pops on lift-off, tyre squeal, wind and impact sounds. The two nearest rivals are heard in 3D.
- **Realistic lighting and world.** Filmic AgX tone mapping and colour grading, an atmospheric sky with horizon haze and sun glow, asphalt with aggregate, rubbered-in racing lines and a normal map, detailed meadow grass with no visible tiling, wind-blown grass and flowers along the circuit, continuous mountain ranges with forest, rock and snow, and soft contact shadows under every car.
- **Four seasons.** Summer, autumn (orange and gold leaves, golden grass), winter (snow, frosted pines, falling snow, less grip) and spring (blossom trees and wildflowers). Pick one in Quick Race or the online lobby; some scenarios set their own.
- **Auto graphics quality.** Picks a starting level from the device (phones, tablets, low-core or low-memory machines and software renderers start on Medium or Low), then steps down if the frame rate stays under 40 fps, in single player and online. Lower levels use fewer trees, no tree shadows, lighter cars and fewer pixels. You can also set it yourself on the Controls screen.
- **Boost pads and car tuning.** Glowing pads on every circuit, plus engine, grip and nitro upgrades for each car.
- **Procedural audio.** Music, engine and UI sounds are all synthesized with WebAudio, so the game ships with no audio files.

## Screenshots

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/takedown.jpg" alt="Slow-motion takedown crash cam"><br><sub><b>Takedown</b>: slow-motion crash cam, debris and sparks</sub></td>
    <td width="50%"><img src="docs/screenshots/barrel-roll.jpg" alt="Barrel roll off a stunt ramp"><br><sub><b>Stunt ramp</b>: barrel roll mid-air</sub></td>
  </tr>
  <tr>
    <td colspan="2"><img src="docs/screenshots/countdown-flyby.jpg" alt="Countdown camera flyby over the grid"><br><sub><b>Countdown flyby</b>: the camera sweeps over the grid before the start</sub></td>
  </tr>
  <tr>
    <td colspan="2"><img src="docs/screenshots/photo-mode.jpg" alt="Photo mode at sunset in Red Canyon"><br><sub><b>Photo mode</b>: clear-coated car at sunset in Red Canyon</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/neon-city.jpg" alt="Neon City night circuit"><br><sub><b>Neon City</b>: midnight street circuit with Overdrive active</sub></td>
    <td width="50%"><img src="docs/screenshots/red-canyon.jpg" alt="Red Canyon desert circuit"><br><sub><b>Red Canyon</b>: a Shockwave scatters the pack</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/open-world.jpg" alt="Open world coastal highway"><br><sub><b>Open World Tour</b>: coastal highway, lake and sprint beacon</sub></td>
    <td width="50%"><img src="docs/screenshots/split-screen.jpg" alt="Two-player split-screen"><br><sub><b>Split-screen</b>: two players on one keyboard or two gamepads</sub></td>
  </tr>
  <tr>
    <td colspan="2"><img src="docs/screenshots/rain-night.jpg" alt="Neon City in the rain"><br><sub><b>Rain at night</b>: wet asphalt, light trails and lightning in Neon City</sub></td>
  </tr>
</table>

## Quick start

**Play online:** https://atharv96kog1.github.io/vrush/. Nothing to install. Internet multiplayer works there too.

The current version is shown in the bottom-right corner of the main menu.

> [!NOTE]
> Mystery boxes, jumps and flips, police, ramps, roadblocks and takedowns work in every race mode, including **Online Multiplayer**. They aren't in the Open World yet.

**Run locally** (needed for local-network multiplayer). Requires Python 3 and a modern desktop browser (Chrome, Edge, Firefox or Safari).

```bash
git clone https://github.com/Atharv96KOG1/vrush.git
cd vrush
python3 serve.py
```

Open **http://localhost:8000**.

`serve.py` serves the game with caching disabled and hosts the LAN multiplayer relay. Three.js, PeerJS and the fonts load from CDNs, so you need an internet connection the first time.

> [!NOTE]
> Opening `index.html` directly from disk won't work: browsers block ES modules loaded from `file://`.

## Game modes

| Mode | Description |
|---|---|
| **Story Mode** | 8 chapters with characters and briefings: duel the local hotshot, team up in the canyon, take on the Neon Syndicate and its boss Vex, then win the Grand Prix. Each win unlocks the next chapter. |
| **Sim Racing** | Simulation handling on GP circuits. Hotlap against your ghost or race 5 AI in the same car. See [Sim Racing](#sim-racing). |
| **Quick Race** | Any track, 1v1 / 2v2 / 3v3 / 6-car FFA, 1–5 laps, three AI difficulties, powers on or off. |
| **Knockout** | The last car is eliminated every lap until one remains. |
| **Local Multiplayer** | 2-player split-screen, as rivals or co-op teammates against AI. |
| **Online Multiplayer** | Up to 6 players with room codes, plus optional AI fill. |
| **Challenges** | Time trials, drift scoring, knockout and hard-AI races, with saved personal bests. |
| **Open World Tour** | Free roam with 45 coins, 6 speed traps, 4 checkpoint sprints and highway traffic. Solo or 2-player. |
| **Garage** | Four cars with distinct top speed, acceleration, handling and grip, bought with credits. Each one can be repainted and tuned: Engine, Tyres & Suspension and Nitro System, 3 levels each. |
| **Daily Challenge** | A new race, time trial, drift or knockout every day, generated from the date, with a 1,500 CR reward. |
| **Achievements** | 12 goals, from breaking 300 km/h to collecting every coin, each paying credits. |

**Roadblocks.** Every circuit has barrel stacks and concrete blocks in the lanes (14 on hard tracks, 5 on the others).
- **Barrel stacks:** smash straight through them, at the cost of speed. They come back 8 seconds later.
- **Concrete blocks:** you bounce off, and hit one above about 80 km/h and you're wrecked.
- **Jump them:** press `F` to clear either kind.
- AI drivers and cops swerve around them.

**Tracks:**
- Harbor Loop: day, fast sweepers
- Red Canyon: desert, tight hairpins
- Neon City: night street circuit
- **Skyline Gauntlet (hard):** 12 m wide night streets, four hairpins, 3 ramps, 14 roadblocks
- **Glacier Run (hard):** 13 m wide snowy pass with low grip, falling snow, 3 ramps, 14 roadblocks

Progress, including credits, cars, powers, story chapters, challenge bests and open-world collectibles, is saved in your browser's `localStorage`.

## Sim Racing

Sim Racing is a second driving model, built for people who want lap times to come from braking points and tyre management instead of nitro. Arcade modes are untouched.

**The physics** (`src/simcar.js`) is a two-axle vehicle model stepped 4 times per physics tick (480 Hz):

- **Tyres:** a Pacejka "magic formula" lateral curve per axle that peaks at each car's peak slip angle and keeps about 80% grip past it, load sensitivity, and a friction circle that shares grip between cornering, braking and drive.
- **Weight transfer** front to rear under braking and acceleration, plus **aero** downforce (split front/rear) and drag.
- **Engine and gearbox:** a torque curve, rev limiter, real gear ratios with shift time, automatic or manual (`E` up, `Q` down).
- **Brakes** with front/rear bias. Lock the fronts without ABS and the car goes straight on.
- **Driving aids:** ABS, traction control and a steering assist that keeps the front tyres at their grip peak relative to where the car is travelling, so keyboard players can still catch slides. Each one can be turned off.
- **Tyre temperature and wear** per corner: tyres heat from slip, cool with airflow, and grip best around 85–100 °C. *Realism* sets how much that matters (Casual ignores it, Full punishes cold or cooked tyres).
- **Surfaces:** gravel traps around both circuits scrub speed and grip.

| Car | Mass | Character |
|---|---|---|
| **VR-F26 Formula** | 798 kg | Open-wheeler with huge downforce and brakes. Brutal under braking, needs warm tyres. Cockpit view with steering-wheel rev lights. |
| **VR-GT3 Evo** | 1,300 kg | V8 GT racer. Stable and forgiving, made for long races. |
| **Corsa 76 Classic** | 1,150 kg | 1970s coupe, narrow tyres, no downforce, 5-speed. Slides at the slightest provocation. |

**Circuits:** *Monteverde GP* (fast esses and long straights) and *Dunes International* (two big braking zones and a technical infield), both with wide gravel run-off.

**HUD:** gear and shift lights, speed and rpm, ABS / TC activity, four tyre boxes coloured by temperature with wear, a G-meter, and timing with a live delta to your best lap and purple / green / yellow sectors. Best laps are saved per circuit and car, and hotlaps race your ghost.

**AI drivers** plan speed with a braking-aware profile: corner speed from radius, grip and downforce, and braking distance from the grip a corner leaves over. They catch slides with opposite lock and feed the throttle in on exit.

Online rooms have a **Physics** switch: everyone drives the same sim car, with each player's own aids.

## Super powers

Unlock powers with credits on the **Super Powers** screen and equip one. The meter refills over time, twice as fast while drifting.

| | Power | Effect | Recharge |
|---|---|---|---|
| ⚡ | **Overdrive** | 3 s of massive thrust and +90 km/h top speed | 14 s |
| 💥 | **Shockwave** | Blasts every car within 24 m off its line | 16 s |
| 🛡️ | **Aegis Shield** | 5 s immune to hits and EMP; you bulldoze anyone you touch | 18 s |
| 👻 | **Phantom Phase** | 4 s passing through cars with full grip off-road | 16 s |
| 🌀 | **EMP Pulse** | Stalls every rival within 110 m for 2.5 s | 20 s |
| ✦ | **Blink** | Teleports 45 m ahead along the road | 22 s |

## Jumps, flips and mystery boxes

<img src="docs/screenshots/glacier-items.jpg" alt="Mystery boxes on Glacier Run" width="100%">

**Jump and air tricks.** Press `F` (P2: `;`, gamepad B) to hop about 2 metres up for roughly one second. Ramps send you higher. While airborne:

| Keys | Trick | Points |
|---|---|---|
| `W` / `S` | Front flip / backflip | 300 per rotation |
| `A` / `D` | 360 spin | 220 per rotation |
| `Space` + `A` / `D` | Barrel roll | 320 per rotation |

Mix them for DOUBLE and TRIPLE combos; two or more in one jump shouts **INSANE!** Every trick refills nitro.
- **Keys you're already holding when you take off don't count.** Holding the gas through a jump won't start an accidental flip.
- **Hands off = auto-level.** When you're not pressing a trick key, the car settles back to wheels-down on its own, so a plain jump always lands as a **PERFECT LANDING**.
- **Still rotating at touchdown** gives a **SLOPPY LANDING**: you lose speed and score nothing, but you keep racing.

**Finishing.** When you cross the line before the others, a **🏁 FINISHED** banner shows your place and the camera circles your car. Everyone still racing gets **30 seconds** to finish, with a countdown on screen; then the results appear.

**Knockout.** The last car is eliminated each time the leader completes a lap. If you're knocked out, a **💀 ELIMINATED** banner appears and the camera follows the race leader until the knockout ends.

**Respawn.** Crash and you're back on the road about 2.6 seconds later, upright, at 80 km/h. You blink and can't be hit for 2 seconds.

**Mystery boxes.** Four rows of three spinning **?** boxes sit on every circuit and come back 4 seconds after they're hit. Drive through one with an empty slot to get a random item, then press `X` (P2: `'`, gamepad Y) to use it. Leaders mostly get defensive items; cars at the back get weapons and speed.

| | Item | Effect |
|---|---|---|
| 🚀 | Homing Missile | Locks onto the car ahead, flies at 340 km/h and wrecks it |
| 💣 | Mine | Dropped behind you; any car that touches it explodes |
| 🛢️ | Oil Slick | Dropped behind you; cars that hit it spin out and lose half their speed |
| 🫧 | Bubble Shield | 6 seconds of protection; absorbs one missile, mine or oil slick |
| 🔥 | Rocket Boost | 2.6-second surge, stronger than nitro |
| 🍄 | Mega Car | 7 seconds at 2.3× size and faster. Every car you touch is flattened (MEGA CRUSH); you can't be hit by weapons |
| ⚡ | Lightning | Bolts from the sky hit every rival ahead: they shrink to half size and slow down for 4.5 s, and full-size cars can squash them |

Mega Car and Lightning mostly go to cars at the back of the pack.

<img src="docs/screenshots/mega-car.jpg" alt="Mega Car crushing a rival" width="100%">

**☄️ Meteor Storm (Chaos Mode).** Turn on **Chaos Mode** in Quick Race or the online lobby, or play the *Armageddon* challenge.
- Every couple of seconds a pulsing **red circle** appears on the track ahead of the pack.
- 2.2 seconds later a flaming meteor slams down. Any car inside the circle is wrecked, and the blast shakes the camera.
- The circles show on the minimap. AI drivers try to swerve around them, and you can jump over a blast with `F`.
- Online, the host decides where meteors fall, so everyone sees the same storm.

Rivals pick up and fire items too. Watch for **MISSILE INCOMING!**

## Takedowns, stunts and police

**Takedowns.** Hit a rival hard, or push them into a wall within 1.5 seconds of contact, and they're wrecked. Time slows to a quarter speed, the camera orbits the tumbling car, and debris and sparks fly. You score **TAKEDOWN** (+400) and a big nitro refill; wrecked cars respawn after a few seconds. Crash into a wall hard enough yourself and *you* get **WRECKED**.

**Police.** Turn on **Police** in Quick Race, or play story chapter 5 or the *Hot Pursuit* and *Wrecking Crew* challenges.
- Two cop cars (three on hard) start behind the grid. They're faster than any car in the garage.
- When you're ahead, they hunt you and ram you. When you're behind them, they slow down and block your lane.
- If a cop pins you below 25 km/h for about 2 seconds, you're **BUSTED** and held for 3 seconds.
- Taking down a cop scores **COP TAKEDOWN** (+600). Cops come back behind you a few seconds later.
- The siren gets louder as cops close in, and the minimap shows them as flashing red and blue dots.

**Ramps.** Each circuit has two jumps on its straights.
- Ramps give clean, level jumps. Cars never roll or spin by themselves; tricks are up to you.
- A cyan ramp gives a normal jump. A purple stunt ramp throws you higher, with time for a double flip.
- Land after a long jump for **BIG AIR**.
- Hard landings throw sparks and dust.

**Shockwave nitro.** Double-tap `Shift` with at least 40% nitro for a 1.8-second burst: +100 km/h top speed, purple flames, a sonic-boom ring and a camera kick. AI drivers use it too.

**Cinematics.** The camera sweeps over the grid during the countdown and settles behind your car at GO. Cars kick up dust off the tarmac.

## Style, weather and ghosts

**Style points.** Every trick tops up nitro, and your style total turns into bonus credits at the end of the race. Land the next trick within 3 seconds to raise the combo, up to x5.

| Trick | How |
|---|---|
| Slipstream | Tuck in 4–22 m behind a car at speed. While drafting you also get extra top speed. |
| Near miss | Pass alongside another car or traffic at speed without touching it |
| Overtake | Reach a new best position in the race |
| Drift | Hold a long drift; the bigger it is, the bigger the payout |

**Weather.** Pick it in Quick Race, the online lobby or the daily challenge. Some story chapters have fixed weather.

| | Weather | Effect |
|---|---|---|
| ☀️ | Clear | Standard conditions |
| 🌇 | Sunset | Low warm sun and purple sky |
| 🌫️ | Fog | Visibility drops to about 200 m |
| 🌧️ | Rain | Wet reflective asphalt, 18% less grip, tyre spray, lightning and thunder |

**Ghost racer.** In time trials and drift events your best run is recorded and saved. Next time, a see-through cyan car replays it, so you're always racing your personal best.

## Rewind, photo mode and soundtrack

**Rewind.** Missed a braking point? Hold `Q` (gamepad: Back) to run the race backwards at double speed, up to 8 seconds, with a blue rewind look. You get 3 rewinds per race. It works in every offline mode except knockout.

**Photo mode.** Press `P` or choose it from the pause menu. The race freezes, the HUD hides, and you can:
- drag to orbit the car and scroll to zoom
- pick a look: Natural, Noir, Vivid or Retro
- click **Save Photo** to download a PNG

**Boost pads.** Every circuit has four glowing chevron pads on its straights. Drive over one for a 1-second surge of thrust; AI drivers use them too.

**Soundtrack.** A synthwave track in A minor (Am–F–C–G, 112 BPM) is synthesized live. The menu plays pads and bass; races add drums and an echoing arpeggio; the filter opens up as you go faster. Press `M` to mute.

## Controls

| Action | Player 1 / Solo | Player 2 | Gamepad |
|---|---|---|---|
| Accelerate | `W` (solo: `↑` too) | `↑` | RT |
| Brake / reverse | `S` | `↓` | LT |
| Steer | `A` `D` | `←` `→` | Left stick |
| Handbrake / drift | `Space` | `/` or `Right Ctrl` | A |
| Nitro (double-tap: shockwave) | `Left Shift` | `Right Shift` | X |
| Jump | `F` | `;` | B |
| Air tricks | `W`/`S` flip · `A`/`D` spin · `Space`+`A`/`D` roll | arrows · `/`+arrows | stick |
| Use item | `X` | `'` | Y |
| Super power | `E` | `Enter` | LB |
| Reset to road | `R` | `Backspace` | Start |
| Camera (chase / far / hood) | `C` | `.` | RB |
| Rewind (hold) | `Q` | | Back |
| Photo mode | `P` | | |
| Music on / off | `M` | | |
| Next radio station | `N` | | |
| Network stats (online) | `F3` | | |
| Pause | `Esc` | | |

Drifting fills the nitro bar. Driving off the tarmac costs speed.

In **Sim Racing**, `Space` is the handbrake, `E` / `Q` shift up / down with manual gears (gamepad LB / Back), and nitro, jumps, items, powers and rewind are off. Press `C` for the cockpit view.

## Online multiplayer

Open **Online Multiplayer**, enter a name, and pick a connection type:

| Option | When to use | How friends join |
|---|---|---|
| **Host Online Room** | Players in different places | They open the game anywhere and enter the 5-letter code. If a direct connection is blocked, the game switches to the cloud relay automatically. |
| **Host on Local Network** | Same Wi-Fi, or networks that block peer-to-peer | They open `http://<host-ip>:8000` (printed by `serve.py`) and enter the code |

When joining, the game tries the local relay first and then the internet. The host picks the track, mode, format, laps, AI fill and difficulty in the lobby, and everyone returns there after each race.

**How it works**

- **Star topology.** Clients connect to the host, and the host relays messages to everyone else.
- **Local authority.** Each browser simulates its own car and broadcasts timestamped state 30 times a second (20 on the public MQTT fallback).
- **Prediction.** Rival cars are drawn where they are *now*: their latest snapshot is moved forward along an arc by its age plus the measured one-way delay, and corrections are blended out instead of snapping. In testing with 60–160 ms of random lag, rivals were shown about 2 m from their true position.
- **Snapshot interpolation** (height, tilt and stunts). Remote cars' vertical motion is drawn slightly in the past, interpolating between real snapshots on a per-sender clock, so they move smoothly through packet jitter instead of jumping. The delay adapts per car to the measured packet interval and jitter: about 50 ms on a clean link, up to 250 ms on a bad one. Short gaps are extrapolated for up to 0.2 s.
- **Background tabs keep racing.** A Web Worker timer keeps simulating and sending state while a tab is hidden or the browser throttles it, so switching tabs no longer freezes your car for everyone else.
- **Heartbeats.** Host and clients ping every 2 s. A peer that goes silent for 12 s is dropped with a clear message instead of leaving the race stuck.
- **Host authority.** The host simulates the AI and the police, runs knockout eliminations and decides when the race ends, so every player sees the same results.
- **Ownership.** Each browser decides pickups, item hits, landings and crashes for the cars it owns, then broadcasts the result. Everyone sees the same mystery boxes, missiles, mines, wrecks and stunts.
- **Lobby toggles.** The host can turn mystery boxes and police on or off.
- **Slow motion** is local-only, so it's turned off online.
- **Powers as events.** When a power fires, every browser plays the effect and applies it to the cars it owns.
- **Friends.** Every player gets a friend code (no account needed). Add friends by code, accept or decline requests, see who's online and what they drive, and invite friends into your room with one tap from the lobby; they get a pop-up with a Join button on any screen. Runs on the same Cloudflare relay (one Durable Object per player, hibernating WebSockets).
- **Backup relay.** A second relay (`vrush-relay-backup`) runs the same code. If the main relay is down or unreachable, rooms are hosted on the backup and joiners find them there automatically; the lobby shows `SECURE RELAY (BACKUP)`.
- **Relay fan-out.** On the cloud relay, race state goes straight from each player to every other player instead of waiting for the host to re-send it.
- **Fast channel.** Direct (WebRTC) players send race state over a second, unordered data channel, so one lost packet never holds up newer ones.
- **Ping, jitter and packet loss.** Ping is measured every second and shown in the lobby (green, amber, red) and on the race HUD with signal bars and FPS. State packets carry sequence numbers, so each player's packet loss is measured too. Press `F3` in an online race for the network panel: connection type, everyone's ping, jitter and loss, your FPS and the update rate.
- **Auto-reconnect.** If your connection drops mid-race, the game rejoins the same room in the background and you carry on in the same car (in testing: back within about 1.2 seconds). The host keeps a dropped player's car and slot for 20 seconds, tells everyone they lost connection, and announces when they're back. Each player gets a private rejoin token so nobody else can take their slot.
- **Secure relay.** `relay-worker/` is a Cloudflare Worker that relays rooms over `wss://` on port 443, which works on networks that block peer-to-peer and the MQTT ports. The public game uses it first; if you fork the game, deploy your own (see `relay-worker/README.md`) and put its URL in `src/config.js`.
- **Transports.** Internet rooms first try WebRTC data channels through [PeerJS](https://peerjs.com/) (direct, lowest latency). If a strict router, mobile hotspot or office network blocks that, the joiner falls back to a cloud relay: public MQTT brokers over secure WebSockets (EMQX, HiveMQ, Mosquitto). LAN rooms use the WebSocket relay in `serve.py`. Game traffic on the public relay is not encrypted end to end, so don't put personal information in player names.

> [!TIP]
> If joining still fails, the joiner's network is likely blocking the relay ports too (8084, 8884 and 8081). Try a different network, such as a phone hotspot, or play on the same Wi-Fi with a LAN room.

## Architecture

```
velocity-rush/
├── index.html            Entry page and import map
├── style.css             Menus, HUD and overlays
├── serve.py              No-cache static server + LAN WebSocket relay
├── relay-worker/         Optional Cloudflare Worker room relay (wss:// on port 443)
├── stamp.py              Stamps a content-hash version on every module URL (run before each commit)
├── assets/carconcept/    Realistic car model (glTF, Draco + KTX2) and its licence
├── docs/screenshots/     README images
└── src/
    ├── main.js           Bootstrap
    ├── game.js           Renderer, bloom pipeline, 120 Hz fixed-step loop, split-screen viewports
    ├── car.js            Arcade vehicle physics, level of detail
    ├── carmesh.js        Procedural car bodies (lofted cross-sections), monster truck, wings and liveries
    ├── realcar.js        Loads and rigs the realistic car model
    ├── damage.js         Car damage, engine smoke and fire, exhaust smoke, nitro glow
    ├── intro.js          Festival race intro: drone sweep, title card, hero shot, jet flyover
    ├── showcase.js       Live cinematic race behind the main menu
    ├── nature.js         Ocean, beach, palms, forests, hills and snow-capped mountains
    ├── simcar.js         Sim Racing vehicle model (tyres, load transfer, aero, gearbox, ABS/TC, temperatures) and the open-wheel car body
    ├── simhud.js         Lap timer with live delta and sectors, Sim Racing telemetry HUD
    ├── track.js          Spline roads: sampling, nearest-point queries, road / kerb / wall meshes
    ├── ai.js             Look-ahead steering with bend-aware braking
    ├── powers.js         Super power definitions, charging, activation, AI usage
    ├── style.js          Style points: slipstream, near misses, overtakes, drift combos
    ├── weather.js        Weather themes, fog ranges, rain particles and lightning
    ├── ghost.js          Ghost run recording and playback
    ├── achieve.js        Achievement unlocks and toast notifications
    ├── action.js         Jumps and air tricks, takedowns and crash cam, police, ramps, shockwave nitro, countdown flyby, dust
    ├── items.js          Mystery boxes, missiles, mines, oil slicks, shields and rocket boosts
    ├── rewind.js         Snapshot ring buffer for rewinding races
    ├── photo.js          Photo mode orbit camera and PNG export
    ├── music.js          In-game radio: five live-composed stations
    ├── mymusic.js        My Music station: your own songs, stored in IndexedDB
    ├── post.js           Speed blur, chromatic aberration, vignette and film looks
    ├── fx.js             Sparks, shockwave rings, shield shader, light trails
    ├── session-race.js   Circuit races: grid, laps, ranking, teams, knockout, goals, network sync
    ├── session-world.js  Open world: terrain, road network, collisions, events, traffic
    ├── session-menu.js   Showroom scene behind the menus
    ├── net.js            Rooms over the cloud relay, PeerJS, public MQTT brokers or the LAN WebSocket relay; heartbeats
    ├── netsync.js        Network clock and snapshot interpolation for remote cars
    ├── ticker.js         Worker timer that keeps online races running in background tabs
    ├── config.js         Optional Cloudflare relay URL
    ├── env.js            Sky, clouds, mountains, lighting, scenery, grandstands, billboards
    ├── hud.js            HUD overlay and minimap
    ├── ui.js             Menus, story, garage, powers, lobby, pause and results screens
    ├── input.js          Keyboard and gamepad mapping
    ├── audio.js          Engine synthesis (firing harmonics, gears, turbo, pops, squeal, wind), impacts
    ├── save.js           localStorage persistence
    └── data.js           Cars, tracks, story chapters, challenges
```

**Design notes**

- **Sessions.** Each mode is a session object with `update(dt)` (physics), `frame(dt)` (presentation) and a list of views. The game loop runs any of them, including split-screen through scissored viewports.
- **Tracks.** Every track is a centripetal Catmull-Rom spline sampled every ~2 m. The same samples drive the road meshes, wall collisions, lap counting, AI racing lines and the minimap.
- **Open-world queries.** A spatial hash over road samples, trees and buildings keeps "which road am I on" and collision checks cheap.
- **Car physics.** Velocity is split into forward and lateral parts in the car's frame. Grip bleeds off lateral speed, the handbrake lowers grip to start a drift, and the slip angle is capped so drifts stay controllable.

## Credits

- Realistic car body: **“Car Concept”** by Eric Chadwick, © Darmstadt Graphics Group GmbH, from the [Khronos glTF Sample Assets](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept), licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), based on a CC0 model by Unity Fan. Used unmodified on disk; at runtime it is repainted, rigged for steering and simplified for AI cars. The Khronos logos are not covered by the licence, and the parts carrying them are hidden. See `assets/carconcept/ATTRIBUTION.md`.
- Built with [Three.js](https://threejs.org/) and [PeerJS](https://peerjs.com/).

## Roadmap

- [ ] Online sessions in the open world
- [ ] More tracks and an in-game track editor
- [ ] glTF car models and recorded engine audio
- [ ] Touch controls for tablets

---

<div align="center">
<sub>Built with <a href="https://threejs.org/">Three.js</a> and <a href="https://peerjs.com/">PeerJS</a>.</sub>
</div>
