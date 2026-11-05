/**
 * CPU-friendly awareness-aware AI for 11/22 car grids.
 * Uses track-relative positions; not a full nonlinear MPC racing controller.
 * AI may change line, overtake, defend, avoid blocking and make simulated stops.
 */
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const approach=(x,target,amount)=>x+(target-x)*clamp(amount,0,1);
export function computeAIDecision(ai,traffic,track,conditions={}){
 const d=ai.distance||0;
 const caution=!!(conditions.safetyCar||conditions.yellowFlag);
 const other=(traffic||[]).filter(c=>c!==ai&&!c.finished&&Number.isFinite(c.distance));
 const ahead=other.filter(c=>c.distance>=d && c.distance-d<72).sort((a,b)=>a.distance-b.distance)[0];
 const behind=other.filter(c=>c.distance<d && d-c.distance<24).sort((a,b)=>b.distance-a.distance)[0];
 const curve=Math.max(
  Math.abs(track.curvatureAt(d)),Math.abs(track.curvatureAt(d+25)),
  Math.abs(track.curvatureAt(d+58)));
 const cornerSpeed=Math.sqrt(40/Math.max(curve,.0002));
 const weatherGrip=conditions.grip||1;
 const pace=Math.min(ai.maxSpeed||75,cornerSpeed*(ai.skill||1)*Math.sqrt(weatherGrip));
 const half=track.width/2-2.9;
 // Prevent AI rivals from cutting laterally THROUGH another car, including
 // the player car in their blind spot. Check the entire lane-change corridor,
 // not just the target lane. This catches mid-maneuver side-swipes.
 const blockedMerge=(requestedLane,exclude)=>{
  const current=ai.offset||0;
  if(Math.abs(requestedLane-current)<.12)return false;
  const lo=Math.min(current,requestedLane)-3.6;
  const hi=Math.max(current,requestedLane)+3.6;
  return other.some(car=>car!==exclude&&!car.finished&&!car.retired&&
   !car.pitTimer&&Number.isFinite(car.offset) &&
   Math.abs(car.distance-d)<Math.max(20,Math.max(ai.speed||0,car.speed||0)*.45) &&
   car.offset>=lo&&car.offset<=hi);
 };
 let target=clamp(ai.lane||0,-half,half);
 let speed=pace,mode='racing';
 if(ahead&&!caution){
  const gap=ahead.distance-d;
  const lateralGap=Math.abs((ahead.offset||0)-(ai.offset||0));
  const faster=(ai.maxSpeed||75)>(ahead.maxSpeed||70)*.98;
  if(gap<29&&lateralGap<3.9){
   // Pass to the side we are ALREADY on first. Crossing through the
   // rival's present lane when only metres behind causes sideswipes.
   const lateral=(ai.offset||0)-(ahead.offset||0);
   const preferred=lateral<-.75?-1:lateral>.75?1:
      ((ai.number||0)%2?1:-1);
   let proposed=null;
   for(const side of [preferred,-preferred]){
     const lane=clamp((ahead.offset||0)+side*4.9,-half,half);
     if(Math.abs(lane-(ahead.offset||0))<4.3)continue;
     if(blockedMerge(lane,ahead))continue;
     proposed=lane;
     break;
   }
   if(proposed!==null){
     target=proposed;
     mode=faster?'overtaking':'avoiding';
   }else{
     target=clamp(ai.offset??target,-half,half);
     mode='following';
   }
   // Maintain a buffer until actual lateral clearance is established.
   if(lateralGap<3.3) speed=Math.min(speed,Math.max(4,(ahead.speed||0)+(gap-7)*.65));
  }
 }
 if(behind&&!ahead&&!caution){
  const closing=(behind.speed||0)-(ai.speed||0);
  if(closing>1.5&&d-behind.distance<19){
   const proposed=clamp(target+(((ai.number||0)%2)?1:-1)*1.25,-half,half);
   if(!blockedMerge(proposed,null)){target=proposed;mode='defending';}
  }
 }
 // Even when no slower car is directly ahead, a rival should not dive
 // back to its default lane through a side-by-side competitor.
 if(blockedMerge(target,(mode==='overtaking'||mode==='avoiding')?ahead:null)){
   target=clamp(ai.offset??target,-half,half);
   if(!caution)mode='holding';
 }
 if(caution){
  target=clamp(ai.offset??target,-half,half);
  speed=Math.min(speed,conditions.safetyCar?30:38);
  mode=conditions.safetyCar?'safety-car':'yellow-flag';
 }
 return {targetOffset:target,targetSpeed:clamp(speed,5,ai.maxSpeed||80),mode};
}
export function stepRivalAI(ai,dt,track,traffic=[],conditions={}){
 if(ai.finished||ai.retired)return ai;
 dt=clamp(dt,0,.05);
 if(ai.pitTimer>0){
  ai.pitTimer=Math.max(0,ai.pitTimer-dt);
  ai.speed=0;
  ai.aiMode='pit';
  if(ai.pitTimer===0){
   ai.tireWear=0;ai.compound=ai.nextCompound||'medium';
   ai.pitStops=(ai.pitStops||0)+1;
   if((track.laps||3)>=20){ai.pitPlanned=false;ai.pitTaken=false;}
  }
  return ai;
 }
 const laps=track.laps||3;
 const lap=Math.floor(ai.distance/track.length);
 // Simulated strategic stop (pit time penalty + tire reset) at pit box.
 if(ai.pitPlanned && !ai.pitTaken && ai.distance>=ai.pitAt){
  ai.pitTaken=true;ai.pitTimer=4.25+9.5;ai.speed=0;
  ai.aiMode='pit';ai.offset=-24.5;
  return ai;
 }
 if(!ai.pitPlanned && conditions.enablePits && laps>=3){
  if(laps<20){
   ai.pitPlanned=true;
   ai.pitAt=track.length*(1+((ai.number||1)%4)*.13);
   ai.nextCompound=ai.compound==='soft'?'medium':'soft';
  }else if((ai.tireWear||0)>=65 && ai.distance<(laps-1.5)*track.length){
   ai.pitPlanned=true;
   ai.pitAt=(Math.floor(ai.distance/track.length)+1)*track.length+37;
   ai.nextCompound=ai.compound==='soft'?'medium':'soft';
  }
 }
 const decision=computeAIDecision(ai,traffic,track,conditions);
 const tyreFactor=clamp(1-(ai.tireWear||0)*.0018,.76,1);
 const targetSpeed=decision.targetSpeed*tyreFactor;
 ai.speed=clamp(ai.speed+clamp(targetSpeed-ai.speed,-23*dt,11*dt),0,ai.maxSpeed||80);
 const previousOffset=ai.offset||0;
 const maxLateralStep=(1.2+ai.speed*.085)*dt;
 ai.offset=approach(previousOffset,decision.targetOffset,
  Math.min(1,maxLateralStep/Math.max(.01,Math.abs(decision.targetOffset-previousOffset))));
 ai.aiSteer=(ai.offset-previousOffset)/Math.max(dt,.001)/12;
 ai.distance+=ai.speed*dt;
 ai.tireWear=clamp((ai.tireWear||0)+ai.speed*dt*.0035,0,100);
 ai.aiMode=decision.mode;
 ai.finished=ai.distance>=track.length*laps;
 return ai;
}
