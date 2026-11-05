import {TEAMS} from './teams.js';
import {createChampionship,loadChampionship,saveChampionship,
 championshipStandings,recordChampionshipRound,buyCareerUpgrade,CAREER_UPGRADES}
 from './championship.js';

/**
 * Career controller and garage presentation separated from the race loop.
 * All credits are fictional game currency. No networking or purchases.
 */
export function createCareerController() {
 let saved=loadChampionship();
 let active=false;
 let saveOk=true;
 const persist=()=>{saveOk=saveChampionship(saved);return saveOk;};
 return {
  get saved(){return saved;},
  get active(){return active;},
  get saveOk(){return saveOk;},
  newSeason(driverNumber){
   saved=createChampionship(driverNumber);
   active=true;persist();return saved;
  },
  resume(){
   if(!saved||saved.complete)return null;
   active=true;return saved;
  },
  leave(){active=false;},
  record(circuitId,finishOrder){
   if(!active||!saved)return false;
   const ok=recordChampionshipRound(saved,circuitId,finishOrder);
   if(ok)persist();
   return ok;
  },
  buy(key){
   if(!saved||saved.complete)return false;
   const ok=buyCareerUpgrade(saved,key);
   if(ok)persist();
   return ok;
  },
  render() {
   const $=id=>document.getElementById(id);
   const section=$('career-panel');
   if(!section)return;
   $('career-continue-btn').classList.toggle('hidden',!saved||saved.complete);
   if(!saved){
    $('career-summary').textContent='Four original race weekends · 22 cars · garage upgrades · local save';
    $('career-driver-standings').textContent='No championship started.';
    $('career-team-standings').textContent='Select a driver and start a new season.';
   }else{
    const rank=championshipStandings(saved);
    const driver=TEAMS.flatMap(t=>t.drivers).find(d=>d.number===saved.playerNumber);
    const next=saved.rounds[saved.round]?.name||'FINISHED';
    $('career-summary').textContent=(driver?.name||'DRIVER')+' · ROUND '+saved.round+
      '/'+saved.rounds.length+' · NEXT '+next+' · '+saved.credits+' CREDITS'+
      (saved.complete?' · SEASON COMPLETE':'')+(saveOk?'':' · BROWSER SAVE UNAVAILABLE');
    $('career-driver-standings').textContent='DRIVERS · '+rank.drivers.slice(0,4)
     .map((d,i)=>(i+1)+'. '+d.code+' '+d.points+'PTS').join('  |  ');
    $('career-team-standings').textContent='CONSTRUCTORS · '+rank.teams.slice(0,3)
     .map((t,i)=>(i+1)+'. '+t.name+' '+t.points+'PTS').join('  |  ');
   }
   for(const button of section.querySelectorAll('[data-career-upgrade]')){
    const key=button.dataset.careerUpgrade;
    const level=saved?.upgrades?.[key]||0;
    const cost=CAREER_UPGRADES[key]*(level+1);
    button.textContent=key.toUpperCase()+' LV '+level+'/3 · '+(level>=3?'MAX':cost+' CR');
    button.disabled=!saved||saved.complete||level>=3||saved.credits<cost;
   }
  }
 };
}
