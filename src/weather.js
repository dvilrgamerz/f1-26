/** Deterministic fictional local weather; user-selectable dry, rain or changeable. */
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
export const WEATHER_PRESETS=['dry','rain','dynamic'];
export function createWeather(mode='dry',seed=1){
 return {mode:WEATHER_PRESETS.includes(mode)?mode:'dry',wetness:mode==='rain'?.7:0,
    elapsed:0,seed,temperature:mode==='rain'?20:26};
}
export function stepWeather(weather,dt){
 dt=clamp(dt,0,.05);
 weather.elapsed+=dt;
 let target=0;
 if(weather.mode==='rain')target=.85;
 if(weather.mode==='dynamic')target=clamp(.18+.52*Math.sin(weather.elapsed/52+weather.seed*1.7)+.15*Math.sin(weather.elapsed/19),0,.9);
 weather.wetness=clamp(weather.wetness+(target-weather.wetness)*Math.min(1,dt*.1),0,1);
 return weather;
}
export function weatherGrip(weather,compound='medium'){
 const wet=clamp(weather?.wetness||0,0,1);
 if(compound==='wet')return clamp(.66+.75*wet,.44,1.27);
 if(compound==='intermediate')return clamp(.80+.43*wet,.53,1.17);
 return clamp(1-.57*wet,.43,1);
}
export function weatherLabel(w){const wet=w?.wetness||0;return wet>.55?'HEAVY RAIN':wet>.22?'WET TRACK':wet>.07?'DAMP':'DRY TRACK';}
