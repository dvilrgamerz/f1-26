/** Standalone arcade setup and car wear: not manufacturer-calibrated telemetry. */
export const DEFAULT_SETUP=Object.freeze({aeroBalance:50,suspension:50,brakeBias:56,steeringSensitivity:50});
export const SETUP_BOUNDS=Object.freeze({
 aeroBalance:[20,80],suspension:[20,80],brakeBias:[48,64],steeringSensitivity:[25,90]
});
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
export function normalizeSetup(input={}) {
 input=input&&typeof input==='object'?input:{};
 const setup={};
 for(const [key,[lo,hi]] of Object.entries(SETUP_BOUNDS)){
  const num=Number(input[key]);setup[key]=clamp(Number.isFinite(num)?num:DEFAULT_SETUP[key],lo,hi);
 }
 return setup;
}
export function setupModifiers(input={}) {
 const s=normalizeSetup(input);
 return {
  downforce:1+(s.aeroBalance-50)*.006,
  drag:1+(s.aeroBalance-50)*.008,
  steering:1+(s.steeringSensitivity-50)*.008,
  compliance:1-(Math.abs(s.suspension-47)/150),
  brakeBalance:s.brakeBias/100,
  understeer:(s.aeroBalance<42? (42-s.aeroBalance)*.008:0),
  oversteer:(s.aeroBalance>67? (s.aeroBalance-67)*.009:0)
 };
}
export function applyCollisionDamage(driver,relativeSpeed=0,severity=1){
 const speed=Math.abs(Number(relativeSpeed)||0);
 const impact=clamp(speed/30,0,1.5)*clamp(severity,0,2);
 driver.damage=clamp((driver.damage||0)+impact*28,0,100);
 if(impact>.45)driver.suspensionDamage=clamp((driver.suspensionDamage||0)+impact*18,0,100);
 return driver.damage;
}
export function updateBrakeAndHandling(driver,{braking=false,turn=0,dt=.02,rain=0}={}) {
 const mods=setupModifiers(driver.setup);
 const speed=Math.max(0,driver.speed||0);
 const intensity=braking&&speed>16?Math.min(1,speed/65):0;
 const brakeTemperature=driver.brakeTemp??315;
 const heat=clamp((brakeTemperature-760)/250,0,.6);
 const lockRisk=intensity*(1-mods.brakeBalance+.13+rain*.3)*(1+heat);
 driver.lockup=braking&&speed>23&&lockRisk>.72;
 if(driver.lockup)driver.tireWear=clamp((driver.tireWear||0)+dt*1.8,0,100);
 const slip=driver.slip||0;
 driver.understeer=clamp(slip*.54+mods.understeer+(driver.damage||0)*.002,0,1);
 driver.oversteer=clamp(Math.max(0,slip-.5)*.45+mods.oversteer+Math.max(0,turn)*.012,0,1);
 return driver;
}
