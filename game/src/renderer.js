import {SurveyFleet} from './ship.js';
import {bodyArt, polygon, TAU, circle, stroke, text, lock, surface, getNebula, createRandom} from './textures.js';
import {projectSector, drawSectorRings, labelSectorYields, drawAtlasCourse, drawTransferCorridors, drawRouteCaption} from './starmap.js';
import {drawIonStorm, labelIonStorm} from './hazards.js';
import {drawReconProbe} from './probes.js';
import {scanCone, drawResonanceReadout} from './scanner.js';
import {scanInterior} from './specimens.js';

export function frameFleetCamera(g, room, h, zoom) {
    const scanning = g.scanner.scanning, card = g.hud.cardOpen;
    const ship = {x: room * .465, y: h * .508};
    if (scanning) {
        ship.x = room * .69 - (g.target.x-g.ship.x)*zoom;
        ship.y = h * .53 - (g.target.y-g.ship.y)*zoom;
    } else if (card) {
        const bounds = document.getElementById('discovery-card').getBoundingClientRect();
        ship.x = Math.max(74, Math.min(bounds.left-72, room*.245-(g.target.x-g.ship.x)*zoom));
        ship.y = Math.max(178, Math.min(h-172, h*.50-(g.target.y-g.ship.y)*zoom));
    }
    return ship;
}

export class Renderer {
    constructor(canvas) {
        this.canvas = canvas;
        this.c = canvas.getContext('2d');
        this.fleet = new SurveyFleet();
        this.art = bakeSurveySky();
        this.hits = [];
        this.captionHits = [];
    }

    render(g) {
        this.resize();
        const {c, w, h} = this, t = g.frameCount / 60;
        const room = document.getElementById('tactical-panel').offsetLeft;
        const scale = Math.min(w/1280, h/800);
        const scanning = g.scanner.scanning, card = g.hud.cardOpen, atlas = g.mapOpen;
        const zoom = scale * (scanning ? 1.91 : card ? 1.65 : 1);
        const ship = frameFleetCamera(g, room, h, zoom);
        const origin = {x:room*.48, y:h*.507}, radius = Math.min(room*.35,h*.311);
        const map = g.starMap;
        const project = atlas ? p => projectSector(p,map.center,origin,radius,map.sectorRings)
            : p => ({x:ship.x+(p.x-g.ship.x)*zoom, y:ship.y+(p.y-g.ship.y)*zoom});
        const items = map.celestialBodies.map(body => ({
            ...project(body), body, r: atlas ? (body.type === 'gas-giant' ? 21 : body.type === 'station' ? 24 : 18)*scale : body.size*zoom
        }));
        this.hits = items;
        const target = items.find(p => p.body === g.target);
        const hover = g.pointer && !scanning && !card ? this.pick(g.pointer.x,g.pointer.y) : null;
        this.canvas.style.cursor = hover ? 'pointer' : '';
        this.captionHits = [];
        this.drawSky(g);
        const sun = project(map.center);
        if (atlas) drawSectorRings(c,origin,radius);
        else {
            for (const sector of map.sectorRings) circle(c,sun.x,sun.y,sector.radius*zoom,'#9fb3ba35');
            if (!card && !scanning) drawIonStorm(c,project,zoom,t);
        }
        this.drawBelt(map.asteroids, project, atlas ? .33 : zoom*1.8, t);
        const rs = atlas ? 52 : 105*zoom;
        c.drawImage(this.art.sun,sun.x-rs,sun.y-rs,rs*2,rs*2);
        const planning = !atlas && !card && !scanning;
        const routes = planning ? drawTransferCorridors(c,g,project,items) : [];
        if (atlas) drawAtlasCourse(c,g,project);
        for (const p of items) {
            if (p.x < -p.r*2 || p.x > w+p.r*2 || p.y < 40-p.r || p.y > h+p.r) continue;
            bodyArt(c,p.body,p.x,p.y,p.r,t);
            if (scanning && p === target) scanInterior(c,p,g.scanner);
            if ((p===target || p.body===hover) && !card) lock(c,p.x,p.y,p.r,t);
            if (card || scanning || routes.some(route => route.p === p)) continue;
            this.labelSite(p,target,atlas,room,origin);
        }
        if (atlas) {
            labelSectorYields(c,origin,radius,map.sectorRings);
            const p=project(g.ship);
            polygon(c,[[p.x,p.y-8],[p.x+6,p.y+6],[p.x,p.y+3],[p.x-6,p.y+6]],'#b7fff4','#172938');
            return;
        }
        if (planning) {
            labelIonStorm(c,project,zoom,room,h);
            drawReconProbe(c,g.probes,project,t);
        }
        this.fleet.draw(c,g,ship,target,project,scanCone);
        for (const route of routes) {
            const hit = drawRouteCaption(c,route,room,h);
            if (hit) this.captionHits.push(hit);
        }
        if (scanning) drawResonanceReadout(c,g.scanner,target,room,h);
    }

    labelSite(p, selected, atlas, room, origin) {
        const {c} = this, {body,x,y,r} = p;
        if (atlas && body.type === 'gas-giant') {
            c.save(); c.textAlign='center';
            stroke(c,[[x,y-r-2],[x+7,y-r-24]],'#aac7cba8');
            text(c,body.name.toUpperCase(),x+7,y-r-29,'#e2e6e1',14);
            c.restore(); return;
        }
        const left = atlas ? x < origin.x : x+r+body.name.length*8+28 > room-8;
        const sign = left ? -1 : 1;
        const rise = atlas ? ({1:-16,2:-40,3:12}[body.id] ?? -12) : Math.min(32,r*.52);
        const lx = x+sign*(r+13), ly = y+rise;
        stroke(c,[[x+sign*r*.78,y+rise*.34],[lx,ly],[lx+sign*9,ly]],'#b9c6c08f');
        c.save(); c.textAlign=left?'right':'left';
        const tx=lx+sign*13;
        if (atlas && body.type === 'station' && !body.locked) {
            c.font='bold 19px Consolas, monospace'; c.fillStyle='#ffd397';
            c.fillText('VOID RELAY',tx,ly-3);
        } else {
            text(c,(body.discovered?'◆ ':'')+body.name.toUpperCase(),tx,ly-3,p===selected?'#ffd09b':'#e2e6e1',atlas?14:12);
        }
        if (atlas && body.type === 'station') {
            text(c,body.locked?'ENCRYPTED':body.discovered?'4x ARCHIVE · RECOVERED':'4x ARCHIVE · OPEN',tx,ly+14,body.locked?'#aeb9c5':'#ffbd78',13);
        }
        c.restore();
    }

    drawSky(g) {
        const {c,w,h} = this;
        c.fillStyle='#080c18'; c.fillRect(0,0,w,h);
        c.globalCompositeOperation='screen'; c.globalAlpha=g.mapOpen?.26:.96;
        c.drawImage(this.art.nebula,0,0,w,h); c.globalAlpha=1; c.globalCompositeOperation='source-over';
        const sx=((g.ship.x*.026%70)+70)%70, sy=((g.ship.y*.025%60)+60)%60;
        c.drawImage(this.art.stars,-sx,-sy,w+70,h+60);
    }

    drawBelt(rocks, project, scale, t) {
        const {c,w,h} = this;
        for (const rock of rocks) {
            const p=project(rock), size=rock.size*scale;
            if (p.x < -size || p.x > w+size || p.y < -size || p.y > h+size) continue;
            c.save(); c.translate(p.x,p.y); c.rotate(rock.rotation+rock.spin*t);
            c.drawImage(this.art.rocks[rock.shape],-size,-size,size*2,size*2); c.restore();
        }
    }

    resize() {
        const w=this.canvas.clientWidth, h=this.canvas.clientHeight, dpr=window.devicePixelRatio || 1;
        if (w===this.w && h===this.h && dpr===this.dpr) return;
        this.w=w; this.h=h; this.dpr=dpr;
        this.canvas.width=Math.round(w*dpr); this.canvas.height=Math.round(h*dpr);
        this.c.setTransform(dpr,0,0,dpr,0,0);
    }

    viewportChanged() {
        return this.w !== this.canvas.clientWidth || this.h !== this.canvas.clientHeight || this.dpr !== (window.devicePixelRatio || 1);
    }

    pick(x,y) {
        const caption = this.captionHits.find(p => x>=p.x && x<=p.x+p.w && y>=p.y && y<=p.y+p.h);
        return caption?.body ?? this.hits.find(p => Math.hypot(x-p.x,y-p.y) < Math.max(18,p.r*1.25))?.body;
    }
}

export function bakeSurveySky() {
    return {nebula: getNebula(), stars: spaceDust(), rocks: rocks(), sun: corona()};
}

function star(c,x,y,r,tint){
    const glow=c.createRadialGradient(x,y,0,x,y,r);
    glow.addColorStop(0,'#fffaed');glow.addColorStop(.12,tint+'e0');glow.addColorStop(.35,tint+'40');glow.addColorStop(1,tint+'00');
    c.fillStyle=glow;c.fillRect(x-r,y-r,2*r,2*r);
    polygon(c,[[x-r*1.45,y],[x-1,y-1],[x,y-r],[x+1,y-1],[x+r*1.45,y],[x+1,y+1],[x,y+r],[x-1,y+1]],tint+'bb');
}
function spaceDust(){
    const atlas=surface(1450,890), c=atlas.getContext('2d'),rng=createRandom(9231);
    for(let i=0;i<2400;i++){
        const x=rng()*atlas.width,y=rng()*atlas.height,r=rng();
        if(i%117===0)star(c,x,y,3+7*r,i%2?'#ffd9ae':'#b6dbff');
        else{c.fillStyle=i%4?'#c8d8e5':'#efbc9a';c.globalAlpha=.24+r*.65;c.fillRect(x,y,.5+r, .5+r)}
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
function corona(){
    const canvas=surface(300),c=canvas.getContext('2d'),rng=createRandom(887);c.translate(150,150);
    const glow=c.createRadialGradient(0,0,0,0,0,142);
    [[0,'#ffffe6'],[.115,'#fff9bf'],[.145,'#ffca6d'],[.20,'#ff9a3d9c'],[.42,'#e36c303e'],[1,'#d56c2100']].forEach(([v,h])=>glow.addColorStop(v,h));
    c.fillStyle=glow;c.fillRect(-150,-150,300,300);
    for(let j=0;j<360;j++){const a=rng()*TAU,b=a+.02+rng()*.34,r=21+rng()**3*61;
        c.beginPath();c.moveTo(18*Math.cos(a),18*Math.sin(a));c.quadraticCurveTo(r*Math.cos(b),r*Math.sin(b),20*Math.cos(b+.14),20*Math.sin(b+.14));
        c.strokeStyle='rgba(255,185,87,'+(.04+rng()*.19)+')';c.lineWidth=.7;c.stroke();
    }
    for(let i=0;i<850;i++){
        const a=rng()*TAU,r=19*Math.sqrt(rng());c.fillStyle=i%3?'#faad441f':'#fffcdb63';
        c.fillRect(Math.cos(a)*r,Math.sin(a)*r,1.6,1.1);
    }
    for(let i=0;i<8;i++){
        const a=i*.79+.21;c.save();c.rotate(a);
        c.beginPath();c.moveTo(19,-3);c.bezierCurveTo(45,-18,52,1,23,6);
        c.strokeStyle='#ffb55c79';c.lineWidth=1;c.stroke();c.restore();
    }
    return canvas;
}
