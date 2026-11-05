/** Full-length arcade GP format using the minimum laps strictly beyond 305km. */
export const FULL_RACE_DISTANCE_METRES=305000;
export const RACE_LENGTH_OPTIONS=Object.freeze(['3','5','20','full']);
export function resolveRaceLaps(option,length){
 if(option==='full'){
  if(!Number.isFinite(length)||length<=0)throw new RangeError('Invalid circuit length');
  return Math.floor(FULL_RACE_DISTANCE_METRES/length)+1;
 }
 if(!RACE_LENGTH_OPTIONS.includes(String(option)) || option==='full')throw new RangeError('Unknown race length');
 return Number(option);
}
export function describeRaceLength(option,length){
 const laps=resolveRaceLaps(option,length);
 const km=(laps*length/1000).toFixed(1);
 return option==='full'?`FULL RACE · ${laps} LAPS · ${km} KM (OVER 305 KM)`:`${laps} LAPS · ${km} KM`;
}
export function shouldPlanStrategyPit({raceLaps,trackLength,distance,tireWear=0,stops=0}){
 if(!Number.isFinite(trackLength)||trackLength<=0||!Number.isFinite(distance))return false;
 if(raceLaps<3||distance>=(raceLaps-1.25)*trackLength)return false;
 if(raceLaps<20)return stops===0&&distance>1.38*trackLength;
 return distance>1.38*trackLength && tireWear>=65;
}
