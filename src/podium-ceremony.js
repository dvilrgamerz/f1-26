/** Lightweight, mobile-friendly podium ceremony; no licensed character assets. */
export function getPodiumFinishers(standings=[]) {
 return standings.filter(d=>d&&!d.disqualified).slice(0,3)
  .map((d,index)=>({position:index+1,number:d.number,
   name:d.fullName||d.name||'DRIVER',team:d.team?.name||'INDEPENDENT',
   color:d.team?.color||'#788ca4'}));
}
function element(tag,className,text){
 const node=document.createElement(tag);
 if(className)node.className=className;
 if(text!==undefined)node.textContent=String(text);
 return node;
}
export function showPodiumCeremony(container,standings){
 if(!container)return [];
 container.replaceChildren();
 const finishers=getPodiumFinishers(standings);
 if(finishers.length<3){container.classList.add('hidden');return finishers;}
 container.classList.remove('hidden');
 const header=element('div','podium-heading');
 header.append(element('span','podium-eyebrow','THE CHEQUERED FLAG'),
   element('h3','podium-title','TOP THREE · PODIUM CEREMONY'),
   element('p','podium-subtitle','The top three walk on stage. The winner lifts the trophy, then the champagne celebration begins.'));
 container.append(header);
 const stage=element('div','podium-stage');
 stage.setAttribute('aria-label',finishers.map(d=>`P${d.position} ${d.name}`).join(', '));
 const backdrop=element('div','podium-backdrop','GRAND PRIX · 2026');
 stage.append(backdrop);
 for(const rank of [2,1,3]){
   const driver=finishers[rank-1];
   const column=element('div',`podium-column podium-column-${rank}`);
   column.style.setProperty('--team-color',driver.color);
   const figure=element('div','podium-figure');
   figure.setAttribute('role','img');
   figure.setAttribute('aria-label',driver.name+' walking to the podium');
   const helmet=element('div','podium-helmet');
   const visor=element('div','podium-visor');
   helmet.append(visor);
   const torso=element('div','podium-torso');
   torso.append(element('div','podium-arms'),element('div','podium-number',String(driver.number??'')));
   const legs=element('div','podium-legs');
   figure.append(helmet,torso,legs);
   if(rank===1){
     const trophy=element('div','podium-trophy');
     trophy.setAttribute('aria-label','Winner raises gold trophy');
     trophy.append(element('div','podium-trophy-cup'),element('div','podium-trophy-stem'));
     figure.append(trophy);
   }else{
     const bottle=element('div','podium-bottle');
     bottle.setAttribute('aria-label','Champagne celebration bottle');
     figure.append(bottle);
   }
   const step=element('div','podium-step');
   step.append(element('strong','podium-position',String(rank)));
   const label=element('div','podium-driver-label');
   label.append(element('strong','',driver.name),element('span','',driver.team));
   column.append(figure,step,label);
   stage.append(column);
 }
 const fountain=element('div','podium-champagne');
 fountain.setAttribute('aria-hidden','true');
 for(let i=0;i<36;i++){
   const sparkle=element('i','podium-spray');
   sparkle.style.left=(46+(i*17)%9)+'%';
   sparkle.style.animationDelay=(5.35+i*.035).toFixed(2)+'s';
   sparkle.style.setProperty('--i',String(i));
   sparkle.style.setProperty('--angle',`${(i*137.5)%360}deg`);
   sparkle.style.setProperty('--length',`${35+(i*17)%130}px`);
   fountain.append(sparkle);
 }
 stage.append(fountain);
 container.append(stage);
 container.append(element('p','podium-legal',
  'Unofficial, unbranded celebration. Driver names are factual references; no official trophies, sponsor logos, or licensed likenesses are used.'));
 return finishers;
}
