import {flightSubject, frameFlight} from './flight-camera.js';
import {drawIonField} from './ion-field.js';
import {SurveyFleet} from './ship.js';
import {projectSector, drawSectorRings, drawAtlasCourse, drawOrbitForecast, flightCourses, drawFlightCourses} from './starmap.js';
import {bodyArt, polygon, TAU, circle, lock, surface, getNebula, createRandom} from './textures.js';
import {drawCentralSun} from './sun.js';
import {drawFleetImpacts} from './impacts.js';
import {drawReconProbe} from './probes.js';
import {scanCone} from './scanner.js';
import {scanInterior} from './specimens.js';

export class Renderer {
    constructor(canvas) {
        this.canvas=canvas; this.c=canvas.getContext('2d');
        this.aperture=document.getElementById('flight-window');
        this.fleet=new SurveyFleet(); this.art=bakeSurveySky(); this.hits=[];
    }

    render(g) {
        this.resize();
        const c=this.c, view=this.aperture.getBoundingClientRect(), t=g.frameCount/60;
        this.view=view; this.hits=[];
        this.drawSky(g);
        if(view.width<2 || view.height<2)return;
        c.save(); c.beginPath(); c.rect(view.left,view.top,view.width,view.height); c.clip();
        if(g.mapOpen)this.drawAtlas(g,view,t);
        else this.drawFlight(g,view,t);
        c.restore();
        this.canvas.style.cursor=g.pointer && (this.pick(g.pointer.x,g.pointer.y) || g.migration.hit(g.pointer.x,g.pointer.y))?'pointer':'';
    }

    drawFlight(g,view,t) {
        const c=this.c, map=g.starMap, scanning=g.scanner.scanning, planning=!scanning && !g.hud.cardOpen;
        const focus=flightSubject(g,this.encounter);
        this.encounter=focus===g.target?null:focus;
        const courses=planning?flightCourses(g):[];
        const camera=frameFlight(g.ship,focus,view,scanning,focus===g.target?courses:[]), z=camera.zoom;
        this.subject=focus; this.camera=camera;
        const plot=p=>({x:camera.x+(p.x-g.ship.x)*z,y:camera.y+(p.y-g.ship.y)*z});
        this.drawGrid(view,g.ship,z);
        const sun=plot(map.center);
        if(focus===map.center) drawCentralSun(c,sun,map.center.size*z,t);
        else this.point(sun,Math.min(5,2.7+z), '#efbc87');
        if(planning)drawIonField(c,plot,z,t,view);
        this.drawBelt(map.asteroids,plot,z*.93,t);
        if(planning)drawFlightCourses(c,courses,plot,map.haven);
        g.migration.drawBridge(c,g,plot,z,t,view,planning);
        for(const body of map.celestialBodies){
            const p=plot(body), main=body===focus, r=main?body.size*z:Math.min(4,1.5+z);
            const extent=r*(body.type==='gas-giant' && main?2.2:1.6);
            if(p.x+extent<view.left||p.x-extent>view.right||p.y+extent<view.top||p.y-extent>view.bottom)continue;
            this.hits.push({...p,body,r});
            if(main){
                bodyArt(c,body,p.x,p.y,r,t);
                if(scanning)scanInterior(c,{...p,r,body},g.scanner);
                if(body===g.target && planning) sightLimb(c,p,r);
            } else {
                this.point(p,r,body.color);
            }
        }
        if(planning)drawReconProbe(c,g.probes,plot,t,g.ship);
        c.save(); c.translate(camera.x,camera.y); c.scale(z,z); c.translate(-g.ship.x,-g.ship.y);
        this.fleet.draw(c,g,g.ship,{...g.target,r:g.target.size},p=>p,scanCone);
        c.restore();
        if(!g.hud.cardOpen)drawFleetImpacts(c,g,plot,z);
    }

    drawAtlas(g,view,t) {
        const c=this.c, map=g.starMap, unit=Math.min(view.width/680,view.height/385,1.35);
        const center={x:view.left+view.width*.5,y:view.top+view.height*.50};
        const radius=Math.min(view.width*.43,view.height*.47);
        const project=p=>projectSector(p,map.center,center,radius,map.sectorRings);
        const selected=!g.running && g.resources.delivered?map.relay:g.target;
        drawSectorRings(c,center,radius); drawAtlasCourse(c,g,project);
        this.point(center,3.5*unit,'#f4ca96');
        for(const body of map.celestialBodies){
            const p=project(body), active=body===selected, r=(active?16:4.2)*unit;
            if(active){bodyArt(c,body,p.x,p.y,r,t); lock(c,p.x,p.y,r,t);}
            else {this.point(p,r,body.locked?'#9387a9':body.color); circle(c,p.x,p.y,r+2.2,body.color+'75');}
            this.hits.push({...p,r,body});
        }
        if(g.running)this.hits.push(...drawOrbitForecast(c,map,project,selected,unit));
        const p=project(g.ship);
        c.save();c.translate(p.x,p.y);c.rotate(g.ship.angle);
        polygon(c,[[7,0],[-5,-4],[-3,0],[-5,4]],'#baffef','#152633');c.restore();
        g.migration.marker=null;
    }

    point(p,r,tint) {
        const c=this.c; c.save(); c.translate(p.x,p.y);
        const glow=c.createRadialGradient(0,0,0,0,0,r*2.8);
        glow.addColorStop(0,tint+'b5');glow.addColorStop(.25,tint+'56');glow.addColorStop(1,tint+'00');
        c.fillStyle=glow;c.fillRect(-r*2.8,-r*2.8,r*5.6,r*5.6);
        c.fillStyle=tint;c.beginPath();c.arc(0,0,r*.58,0,TAU);c.fill();c.restore();
    }

    drawSky(g) {
        const {c,w,h}=this;
        c.fillStyle='#080d19';c.fillRect(0,0,w,h);
        const px=Math.sin(g.ship.x*.00035),py=Math.sin(g.ship.y*.00032);
        c.save();c.globalCompositeOperation='screen';c.globalAlpha=g.mapOpen?.21:.55;
        c.drawImage(this.art.nebula,-w*(.055+.034*px),-h*(.06+.029*py),w*1.13,h*1.13);
        c.globalAlpha=g.mapOpen?.45:.78;
        const sx=((g.ship.x*.023%70)+70)%70,sy=((g.ship.y*.023%60)+60)%60;
        c.drawImage(this.art.stars,-sx,-sy,w+70,h+60);c.restore();
    }

    drawGrid(view,ship,zoom) {
        const c=this.c, spacing=Math.max(41,Math.min(83,68*zoom));
        const x0=view.left+(((-ship.x*zoom*.17)%spacing)+spacing)%spacing;
        const y0=view.top+(((-ship.y*zoom*.17)%spacing)+spacing)%spacing;
        c.save();c.strokeStyle='#9abbb040';c.lineWidth=.8;c.beginPath();
        for(let x=x0;x<view.right;x+=spacing)for(let y=y0;y<view.bottom;y+=spacing){
            c.moveTo(x-1.8,y);c.lineTo(x+1.8,y);c.moveTo(x,y-1.8);c.lineTo(x,y+1.8);
        }
        c.stroke();c.restore();
    }

    drawBelt(rocks,project,scale,t) {
        const {c,view}=this;
        for(const rock of rocks){
            const p=project(rock),r=rock.size*scale;
            if(p.x+r<view.left||p.x-r>view.right||p.y+r<view.top||p.y-r>view.bottom)continue;
            c.save();c.translate(p.x,p.y);c.rotate(rock.rotation+rock.spin*t);
            c.drawImage(this.art.rocks[rock.shape],-r,-r,r*2,r*2);c.restore();
        }
    }

    resize() {
        const w=this.canvas.clientWidth,h=this.canvas.clientHeight,dpr=Math.min(2,window.devicePixelRatio||1);
        if(w===this.w&&h===this.h&&dpr===this.dpr)return;
        this.w=w;this.h=h;this.dpr=dpr;
        this.canvas.width=Math.round(w*dpr);this.canvas.height=Math.round(h*dpr);this.c.setTransform(dpr,0,0,dpr,0,0);
    }

    viewportChanged() {
        return this.w!==this.canvas.clientWidth || this.h!==this.canvas.clientHeight || this.dpr!==Math.min(2,window.devicePixelRatio||1);
    }

    pick(x,y) {
        const v=this.view;
        if(!v||x<v.left||x>v.right||y<v.top||y>v.bottom)return null;
        let closest=null,best=Infinity;
        for(const p of this.hits){
            const distance=Math.hypot(x-p.x,y-p.y),reach=Math.max(15,p.r+5);
            if(distance<=reach && distance/reach<best){closest=p.body;best=distance/reach;}
        }
        return closest;
    }
}

function sightLimb(c,p,r) {
    c.save();c.strokeStyle='#aacdc09e';c.lineWidth=1;
    for(const a of [-.86,.82,2.28,3.98]){
        c.beginPath();c.arc(p.x,p.y,r+8,a-.055,a+.055);c.stroke();
    }
    c.restore();
}

export function bakeSurveySky() {
    return {nebula: getNebula(), stars: spaceDust(), rocks: rocks()};
}

function star(c,x,y,r,tint){
    const glow=c.createRadialGradient(x,y,0,x,y,r);
    glow.addColorStop(0,'#fffaed');glow.addColorStop(.12,tint+'e0');glow.addColorStop(.35,tint+'40');glow.addColorStop(1,tint+'00');
    c.fillStyle=glow;c.fillRect(x-r,y-r,2*r,2*r);
    polygon(c,[[x-r*1.45,y],[x-1,y-1],[x,y-r],[x+1,y-1],[x+r*1.45,y],[x+1,y+1],[x,y+r],[x-1,y+1]],tint+'bb');
}
function spaceDust(){
    const atlas=surface(1450,890), c=atlas.getContext('2d'),rng=createRandom(9231);
    for(let i=0;i<1190;i++){
        const x=rng()*atlas.width,y=rng()*atlas.height,r=rng();
        if(i%161===0)star(c,x,y,2+4*r,i%2?'#ffd9ae':'#b6dbff');
        else{c.fillStyle=i%4?'#c8d8e5':'#efbc9a';c.globalAlpha=.18+r*.56;c.fillRect(x,y,.5+r, .5+r)}
        c.globalAlpha=1;
    }
    return atlas;
}
function rocks(){
    const rng=createRandom(407);
    return Array.from({length:8},()=>{
        const cvs=surface(48), c=cvs.getContext('2d'),points=[];
        for(let j=0;j<8;j++){const a=j*TAU/8,r=13+rng()*9;points.push([24+Math.cos(a)*r,24+Math.sin(a)*r*.78])}
        for(let j=0;j<8;j++){
            const shade=56+Math.cos(j*TAU/8+2.1)*26+rng()*20;
            polygon(c,[[19,21],points[j],points[(j+1)%8]],'rgb('+[shade*1.12,shade,shade*1.02].join(',')+')');
        }
        return cvs;
    });
}
