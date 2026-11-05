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
    $('career-history').textContent='No races completed.';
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
    $('career-history').textContent=saved.results.length
      ? 'RESULTS · '+saved.results.map((r,i)=>(i+1)+'. '+
          (saved.rounds[i]?.name||r.circuitId)+' P'+r.playerPosition).join('  |  ')
      : 'RESULTS · No races completed.';
    const full=$('career-full-standings');
    if(full){
      full.replaceChildren();
      const columns=[['DRIVERS',rank.drivers.map((d,i)=>({label:d.name+' · '+d.teamId,pts:d.points,rank:i+1}))],
        ['CONSTRUCTORS',rank.teams.map((t,i)=>({label:t.name,pts:t.points,rank:i+1}))]];
      for(const [title,rows] of columns){
        const section=document.createElement('section');
        const heading=document.createElement('h3');heading.textContent=title;section.appendChild(heading);
        for(const row of rows){
          const line=document.createElement('div');line.className='standings-line';
          const label=document.createElement('span');label.textContent=row.rank+'. '+row.label;
          const value=document.createElement('strong');value.textContent=row.pts+' PTS';
          line.append(label,value);section.appendChild(line);
        }
        full.appendChild(section);
      }
    }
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
