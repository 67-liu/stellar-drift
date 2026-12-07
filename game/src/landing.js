import {solarBearing} from './orbits.js';
import {drawPortArrival, loadHarborArt} from './harbors.js';
import {bindDialogTaps} from './pointer-input.js';
import {homeMeridian, projectSurfaceSite} from './haven-globe.js';
import {drawPlanetGlobe, planetLongitude} from './planet-globes.js';
import {surfaceRange} from './physics.js';
import {quoteTransfer, engageTransfer} from './starmap.js';
import {bodyArt} from './textures.js';

export const landingSites = [
    {name:'Tidewater Port', lat:-12, lon:-28, supply:'fuel', units:18, location:'Equatorial coast'},
    {name:'Aurora Drydock', lat:48, lon:65, supply:'hull', units:22, location:'Northern shipyard'}
];

export function landingForecast(resources, site, longitude) {
    const offset=((site.lon-longitude+540)%360)-180;
    const aligned=Math.abs(offset)<=12;
    const before=resources[site.supply],limit=site.supply==='fuel'?resources.maxFuel:100;
    const gain=Math.min(limit-before,site.units+(aligned?4:0));
    return {offset,aligned,before,gain,after:before+gain};
}

const byId=id=>document.getElementById(id);
const globe={x:406,y:236,r:196};

export class HavenLanding {
    constructor(g) {
        this.open=false;this.atBerth=false;this.arrivalTick=0;this.lastArrival=-1;this.returnOnArrival=false;this.receipt=null;this.selected=0;this.longitude=homeMeridian;
        this.dialog=byId('haven-ports');this.canvas=byId('haven-chart');this.drag=null;this.frame=null;
        bindDialogTaps(this.dialog);
        byId('btn-surface').onclick=()=>this.show(g);
        byId('haven-close').onclick=()=>this.close(g);
        this.dialog.addEventListener('cancel',e=>{e.preventDefault();this.close(g);});
        byId('land-commit').onclick=()=>this.commit(g);
        byId('haven-switch').onclick=()=>{this.atBerth=!this.atBerth;if(this.atBerth)this.selected=this.receipt.site;this.paint(g);};
        for(const [index,button] of [...this.dialog.querySelectorAll('[data-port]')].entries()){
            button.onclick=()=>{this.selected=index;this.atBerth=false;this.paint(g);};
        }
        for(const button of this.dialog.querySelectorAll('[data-degrees]')){
            button.onclick=()=>this.turn(g,Number(button.dataset.degrees));
        }
        this.canvas.onkeydown=e=>{
            if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
                e.preventDefault();this.turn(g,e.key==='ArrowRight'?10:-10);
            }
        };
        this.canvas.onpointerdown=e=>{
            if(this.drag||this.atBerth)return;
            this.drag={id:e.pointerId,x:e.clientX,start:this.longitude,moved:false};
            this.canvas.setPointerCapture(e.pointerId);
        };
        this.canvas.onpointermove=e=>{
            const drag=this.drag;if(!drag||drag.id!==e.pointerId)return;
            if(Math.abs(e.clientX-drag.x)>4)drag.moved=true;
            if(drag.moved)this.rotate(g,drag.start-(e.clientX-drag.x)*240/this.canvas.getBoundingClientRect().width);
        };
        this.canvas.onpointerup=e=>{
            const drag=this.drag;if(!drag||drag.id!==e.pointerId)return;
            this.drag=null;
            if(!drag.moved){
                const box=this.canvas.getBoundingClientRect(),x=(e.clientX-box.left)*820/box.width,y=(e.clientY-box.top)*472/box.height;
                for(const [i,site] of landingSites.entries()){
                    const p=projectSurfaceSite(site,this.longitude);
                    if(p.z>0&&Math.hypot(x-globe.x-p.x*globe.r,y-globe.y-p.y*globe.r)<25){this.selected=i;this.paint(g);break;}
                }
            }
        };
        this.canvas.onlostpointercapture=this.canvas.onpointercancel=()=>{this.drag=null;};
    }

    show(g) {
        if(!g.running||g.echo.open||g.hud.cardOpen||g.scanner.scanning||g.transfer||g.target!==g.starMap.haven||this.open)return;
        if(!this.chartOpened){this.longitude=planetLongitude('terrestrial',g.frameCount/60);this.chartOpened=true;}
        g.keys={};this.open=true;g.display();this.dialog.showModal();this.paint(g);
        loadHarborArt().then(ready=>{if(ready&&this.open&&this.atBerth){this.lastArrival=-1;this.paintArrival(g);}});
    }

    close(g) {
        this.open=false;this.drag=null;g.keys={};
        if(this.dialog.open)this.dialog.close();
        g.display();
    }

    turn(g,amount){if(!this.atBerth)this.rotate(g,this.longitude+amount);}

    stepArrival(){if(this.atBerth&&this.arrivalTick<100)this.arrivalTick++;}

    paintArrival(g){
        const frame=this.arrivalTick>>1;
        if(!this.atBerth||frame===this.lastArrival)return;
        this.lastArrival=frame;const index=this.receipt.site;
        drawPortArrival(this.canvas,landingSites[index],index===1,this.arrivalTick,g.reactor,solarBearing(g.starMap.haven));
    }

    rotate(g,degrees) {
        this.longitude=((degrees%360)+540)%360-180;
        if(this.frame===null)this.frame=requestAnimationFrame(()=>{
            this.frame=null;if(this.open)this.paint(g);
        });
    }

    afterFlight(g) {
        if(!this.returnOnArrival||g.transfer)return;
        this.returnOnArrival=false;this.show(g);
    }

    commit(g) {
        if(!this.open||this.receipt||!g.running)return;
        const haven=g.starMap.haven;
        if(surfaceRange(g.ship,haven)>46){
            const route=quoteTransfer(g.ship,haven,g.approach,g.reactor.speed);
            if(!g.resources.canPay(route.fuel,route.days))return;
            this.close(g);engageTransfer(g);this.returnOnArrival=!!g.transfer;g.display();return;
        }
        const site=landingSites[this.selected],r=g.resources,forecast=landingForecast(r,site,this.longitude);
        if(!r.canPay(0,1)||forecast.gain<=0)return;
        r.spend(0,1);
        if(site.supply==='fuel')r.addFuel(forecast.gain);else r.hull=forecast.after;
        this.receipt={site:this.selected,gain:forecast.gain,aligned:forecast.aligned,before:forecast.before,after:forecast.after,days:r.cycle};
        this.atBerth=true;this.arrivalTick=0;this.lastArrival=-1;
        g.mapOpen=false;
        const unit=site.supply==='fuel'?' fuel':'% hull';
        g.log(site.name+' · +'+Number(forecast.gain.toFixed(1))+unit+' / 1 day.');g.checkEnd();
        if(g.running){g.display();this.paint(g);}else this.close(g);
    }

    paint(g) {
        const r=g.resources,site=landingSites[this.selected],f=landingForecast(r,site,this.longitude);
        const unit=site.supply==='fuel'?' F':'%';
        const nearby=surfaceRange(g.ship,g.starMap.haven)<=46,route=quoteTransfer(g.ship,g.starMap.haven,g.approach,g.reactor.speed);
        const button=byId('land-commit');
        this.dialog.querySelectorAll('[data-port]').forEach((b,i)=>{b.hidden=this.atBerth;b.setAttribute('aria-pressed',String(i===this.selected));});
        byId('berth-title').textContent=this.atBerth?'Docking receipt':this.receipt?'Surface chart':'Select a landing site';
        byId('berth-status').textContent=this.receipt?'BERTH USED THIS EXPEDITION':'ONE BERTH THIS EXPEDITION';
        button.hidden=!!this.receipt;
        byId('land-longitude').textContent=longitudeText(this.longitude);
        byId('land-align').textContent=f.aligned?'Corridor aligned · +4 supplies':Math.round(Math.abs(f.offset))+'° '+(f.offset<0?'west':'east')+' to bonus corridor';
        byId('land-align').classList.toggle('in-corridor',f.aligned);
        byId('land-forecast').textContent=(site.supply==='fuel'?'Fuel   ':'Hull   ')+Math.floor(f.before)+unit+' → '+Math.floor(f.after)+unit;
        byId('land-cost').textContent='Descent uses 1 day · '+r.cycle+'d → '+Math.max(0,r.cycle-1)+'d'+(r.cycle===1?' · Final day':'');
        button.disabled=this.receipt!==null||(nearby?(!r.canPay(0,1)||f.gain<=0):!r.canPay(route.fuel,route.days));
        button.textContent=this.receipt?'Berth used':!nearby?'Fly to Haven · '+route.fuel+' F / '+route.days+'d':f.gain<=0?'Already at capacity':'Land at '+site.name;
        byId('land-forecast').hidden=byId('land-cost').hidden=!!this.receipt&&!this.atBerth;
        const receipt=byId('land-receipt');receipt.hidden=!this.receipt;
        if(this.receipt){
            const settled=landingSites[this.receipt.site];
            const units=settled.supply==='fuel'?' F':'%';
            byId('land-forecast').textContent=Math.floor(this.receipt.before)+units+' → '+Math.floor(this.receipt.after)+units;
            byId('land-cost').textContent='One day spent · '+this.receipt.days+'d remained at landing';
            receipt.textContent=settled.name+' delivered +'+Number(this.receipt.gain.toFixed(1))+(settled.supply==='fuel'?' fuel':'% hull')+' in one day.';
        }
        byId('haven-switch').hidden=!this.receipt;
        byId('haven-switch').textContent=this.atBerth?'Back to globe ↗':'View landed fleet ↗';
        this.dialog.querySelector('.globe-controls').hidden=this.atBerth;
        byId('land-align').hidden=!!this.receipt;
        this.dialog.querySelector('.landing-order p').hidden=!!this.receipt;
        const height=this.atBerth?345:472;
        if(this.canvas.height!==height)this.canvas.height=height;
        this.canvas.setAttribute('aria-label',this.atBerth?'Fleet at '+landingSites[this.receipt.site].name:'Rotate the globe by dragging or with the left and right arrows. Both landing sites can also be selected by name.');
        if(this.atBerth){this.lastArrival=-1;this.paintArrival(g);}
        else drawSurfaceChart(this.canvas,g.starMap.haven,this.longitude,this.selected,f.aligned,g.frameCount/60);
    }
}

function longitudeText(deg){return Math.round(Math.abs(deg))+'° '+(deg<0?'W':'E');}

function drawSurfaceChart(canvas,body,longitude,selected,aligned,time) {
    const c=canvas.getContext('2d'),{x,y,r}=globe;
    c.fillStyle='#091521';c.fillRect(0,0,820,472);
    const halo=c.createRadialGradient(x,y,r*.93,x,y,r*1.22);
    halo.addColorStop(0,'#91e2ffbd');halo.addColorStop(.35,'#3481ad85');halo.addColorStop(1,'#17395100');
    c.fillStyle=halo;c.fillRect(0,0,820,472);
    if(!drawPlanetGlobe(c,body,x,y,r,time,longitude))bodyArt(c,body,x,y,r,time);
    c.save();c.setLineDash([3,7]);c.strokeStyle=aligned?'#a1f6d9db':'#ddf7ffd6';
    c.lineWidth=1.45;c.beginPath();let started=false;
    for(let lat=-90;lat<=90;lat+=2){
        const p=projectSurfaceSite({lat,lon:longitude},longitude);
        if(p.z<0)continue;
        if(!started){c.moveTo(x+p.x*r,y+p.y*r);started=true;}else c.lineTo(x+p.x*r,y+p.y*r);
    }
    c.stroke();c.restore();
    for(const [i,site] of landingSites.entries()){
        const p=projectSurfaceSite(site,longitude);if(p.z<=.02)continue;
        const px=x+r*p.x,py=y+r*p.y,sign=p.x<0?-1:1;
        const active=i===selected,col=active?'#ffe0a0':'#a1ffec',len=active?51:35;
        c.lineWidth=active?2:1.5;c.strokeStyle=col;c.fillStyle='#132e3e';
        c.beginPath();c.arc(px,py,active?7:5,0,2*Math.PI);c.fill();c.stroke();
        c.beginPath();c.moveTo(px+sign*7,py);c.lineTo(px+sign*19,py-15);c.lineTo(px+sign*len,py-15);c.stroke();
        c.font='bold 15px Consolas, monospace';c.textAlign=sign<0?'right':'left';
        const label=site.name, tx=px+sign*(len+4),lw=c.measureText(label).width;
        c.fillStyle='#0a1c2bda';c.fillRect(sign<0?tx-lw-4:tx-4,py-27,lw+8,20);
        c.fillStyle=col;c.fillText(label,tx,py-12);
    }
    c.textAlign='left';c.fillStyle='#b4d6df';c.font='13px Consolas, monospace';
    c.fillText('SUBORBITAL NAVIGATION',18,25);c.fillText('17° N  /  '+longitudeText(longitude),18,452);
}
