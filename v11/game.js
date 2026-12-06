import {FieldSurvey,reactorModes,scanRange} from './src/flight-systems.js';
import {Physics} from './physics.js';
import {StarMap} from './starmap.js';
import {Renderer} from './renderer.js?v=11';
import {Scanner} from './scanner.js';
import {Resources} from './resources.js';
import {HUD} from './hud.js?v=11';
import {Audio} from './audio.js';
import {prepareOrbitalArt} from './planet-renderer.js';
import {loadMaterialBank} from './src/textures.js';

const canvas=document.getElementById('gameCanvas'), stepMs=1000/60;
const isTouch=document.documentElement.classList.contains('touch');
const touchRenderMs=1000/30;
const materialStart=performance.now();
const baked=await loadMaterialBank();
prepareOrbitalArt();
performance.measure('orbital-material-cache',{start:materialStart,end:performance.now(),detail:{baked}});
const starMap=new StarMap();
export const game={
    starMap,physics:new Physics(),scanner:new Scanner(),resources:new Resources(),audio:new Audio(),
    renderer:new Renderer(canvas,isTouch),hud:new HUD(isTouch),ship:{x:407,y:396,vx:0,vy:0,angle:-.21,thrust:.12,rotationSpeed:.06},
    reactor:reactorModes.cruise,survey:new FieldSurvey(starMap),overload:false,hover:null,
    target:starMap.celestialBodies[2],frameCount:0,clock:0,range:128,modules:['离子引擎'],keys:{},
    running:true,burning:false,mapOpen:false,autopilotTarget:null,shipTrail:[],eventCooldown:1200,stormTicks:0
};
const g=game;
// Prepare the mobile audio context during startup, then unlock it on a gesture.
if(isTouch)g.audio.init();
let refreshRequested=false;
function log(message){g.hud.addLogEntry(message,Math.max(0,30-g.resources.cycle))}
log('任务链路已建立。');
log('寻找失落殖民地的深空中继站。');
log('点选一颗星球规划航线。');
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
    g.mapOpen=false;g.autopilotTarget=g.target;log('航线已设定：'+g.target.name+'。');display();
}
function startScan(){
    if(g.scanner.scanning){
        if(g.scanner.tryLock()){g.audio.playScan();log('共振锁定，勘测耗时减少一天。')}
        display();return;
    }
    const b=g.target;
    if(!g.running||g.hud.cardOpen||b.locked||b.discovered||g.physics.surfaceRange(g.ship,b)>scanRange(g))return;
    if(!g.scanner.startScan(b))return;
    g.mapOpen=false;stopDrive();
    const dx=g.ship.x-b.x,dy=g.ship.y-b.y;
    g.hover=null;g.scanOrbit={bearing:Math.atan2(dy,dx),radius:Math.hypot(dx,dy)};
    g.audio.playScan();log('光谱锁定：'+b.name+'。');display();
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
    relay.locked=false;g.modules.push('中继密钥');log('通往虚空中继站的深空航线已解锁。');
}
function completeScan(b){
    const r=g.resources;b.discovered=true;r.makeDiscovery(b,null);g.audio.playDiscovery();
    log(b.name+' 已录入档案。');
    g.hud.showDiscoveryCard(b,r.discoveries,choice=>{
        r.shipLog[r.shipLog.length-1].choice=choice;
        g.scanOrbit=null;g.ship.turn=0;
        r.consumeFuel(b.fuel);r.consumeTime(Math.max(0,b.days-(g.scanner.locked?1:0)));g.scanner.locked=false;
        if(choice.fuel)r.addFuel(choice.fuel);
        if(choice.hull)r.repairHull(choice.hull);
        if(choice.cycle)r.cycle+=choice.cycle;
        if(choice.unlock){unlockRelay();g.target=g.starMap.celestialBodies.find(world=>world.type==='station')}
        if(choice.upgrade&&!g.modules.includes('相位阵列')){g.range+=90;g.modules.push('相位阵列')}
        if(r.discoveries===5)unlockRelay();
        log(choice.unlock&&b.type==='volcanic'?'深空信标已破译，中继密钥上线。':choice.text+'，已记录。');checkEnd();display();
    });
}
function checkEnd(){
    if(g.running&&(g.resources.isVictory()||g.resources.isGameOver())){
        g.running=false;g.scanner.cancel();g.scanOrbit=null;stopDrive();g.endedAt=performance.now();log(g.resources.isVictory()?'已找到殖民地，勘测完成。点击屏幕再玩一次。':'任务结束，点击屏幕重新开始。');
    }
}
function updateEvents(){
    if(g.stormTicks>0)g.stormTicks--;
    if(--g.eventCooldown>0)return;
    g.eventCooldown=1200+Math.floor(Math.random()*600);
    const event=Math.floor(Math.random()*4);
    if(event===0){g.stormTicks=420;log('太阳风暴，燃料消耗翻倍。')}
    if(event===1){g.resources.addFuel(15);log('回收燃料补给站，燃料 +15。')}
    if(event===2){g.resources.cycle+=2;log('时钟重新同步，天数 +2。')}
    if(event===3){g.resources.repairHull(15);log('修复纳米机器人已释放，船体 +15。')}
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
        if(d<=auto.size+38){stopDrive();keys=g.keys;ship.vx=ship.vy=0;log('已进入轨道，扫描仪就绪。')}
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
export function display(){
    if(isTouch){
        // Let consecutive touch events share the next scheduled paint.
        refreshRequested=true;
        return;
    }
    g.hud.refresh(g);
    g.renderer.render(g);
}
const P=e=>document.documentElement.classList.contains('portrait')?{x:e.clientY,y:innerWidth-e.clientX}:{x:e.clientX,y:e.clientY};
canvas.addEventListener('pointermove',e=>{
    g.pointer=P(e);
});
canvas.addEventListener('pointerleave',()=>{g.pointer=null;g.hover=null;canvas.style.cursor=''});
let chartSelectionTouch=null,pressBelongsToChart=false;
canvas.addEventListener('dblclick',e=>{
    if(pressBelongsToChart)return;
    const b=(q=>g.renderer.pick(q.x,q.y))(P(e));
    if(b&&!b.locked&&!g.hud.cardOpen&&!g.scanner.scanning){g.target=b;g.hover=null;autopilot()}
});
let endedAt=0;
canvas.addEventListener('pointerdown',e=>{
    // A burst on a chart marker can outlast the switch back to flight.
    const touch=e.pointerType==='touch'||e.pointerType==='pen'||(!e.pointerType&&isTouch);
    const repeated=touch&&chartSelectionTouch&&!g.mapOpen&&e.timeStamp-chartSelectionTouch.time<=400&&
        Math.hypot(e.clientX-chartSelectionTouch.x,e.clientY-chartSelectionTouch.y)<=24;
    pressBelongsToChart=(touch&&g.mapOpen)||Boolean(repeated);
    if(repeated){chartSelectionTouch.time=e.timeStamp;return}
    chartSelectionTouch=null;
    if(!g.running){if(!endedAt)endedAt=performance.now();else if(performance.now()-endedAt>800)location.reload();return}
    if(g.hud.cardOpen||g.scanner.isScanning()||g.mapOpen!==g.renderer.chartVisible)return;
    const {x,y}=P(e),body=g.renderer.pick(x,y);
    if(!body)return;
    if(touch&&g.mapOpen){
        if(body.locked){
            log('中继站尚未解锁，先勘测其他行星。');
            return;
        }
        chartSelectionTouch={x:e.clientX,y:e.clientY,time:e.timeStamp};
        g.mapOpen=false;g.hover=null;g.pointer=null;
        log('已选定航行目标：'+body.name+'。');
    }
    g.target=body;stopDrive();display();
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
// Tap to restart after the mission ends; the 800 ms guard ignores the tap that ended it.
document.addEventListener('pointerup',()=>{if(!g.running&&performance.now()-(g.endedAt||0)>800)location.reload()});
window.addEventListener('blur',()=>{g.keys={}});
const wakeAudio=()=>{
    g.audio.init();
    const context=g.audio.ctx;
    if(context&&context.state!=='running'&&context.state!=='closed')context.resume().catch(()=>{});
};
document.addEventListener(isTouch?'pointerup':'pointerdown',wakeAudio,{once:true});
document.addEventListener('keydown',wakeAudio,{once:true});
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
    document.getElementById('panel-toggle').onclick=()=>{
        document.documentElement.classList.toggle('panel-open');
        display();
    };
    // Hosted games can use the host viewport. A direct browser visit can still
    // enter fullscreen from the flight canvas without interrupting HUD buttons.
    if(window.top===window&&document.fullscreenEnabled){
        const enterFlightFullscreen=e=>{
            if(e.pointerType==='mouse'||pressBelongsToChart||g.mapOpen||e.detail>1||!g.running||g.hud.cardOpen||g.scanner.isScanning())return;
            canvas.removeEventListener('click',enterFlightFullscreen);
            const root=document.documentElement;
            if(document.fullscreenElement||!root.requestFullscreen)return;
            root.requestFullscreen({navigationUI:'hide'})
                .then(()=>screen.orientation&&screen.orientation.lock&&screen.orientation.lock('landscape'))
                .catch(()=>{});
        };
        canvas.addEventListener('click',enterFlightFullscreen);
    }
}
let last=null,accumulator=0,lastHudFrame=-6,nextTouchRender=0;
function frame(now){
    if(last!==null)accumulator+=Math.min(150,now-last);last=now;
    while(accumulator>=stepMs){step();accumulator-=stepMs}
    // Simulation stays at 60 steps per second even when mobile paints at 30.
    if(!isTouch||now+.5>=nextTouchRender){
        if(isTouch){
            if(now-nextTouchRender>touchRenderMs)nextTouchRender=now;
            nextTouchRender+=touchRenderMs;
        }
        if(refreshRequested||g.frameCount-lastHudFrame>=6||g.hud.cardOpen||g.scanner.isScanning()){
            g.hud.refresh(g);
            refreshRequested=false;
            lastHudFrame=g.frameCount;
        }
        g.renderer.render(g);
    }
    requestAnimationFrame(frame);
}
display();requestAnimationFrame(frame);
