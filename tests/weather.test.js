import test from 'node:test';import assert from 'node:assert/strict';
import {createWeather,stepWeather,weatherGrip,weatherLabel} from '../src/weather.js';
test('dry and rain reduce slick grip and improve wet tire choice',()=>{
 const dry=createWeather('dry'),wet=createWeather('rain');
 for(let i=0;i<1000;i++)stepWeather(wet,.05);
 assert.equal(weatherLabel(dry),'DRY TRACK');
 assert.ok(wet.wetness>.5);
 assert.ok(weatherGrip(wet,'soft')<weatherGrip(dry,'soft'));
 assert.ok(weatherGrip(wet,'wet')>weatherGrip(wet,'soft'));
});
test('dynamic weather is deterministic and bounded',()=>{
 const a=createWeather('dynamic',3),b=createWeather('dynamic',3);
 for(let i=0;i<2000;i++){stepWeather(a,.05);stepWeather(b,.05);}
 assert.equal(a.wetness,b.wetness);
 assert.ok(a.wetness>=0&&a.wetness<=1);
});

test('different dynamic weekend seeds produce variable but deterministic start weather',()=>{
 const a=createWeather('dynamic',42),b=createWeather('dynamic',42),c=createWeather('dynamic',43);
 assert.equal(a.wetness,b.wetness);
 assert.notEqual(a.wetness,c.wetness);
 assert.ok(a.wetness>=0&&a.wetness<=1);
});
