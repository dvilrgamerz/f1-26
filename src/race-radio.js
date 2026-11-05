/** Original, rule-based team engineer radio. Never imitates a real F1 driver. */
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export function createRadioState(){return {lastAt:-50,lastCategory:'',messages:[]};}
export function radioAnswer(question,{player={},weather={},pit={},flag='green',lap=1,laps=5}={}){
 const wear=Math.round(clamp(player.tireWear||0,0,100));
 const wet=Math.round(clamp((weather.wetness||0)*100,0,100));
 const q=String(question||'status').toLowerCase().trim();
 if(/box|pit|stop/.test(q))return 'Copy. Box this lap if safe. Check the pit lane and confirm your tyre choice. Auto Pit is available with Q.';
 if(/tyre|tire|rubber/.test(q))return 'Tyres at '+wear+' percent wear. '+
   (wear>72?'We recommend fresh tyres soon.':wear>45?'Manage the fronts through the fast corners.':'Tyres look healthy. Keep the rhythm.');
 if(/rain|weather|track/.test(q))return 'Track wetness '+wet+' percent. '+
   (wet>55?'Full wets may be quicker.':wet>20?'Consider intermediates.':'Dry-weather tyres are preferred for now.');
 if(/gap|position|race|pace/.test(q))return 'You are on lap '+lap+' of '+laps+'. Keep it clean and protect your exits.';
 if(/flag|safety/.test(q))return flag==='green'?'Green flag. You are clear to race.':'Caution active. No overtaking. Slow down and hold your gap.';
 if(/engine|battery|ers|energy/.test(q))return 'Energy store '+Math.round(player.ers??100)+' percent. Save the boost for a clear straight.';
 return 'Copy. Car status: '+Math.round(player.damage||0)+' percent damage, tyre wear '+wear+
   ' percent. '+(flag==='green'?'Track is green.':'Respect race control flags.');
}
export function engineerUpdate(state,now,context={}){
 if(!state||now-state.lastAt<10)return null;
 const wear=context.player?.tireWear||0;
 const wet=context.weather?.wetness||0;
 const damage=context.player?.damage||0;
 let kind=null,message=null;
 if(context.flag==='safety-car'&&state.lastCategory!=='safety-car'){
   kind='safety-car';message='Safety car deployed. No overtaking. Keep a safe gap.';
 }else if(context.flag==='yellow'&&state.lastCategory!=='yellow'){
   kind='yellow';message='Yellow flags. Lift, be ready to brake, and do not overtake.';
 }else if(damage>=35&&state.lastCategory!=='damage'){
   kind='damage';message='We see damage on the car. Expect less grip and be careful under braking.';
 }else if(wet>.48&&state.lastCategory!=='rain'){
   kind='rain';message='Rain is getting heavier. Wet tyres may be faster. Watch for standing water.';
 }else if(wear>72&&state.lastCategory!=='tyres'){
   kind='tyres';message='Box recommended. Tyres are heavily worn. Select a fresh compound.';
 }else if(now-state.lastAt>35){
   kind='status';message=radioAnswer('status',context);
 }
 if(!message)return null;
 state.lastAt=now;state.lastCategory=kind;
 state.messages.push({kind,message,at:now});
 if(state.messages.length>12)state.messages.shift();
 return message;
}
