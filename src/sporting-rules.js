/**
 * F1-inspired 2026 standard weekend sporting rules (limited arcade subset).
 * The FIA regulations remain authoritative. This is NOT an official steward.
 */
export const DRY_COMPOUNDS=Object.freeze(['soft','medium','hard']);
export function createSportingState(){
 return {usedCompounds:[],pitsEntered:0,pitSpeedEvents:0,flagOvertakes:0,disqualified:false};
}
export function recordCompoundUse(state,compound){
 if(!state||!['soft','medium','hard','intermediate','wet'].includes(compound))return false;
 if(state.usedCompounds.includes(compound))return false;
 state.usedCompounds.push(compound);
 return true;
}
/** Two different dry compounds are mandatory unless either wet tyre was used. */
export function checkDryTyreRule(state,{isRace=true}={}){
 if(!isRace)return {ok:true,reason:null};
 const used=state?.usedCompounds||[];
 if(used.includes('wet')||used.includes('intermediate'))return {ok:true,reason:null};
 const dry=used.filter(x=>DRY_COMPOUNDS.includes(x));
 if(new Set(dry).size>=2)return {ok:true,reason:null};
 return {ok:false,reason:'TWO DRY COMPOUNDS NOT USED'};
}
/** Measure entry speed before physics applies the 80 km/h pit limiter. */
export function checkPitEntrySpeed(state,{entered=false,speedMps=0,limitMps=80/3.6}={}){
 if(!state||!entered)return false;
 state.pitsEntered++;
 if(Number.isFinite(speedMps)&&speedMps>limitMps+.8){
  state.pitSpeedEvents++;
  return true;
 }
 return false;
}
export function checkCautionPass({caution=false,before=0,after=0,otherActive=true}={}){
 // Conservative check: clearly move from >=5m behind to >=5m ahead in one
 // short physics step. Ambiguous overlaps are not automatically penalized.
 return !!caution&&otherActive&&before>=5&&after<=-5;
}
