import {solarBearing} from './orbits.js';
import {advanceWake, advanceWakeHelm, enterWakeBand, fileWakeSamples, newMigration, steerWake, wakeBands} from './migration.js';
import {drawWakeScene} from './sailwhale-renderer.js';
import {drawRiftMouth, drawRiftPassage, drawReturnGuide} from './rift-renderer.js';
import {bindDialogTaps} from './pointer-input.js';

const el=id=>document.getElementById(id);
const rift={x:486,y:313}, crossingTicks=52, lockTicks=24;

export class MigrationFlight {
    constructor(g) {
        this.run=newMigration();this.stage='outside';this.marker=null;this.available=false;
        this.dialog=el('wake-view');this.canvas=el('wake-scene');this.call=el('wake-call');
        this.call.onclick=()=>this.show(g);
        el('wake-next').onclick=()=>this.advance(g);
        el('wake-file').onclick=()=>this.findExit(g,true);
        el('wake-close').onclick=()=>this.withdraw(g);
        this.dialog.addEventListener('cancel',e=>{e.preventDefault();this.withdraw(g);});
        bindDialogTaps(this.dialog);
        const aim=e=>{
            const box=this.canvas.getBoundingClientRect();
            if(this.canSteer && box.height)steerWake(this.run,(e.clientY-box.top)/box.height);
        };
        this.canvas.onpointerdown=e=>{
            if(!e.isPrimary||!this.canSteer)return;
            this.canvas.setPointerCapture(e.pointerId);aim(e);
        };
        this.canvas.onpointermove=e=>{if(this.canvas.hasPointerCapture(e.pointerId))aim(e);};
        for(const b of this.dialog.querySelectorAll('[data-lift]'))b.onclick=()=>{
            if(this.canSteer)steerWake(this.run,this.run.aim+Number(b.dataset.lift)*.10);
        };
        this.dialog.addEventListener('keydown',e=>{
            const dir={ArrowUp:-1,KeyW:-1,ArrowDown:1,KeyS:1}[e.code];
            if(this.canSteer&&dir){e.preventDefault();this.run.held=dir;}
        });
        this.dialog.addEventListener('keyup',e=>{
            if(['ArrowUp','KeyW','ArrowDown','KeyS'].includes(e.code))this.run.held=0;
        });
        window.addEventListener('blur',()=>{this.run.held=0;});
    }

    get open(){return this.stage!=='outside';}
    get canSteer(){return this.stage==='align'||(this.stage==='wake'&&this.run.phase==='riding');}
    get sealed(){return this.run.phase==='filed'||this.run.phase==='scattered';}

    show(g) {
        if(this.open||this.sealed||!this.available||!g.running||g.transfer||g.scanner.scanning||
            g.hud.cardOpen||g.mapOpen||g.landing.open||g.echo.open)return;
        this.run=newMigration();this.run.mirror=g.ship.y<g.starMap.haven.y;
        this.stage='threshold';this.ticks=0;this.secured=false;this.lock=0;
        this.anchor='X '+Math.round(g.ship.x)+' / Y '+Math.round(g.ship.y);
        g.keys={};this.dialog.showModal();this.paint(g,true);
    }

    advance(g) {
        if(this.stage==='threshold'){
            this.stage='inbound';this.ticks=0;
        }else if(this.stage==='wake'){
            if(this.run.phase==='scattered')return this.findExit(g,false);
            if(!['sighted','retry','choice'].includes(this.run.phase))return;
            enterWakeBand(this.run);g.audio.playMigrationCall(this.run.band,0);
        }else return;
        this.paint(g,true);
    }

    findExit(g, secure) {
        if(this.stage!=='wake'||(secure&&!['choice','complete'].includes(this.run.phase)))return;
        this.secured=secure;this.exitY=this.run.y<.5?.73:.27;this.lock=0;
        this.run.held=0;this.run.aim=this.run.y;this.stage='align';this.paint(g,true);
    }

    withdraw(g) {
        if(!this.open||this.stage==='outbound')return;
        if(this.stage==='threshold')return this.returnOutside(g,false);
        this.secured=false;this.beginOutbound(g);
    }

    beginOutbound(g) {
        this.run.held=0;this.stage='outbound';this.ticks=0;this.paint(g,true);
    }

    returnOutside(g, crossed) {
        if(!this.open)return;
        this.stage='outside';this.run.held=0;g.keys={};
        if(crossed && this.secured && g.running)fileWakeSamples(g);
        if(crossed && g.running)g.log('Rift exit · fleet back at '+this.anchor+'.');
        if(!this.sealed)this.run=newMigration();
        this.secured=false;
        if(this.dialog.open)this.dialog.close();
        g.display();
    }

    step(g) {
        const r=this.run;
        if(this.stage==='wake'){
            advanceWake(g);
            if(!g.running)this.returnOutside(g,false);
            return;
        }
        r.clock++;
        if(this.stage==='align'){
            advanceWakeHelm(r);
            this.lock=Math.abs(r.y-this.exitY)<.078?Math.min(lockTicks,this.lock+1):Math.max(0,this.lock-2);
            if(this.lock===lockTicks)this.beginOutbound(g);
        }else if(this.stage==='inbound'&&++this.ticks>=crossingTicks){
            this.stage='wake';g.audio.playMigrationCall(0,0);this.paint(g,true);
        }else if(this.stage==='outbound'&&++this.ticks>=crossingTicks){
            this.returnOutside(g,true);
        }
    }

    paint(g, force=false) {
        const r=this.run, frame=r.clock>>1;
        if(force||this.lastFrame!==frame){
            const c=this.canvas.getContext('2d'), sun=solarBearing(g.ship,g.starMap.center);
            if(this.stage==='wake'||this.stage==='align'){
                drawWakeScene(c,r,g.reactor,sun,this.stage==='align');
                if(this.stage==='align')drawReturnGuide(c,this.exitY*530,this.lock/lockTicks,r.clock);
            }else drawRiftPassage(c,this.stage,r.clock,this.ticks,crossingTicks,g.reactor,sun);
            this.lastFrame=frame;
        }
        const signature=[this.stage,r.phase,r.band,r.fold,this.lock].join('/');
        if(!force && this.lastStatus===signature)return;
        this.lastStatus=signature;this.dialog.dataset.stage=this.stage;
        const inside=this.stage==='wake', choosing=inside&&r.phase==='choice', riding=inside&&r.phase==='riding';
        const bankable=inside&&(choosing||r.phase==='complete');
        const next=el('wake-next'),file=el('wake-file'),risk=el('wake-risk'),close=el('wake-close');
        next.hidden=!(this.stage==='threshold'||(inside&&['sighted','retry','choice','scattered'].includes(r.phase)));
        file.hidden=!bankable;el('wake-helm').hidden=!this.canSteer;
        close.disabled=this.stage==='outbound';
        risk.hidden=true;
        let title,location,status,count,guide,label;
        if(inside){
            const band=wakeBands[r.band];
            title='Sailwhale migration';location='BEYOND THE RIFT / AURORAL CURRENT';
            status=r.phase==='scattered'?'SIGNAL LOST':'BAND '+(r.band+1)+' / 3 · '+band.name.toUpperCase();
            count=riding?'FOLD '+(r.fold+1)+' / '+band.marks.length:r.gathered?r.gathered+' ARCHIVE UNFILED':'';
            guide=riding?'Steer through the bright gap · drag or use ↑ ↓':r.phase==='sighted'?
                'A sailwhale surfaces in the folded sky. Follow its song through the first opening.':r.notice;
            label=choosing?'Follow deeper · '+wakeBands[r.band+1].archive+' archive':r.phase==='scattered'?'Find the return aperture':
                r.phase==='retry'?'Try the outer current':'Ride the first current';
            file.textContent='Bring '+r.gathered+' archive home';
            if(bankable){risk.hidden=false;risk.textContent=choosing?'A missed deeper band costs your loose samples and 6% hull.':'Full song · carries a lee chart worth 4 fuel.';}
        }else if(this.stage==='align'){
            title='Catch the return aperture';location='RETURN VECTOR / REAL SPACE';status='ANCHOR LOCK';
            count=Math.floor(this.lock*100/lockTicks)+'%';guide='Steer to the amber opening and hold that altitude to cross back.';
        }else if(this.stage==='threshold'){
            title='Spacetime rift';location='NORMAL SPACE / UNKNOWN CONTACT';status='TWO CLOCKS · ONE SIGNAL';
            count=this.anchor;guide='The stars bend around a narrow seam. Your ship can anchor here and cross to the other side.';label='Enter rift';
        }else{
            const returning=this.stage==='outbound';
            title=returning?'Returning to normal space':'Crossing the threshold';
            location=returning?'OUTBOUND / ANCHOR ACQUIRED':'INBOUND / TRANSLATING';
            status=returning?'HOME SIGNAL LOCKED':'PHASE SHIFT';count=this.anchor;
            guide=returning?'The fleet is emerging at its entry coordinates.':'The two starfields slide past one another.';
        }
        el('wake-title').textContent=title;el('rift-location').textContent=location;
        el('wake-status').textContent=status;el('wake-count').textContent=count;el('wake-guide').textContent=guide;
        if(!next.hidden)next.textContent=label;
        close.textContent=this.stage==='threshold'?'Stay in space':this.stage==='outbound'?'Crossing…':
            r.gathered?'Recall without samples':'Recall to space';
        this.canvas.setAttribute('aria-label',inside?'Sailwhale and survey fleet in the auroral current.':this.stage==='align'?
            'Steer the fleet to the amber return aperture.':'The fleet at a spacetime rift.');
    }

    drawBridge(c,g,project,zoom,time,view,visible) {
        const p=project(rift), h=Math.max(32,86*zoom);
        this.available=visible&&!g.transfer&&!this.sealed&&Math.hypot(rift.x-g.ship.x,rift.y-g.ship.y)<520;
        this.call.hidden=!this.available;
        this.marker=this.available&&p.x>view.left&&p.x<view.right&&p.y>view.top&&p.y<view.bottom?{...p,h}:null;
        if(this.marker)drawRiftMouth(c,p.x,p.y,h,time);
    }

    hit(x,y) {
        const p=this.marker;
        if(!p)return false;
        const dx=x-p.x,dy=y-p.y;
        return Math.abs(dx*.943-dy*.333)<Math.max(14,p.h*.19)&&Math.abs(dx*.333+dy*.943)<Math.max(20,p.h*.55);
    }
}
