/**
 * F1 2026 team and two regular drivers per team, verified against
 * https://www.formula1.com/en/teams and F1's 2026 driver-number list
 * on 2026-11-04. Names/numbers are factual references, NOT licensed artwork.
 *
 * All liveries are original simplified color themes and all performance
 * values are GAME BALANCE, not official specifications or team rankings.
 */
export const TEAMS = Object.freeze([
  {id:'ferrari',name:'Ferrari',short:'FER',color:'#dc263a',accent:'#fff2de',tagline:'Scuderia · crimson',performance:5,drivers:[
    {name:'Charles Leclerc',code:'LEC',number:16},
    {name:'Lewis Hamilton',code:'HAM',number:44}
  ]},
  {id:'mclaren',name:'McLaren',short:'MCL',color:'#f68b24',accent:'#22252c',tagline:'Papaya · black',performance:5,drivers:[
    {name:'Lando Norris',code:'NOR',number:1},
    {name:'Oscar Piastri',code:'PIA',number:81}
  ]},
  {id:'mercedes',name:'Mercedes',short:'MER',color:'#25cab8',accent:'#dce1df',tagline:'Silver · turquoise',performance:5,drivers:[
    {name:'George Russell',code:'RUS',number:63},
    {name:'Kimi Antonelli',code:'ANT',number:12}
  ]},
  {id:'redbull',name:'Red Bull Racing',short:'RBR',color:'#284982',accent:'#f8bd29',tagline:'Navy · yellow',performance:5,drivers:[
    {name:'Max Verstappen',code:'VER',number:3},
    {name:'Isack Hadjar',code:'HAD',number:6}
  ]},
  {id:'racingbulls',name:'Racing Bulls',short:'RBT',color:'#e1ebfa',accent:'#2451bf',tagline:'White · blue',performance:4,drivers:[
    {name:'Liam Lawson',code:'LAW',number:30},
    {name:'Arvid Lindblad',code:'LIN',number:41}
  ]},
  {id:'williams',name:'Williams',short:'WIL',color:'#307ad1',accent:'#edf5ff',tagline:'Royal blue',performance:4,drivers:[
    {name:'Carlos Sainz',code:'SAI',number:55},
    {name:'Alexander Albon',code:'ALB',number:23}
  ]},
  {id:'astonmartin',name:'Aston Martin',short:'AST',color:'#16715c',accent:'#d8efdd',tagline:'British racing green',performance:4,drivers:[
    {name:'Fernando Alonso',code:'ALO',number:14},
    {name:'Lance Stroll',code:'STR',number:18}
  ]},
  {id:'alpine',name:'Alpine',short:'ALP',color:'#337fd7',accent:'#ea93cd',tagline:'Blue · rose',performance:4,drivers:[
    {name:'Pierre Gasly',code:'GAS',number:10},
    {name:'Franco Colapinto',code:'COL',number:43}
  ]},
  {id:'haas',name:'Haas F1 Team',short:'HAA',color:'#e9e9e9',accent:'#c72e38',tagline:'White · red',performance:3,drivers:[
    {name:'Oliver Bearman',code:'BEA',number:87},
    {name:'Esteban Ocon',code:'OCO',number:31}
  ]},
  {id:'audi',name:'Audi',short:'AUD',color:'#8b8d92',accent:'#f44c5a',tagline:'Graphite · red',performance:4,drivers:[
    {name:'Nico Hulkenberg',code:'HUL',number:27},
    {name:'Gabriel Bortoleto',code:'BOR',number:5}
  ]},
  {id:'cadillac',name:'Cadillac',short:'CAD',color:'#c2b6a3',accent:'#24282d',tagline:'Ivory · black',performance:3,drivers:[
    {name:'Sergio Perez',code:'PER',number:11},
    {name:'Valtteri Bottas',code:'BOT',number:77}
  ]}
]);

export const DRIVER_COUNT=TEAMS.reduce((sum,team)=>sum+team.drivers.length,0);
export function getTeamDriver(teamIndex, driverIndex=0) {
  const team=TEAMS[teamIndex];
  if (!team) return null;
  return team.drivers[driverIndex]||team.drivers[0];
}

/**
 * Generate a streamlined 11-car or complete 22-car starting grid.
 * The human player's selected driver is excluded from AI opponents.
 */
export function raceGridOpponents(teamIndex,driverIndex,gridSize=11) {
 const chosen=TEAMS[teamIndex]?.drivers[driverIndex];
 if(!chosen)return [];
 if(gridSize===22){
  return TEAMS.flatMap(team=>team.drivers.map(driver=>({team,driver})))
   .filter(item=>item.driver.number!==chosen.number);
 }
 return TEAMS.filter((_,index)=>index!==teamIndex)
  .map((team,i)=>({team,driver:team.drivers[(teamIndex+i)%team.drivers.length]}));
}
