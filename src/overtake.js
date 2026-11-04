/**
 * Simplified 2026 Overtake Mode eligibility.
 * FIA 2026 uses designated detection points; this original game uses a point
 * at 92% of each circuit lap. Drivers must be within 1.0 seconds at the
 * detection point. Deployment is permitted only on the following lap.
 * Not an ECU-accurate reconstruction of real F1 energy rules.
 */
export const DETECTION_FRACTION=.92;
export function createOvertakeState(){
  return {detectionLap:-1,qualifiedLap:-1,available:false,latestGap:null};
}
export function nearestAheadSeconds(player,opponents){
  if (!player||!Number.isFinite(player.speed))return Infinity;
  let closest=Infinity;
  for(const rival of opponents||[]){
    if(!rival||rival.finished)continue;
    const ahead=rival.distance-player.distance;
    if(ahead>0&&ahead<closest)closest=ahead;
  }
  return closest/Math.max(1,player.speed);
}
export function updateOvertakeStatus(state,player,opponents,length){
  if(!player||!Number.isFinite(length)||length<=0)return null;
  const lap=Math.floor(Math.max(0,player.distance)/length);
  const fraction=((player.distance%length)+length)%length/length;
  let event=null;
  if(fraction>=DETECTION_FRACTION && state.detectionLap!==lap){
    state.detectionLap=lap;
    state.latestGap=nearestAheadSeconds(player,opponents);
    if(state.latestGap<=1){
      state.qualifiedLap=lap;
      event='qualified';
    }
  }
  const old=state.available;
  state.available=state.qualifiedLap>=0 && lap===state.qualifiedLap+1;
  if(!old&&state.available)event='available';
  if(old&&!state.available)event='expired';
  return event;
}
