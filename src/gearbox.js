/**
 * Deterministic arcade 8-speed gearbox. Speeds are metres/second.
 * This is a gameplay transmission, not a calibrated 2026 FIA gearbox.
 */
export const GEAR_COUNT=8;
export const GEAR_TOP_SPEED=Object.freeze([16,27,38,50,62,74,86,104]);
export const AUTO_UPSHIFT_SPEED=Object.freeze([12,21,30,41,53,66,78]);
export const AUTO_DOWNSHIFT_SPEED=Object.freeze([9,17,25,35,46,58,69]);
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const safeGear=(gear)=>clamp(Number.isFinite(gear)?Math.trunc(gear):1,1,GEAR_COUNT);
export function engineRpm(speedMps,gear){
 const g=safeGear(gear);
 return Math.round(3500+11200*clamp(Math.max(0,speedMps||0)/GEAR_TOP_SPEED[g-1],0,1));
}
export function gearboxTorqueFactor(speedMps,gear){
 const g=safeGear(gear);
 if(g===1)return 1;
 // Deliberately staying in a high gear at low speed reduces acceleration.
 return .3+.7*clamp(Math.max(0,speedMps||0)/(GEAR_TOP_SPEED[g-1]*.55),0,1);
}
export function stepGearbox(state,mode='automatic'){
 state.gear=safeGear(state.gear);
 const speed=Math.max(0,state.speed||0);
 if(mode==='automatic'){
  while(state.gear<GEAR_COUNT && speed>=AUTO_UPSHIFT_SPEED[state.gear-1])state.gear++;
  while(state.gear>1 && speed<AUTO_DOWNSHIFT_SPEED[state.gear-2])state.gear--;
 }
 state.gearboxMode=mode==='manual'?'manual':'automatic';
 state.engineRpm=engineRpm(speed,state.gear);
 return state.gear;
}
export function shiftGear(state,direction){
 if(state.gearboxMode!=='manual')return {ok:false,reason:'Select MANUAL gearbox'};
 const g=safeGear(state.gear);
 const newGear=g+Math.sign(direction);
 if(newGear<1||newGear>GEAR_COUNT||!direction)return {ok:false,reason:'Gear limit reached'};
 if(direction<0 && (state.speed||0)>=GEAR_TOP_SPEED[newGear-1]*.94){
  return {ok:false,reason:'Downshift blocked: engine over-rev'};
 }
 state.gear=newGear;
 state.engineRpm=engineRpm(state.speed||0,newGear);
 return {ok:true,gear:newGear};
}
export function gearSpeedLimit(state){
 return GEAR_TOP_SPEED[safeGear(state.gear)-1];
}
