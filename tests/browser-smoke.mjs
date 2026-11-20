// Run by the optional browser-smoke workflow (not by npm test).
// Validates that the real browser app boots and a race can be started.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const browser = await chromium.launch({
  headless: true,
  args: ['--enable-webgl', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
});
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  page.on('console', msg => { if (msg.type() === 'error' && !msg.text().includes('fonts.googleapis')) errors.push(msg.text()); });
  await page.goto('http://127.0.0.1:5173/?pitSmoke=1', { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.locator('#team-grid .team-card').first().waitFor({ timeout: 45000 });
  assert.equal(await page.locator('#team-grid .team-card').count(), 11);
  assert.equal(await page.locator('#driver-grid .driver-card').count(), 2);
  assert.equal(await page.getByRole('button',{name:'Drive as Lewis Hamilton'}).count(),1);
  assert.equal(await page.locator('#viewport canvas').count(), 1);
  assert.equal(await page.locator('#circuit-grid .circuit-card').count(), 4);
  const apexMap = await page.locator('#circuit-preview').evaluate(canvas => canvas.toDataURL());
  await page.locator('[data-circuit="harbor"]').click();
  assert.equal(await page.locator('#minimap-title').innerText(), 'HARBOR SPRINT');
  const harborMap = await page.locator('#circuit-preview').evaluate(canvas => canvas.toDataURL());
  assert.notEqual(harborMap, apexMap, 'each selectable circuit must have its own map');
  await page.locator('[data-circuit="canyon"]').click();
  assert.equal(await page.locator('#track-brand').innerText(), 'CANYON CREST');
  await page.locator('[data-circuit="apex"]').click();
  await page.getByRole('button', { name: 'Select Ferrari' }).click();
  await page.getByRole('button', { name: 'Drive as Lewis Hamilton' }).click();
  assert.equal(await page.getByRole('button', { name: 'Drive as Lewis Hamilton' }).getAttribute('aria-pressed'),'true');
  await page.getByRole('button', { name: 'Select Cadillac' }).click();
  assert.equal(await page.locator('#driver-grid .driver-card').count(),2);
  await page.getByRole('button', { name: 'Select Ferrari' }).click();
  await page.getByRole('button', { name: 'Drive as Lewis Hamilton' }).click();
  // Game settings are now a separate panel, not a crowded start menu.
  await page.locator('#menu-settings-btn').click();
  assert.equal(await page.locator('#settings-overlay').isVisible(),true);
  assert.equal(await page.locator('[data-weather]').count(),0,
    'All weather selectors are removed');
  assert.equal(await page.locator('[data-start-compound="wet"]').count(),0,
    'Rain tyres are removed from garage');
  assert.equal(await page.locator('[data-compound="wet"]').count(),0,
    'Rain tyres are removed from pit strategy');
  assert.equal(await page.locator('#weather-status').count(),0,
    'Dynamic weather indicators are removed');
  // Exercise both race-grid sizes without running an expensive 22-car race.
  await page.getByRole('button', { name: '22 CARS' }).click();
  assert.equal(await page.evaluate(() => window.__pitSmoke.details().selectedGridSize),22);
  assert.equal(await page.evaluate(() => window.__pitSmoke.details().rivalCount),0,
    'Menu interaction must not spawn expensive AI grid');
  await page.getByRole('button', { name: 'PERFORMANCE' }).click();
  assert.equal(await page.evaluate(() => window.__pitSmoke.details().detailsVisible),false);
  await page.getByRole('button', { name: 'HIGH DETAIL' }).click();
  assert.equal(await page.evaluate(() => window.__pitSmoke.details().detailsVisible),true);
  await page.getByRole('button', { name: '11 CARS' }).click();
  assert.equal(await page.evaluate(() => window.__pitSmoke.details().selectedGridSize),11);
  assert.equal(await page.evaluate(() => window.__pitSmoke.details().rivalCount),0,
    'Opponent meshes should spawn at race start, not in menu');
  await page.getByRole('button', { name: '20 LAPS' }).click();
  assert.equal(await page.evaluate(()=>window.__pitSmoke.details().selectedLaps),20);
  await page.getByRole('button', { name: 'FULL RACE' }).click();
  assert.ok((await page.evaluate(()=>window.__pitSmoke.details().selectedLaps))>150);
  assert.match(await page.locator('#race-length-note').innerText(),/305 KM/);
  await page.getByRole('button', { name: '5 LAPS' }).click();
  await page.getByRole('button', { name: 'EXPERT' }).click();
  await page.getByRole('button', { name: 'PRECISION' }).click();
  await page.locator('[data-gearbox="manual"]').click();
  assert.equal(await page.locator('[data-gearbox="manual"]').getAttribute('aria-pressed'),'true');
  await page.locator('#settings-close-btn').click();
  assert.equal(await page.locator('#settings-overlay').isVisible(),false);
  // Verify the new driver weekend hub and starting tire selection.
  await page.locator('#start-btn').click();
  assert.equal(await page.evaluate(()=>window.__pitSmoke.details().phase),'garage');
  assert.equal(await page.locator('#weekend-session-grid button').count(),5);
  await page.locator('[data-session="fp2"]').click();
  assert.match(await page.locator('#garage-session-name').innerText(),/PRACTICE 2/);
  await page.locator('[data-start-compound="soft"]').click();
  assert.equal(await page.locator('[data-start-compound="soft"]').getAttribute('aria-pressed'),'true');
  await page.locator('#garage-settings-btn').click();
  assert.equal(await page.locator('#settings-overlay').isVisible(),true);
  await page.locator('#settings-close-btn').click();
  // Session loop: start FP2 from the garage, complete it, return to the hub.
  await page.locator('#weekend-start-btn').click();
  await page.waitForFunction(()=>window.__pitSmoke.details().phase==='racing',null,{timeout:45000});
  const practice=await page.evaluate(()=>window.__pitSmoke.details());
  assert.equal(practice.mode,'practice');
  assert.equal(practice.raceLaps,3);
  assert.equal(practice.compound,'soft','starting tyre choice must reach the actual car');
  assert.equal(await page.evaluate(()=>window.__pitSmoke.finishCurrentSession()),true);
  await page.waitForFunction(()=>window.__pitSmoke.details().phase==='finished',
    null,{timeout:30000});
  await page.locator('#weekend-after-finish-btn').click();
  assert.equal(await page.evaluate(()=>window.__pitSmoke.details().phase),'garage');
  assert.equal(await page.evaluate(()=>window.__pitSmoke.details().weekendStatus.fp2),'complete');
  await page.locator('#weekend-return-btn').click();
  assert.equal(await page.evaluate(()=>window.__pitSmoke.details().phase),'menu');
  await page.locator('#quick-race-btn').click();
  assert.equal(await page.evaluate(() => window.__pitSmoke.details().rivalCount),10);
  assert.match(await page.locator('#lap').innerText(), /5/);
  await page.locator('#menu').waitFor({ state: 'hidden' });
  assert.equal(await page.locator('#race-top').isVisible(), true);
  // Wait for the actual countdown to finish even with slow software WebGL rendering.
  await page.waitForFunction(() => document.querySelector('#countdown').classList.contains('hidden'),
    null, { timeout: 45000 });
  // Manual gearbox must expose actual shift controls and affect the real gear.
  assert.equal(await page.evaluate(()=>window.__pitSmoke.details().gearboxMode),'manual');
  assert.equal(await page.evaluate(()=>window.__pitSmoke.details().gear),1);
  await page.keyboard.press('x');
  assert.equal(await page.evaluate(()=>window.__pitSmoke.details().gear),2);
  await page.keyboard.press('z');
  assert.equal(await page.evaluate(()=>window.__pitSmoke.details().gear),1);
  await page.keyboard.press('g');
  assert.equal(await page.evaluate(()=>window.__pitSmoke.details().gearboxMode),'automatic');
  await page.keyboard.press('x');
  assert.equal(await page.evaluate(()=>window.__pitSmoke.details().gear),1,
    'Manual upshift must be ignored in automatic mode');
  // The player must not start rolling by itself; AI opponents may still race.
  await page.waitForTimeout(500);
  assert.equal(Number(await page.locator('#speed').innerText()), 0, 'No player autopilot acceleration');
  await page.keyboard.down('w');
  await page.waitForFunction(() => Number(document.querySelector('#speed')?.textContent) > 0,
    null, { timeout: 30000 });
  await page.keyboard.up('w');
  assert.ok(await page.locator('#telemetry-grip').isVisible());
  const speed = Number(await page.locator('#speed').innerText());
  assert.ok(speed > 0, 'Car should accelerate when W is pressed; got ' + speed);
  await page.keyboard.down('d');
  await page.waitForFunction(() => document.querySelector('#steering-indicator')?.dataset.direction === 'right',
    null, { timeout: 15000 });
  await page.keyboard.up('d');
  await page.keyboard.down('a');
  await page.waitForFunction(() => document.querySelector('#steering-indicator')?.dataset.direction === 'left',
    null, { timeout: 15000 });
  await page.keyboard.up('a');
  await page.keyboard.press('c');
  await page.keyboard.press('p');
  assert.equal(await page.locator('#pause-overlay').isVisible(), true);
  await page.getByRole('button', { name: 'RESUME RACE' }).click();
  assert.equal(await page.locator('#pause-overlay').isVisible(), false);
  // 3D pit lane + animated crew + compound swap, using a dev-only box positioning hook.
  await page.getByRole('button', { name: /SOFT/ }).click();
  assert.equal(await page.evaluate(() => window.__pitSmoke.park()), true);
  await page.waitForFunction(() => !document.querySelector('#pit-stop-btn').disabled,
    null, {timeout:15000});
  await page.locator('#pit-stop-btn').click();
  await page.waitForFunction(() => window.__pitSmoke.details().status === 'servicing',
    null, {timeout:15000});
  await page.waitForFunction(() => window.__pitSmoke.details().status === 'release',
    null, {timeout:45000});
  const stop = await page.evaluate(() => window.__pitSmoke.details());
  assert.equal(stop.compound, 'soft');
  assert.equal(stop.displayCompound, 'soft');
  assert.ok(stop.crewCount > 10, 'Pit crew and equipment must be rendered as 3D meshes');
  assert.equal(stop.stops, 1);
  assert.equal(stop.wear, 0);
  assert.ok(await page.locator('#pit-hud').isVisible());
  await page.screenshot({ path: '/tmp/f1-26-desktop.png' });
  // The same game also starts a genuinely solo time trial with no AI grid.
  await page.keyboard.press('p');
  await page.locator('#garage-from-pause').click();
  await page.locator('#menu-settings-btn').click();
  await page.locator('[data-mode="time-trial"]').click();
  await page.locator('[data-drive-mode="auto"]').click();
  assert.equal(await page.locator('[data-drive-mode="auto"]').getAttribute('aria-pressed'),'true');
  await page.locator('#settings-close-btn').click();
  await page.locator('#quick-race-btn').click();
  await page.waitForFunction(() => document.querySelector('#countdown').classList.contains('hidden'),
    null, { timeout: 45000 });
  await page.waitForFunction(() => document.querySelectorAll('#leader-list .driver-row').length === 1,
    null, { timeout: 15000 });
  assert.match(await page.locator('#position').innerText(), /1/);
  assert.equal(await page.evaluate(()=>window.__pitSmoke.details().driveMode),'auto');
  assert.equal(await page.locator('#drive-toggle').getAttribute('aria-pressed'),'true');
  await page.waitForFunction(()=>window.__pitSmoke.details().playerSpeed>4,
    null,{timeout:45000});
  assert.ok(await page.evaluate(()=>window.__pitSmoke.details().playerDistance)>0,
    'Auto Drive must accelerate along the track using player physics');
  await page.keyboard.down('a');
  await page.waitForFunction(()=>window.__pitSmoke.details().driveMode==='manual',
    null,{timeout:15000});
  assert.equal(await page.locator('#drive-toggle').getAttribute('aria-pressed'),'false');
  await page.keyboard.up('a');
  await page.keyboard.press('v');
  assert.equal(await page.evaluate(()=>window.__pitSmoke.details().driveMode),'auto');
  await page.keyboard.press('v');
  assert.equal(await page.evaluate(()=>window.__pitSmoke.details().driveMode),'manual');

  // A/D must physically change the actual player position. HUD-only tests
  // cannot detect broken steering or a controller overriding the user.
  assert.equal(await page.evaluate(()=>window.__pitSmoke.seedSteeringTest()),true);
  await page.keyboard.down('d');
  await page.waitForFunction(()=>window.__pitSmoke.details().playerOffset>.35,
    null,{timeout:15000});
  assert.ok((await page.evaluate(()=>window.__pitSmoke.details().playerSteer))>0);
  await page.keyboard.up('d');
  assert.equal(await page.evaluate(()=>window.__pitSmoke.seedSteeringTest()),true);
  await page.keyboard.down('a');
  await page.waitForFunction(()=>window.__pitSmoke.details().playerOffset<-.35,
    null,{timeout:15000});
  assert.ok((await page.evaluate(()=>window.__pitSmoke.details().playerSteer))<0);
  await page.keyboard.up('a');
  // Auto Pit is a separate control; it must be startable while driving
  // manually and cancellable without accidentally triggering manual service.
  await page.locator('#auto-pit-btn').click();
  assert.equal(await page.evaluate(()=>window.__pitSmoke.details().autoPitPhase),'approach');
  assert.equal(await page.locator('#auto-pit-btn').getAttribute('aria-pressed'),'true');
  await page.locator('#auto-pit-btn').click();
  assert.equal(await page.evaluate(()=>window.__pitSmoke.details().autoPitPhase),'idle');
  assert.equal(await page.locator('#auto-pit-btn').getAttribute('aria-pressed'),'false');
  assert.deepEqual(errors, [], 'Browser runtime errors');
  console.log('PASS: desktop boot, teams, race countdown, acceleration, camera, pause/resume.');
  await page.close();

  const mobile = await browser.newContext({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
    deviceScaleFactor: 1
  });
  const phonePage = await mobile.newPage();
  phonePage.on('pageerror', err => errors.push(err.message));
  await phonePage.goto('http://127.0.0.1:5173/?pitSmoke=1', { waitUntil: 'domcontentloaded', timeout: 45000 });
  await phonePage.locator('#team-grid .team-card').first().waitFor({ timeout: 45000 });
  assert.equal(await phonePage.getByRole('button', { name: 'PERFORMANCE' }).getAttribute('aria-pressed'),'true');
  // Actual touch gestures (not mouse clicks): all menu buttons must respond.
  await phonePage.getByRole('button',{name:'Select McLaren'}).tap();
  assert.equal(await phonePage.getByRole('button',{name:'Select McLaren'}).getAttribute('aria-pressed'),'true');
  await phonePage.locator('#menu-settings-btn').tap();
  assert.equal(await phonePage.locator('#settings-overlay').isVisible(),true);
  assert.equal(await phonePage.locator('[data-weather]').count(),0);
  await phonePage.locator('[data-mode="practice"]').tap();
  assert.equal(await phonePage.locator('[data-mode="practice"]').getAttribute('aria-pressed'),'true');
  await phonePage.locator('[data-mode="race"]').tap();
  await phonePage.locator('[data-laps="full"]').tap();
  assert.ok((await phonePage.evaluate(()=>window.__pitSmoke.details().selectedLaps))>150);
  await phonePage.locator('[data-laps="20"]').tap();
  assert.equal(await phonePage.evaluate(()=>window.__pitSmoke.details().selectedLaps),20);
  await phonePage.locator('[data-gearbox="manual"]').tap();
  assert.equal(await phonePage.locator('[data-gearbox="manual"]').getAttribute('aria-pressed'),'true');
  await phonePage.locator('[data-grid="22"]').tap();
  assert.equal(await phonePage.evaluate(()=>window.__pitSmoke.details().rivalCount),0);
  await phonePage.locator('[data-grid="11"]').tap();
  const menuScroll=await phonePage.locator('#menu').evaluate(el=>{
    el.scrollTop=el.scrollHeight/2;return el.scrollTop;
  });
  assert.ok(menuScroll>0,'Mobile menu must be scrollable with all options visible');
  const startButton=await phonePage.locator('#start-btn').boundingBox();
  assert.ok(startButton&&startButton.y>=0&&startButton.y+startButton.height<=844,
    'START RACE must stay on-screen even after scrolling the long menu');
  await phonePage.locator('#settings-close-btn').tap();
  await phonePage.locator('#quick-race-btn').tap();
  await phonePage.waitForFunction(()=>window.__pitSmoke.details().rivalCount===10,
    null,{timeout:45000});
  assert.equal(await phonePage.evaluate(()=>window.__pitSmoke.details().raceLaps),20);
  assert.match(await phonePage.locator('#lap').innerText(),/20/);
  assert.equal(await phonePage.locator('#touch-controls').isVisible(), true);
  await phonePage.waitForFunction(()=>window.__pitSmoke.details().phase==='racing',
    null,{timeout:45000});
  assert.equal(await phonePage.locator('#manual-shift-controls').isVisible(),true);
  await phonePage.locator('#gear-up-btn').tap();
  assert.equal(await phonePage.evaluate(()=>window.__pitSmoke.details().gear),2);
  await phonePage.locator('#gear-down-btn').tap();
  assert.equal(await phonePage.evaluate(()=>window.__pitSmoke.details().gear),1);
  await phonePage.locator('#gearbox-toggle').tap();
  assert.equal(await phonePage.evaluate(()=>window.__pitSmoke.details().gearboxMode),'automatic');
  assert.equal(await phonePage.locator('#manual-shift-controls').isVisible(),false);
  await phonePage.locator('#drive-toggle').tap();
  assert.equal(await phonePage.evaluate(()=>window.__pitSmoke.details().driveMode),'auto');
  await phonePage.waitForFunction(()=>window.__pitSmoke.details().playerSpeed>1,
    null,{timeout:45000});
  await phonePage.locator('[data-action="brake"]').tap();
  assert.equal(await phonePage.evaluate(()=>window.__pitSmoke.details().driveMode),'manual',
    'Human touch brake immediately overrides auto drive');
  await phonePage.locator('#auto-pit-btn').tap();
  assert.equal(await phonePage.evaluate(()=>window.__pitSmoke.details().autoPitPhase),'approach',
    'Mobile Auto Pit button must queue stop');
  await phonePage.locator('#auto-pit-btn').tap();
  assert.equal(await phonePage.evaluate(()=>window.__pitSmoke.details().autoPitPhase),'idle',
    'Mobile Auto Pit button must cancel queued stop');
  await phonePage.screenshot({ path: '/tmp/f1-26-mobile.png' });
  assert.deepEqual(errors, [], 'Mobile browser runtime errors');
  console.log('PASS: mobile boot, scrollable garage, real touch taps and visible Start Race.');
  await mobile.close();

  // Regression: locked-down browsers may throw when localStorage is even read.
  // Previously this killed main.js before button listeners were registered.
  const restricted=await browser.newPage({viewport:{width:900,height:700}});
  const restrictedErrors=[];
  restricted.on('pageerror',err=>restrictedErrors.push(err.message));
  await restricted.addInitScript(()=>{
    Object.defineProperty(window,'localStorage',{
      configurable:true,
      get(){throw new DOMException('Storage is blocked','SecurityError')}
    });
  });
  await restricted.goto('http://127.0.0.1:5173/?pitSmoke=1',{
    waitUntil:'domcontentloaded',timeout:45000
  });
  await restricted.locator('#team-grid .team-card').first().waitFor({timeout:45000});
  await restricted.getByRole('button',{name:'Select Cadillac'}).click();
  assert.equal(await restricted.getByRole('button',{name:'Select Cadillac'})
    .getAttribute('aria-pressed'),'true');
  await restricted.locator('#quick-race-btn').click();
  await restricted.waitForFunction(
    ()=>window.__pitSmoke?.details().phase==='countdown'||
         window.__pitSmoke?.details().phase==='racing',
    null,{timeout:30000});
  assert.deepEqual(restrictedErrors,[],'Storage-denied browser must retain working buttons');
  await restricted.close();
  console.log('PASS: restricted-storage browser can select a team and start a race.');
} finally {
  await browser.close();
}
