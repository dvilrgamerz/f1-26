/** Identify high-curvature braking/turn areas on the generated spline. Pure math. */
export function findTurnMarkers(curvatureAt,length,{maxTurns=14,minSpacing=78}={}) {
  if (typeof curvatureAt!=='function' || !Number.isFinite(length) || length<=0) return [];
  const samples=Math.max(72,Math.ceil(length/10));
  const options=[];
  for(let i=0;i<samples;i++){
    const distance=length*i/samples;
    const value=curvatureAt(distance);
    if (!Number.isFinite(value) || Math.abs(value)<.0028) continue;
    const left=Math.abs(curvatureAt(distance-length/samples));
    const right=Math.abs(curvatureAt(distance+length/samples));
    if (Math.abs(value)+1e-6>=Math.max(left,right)) options.push({distance,curvature:value,strength:Math.abs(value)});
  }
  options.sort((a,b)=>b.strength-a.strength);
  const chosen=[];
  for(const candidate of options){
    const valid=chosen.every(other=>{
      const d=Math.abs(candidate.distance-other.distance);
      return Math.min(d,length-d)>=minSpacing;
    });
    if(valid)chosen.push(candidate);
    if(chosen.length>=maxTurns)break;
  }
  chosen.sort((a,b)=>a.distance-b.distance);
  return chosen.map((turn,i)=>({...turn,number:i+1,
    direction:turn.curvature>0?'right':'left'}));
}

/** A fixed, deterministic palette helps distinguish 3 sectors on every map. */
export const SECTOR_COLORS=Object.freeze(['#43d5de','#f3bd58','#e96a85']);
export function sectorIndex(distance,length){
  if(!Number.isFinite(length)||length<=0)return 0;
  const d=((distance%length)+length)%length;
  return Math.min(2,Math.floor(d/length*3));
}

/** Find next numbered corner and its distance along a closed course. */
export function nextTurnInfo(distance,length,turns) {
 if(!Number.isFinite(length)||length<=0||!Array.isArray(turns)||!turns.length)return null;
 const local=((distance%length)+length)%length;
 let nearest=null;
 for(const turn of turns){
  const ahead=((turn.distance-local)%length+length)%length;
  if(nearest===null||ahead<nearest.distanceAhead)nearest={...turn,distanceAhead:ahead};
 }
 return nearest;
}
/**
 * Advisory corner speed estimate (not a physics controller and never applies
 * brakes): solve v²*k <= grip * (15 + .003*v²) for v. Clamped for usability.
 */
export function suggestedCornerSpeed(curvature,grip=1) {
 const k=Math.abs(curvature);
 const g=Math.max(.35,Math.min(1.15,grip));
 if(k<=.003*g)return 320;
 return Math.round(Math.min(320,Math.max(65,3.6*Math.sqrt(15*g/(k-.003*g)))));
}
