# F1 26 — 2026 Grid Edition

## Play the live demo

**[PLAY F1 26 ONLINE — f1-26-seven.vercel.app](https://f1-26-seven.vercel.app/)**

Playable in a WebGL-capable desktop or mobile browser. The live deployment is hosted on Vercel and may not always match the latest commit in this GitHub repository.


An **original, unofficial 3D open-wheel racing game** for desktop and mobile browsers.

Built with [Three.js](https://threejs.org/) and [Vite](https://vite.dev/). All 3D vehicles, circuit shapes, liveries and game logic are procedurally modeled in code. No paid game assets or Formula One team logos are used.

> **Scope:** This is a playable independent *arcade racing prototype*, **not** a licensed Formula 1 game, official F1 26 product, advanced vehicle simulator, or a production-ready commercial game. It has four original procedural circuits, and unofficial in-game references to 11 genuine 2026 F1 teams and their 22 regular drivers. It does not include online multiplayer, realistic tire temperatures or fuel strategy, detailed crash damage, licensed tracks, official car liveries or branded logos.

## 2026 race simulation update (in review)

**Tyre-wear correction (full-length Grand Prix):** A 1.5 km circuit requires
204 laps to travel more than 305 km, but tyres must NOT wear out after 2 laps.
The previous braking system added 1.8 percentage points of tyre wear per second
of locked wheels. This is removed. Soft/medium/hard wear now increases by
distance driven, thermal load, corner load, and a bounded lockup flat-spot
penalty. A deterministic regression test checks two laps of a 204-lap event
and requires wear to stay below 11% for all three dry compounds under normal
racing loads. Pit stops are still needed over a full race; user and rivals
share the same wear calculation.


- **Shared tyre behavior:** Player and AI rivals use the same distance-, temperature-, compound- and corner-load-based degradation logic. Soft wears faster than medium, which wears faster than hard. This is an arcade approximation inspired by the 2026 C1–C5 Pirelli range, not measured race telemetry.
- **AI rival pit stops:** Rivals now approach pit entry, brake for the limiter, drive into the pit box, visibly change tyres, and rejoin. They no longer jump to the garage offset. The classification HUD shows each driver's tyre compound, wear and PIT activity.
- **Auto Drive:** Reduces unnecessary early braking when a safe overtaking lane is clear. Racing still uses the same player physics and real collision checks.
- **Dry-only gameplay:** Removed the dynamic weather engine, rain effects, wet-weather compounds, forecast and weather UI. Playable sessions always use dry racing conditions.
- **Top-three ceremony:** The race finish screen animates the three classified finishers walking to the podium; first place raises a trophy, followed by an unbranded champagne celebration. The simplified stylized characters are not photorealistic recreations of real drivers.
- **Real-world 2026 roster:** The existing 11 teams and 22 real driver names/numbers remain as factual references; car shapes and liveries remain original, simplified game artwork. Official photogrammetry, likenesses, logos and Moët & Chandon branding are **not** added without suitable licensed assets/rights.

## Features

- Controllable 3D single-seat, open-wheel racing car with moving wheels, visible steering, suspension, halo, front/rear wings, helmet, mirrors, animated active front and rear wing elements and compound-colored tire stripes.
- **11 named 2026 Formula 1 teams, all 22 regular driver choices with their official 2026 numbers**, and original simplified color-based car designs. The names and numbers are factual references; no team logo, official paintwork or affiliation is claimed.
- Four selectable closed-loop 3D circuits: **Apex Circuit** (woodland), **Harbor Sprint** (coastal), **Canyon Crest** (desert), and **Alpine Ridge** (mountain). Each gains instanced safety fencing, three more crowded grandstands, animated marshal flags, camera posts, support trucks, skid marks, and a procedurally animated broadcast helicopter. Sector lines and pit-box markers are displayed on the course and overhead maps.
- Play **Grand Prix** races (3 or 5 laps) with an 11-car grid (10 AI) or the full **22-driver 2026 grid** (21 AI) at Rookie/Pro/Expert difficulty, or drive a **solo Time Trial** with your own lap records saved separately for each circuit when browser storage is available. Includes lap clock, classification and finishing screen.
- Fully manual throttle, brake and steering with speed-dependent bicycle-model yaw response, finite lateral grip, slip indication, tire temperature/wear/compound grip, 8-gear display, runoff penalties and barrier impacts. Choose BALANCED or PRECISION response; neither mode drives for you.
- Chase, cockpit and broadcast-style rear-chase cameras, adjustable perspective at speed, animated steering and tires.
- On-screen speedometer (km/h), gear, battery, tire temperature/grip/load, and a broadcast-style minimap showing colored sectors, actual curvature-derived numbered turns, pit lane, all rivals, and the player's directional arrow.
- Working pit lane with entry and exit, separating walls, 80 km/h pit limiter, painted stopping box, real-time 3D animated crew (four wheel mechanics, four spare tire carriers, jacks and release signal), tire extraction/installation effects, visible compound change, wear and race-time cost.
- Keyboard and responsive touch controls, pause/restart, sound toggle, and synthesized engine noise.
- Automated unit tests for racing math and vehicle systems, plus GitHub Actions build/test checks.

## Circuit selection and game modes

On the team-selection screen, choose one of four original circuits using its overhead preview, then select **Grand Prix** or **Time Trial**, race length, BALANCED/PRECISION handling and (for Grand Prix) rival difficulty. Switching tracks rebuilds the full 3D course, pit lane and animated pit crew, and updates the live minimap. **Time Trial** is solo: there are no AI competitors. A personal best lap is saved per course in browser storage when available. This does not add licensed tracks, online multiplayer, fuel simulation, race stewards, safety cars or realistic wheel-by-wheel suspension.

## Race options

Use **3 laps** for a quick race or **5 laps** for a longer challenge. You can also choose a solo time trial. Opponent skill can be set to **Rookie**, **Pro** or **Expert**. The options apply to newly started races. **MANUAL DRIVE** gives you full control of steering and pedals; **AUTO DRIVE** optionally follows the circuit, accelerates and brakes for you. Rival cars use separate AI. If you run into the barrier, steer back onto the circuit or press **R** for a deliberate reset.

## Run locally

Install Node.js **20.19+ or 22.12+**, then run:

```bash
git clone https://github.com/dvilrgamerz/f1-26.git
cd f1-26
npm install
npm run dev
```

Open the local address shown by Vite (normally http://localhost:5173).

For a production build:

```bash
npm test
npm run build
npm run preview
```

The static output is in `dist/`. Deploy that directory to a static hosting provider; a Node server is not required for the production game.

### Keyboard controls

| Input | Action |
| --- | --- |
| W / Up Arrow | Accelerate |
| S / Down Arrow / Space | Brake |
| A / Left Arrow | Steer left (toward car's left side) |
| D / Right Arrow | Steer right (toward car's right side) |
| Left/Right Shift or E (hold) | Deploy the battery-powered Boost Mode |
| F | Arm/disarm 2026 Active Aero Straight Mode on fast straight sections |
| O (hold) | Deploy 2026-style Overtake Mode if unlocked near an opponent |
| C | Switch chase / cockpit / rear chase camera |
| M | Mute/unmute engine |
| P / Escape | Pause/resume |
| R | Return to racing line with speed penalty |
| T | Request pit stop when manually parked in the marked pit box |
| 1 / 2 / 3 | Select soft / medium / hard compound for next pit stop |
| V | Toggle Auto Drive / Manual Drive |
| G | Toggle automatic / manual gearbox (separate setting) |
| X / Z | Manual gearbox shift up / down |
| Enter (team screen) | Start race |

On touch devices, use the top-of-game **AUTO DRIVE ON / MANUAL DRIVE** toggle to switch driving modes. Touching steering, throttle or brake in Auto Drive takes control back immediately. In Manual Drive, hold **steering**, **throttle**, **brake**, **BOOST**, or **OVT** when available. Tap **AERO** to arm/disarm Straight Mode. Active Aero only opens on a fast powered straight above 115 km/h and closes under braking. Tap the header camera and sound buttons for the remaining actions.

## Pit-stop instructions

1. Drive to the marked pit entry before the start/finish area. Move to the **garage side** of the circuit through the opening in the outside barrier, and follow the separate pit-lane surface.
2. Observe the **80 km/h limiter**, steer to the white pit box under your team's animated crew, and brake until nearly stopped. Pit entry, positioning and pit stops remain manual even when Auto Drive is enabled.
3. Choose **Soft (1)**, **Medium (2)** or **Hard (3)** in the pit strategy HUD. Press **T** or the **PIT** control only when the pit-box prompt shows it is ready.
4. The car is held on the jacks for roughly **2.85 seconds**. Watch the crew move wheel guns and replacement tires. All four tire stripes change to the selected compound, and wear resets.
5. Once the release light goes green, hold **W**/THROTTLE and drive out on the marked exit. The clock and opponent cars continue running during your stop.

This is a stylized interactive pit-stop simulation, not FIA-accurate real-world choreography, rules, or timing.

## Implementation layout

- `src/main.js` — renderer, camera, race loop, UI, AI orchestration, input, engine sound.
- `src/world.js` — procedural circuit, track coordinate system, curvature, landscaping and buildings.
- `src/car.js` — 3D car meshes, wheel animation, front steering and rear flap.
- `src/physics.js` — deterministic track-relative handling, Active Aero/Boost, opponents, standings and collision slowdown.
- `src/styles.css` — desktop/mobile layout.
- `tests/physics.test.js` — unit tests (Node's built-in test runner).
- `.github/workflows/ci.yml` — automatic tests and production build for each push.

## Design and current limitations

Vehicle control uses track-relative steering assistance rather than a true rigid-body suspension and tire dynamics solver. This avoids unplayable steering on phone screens, but it is not simulation-grade physics. AI cars follow precomputed circuit positions and do not yet plan racing lines or defend dynamically. Collisions currently use simplified proximity-based slowdown rather than physical deformation. There is no persistence or multiplayer.

Visuals are generated from geometric primitives and canvas textures; this keeps the project lightweight, but it cannot match a commercial F1 title's photogrammetry, licensed car scans, or visual effects. The game requires a WebGL-capable browser. Quality and frame rate depend on device hardware.

## Legal

**F1 26 — Apex Circuit** is an independent, unofficial fan-made prototype. It is **not endorsed by, affiliated with, or licensed by Formula 1, FOM, FIA, Electronic Arts, or any racing team**. Team names and driver names/numbers are factual 2026 references; liveries are simplified original designs and car meshes fictional. No official team logos, race footage, trademarks-as-logos, endorsements, or licensing rights are included. The repository title was chosen by its owner; do not market it as an official F1 product.


### Sources for 2026 team and driver identity

- Official [F1 teams](https://www.formula1.com/en/teams) (11 teams, including Audi and Cadillac).
- Official [F1 driver lineups](https://www.formula1.com/en/drivers) and [2026 driver numbers](https://www.formula1.com/en/latest/article/all-the-2026-f1-driver-numbers-confirmed-in-full.5rh7o9mPntG7NerzVk9onc.5rh7o9mPntG7NerzVk9onc).
- Rival speed and difficulty settings are **fictional game balance**. Race mode defaults to 11 cars for performance and optionally includes the full 22-car 2026 roster; HIGH DETAIL and PERFORMANCE graphics presets are available.

### Driving model

The handling update adds a speed-dependent bicycle steering approximation (3.4 m reference wheelbase), capped yaw acceleration from tire/road grip, progressive input response, tire temperature and wear degradation, and brake-heat telemetry. **BALANCED** smooths keyboard input; **PRECISION** responds faster. Neither mode applies automatic steering, braking or acceleration. These are deliberately tuned game mechanics, not measured F1 tire, lap-time or car-performance specifications.

### 2026 rules correction

The legacy DRS function has been replaced with **Active Aero / Straight Mode**. The F key controls simplified opening of the front and rear aero flaps on straight sections; brakes and cornering close them. Shift / E is **Boost**, drawing from the energy store. This is game behavior, not an FIA ECU simulation.

[Official Formula 1 2026 terminology update](https://corp.formula1.com/f1-2026-regulations-terminology-update/).

### 2026 Overtake Mode (simplified)

The game has a fictional detection point at **92% of every lap**. Cross it within one second of a car ahead, and Overtake Mode unlocks for the *following lap*. Hold **O** (or **OVT** on mobile) while accelerating to deploy extra power, consuming additional battery energy. Without eligibility or throttle, there is no additional power. The exact FIA recharge and energy allowance rules are not modeled.

### Performance and full-grid options

**11 CARS** is the default for mobile performance. **22 CARS** adds all 21 AI rivals and can be significantly slower, particularly on phones. **PERFORMANCE** hides optional decorative spectator stands, animated helicopter, extra fencing and other trackside props and lowers pixel ratio. **HIGH DETAIL** restores them. Core circuits, pit crews, collisions, and driving remain functional in either setting.

### Corner coach

The track HUD reads each circuit's spline curvature to show the next numbered turn, its approximate distance, and a *suggested* corner speed based on current tire grip. It warns **BRAKE** when the car approaches too quickly. It is **advisory only** in Manual Drive; the separate optional Auto Drive controller performs its own corner braking and steering. The speed estimate is heuristic and not sourced from real F1 telemetry.

## Vehicle setup, damage, race control and tyre strategy
The pre-race engineering panel changes **aero balance, suspension compliance, brake bias and steering sensitivity**. High downforce provides corner grip with drag, while aggressive braking with overheated tyres may lock a wheel. Crashes cause persistent damage to performance within that session. A live race-director overlay shows warnings, a simplified yellow/safety-car period, and five-second track-limit penalties (three warnings). The driver must still control the car: safety-car mode caps its speed but does not drive it.

Current races use dry conditions and three selectable slick compounds: **Soft (1)**, **Medium (2)** and **Hard (3)**. Tyre degradation is a game approximation, not authoritative Pirelli telemetry.

## V4 Practice and Qualifying + Grand Prix
Choose **PRACTICE** for solo circuit preparation and personal records. **QUALIFY + GP** starts a staged competition: manually drive one flying lap in each Q1/Q2/Q3 stage you reach. The other 21 drivers receive deterministic simulated lap times. With the full 22-car field, **six drivers are eliminated in Q1 and six more in Q2**; Q3 determines the top ten, and the player starts the following Grand Prix at the earned grid slot. Drivers eliminated in Q1/Q2 can still start the GP. The quick Grand Prix now uses a five-red-light countdown.

**Limitations:** This is an abbreviated qualifying game mode, not a real 18/15/13-minute multiclass qualifying session, fuel/traffic out-lap model, FIA 107% check or parc fermé. AI qualification laps are simulated and race controls remain arcade approximations.

## V4 persistent championship career
Select any of the 2026 driver's names and choose **START NEW CHAMPIONSHIP** in the menu. Career mode races against all **21 AI rivals** over the four **original** game circuits, five laps each. The top ten earn Grand Prix points (25,18,15,12,10,8,6,4,2,1). Both driver and constructor standings accumulate across rounds. You earn fictional garage credits and can buy up to three levels of aero, engine, handling and reliability upgrades.

After a race, click **NEXT CHAMPIONSHIP ROUND**, or enter the garage to spend credits before resuming with **CONTINUE SAVED SEASON**. Progress is kept in browser localStorage when enabled, not in a cloud account. Starting a new championship asks before overwriting an unfinished save. Credits are imaginary and never involve real purchases. This four-event mini-season is not the official Formula 1 calendar.

### Visual conditions

All playable sessions use a dry circuit and fixed daylight conditions; dynamic rain and weather rendering have been disabled.

The **VIEW FULL DRIVERS + CONSTRUCTORS STANDINGS** menu button shows all 22 drivers and 11 teams and the garage's last four race results. Save loading rejects mismatched seasons and malformed scores/upgrades instead of crashing the game.

During a large incident, the game's simplified race-control state can deploy a **procedural 3D safety car**, with yellow paint and flashing beacons ahead of the field. It is not a licensed real-world safety car model. The safety period temporarily caps speeds; it does not control steering or throttle.

### V4.1 mobile menu and Start button fix
On touchscreen devices, the garage menu scrolls naturally even when a swipe starts on a selection button; the **START RACE** action remains pinned to the bottom. In garage mode, the scene renders only the selected car rather than constructing all 10/21 AI opponents for every team or settings tap. The AI grid is created only when racing begins. Hold-to-steer mobile driving buttons still prevent browser gestures while pressed. Real touch-tap and menu-scroll behavior are covered by the Playwright mobile browser smoke test.


## Optional GitHub Pages deployment

**Current Vercel demo:** [https://f1-26-seven.vercel.app/](https://f1-26-seven.vercel.app/). GitHub Pages is an optional alternative and is not required to use the Vercel-hosted demo.

The repository includes an automated **Deploy F1 26 live demo** workflow in
`.github/workflows/deploy-pages.yml`. When GitHub Pages is configured for this repository,
each change to game code on `main` builds and publishes the playable browser game.

- **Expected address, once GitHub Pages is enabled and a deployment succeeds:**
  `https://dvilrgamerz.github.io/f1-26/`
- To finish setup, go to **GitHub repository → Settings → Pages → Build and deployment → Source → GitHub Actions**.
  Then choose **Actions → Deploy F1 26 live demo → Run workflow** if it did not run automatically.
- The GitHub Actions job runs `npm test`, builds with `GITHUB_PAGES=true`
  (so asset URLs use `/f1-26/`), and deploys the generated `dist/` files.
- You do **not** need to upload the `src/` code manually. GitHub Pages hosts the compiled static game.
- **Privacy:** The repository is currently private. Pages from a private repository require an
  eligible GitHub subscription. Do not make the repository public solely to enable hosting
  without reviewing what would be exposed. A published Pages site itself may be publicly accessible.
- **Limitations:** This is static hosting, so cloud save syncing and online multiplayer are not included.
  The game saves championship progress in the visitor's browser when storage is permitted.
- GitHub Pages setup reference: https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site

## V4.6 Automatic and manual gearbox

Choose **AUTOMATIC** (the default) or **MANUAL** in the garage's **GEARBOX** settings.
The **gearbox** setting alone does not activate Auto Drive. Full vehicle control is selected separately under **WHO DRIVES?**.

- **Automatic:** the car selects among eight gears as speed rises or falls.
- **Manual:** change gears yourself with **X** (upshift) and **Z** (downshift)
  on a keyboard; `]` / `[` work as alternatives. On mobile, floating
  **+ GEAR** and **− GEAR** buttons appear above the pedals.
- Press **G**, or tap **AUTO/MANUAL** beside the gear indicator, to switch
  gearbox mode during a race.
- Manual driving includes a gear-dependent acceleration curve, a speed
  limiter at each gear's redline, an RPM-based engine sound and a safeguard
  that blocks dangerously fast downshifts. The game does **not** let you
  break the engine by downshifting.
- Changing gearbox mode never activates steering, throttle or brake autopilot.
  All engine/gear thresholds are **fictional game balance**, not real 2026
  F1 gear ratios or torque specifications.


## V4.7 Auto Drive versus Manual Drive (separate from gearbox)

In the team-selection menu, **WHO DRIVES?** offers **MANUAL DRIVE** (default) or
**AUTO DRIVE**. This is a separate setting from the eight-speed
**AUTOMATIC / MANUAL gearbox**:

- **Manual Drive:** you steer, accelerate, and brake as before.
- **Auto Drive:** an arcade controller steers toward the race track, brakes
  ahead of corners, accelerates on straights, adjusts to tyre grip,
  and responds to nearby traffic. It controls the *same vehicle physics*
  as human driving. Auto Drive uses the automatic gearbox.
- Tap **MANUAL DRIVE / AUTO DRIVE** in the top HUD or press **V** on
  desktop to toggle during a race.
- Pressing any player **steering, throttle or brake** input immediately
  switches back to Manual Drive so you can take over at any moment.
- **Pit stops:** Auto Drive can perform a complete pit stop using the
  separate **AUTO PIT STOP** request (Q) or the optional strategy setting.
  The manual **T** pit-stop workflow also remains available.
- Auto Drive is a simplified circuit-following game controller; it cannot
  guarantee zero collisions, perfect lap times or competition-level AI.


## Auto Pit Stop (pit-lane AI and real tire service)

- **Q** or **AUTO PIT STOP** in the tyre-strategy HUD queues a complete
  stop at the next safely reachable pit entry. Press it again before
  service begins to cancel. You can use this while driving manually.
- The car drives into the existing pit lane using steering/throttle/brake
  controls, slows to the 80 km/h pit limit, aligns with the garage box,
  triggers the existing 2.85-second animated tire service, and drives out
  through the exit opening. It returns the previous drive and gearbox modes
  after rejoining.
- **AUTO PIT STRATEGY** (ON/OFF in the pre-race garage) allows Auto Drive to
  request one pit stop automatically during **lap two** of a multi-lap
  Grand Prix. The first lap stays uninterrupted, helping achieve fast
  first-lap times. Practice/qualifying/time trial do not schedule the stop.
- Pressing steering, throttle or brake during the approach/exiting gives
  manual control back. Service already underway must finish safely.
  Manual pit stops with **T** remain available.
- Auto Pit is fictional arcade strategy and has safety checks for the entry
  and pit wall; it cannot guarantee a perfect stop on every track or after
  heavy damage. 

### Keyboard steering and handling update

Use **W + A** to accelerate and turn left, or **W + D** to accelerate and
turn right. Left/Right Arrow also work; holding both directions cancels the
steering axis. As in a real rolling car, steering by itself does **not** spin
the vehicle around at a standstill. A/D now has quicker response at speed;
tire lateral grip still constrains sharp high-speed turns. The car will run
wide if you turn too sharply without slowing down.

The improved Auto Drive controller targets higher straight-line speed when
the circuit permits (up to about **338 km/h as an internal target**, not a
guaranteed achievable speed). It still brakes for corners, tire grip,
traffic. Tests exercise physical steering and a complete
driving lap on all four original circuit splines.

### Auto Drive 2026-11-05 performance tuning

Auto Drive now uses proportional AI throttle and brake inputs, rather than
oscillating between all-or-nothing acceleration and braking. Driver-operated
keyboard/pedal controls remain unchanged. It also uses a higher tire-grip
cornering speed envelope and deploys limited ERS on appropriate straights,
while preserving energy reserves.

Measured deterministic single-lap test results, **not live website telemetry**:

| Circuit | Previous lap | Updated lap | Brake transitions, before → after |
| --- | ---: | ---: | ---: |
| Apex | 42.8 s | 39.2 s | 174 → 51 |
| Harbor | 42.3 s | 38.9 s | 163 → 43 |
| Canyon | 52.8 s | 48.6 s | 243 → 39 |
| Alpine | 45.3 s | 41.8 s | 186 → 37 |

The controller completed four dry-circuit test laps without
off-track frames or barrier impacts. The numbers are from the project's
deterministic unit-test circuits and are not guaranteed online lap times
against other cars. Auto Pit retains its own low-speed
controls and normal tire-service mechanics.

## V4.8 — 29-second Apex Auto Drive tuning (November 5, 2026)

The second tuning pass raises the circuit's modeled downforce-related
lateral grip and the automated controller's corner-speed and braking
envelope. Auto Drive still uses the normal player vehicle model, real
track geometry, tire effects and progressive throttle/braking — no time
scaling, teleports, shortcuts or artificially shortened tracks.

Measured full-lap **dry solo** simulation results, from a standing
start in **PRECISION** handling with no AI traffic or scheduled pit stop:

| Circuit | Previous lap | New lap |
| --- | ---: | ---: |
| Apex | 39.2 s | **29.0 s** |
| Harbor | 38.9 s | **29.5 s** |
| Canyon | 48.6 s | **36.5 s** |
| Alpine | 41.8 s | **31.0 s** |

With the game's default **BALANCED** handling the corresponding results
were **29.24 / 29.64 / 36.72 / 31.28 seconds**. All eight dry runs and
the additional dry-track handling checks completed without driving off the
track or striking barriers under the tested conditions.

Canyon is roughly 1.77 km long versus Apex's 1.50 km and contains many
tight curves, so demanding the same 29-second time on both would require
a much higher average speed. The game does **not** promise every player
or in-traffic lap can match these solo benchmarks.

The Auto Pit strategy now starts its planned stop **after the first lap**,
not mid-way through lap one. Manual pit requests and on-demand Auto Pit
remain available at any time when the game permits.


## Expanded race lengths — 5, 20, Full Race

Choose **3 Laps**, **5 Laps** (default), **20 Laps**, or **FULL RACE** in
RACE DISTANCE. FULL RACE uses enough whole laps to strictly exceed 305km on
each of the game's original short circuits, and the menu shows the lap
count and race distance. That can exceed 200 laps and takes a long time.
Qualifying remains a single-lap stage; Championship rounds remain five laps.
The flag, timing, lap counter and opponents use the selected race length.
**There is no saving a race in progress across reloads**; pause is supported.
Auto Pit Strategy and AI opponents can make repeat tire stops during
20/full-length races when tires wear, while shorter races retain their
existing one-stop plan. This is an arcade approximation, not official F1 rules.


### Auto Drive clean overtaking and race control

The autonomous driver now selects a passing lane earlier, checks
surrounding traffic before changing lanes, **stays in that lane until
safely ahead**, and adjusts speed to actual lateral separation rather
than the intended lane. It does not simply disable Safety Car flags:
real contact and barrier incidents still invoke the original race
control logic. When the existing game unlocks Overtake Mode, the
autonomous driver may deploy it after it is safely alongside a rival,
subject to energy reserves and flag conditions.

Deterministic tests include a physically simulated clean pass and
scripted 11-car and 22-car mixed-speed grids. They all ran without
contacts or unnecessary safety cars under their test conditions.
Collision-free races are **not guaranteed** against every possible
opponent maneuver. Driving behavior is aggressive but controlled;
it is not an accurate simulation of a specific real Formula 1 driver.

## Safety car and incident corrections

- Vehicle-to-vehicle contact severity is based on the new contact's
  relative speed instead of cumulative old damage; earlier damage alone
  cannot falsely produce a safety-car incident.
- Barrier incident severity now uses speed **before** the physics collision
  reduction. The procedural safety car appears ahead of the current leader
  rather than driving into the track from its original starting position.
- Auto Drive and rival AI avoid overtakes under yellow/safety-car flags,
  hold their lane beside another car, and respect a slower car directly ahead.
  Eligible arcade overtaking power is disabled during caution.
- The normal green flag resumes when the simplified caution timer finishes.

## V6 — standard Grand Prix weekend, team garage and live engineer radio (2026-11-05)

### Starting a race weekend

1. Select your driver and one of four fictional circuits in **Team Selection**.
2. Select **ENTER TEAM GARAGE**. Choose **FP1**, **FP2**, **FP3**,
   **QUALIFYING**, or **GRAND PRIX** on the weekend schedule.
   You can play the practice sessions independently instead of requiring
   all three before qualifying.
3. Select your starting **soft, medium, or hard tyres**
   before each session. Choose **DRIVE FP1 / FP2 / FP3 / Q1–Q3 / RACE**.
4. Practice sessions are **three-lap game runs** (the real standard format
   has one-hour sessions). Qualifying uses the existing 22-driver knockout
   grid, 22 → 16 → 10, with **one playable flying lap in each stage**.
   The game simulates rival qualifying lap times, not 18/15/13-minute
   timed track sessions.
5. Return to the **Team Garage** from session results. Starting the race
   after completing qualifying uses the earned grid order. Without
   qualifying, the game uses the default grid.
6. **QUICK RACE** remains available on the main screen. **GAME SETTINGS**
   is now a separate panel; weekend mode and 22-driver count are determined
   by the weekend schedule.

All playable weekend sessions start with a **dry circuit**. No weather
selector, rain effects or weather forecast are shown. No licensed
circuits, branded audio, or graphics from an official F1 game are copied.

### Team radio

During racing, the on-screen team radio supports quick requests for
**TYRES / BOX / STATUS**. Press **B** for a car status report.
On compatible browsers, **MIC** enables short speech-recognized requests
following the browser's microphone permission flow. **VOICE ON/OFF**
toggles optional synthesized English spoken engineer messages. Captions
work without microphone permission or speech synthesis support. Real F1
team member voices or copyrighted radio recordings are not used.

### 2026-inspired stewarding (simplified subset)

- 80 km/h pit speed limiter and a **+5s speeding penalty** measured
  before the physics limiter clamps the car at the pit entry.
- **Three track-limit warnings**; a fourth sustained violation gives a
  **+5s penalty** in this game's simplified enforcement model.
- Overtaking an active opponent under yellow or safety car can result in
  **+10s**, tracked across multiple simulation steps rather than
  penalizing ambiguous side-by-side situations.
- Time penalties are served **before tire service** if the driver makes
  a valid pit stop, otherwise added at classification.
- In a GP, use **two different dry tire compounds** including the game's
  designated **medium** mandatory compound. Intermediate and wet tyres are
  unavailable in the dry-only UI. Failure to change dry compounds results
  in a **disqualification** at the finish.
- The race engineer calls out tire wear, pit strategy, caution flags and damage.

The fictional circuits' default mandatory **medium** tyre is a game-specific
choice; FIA-mandated compounds vary by real event. This is **not a complete
implementation** of the FIA rules: no full pit-lane steward review,
penalty points/license accumulation, every grid penalty, complete
formation-lap or parc fermé procedure, exact practice session lengths,
full qualifying clocks, steward fault attribution, full red-flag restart
procedure or complete tyre allocation accounting. The weekend state is
in memory and resets if the page is reloaded; full-race mid-session save
and resume are not yet implemented.

References:

- [FIA 2026 Sporting Regulations (current issue index)](https://api.fia.com/regulation/category/110)
- [FIA 2026 Penalty Guidelines](https://www.fia.com/sites/default/files/2026_f1_penalty_guidelines.pdf)
- [Formula 1 guide to a standard Grand Prix weekend](https://www.formula1.com/en/latest/article/the-beginners-guide-to-the-formula-1-weekend.5RFZzGXNhEi9AEuMXwo987)
