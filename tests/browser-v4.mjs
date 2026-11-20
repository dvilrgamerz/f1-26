// Playwright integration smoke for the real browser V4 flows.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const browser=await chromium.launch({headless:true,
 args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const page=await browser.newPage({viewport:{width:1280,height:800}});
 const errors=[];
 page.on('pageerror',e=>{errors.push(e.message);console.error('V4 BROWSER PAGE ERROR:',e.stack||e.message);});
 await page.goto('http://127.0.0.1:5173/?pitSmoke=1',{waitUntil:'domcontentloaded',timeout:45000});
 await page.locator('#team-grid .team-card').first().waitFor({timeout:45000});
 await page.locator('[data-quality="performance"]').click();
 assert.equal(await page.locator('[data-weather]').count(),0,'weather controls are removed');
 assert.equal(await page.locator('[data-start-compound="wet"]').count(),0);
 assert.equal(await page.locator('[data-compound="intermediate"]').count(),0);
 await page.locator('[data-setup="brakeBias"]').evaluate(input=>{
   input.value='48';input.dispatchEvent(new Event('input',{bubbles:true}));
 });
 assert.equal(await page.locator('#setup-brakes-value').innerText(),'48');
 await page.locator('[data-mode="qualifying"]').click();
 await page.locator('#start-btn').click();
 for(const stage of ['Q1','Q2','Q3']){
  await page.waitForFunction(()=>document.querySelector('#countdown').classList.contains('hidden'),
     null,{timeout:45000});
  assert.equal(await page.evaluate(()=>window.__pitSmoke.finishCurrentSession()),true);
  await page.locator('#qualifying-overlay').waitFor({state:'visible',timeout:20000});
  assert.match(await page.locator('#qualifying-title').innerText(),new RegExp(stage));
  if(stage!=='Q3')assert.match(await page.locator('#qualifying-next-btn').innerText(),/START Q/);
  await page.locator('#qualifying-next-btn').click();
 }
 await page.waitForFunction(()=>document.querySelector('#countdown').classList.contains('hidden'),
   null,{timeout:45000});
 const grid=await page.evaluate(()=>window.__pitSmoke.details());
 assert.equal(grid.rivalCount,21,'Q1-Q3 must produce 22-driver Grand Prix');
 assert.equal(grid.mode,'race');
 assert.equal(grid.sunnyOnly,true);
 assert.equal(await page.locator('#weather-status').count(),0,'no weather indicator');
 assert.equal(grid.carSetup.brakeBias,48);
 assert.ok(await page.locator('#race-control-hud').isVisible());
 await page.keyboard.press('p');
 await page.locator('#garage-from-pause').click();
 await page.locator('#career-new-btn').click();
 await page.waitForFunction(()=>document.querySelector('#countdown').classList.contains('hidden'),
   null,{timeout:45000});
 const starting=await page.evaluate(()=>window.__pitSmoke.details());
 assert.equal(starting.careerActive,true);
 assert.equal(starting.rivalCount,21);
 assert.equal(await page.evaluate(()=>window.__pitSmoke.flagIncident()),'safety-car');
 await page.waitForFunction(()=>window.__pitSmoke.details().safetyCarVisible,
   null,{timeout:15000});
 await page.waitForFunction(()=>document.querySelector('#race-flag')?.textContent==='SAFETY CAR',
   null,{timeout:15000});
 assert.equal(await page.locator('#race-flag').innerText(),'SAFETY CAR');
 assert.equal(await page.evaluate(()=>window.__pitSmoke.finishCurrentSession()),true);
 await page.waitForTimeout(1200);
 console.log('V4 RACE FINISH DIAGNOSTIC',JSON.stringify({
  details:await page.evaluate(()=>window.__pitSmoke.details()),
  finishVisible:await page.locator('#finish-overlay').isVisible(),
  errors
 }));
 await page.locator('#finish-overlay').waitFor({state:'visible',timeout:20000});
 assert.match(await page.locator('#career-result').innerText(),/ROUND 1\/4/);
 assert.equal(await page.evaluate(()=>window.__pitSmoke.details().careerRound),1);
 assert.ok(await page.locator('#career-next-btn').isVisible());
 const state=await page.evaluate(()=>JSON.parse(localStorage.getItem('f1-26-career-v1')));
 assert.equal(state.round,1,'career should be saved to browser');
 await page.reload({waitUntil:'domcontentloaded'});
 await page.locator('#team-grid .team-card').first().waitFor({timeout:45000});
 assert.equal(await page.locator('#career-continue-btn').isVisible(),true);
 assert.match(await page.locator('#career-summary').innerText(),/ROUND 1\/4/);
 assert.deepEqual(errors,[],'Browser runtime errors during V4 flow');
 console.log('PASS: three-stage qualifying, full GP grid, sunny-only racing, saved career and resume.');
 await page.close();
}finally{await browser.close();}
