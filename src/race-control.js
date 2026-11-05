/** Simplified race control. Time penalties apply to classification, no autopilot. */
export function createRaceControl(){
 return {flag:'green',timer:0,warnings:0,penaltySeconds:0,
  pendingServiceSeconds:0,penalties:[],
  lastTrackLimitTime:-100,lastIncidentTime:-100,incidents:0};
}
/** Record an unserved 5/10 second race penalty. A later valid pit stop can
 * serve the hold before the crew changes tyres; otherwise it adds to finish. */
export function addRacePenalty(state,seconds,reason){
 if(!state||!Number.isFinite(seconds)||seconds<=0)return false;
 const duration=Math.min(60,seconds);
 state.penaltySeconds+=duration;
 state.pendingServiceSeconds=(state.pendingServiceSeconds||0)+duration;
 if(!state.penalties)state.penalties=[];
 state.penalties.push({seconds:duration,reason:String(reason||'INFRINGEMENT')});
 return true;
}
export function serveRacePenalty(state,seconds){
 if(!state||!Number.isFinite(seconds)||seconds<=0)return false;
 state.pendingServiceSeconds=Math.max(0,(state.pendingServiceSeconds||0)-seconds);
 state.penaltySeconds=Math.max(0,(state.penaltySeconds||0)-seconds);
 return true;
}
export function reportTrackLimits(state,raceTime,secondsOutside=0){
 if(secondsOutside<.45||raceTime-state.lastTrackLimitTime<1.4)return null;
 state.lastTrackLimitTime=raceTime;
 state.warnings++;
 // Fourth track limits infringement after three warnings incurs +5s.
 if(state.warnings>=4 && state.warnings%4===0){
  addRacePenalty(state,5,'TRACK LIMITS');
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
  if(a.disqualified&&!b.disqualified)return 1;
  if(b.disqualified&&!a.disqualified)return -1;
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
