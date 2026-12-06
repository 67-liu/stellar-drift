import {scanRange} from './src/flight-systems.js';
import {bodyArt,TAU} from './planet-renderer.js';
const byId=id=>document.getElementById(id);
const pad=n=>String(n).padStart(2,'0');
const choices={
    terrestrial:[{text:'SALVAGE +20 FUEL',fuel:20},{text:'DECODE RELAY',unlock:true}],
    volcanic:[{text:'SIPHON +30 FUEL',fuel:30},{text:'DECODE DEEP BEACON',unlock:true}],
    'gas-giant':[{text:'REFINE +25 FUEL',fuel:25},{text:'TRACE TRANSPONDER',unlock:true}],
    desert:[{text:'SALVAGE +15 FUEL',fuel:15,hull:10},{text:'ALIGN CLOCK +2 DAYS',cycle:2}],
    ocean:[{text:'HARVEST +18 FUEL',fuel:18},{text:'EXTEND SCAN RANGE',upgrade:true}],
    station:[{text:'REPAIR +30 HULL',hull:30},{text:'SYNC CLOCK +3 DAYS',cycle:3}]
};
function instrument(ctx,w,h,body,time,large=false){
    ctx.clearRect(0,0,w,h);ctx.strokeStyle='#9cc9c644';ctx.lineWidth=1;
    const x=w/2,y=h*.48,r=large?62:body.type==='gas-giant'?30:42;
    ctx.setLineDash([2,6]);ctx.beginPath();ctx.arc(x,y,r*1.32,0,TAU);ctx.stroke();ctx.setLineDash([]);
    for(let i=0;i<4;i++){
        ctx.save();ctx.translate(x,y);ctx.rotate(i*TAU/4);
        ctx.beginPath();ctx.moveTo(r*1.23,0);ctx.lineTo(r*1.57,0);ctx.stroke();ctx.restore();
    }
    bodyArt(ctx,body,x,y,r,time);
}
export class HUD{
    constructor(){
        this.cardOpen=false;
        this.meters=[['FUEL','fuel-text','#f2a06b'],['CYCLE','cycle-text','#d4c199'],['HULL','hull-text','#91d7ce'],['DATA · DISCOVERIES','discovery-count','#b9afb9']].map(([label,id,color])=>{
            const cell=document.createElement('div');cell.className='meter';cell.style.setProperty('--meter-color',color);
            cell.innerHTML='<label>'+label+' <strong id="'+id+'"></strong></label><div class="ticks"><i></i></div>';
            byId('meters').append(cell);return [byId(id),cell.querySelector('i')];
        });
    }
    addLogEntry(message,day=0){
        const row=document.createElement('div');row.className='log-entry';const stamp=document.createElement('time');stamp.textContent='D'+pad(day);
        row.append(stamp,document.createTextNode(message));const log=byId('log-content');log.append(row);
        while(log.children.length>3)log.firstChild.remove();
    }
    showDiscoveryCard(body,number,onChoice){
        this.cardOpen=true;this.cardBody=body;byId('file-id').textContent='ARCHIVE '+pad(number)+' / 06';
        byId('record-class').textContent=body.classification.toUpperCase();byId('discovery-title').textContent=body.name;
        byId('discovery-text').textContent=body.discovery;
        choices[body.type].forEach((item,i)=>{
            const button=byId(i?'choice-b':'choice-a');button.textContent=item.text;
            button.onclick=()=>{if(!this.cardOpen)return;this.cardOpen=false;byId('discovery-card').classList.add('hidden');onChoice(item)};
        });
        byId('discovery-card').classList.remove('hidden');
    }
    refresh(g){
        const {resources:r,target:b,scanner,ship,starMap}=g,t=g.frameCount/60;
        const values=[[Math.floor(r.fuel),r.fuel/100],[r.cycle+'d',r.cycle/30],[Math.floor(r.hull)+'%',r.hull/100],[r.discoveries+'/6',r.discoveries/6]];
        values.forEach(([v,f],i)=>{this.meters[i][0].textContent=v;this.meters[i][1].style.width=Math.min(100,f*100)+'%'});
        byId('mode-label').textContent=g.mapOpen?'NAVIGATION / STARMAP':scanner.isScanning()?'SCIENCE / SPECTROMETER':this.cardOpen?'SCIENCE / FIELD RECORD':'NAVIGATION / FLIGHT DECK';
        byId('sector-title').textContent=g.mapOpen?'Sector Atlas':scanner.isScanning()?'Orbital Scan':this.cardOpen?'Discovery Archive':starMap.sectorOf(ship.x,ship.y);
        byId('target-id').textContent='T-'+pad(b.id);byId('target-name').textContent=b.name;
        byId('target-type').textContent=b.classification;byId('target-hazard').textContent=b.hazard;
        byId('target-value').textContent=b.value;byId('target-cost').textContent=b.fuel+' FUEL / '+Math.max(0,b.days-((scanner.scanning||this.cardOpen)&&scanner.locked?1:0))+' d';
        const range=g.physics.surfaceRange(ship,b);
        const lock=(scanner.target===b&&scanner.isScanning())||(this.cardOpen&&this.cardBody===b);
        const status=lock?' · ORBIT LOCK':b.locked?' · ENCRYPTED':b.discovered?' · CATALOGUED':'';
        byId('acquisition').textContent='TRACK / '+Math.round(range)+' KM'+status;
        byId('acquisition').title='Range to target surface';
        for(const button of document.querySelectorAll('[data-reactor]')){
            button.setAttribute('aria-pressed',String(button.textContent===g.reactor.name));
            button.style.setProperty('--bus',g.reactor.color);
        }
        byId('performance').textContent='MAX '+Math.round(60*g.physics.maxSpeed*g.reactor.speed*(g.overload?2:1))+' km/s · SCAN '+Math.round(scanRange(g))+' km';
        const probe=byId('btn-probe');probe.disabled=!!g.survey.probe||this.cardOpen||scanner.scanning||g.mapOpen||!g.running||g.survey.sites.every(s=>s.recovered);
        probe.title='Recovered data packets: '+g.survey.data+' · Wreck: +8 fuel · Buoy: +1 data / +12 km';
        probe.firstChild.textContent=g.survey.probe?(g.survey.probe.returning?'PROBE RETURNING ':'PROBE OUTBOUND '):'LAUNCH PROBE ';
        const scope=byId('target-preview');instrument(scope.getContext('2d'),scope.width,scope.height,b,t);
        byId('btn-autopilot').disabled=b.locked||this.cardOpen||scanner.isScanning()||!g.running;
        byId('btn-scan').disabled=b.locked||b.discovered||this.cardOpen||scanner.isScanning()||range>scanRange(g)||!g.running;
        byId('btn-starmap').disabled=this.cardOpen||scanner.isScanning();
        byId('btn-starmap').setAttribute('aria-pressed',String(g.mapOpen));
        byId('flight-status').textContent=!g.running?(r.isVictory()?'MISSION COMPLETE':'MISSION ENDED'):g.mapOpen?'SECTOR STARMAP':this.cardOpen?'ARCHIVE REVIEW':scanner.isScanning()?'SIGNAL ACQUISITION':g.autopilotTarget?'AUTOPILOT ACTIVE':'MANUAL FLIGHT';
        byId('coordinates').textContent='X '+Math.round(ship.x)+'  /  Y '+Math.round(ship.y);
        const modules=byId('modules'),moduleText=g.modules.join('|');
        if(modules.dataset.modules!==moduleText){
            modules.dataset.modules=moduleText;modules.replaceChildren(...g.modules.map(name=>{const tag=document.createElement('span');tag.textContent=name;return tag}));
        }
        byId('scan-progress').classList.toggle('hidden',!scanner.isScanning());
        if(scanner.isScanning()){
            const lock=byId('calibrate');lock.disabled=scanner.locked;
            lock.textContent=scanner.locked?'RESONANCE LOCK · −1 DAY':scanner.ticks<scanner.retryAt?'MISSED · RETUNE':'SPACE · LOCK AT PEAK';
            byId('scan-percent').textContent=Math.floor(scanner.progress/scanner.scanDuration*100);
            scanner.renderWaveform(byId('waveform').getContext('2d'),0,0,224,45);
        }
        if(this.cardOpen){const icon=byId('discovery-icon');instrument(icon.getContext('2d'),icon.width,icon.height,this.cardBody,t,true)}
        if(g.overload)byId('flight-status').textContent='CURVATURE OVERLOAD';
        this.radar(g,t);
    }
    radar(g,t){
        const c=byId('radarCanvas').getContext('2d');c.clearRect(0,0,156,156);c.save();c.translate(78,78);
        c.beginPath();c.arc(0,0,70,0,TAU);c.fillStyle='#09151eeb';c.fill();c.strokeStyle='#a1c6c488';c.stroke();
        c.strokeStyle='#7daba346';for(const r of [23,46,66]){c.beginPath();c.arc(0,0,r,0,TAU);c.stroke()}
        for(let i=0;i<24;i++){c.rotate(TAU/24);c.fillStyle='#91b9b8';c.fillRect(0,-69,1,i%3?3:7)}
        const a=t*.65;c.beginPath();c.moveTo(0,0);c.arc(0,0,66,a-.5,a);c.closePath();c.fillStyle='#7de8da24';c.fill();
        for(const b of g.starMap.celestialBodies){
            const x=(b.x-g.ship.x)*.065,y=(b.y-g.ship.y)*.065;if(Math.hypot(x,y)>64)continue;
            c.fillStyle=b===g.target?'#ffae74':'#91b5b4';c.fillRect(x-2,y-2,4,4);
        }
        c.rotate(g.ship.angle);c.beginPath();c.moveTo(5,0);c.lineTo(-3,-3);c.lineTo(-3,3);c.closePath();c.fillStyle='#ebfff6';c.fill();c.restore();
    }
}
