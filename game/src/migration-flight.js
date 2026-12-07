import {advanceWake, enterWakeBand, fileWakeSamples, newMigration, steerWake, wakeBands} from './migration.js';
import {drawSailwhale, drawWakeScene} from './sailwhale-renderer.js';
import {bindDialogTaps} from './pointer-input.js';

export class MigrationFlight {
    constructor(g) {
        this.run=newMigration();this.dialog=el('wake-view');this.canvas=el('wake-scene');this.call=el('wake-call');
        this.marker=null;this.lastFrame=-1;this.lastStatus='';
        this.call.onclick=()=>this.show(g);el('wake-close').onclick=()=>this.close(g);
        this.dialog.addEventListener('cancel',e=>{e.preventDefault();this.close(g);});
        bindDialogTaps(this.dialog);
        el('wake-next').onclick=()=>{enterWakeBand(this.run);g.audio.playMigrationCall(this.run.band,0);this.paint(g,true);};
        el('wake-file').onclick=()=>{fileWakeSamples(g);this.paint(g,true);g.display();};
        const aim=e=>{
            const rect=this.canvas.getBoundingClientRect();
            steerWake(this.run,(e.clientY-rect.top)/rect.height);
        };
        this.canvas.onpointerdown=e=>{if(!e.isPrimary)return;this.canvas.setPointerCapture(e.pointerId);aim(e);};
        this.canvas.onpointermove=e=>{if(this.canvas.hasPointerCapture(e.pointerId))aim(e);};
        for(const b of this.dialog.querySelectorAll('[data-lift]'))b.onclick=()=>steerWake(this.run,this.run.aim+Number(b.dataset.lift)*.10);
        this.dialog.addEventListener('keydown',e=>{
            const dir={ArrowUp:-1,KeyW:-1,ArrowDown:1,KeyS:1}[e.code];
            if(!dir||this.run.phase!=='riding')return;
            e.preventDefault();this.run.held=dir;
        });
        this.dialog.addEventListener('keyup',e=>{
            if(['ArrowUp','KeyW','ArrowDown','KeyS'].includes(e.code))this.run.held=0;
        });
        window.addEventListener('blur',()=>{this.run.held=0;});
    }

    get open(){return this.run.open;}

    show(g) {
        if(!g.running||g.transfer||g.scanner.scanning||g.hud.cardOpen||g.landing.open||g.echo.open||g.mapOpen||this.open)return;
        if(!this.available&&this.run.phase==='sighted')return;
        if(this.run.phase==='sighted')this.run.mirror=g.ship.y<g.starMap.haven.y;
        this.run.held=0;this.run.open=true;g.keys={};this.dialog.showModal();this.paint(g,true);
    }

    close(g) {
        this.run.open=false;this.run.held=0;g.keys={};
        if(this.dialog.open)this.dialog.close();g.display();
    }

    step(g) {
        advanceWake(g);
        if(!g.running)this.close(g);
    }

    paint(g,force=false) {
        const r=this.run,frame=r.clock>>1;
        if(force||this.lastFrame!==frame){
            drawWakeScene(this.canvas.getContext('2d'),r,g.reactor);
            this.lastFrame=frame;
        }
        const sig=[r.phase,r.band,r.fold,r.filed].join('/');
        if(!force&&sig===this.lastStatus)return;
        this.lastStatus=sig;
        const riding=r.phase==='riding',choosing=r.phase==='choice',band=wakeBands[r.band];
        el('wake-status').textContent=r.phase==='filed'?'SONG FILED':r.phase==='scattered'?'SIGNAL LOST':'BAND '+(r.band+1)+' / 3 · '+band.name.toUpperCase();
        el('wake-guide').textContent=riding?'Steer through the bright gap · touch or drag, or use ↑ ↓':r.phase==='sighted'?'The sailwhale sings before the current breaks. Fly through the opening to sample its call.':r.notice;
        el('wake-count').textContent=riding?'FOLD '+(r.fold+1)+' / '+band.marks.length:r.filed?'+'+r.filed+' ARCHIVE FILED':r.gathered?r.gathered+' ARCHIVE UNFILED':'';
        const next=el('wake-next'),file=el('wake-file'),risk=el('wake-risk');
        next.hidden=!['sighted','retry','choice'].includes(r.phase);
        next.textContent=choosing?'Follow deeper · '+wakeBands[r.band+1].archive+' archive':r.phase==='retry'?'Try the outer current':'Ride the first current';
        file.hidden=!choosing&&r.phase!=='complete';
        file.textContent=r.phase==='complete'?'File 30 archive + lee chart':'File '+r.gathered+' archive';
        risk.hidden=!choosing&&r.phase!=='complete'&&!(r.phase==='filed'&&r.filed===30);
        risk.textContent=choosing?'Miss the next band: lose unfiled samples and 6% hull.':'Lee chart · 4 fuel saved on your next direct ion crossing.';
        el('wake-helm').hidden=!riding;
        el('wake-close').textContent=riding?'Pause & return ↗':'Return to bridge ↗';
    }

    drawBridge(c,g,project,zoom,time,room,height,visible) {
        const r=this.run,point=project({x:478+27*Math.sin(time*.09),y:166+12*Math.sin(time*.14)});
        const w=207*zoom, near=Math.hypot(478-g.ship.x,166-g.ship.y)<700;
        const onScreen=point.x>26&&point.x<room-16&&point.y>65&&point.y<height-76;
        const show=visible&&onScreen&&near;
        this.available=visible&&near;this.call.disabled=!!g.transfer;
        this.marker=show?{...point,w}:null;
        if(show){
            c.save();c.globalAlpha=.85;
            for(let i=0;i<3;i++){
                c.beginPath();c.moveTo(point.x-w*.33,point.y+i*3);
                c.quadraticCurveTo(point.x-w*.88,point.y+17*zoom+i*3,point.x-w*1.03,point.y+5*Math.sin(time*.5+i));
                c.strokeStyle=i===1?'#b6e2da70':'#7fcfc653';c.lineWidth=(i+1)*.59;c.stroke();
            }
            c.restore();drawSailwhale(c,point.x,point.y,w,time);
        }
        const compact=g.renderer.w<680;
        const pinned=visible && (near||r.phase!=='sighted') && (compact||(!onScreen&&r.phase!=='sighted'));
        this.call.hidden=!show&&!pinned;
        if(this.call.hidden)return;
        this.call.classList.toggle('pinned',pinned);
        if(!pinned){
            const left=Math.round(Math.max(4,Math.min(room-157,point.x-67))),top=Math.round(point.y+w*.255);
            const pos='translate('+left+'px,'+top+'px)';
            if(this.call.style.transform!==pos)this.call.style.transform=pos;
        }
        const label=r.phase==='filed'?'Migration record ↗':r.phase==='sighted'?'Follow the sailwhale ↗':'Migration signal ↗';
        if(this.call.textContent!==label)this.call.textContent=label;
    }

    hit(x,y) {
        const p=this.marker;
        return !!p&&((x-p.x)/(p.w*.47))**2+((y-p.y)/(p.w*.23))**2<=1;
    }
}
const el=id=>document.getElementById(id);
