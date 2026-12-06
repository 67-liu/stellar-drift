import {FieldSurvey,reactorModes,scanRange} from './src/flight-systems.js';
import {Physics} from './physics.js';
import {StarMap} from './starmap.js';
import {Renderer} from './renderer.js';
import {Scanner} from './scanner.js';
import {Resources} from './resources.js';
import {HUD} from './hud.js';
import {Audio} from './audio.js';
import {prepareOrbitalArt} from './planet-renderer.js';
import {loadMaterialBank} from './src/textures.js';

const canvas=document.getElementById('gameCanvas'), stepMs=1000/60;
const materialStart=performance.now();
const baked=await loadMaterialBank();
prepareOrbitalArt();
performance.measure('orbital-material-cache',{start:materialStart,end:performance.now(),detail:{baked}});
const starMap=new StarMap();
export const game={
    starMap,physics:new Physics(),scanner:new Scanner(),resources:new Resources(),audio:new Audio(),
    renderer:new Renderer(canvas),hud:new HUD(),ship:{x:407,y:396,vx:0,vy:0,angle:-.21,thrust:.12,rotationSpeed:.06},
    reactor:reactorModes.cruise,survey:new FieldSurvey(starMap),overload:false,hover:null,
    target:starMap.celestialBodies[2],frameCount:0,clock:0,range:128,modules:['ION DRIVE'],keys:{},
    running:true,burning:false,mapOpen:false,autopilotTarget:null,shipTrail:[],eventCooldown:1200,stormTicks:0
};
const g=game;
function log(message){g.hud.addLogEntry(message,Math.max(0,30-g.resources.cycle))}
log('Mission uplink established.');
log('Find the lost colony’s deep-space relay.');
log('Select a world to plot a transfer.');
function stopDrive(){g.autopilotTarget=null;g.burning=false;g.overload=false;g.ship.turn=0;g.keys={}}
function selectReactor(key){
    if(!g.running)return;
    g.reactor=reactorModes[key];display();
}
function toggleMap(){
    if(g.hud.cardOpen||g.scanner.isScanning())return;
    g.mapOpen=!g.mapOpen;g.hover=null;stopDrive();display();
}
function autopilot(){
    if(g.target.locked||g.hud.cardOpen||g.scanner.isScanning()||!g.running)return;
    g.mapOpen=false;g.autopilotTarget=g.target;log('Course set for '+g.target.name+'.');display();
}
function startScan(){
    if(g.scanner.scanning){
        if(g.scanner.tryLock()){g.audio.playScan();log('Resonance lock. Survey cost reduced by one day.')}
        display();return;
    }
    const b=g.target;
    if(!g.running||g.hud.cardOpen||b.locked||b.discovered||g.physics.surfaceRange(g.ship,b)>scanRange(g))return;
    if(!g.scanner.startScan(b))return;
    g.mapOpen=false;stopDrive();
    const dx=g.ship.x-b.x,dy=g.ship.y-b.y;
    g.hover=null;g.scanOrbit={bearing:Math.atan2(dy,dx),radius:Math.hypot(dx,dy)};
    g.audio.playScan();log('Spectral lock on '+b.name+'.');display();
}
// A shallow survey arc keeps the instruments aimed at the ground track. Position and
// exit velocity come from the same orbit during acquisition and at the decision point.
function followScanOrbit(){
    const body=g.scanner.target,orbit=g.scanOrbit,ship=g.ship;
    const arc=(g.scanner.ticks+1)*.0032;
    const radius=orbit.radius/(1+.045*Math.sin(arc));
    const angle=orbit.bearing-arc;
    const x=body.x+radius*Math.cos(angle),y=body.y+radius*Math.sin(angle);
    ship.vx=x-ship.x;ship.vy=y-ship.y;
    ship.x=x;ship.y=y;
    // Fly along the orbit while the side-looking instrument tracks the planet.
    const tangent=Math.atan2(ship.vy,ship.vx),error=tangent-ship.angle;
    const yaw=Math.atan2(Math.sin(error),Math.cos(error));
    ship.angle+=Math.max(-ship.rotationSpeed,Math.min(ship.rotationSpeed,yaw));
    ship.turn=Math.abs(yaw)>.025?Math.sign(yaw):0;
}
function unlockRelay(){
    const relay=g.starMap.celestialBodies.find(b=>b.type==='station');
    if(!relay.locked)return;
    relay.locked=false;g.modules.push('RELAY KEY');log('Deep route unlocked to Void Relay.');
}
function completeScan(b){
    const r=g.resources;b.discovered=true;r.makeDiscovery(b,null);g.audio.playDiscovery();
    log(b.name+' entered in the archive.');
    g.hud.showDiscoveryCard(b,r.discoveries,choice=>{
        r.shipLog[r.shipLog.length-1].choice=choice;
        g.scanOrbit=null;g.ship.turn=0;
        r.consumeFuel(b.fuel);r.consumeTime(Math.max(0,b.days-(g.scanner.locked?1:0)));g.scanner.locked=false;
        if(choice.fuel)r.addFuel(choice.fuel);
        if(choice.hull)r.repairHull(choice.hull);
        if(choice.cycle)r.cycle+=choice.cycle;
        if(choice.unlock){unlockRelay();g.target=g.starMap.celestialBodies.find(world=>world.type==='station')}
        if(choice.upgrade&&!g.modules.includes('PHASE ARRAY')){g.range+=90;g.modules.push('PHASE ARRAY')}
        if(r.discoveries===5)unlockRelay();
        log(choice.unlock&&b.type==='volcanic'?'Deep beacon decoded — Relay Key online.':choice.text+' recorded.');checkEnd();display();
    });
}
function checkEnd(){
    if(g.running&&(g.resources.isVictory()||g.resources.isGameOver())){
        g.running=false;g.scanner.cancel();g.scanOrbit=null;stopDrive();log(g.resources.isVictory()?'Colony located. Survey complete.':'Mission ended. Press R to relaunch.');
    }
}
function updateEvents(){
    if(g.stormTicks>0)g.stormTicks--;
    if(--g.eventCooldown>0)return;
    g.eventCooldown=1200+Math.floor(Math.random()*600);
    const event=Math.floor(Math.random()*4);
    if(event===0){g.stormTicks=420;log('Solar storm. Burn consumption doubled.')}
    if(event===1){g.resources.addFuel(15);log('Fuel depot recovered. +15 fuel.')}
    if(event===2){g.resources.cycle+=2;log('Clock resynchronized. +2 days.')}
    if(event===3){g.resources.repairHull(15);log('Repair nanites deployed. +15 hull.')}
}
export function step(){
    if(!g.running)return;
    g.frameCount++;
    if(g.mapOpen||g.hud.cardOpen)return;
    g.survey.advanceProbe(g,log);
    if(g.scanner.isScanning()){
        if(g.shipTrail.length)g.shipTrail.shift();
        const previous={x:g.ship.x,y:g.ship.y};
        followScanOrbit();
        g.survey.flight(g,previous,log);checkEnd();
        if(!g.running)return;
        const result=g.scanner.update(g.reactor.scan);
        if(result.complete)completeScan(result.target);
        return;
    }
    const ship=g.ship,auto=g.autopilotTarget;
    let keys=g.keys;
    if(auto){
        const dx=auto.x-ship.x,dy=auto.y-ship.y,d=Math.hypot(dx,dy);
        if(d<=auto.size+38){stopDrive();keys=g.keys;ship.vx=ship.vy=0;log('Orbit acquired. Scanner ready.')}
        else{
            const wanted=Math.min(g.physics.maxSpeed*g.reactor.speed,(d-auto.size)/85);
            // Steer into the velocity correction so a cross-track approach also brakes.
            const ax=dx/d*wanted-ship.vx,ay=dy/d*wanted-ship.vy;
            ship.angle=Math.atan2(ay,ax);keys={KeyW:Math.hypot(ax,ay)>.13};
        }
    }
    if(!auto&&g.stick){ship.angle=Math.atan2(g.stick.y,g.stick.x);keys={...g.keys,KeyW:true}}
    g.overload=Boolean(g.keys.ShiftLeft||g.keys.ShiftRight);
    const drive=g.overload?2:1;
    const limit=g.physics.maxSpeed*g.reactor.speed*drive+(g.survey.slipTicks?3:0);
    const previous={x:ship.x,y:ship.y};
    const motion=g.physics.updateShip(ship,keys,g.reactor.thrust*drive,limit,g.overload);
    g.burning=motion.thrusting;
    g.survey.flight(g,previous,log);
    if(g.burning){g.resources.consumeFuel(.02*motion.burn*g.reactor.burn*(g.overload?3:1)*(g.stormTicks?2:1));if(g.frameCount%8===0&&g.audio.ctx&&g.audio.ctx.state==='running')g.audio.playThrust()}
    if(motion.speed>.45){
        g.shipTrail.push({x:ship.x,y:ship.y,heading:ship.angle});if(g.shipTrail.length>72)g.shipTrail.shift();
    }else if(g.shipTrail.length)g.shipTrail.shift();
    updateEvents();
    g.clock+=g.overload?.65:1;
    if(g.clock>=240){g.clock-=240;g.resources.consumeTime(1)}
    checkEnd();
}
export function display(){g.hud.refresh(g);g.renderer.render(g)}
const P=e=>document.documentElement.classList.contains('portrait')?{x:e.clientY,y:innerWidth-e.clientX}:{x:e.clientX,y:e.clientY};
canvas.addEventListener('pointermove',e=>{
    g.pointer=P(e);
});
canvas.addEventListener('pointerleave',()=>{g.pointer=null;g.hover=null;canvas.style.cursor=''});
canvas.addEventListener('dblclick',e=>{
    const b=(q=>g.renderer.pick(q.x,q.y))(P(e));
    if(b&&!b.locked&&!g.hud.cardOpen&&!g.scanner.scanning){g.target=b;g.hover=null;autopilot()}
});
canvas.addEventListener('pointerdown',e=>{
    if(g.hud.cardOpen||g.scanner.isScanning())return;
    const b=(q=>g.renderer.pick(q.x,q.y))(P(e));if(b){g.target=b;stopDrive();display()}
});
document.getElementById('btn-scan').onclick=startScan;
document.getElementById('calibrate').onclick=startScan;
document.getElementById('btn-probe').onclick=()=>{g.survey.launch(g,log);display()};
for(const button of document.querySelectorAll('[data-reactor]')){
    button.onclick=()=>selectReactor(button.dataset.reactor);
}
document.getElementById('btn-autopilot').onclick=autopilot;
document.getElementById('btn-starmap').onclick=toggleMap;
document.addEventListener('keydown',e=>{
    if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();
    if(e.repeat)return;
    if(['Digit1','Digit2','Digit3'].includes(e.code)){
        selectReactor(['cruise','overdrive','science'][Number(e.code.slice(-1))-1]);return;
    }
    if(e.code==='KeyE'){g.survey.launch(g,log);display();return}
    if(e.code==='KeyM'){toggleMap();return}
    if(e.code==='Space'){startScan();return}
    if(e.code==='KeyR'&&!g.running){location.reload();return}
    if(!g.mapOpen&&!g.hud.cardOpen&&!g.scanner.isScanning()){
        if(['KeyW','KeyS','KeyA','KeyD','ArrowUp','ArrowDown','ArrowRight','ArrowLeft'].includes(e.code))g.autopilotTarget=null;
        g.keys[e.code]=true;
    }
});
document.addEventListener('keyup',e=>{delete g.keys[e.code]});
window.addEventListener('blur',()=>{g.keys={}});
const wakeAudio=()=>{g.audio.init();if(g.audio.ctx&&g.audio.ctx.state==='suspended')g.audio.ctx.resume().catch(()=>{})};
document.addEventListener('pointerdown',wakeAudio,{once:true});document.addEventListener('keydown',wakeAudio,{once:true});
// Touch devices: fullscreen + landscape lock where supported (Android); iOS falls back to the rotate hint.
const isTouch=document.documentElement.classList.contains('touch');
if(isTouch){
    const stick=document.getElementById('stick'),knob=document.getElementById('stick-knob');
    const free=()=>!g.mapOpen&&!g.hud.cardOpen&&!g.scanner.isScanning()&&g.running;
    const clearStick=()=>{for(const k of ['KeyW','KeyA','KeyS','KeyD'])delete g.keys[k];g.stick=null;knob.style.transform=''};
    const moveStick=e=>{
        const r=stick.getBoundingClientRect(),R=r.width/2;
        const sx=(e.clientX-r.left-R)/R,sy=(e.clientY-r.top-R)/R,rot=document.documentElement.classList.contains('portrait');let dx=rot?sy:sx,dy=rot?-sx:sy;const m=Math.hypot(dx,dy);if(m>1){dx/=m;dy/=m}
        knob.style.transform=`translate(${dx*26}px,${dy*26}px)`;
        if(!free()){clearStick();return}
        g.autopilotTarget=null;
        g.stick=Math.hypot(dx,dy)>.25?{x:dx,y:dy}:null;
    };
    stick.addEventListener('pointerdown',e=>{stick.setPointerCapture(e.pointerId);moveStick(e)});
    stick.addEventListener('pointermove',e=>{if(stick.hasPointerCapture(e.pointerId))moveStick(e)});
    stick.addEventListener('pointerup',clearStick);stick.addEventListener('pointercancel',clearStick);
    const boost=document.getElementById('t-boost');
    boost.addEventListener('pointerdown',e=>{e.preventDefault();if(free()){g.keys.ShiftLeft=true;boost.classList.add('on')}});
    for(const ev of ['pointerup','pointercancel','pointerleave'])boost.addEventListener(ev,()=>{delete g.keys.ShiftLeft;boost.classList.remove('on')});
    document.getElementById('t-scan').addEventListener('pointerdown',e=>{e.preventDefault();startScan()});
    document.getElementById('t-probe').addEventListener('pointerdown',e=>{e.preventDefault();g.survey.launch(g,log);display()});
    document.getElementById('panel-toggle').onclick=()=>document.documentElement.classList.toggle('panel-open');
}
const lockLandscape=()=>{if(!isTouch)return;const el=document.documentElement;const fs=el.requestFullscreen?el.requestFullscreen():Promise.resolve();fs.then(()=>(screen.orientation&&screen.orientation.lock)&&screen.orientation.lock('landscape')).catch(()=>{})};
document.addEventListener('pointerdown',lockLandscape,{once:true});
let last=null,accumulator=0,lastHudFrame=-6;
function frame(now){
    if(last!==null)accumulator+=Math.min(150,now-last);last=now;
    while(accumulator>=stepMs){step();accumulator-=stepMs}
    // Keep the scene at display refresh. Instrument readouts share a ten-Hz bus.
    if(g.frameCount-lastHudFrame>=6||g.hud.cardOpen||g.scanner.isScanning()){g.hud.refresh(g);lastHudFrame=g.frameCount}
    g.renderer.render(g);requestAnimationFrame(frame);
}
display();requestAnimationFrame(frame);
