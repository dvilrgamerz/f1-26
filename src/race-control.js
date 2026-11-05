/** Simplified race control. Time penalties apply to classification, no autopilot. */
export function createRaceControl(){
 return {flag:'green',timer:0,warnings:0,penaltySeconds:0,
  lastTrackLimitTime:-100,lastIncidentTime:-100,incidents:0};
}
export function reportTrackLimits(state,raceTime,secondsOutside=0){
 if(secondsOutside<.45||raceTime-state.lastTrackLimitTime<1.4)return null;
 state.lastTrackLimitTime=raceTime;
 state.warnings++;
 if(state.warnings>=3 && state.warnings%3===0){
  state.penaltySeconds+=5;
  return 'five-second-penalty';
 }
 return 'track-limits-warning';
}
export function reportIncident(state,raceTime,relativeSpeed=0){
 if(raceTime-state.lastIncidentTime<2)return null;
 state.lastIncidentTime=raceTime;
 state.incidents++;
 if(relativeSpeed>12) {state.flag='safety-car';state.timer=13;return 'safety-car';}
 if(relativeSpeed>4){state.flag='yellow';state.timer=5;return 'yellow';}
 return 'contact';
}
export function stepRaceControl(state,dt){
 if(state.timer>0){
  state.timer=Math.max(0,state.timer-Math.max(0,dt));
  if(state.timer===0){state.flag='green';return 'green';}
 }
 return null;
}
export function classificationWithPenalties(drivers){
 return [...drivers].sort((a,b)=>{
  if(a.retired&&!b.retired)return 1;
  if(b.retired&&!a.retired)return -1;
  // Crossing finish distance stays primary unless both completed the race.
  if(a.finished&&b.finished){
    return ((a.finishTime??Infinity)+(a.penaltySeconds||0))-
      ((b.finishTime??Infinity)+(b.penaltySeconds||0));
  }
  return (b.distance||0)-(a.distance||0);
 });
}
