import {createRandom, TAU, polygon, stroke} from './textures.js';
import {formationMember} from './ship.js';

export function resolveFleetImpacts(g, previous) {
    const h=g.hazards;
    h.impacts=h.impacts.filter(hit=>g.frameCount-hit.frame<64);
    for(const slot of [0,-1,1]){
        const from=formationMember(previous,previous.formationHeading,slot);
        const to=formationMember(g.ship,g.formationHeading,slot);
        const shield=slot===0?12:7;
        let first=null;
        for(const offset of slot===0?flagshipKeel:escortKeel) {
            const start=alongHull(from,offset),end=alongHull(to,offset);
            const movingHull=Math.hypot(end.x-start.x,end.y-start.y)>=.02;
            function test(body,planet) {
                // Sweep in the planet's current frame so its own drift is included.
                const relativeStart=planet&&body.orbit ? {x:start.x+body.orbit.vx,y:start.y+body.orbit.vy} : start;
                const t=sweepTime(relativeStart,end,body,body.size+shield);
                if(t!==null && (!first || t<first.t))first={body,planet,t,start:relativeStart,end};
            }
            for(const body of g.starMap.celestialBodies){
                // The plotted approach and the scan orbit pass above their target's surface.
                if(body.type==='station'||body===previous.orbitTarget)continue;
                test(body,true);
            }
            if(movingHull)for(const rock of g.starMap.asteroids)test(rock,false);
        }
        if(!first)continue;
        const {body,planet,t,start,end}=first;
        let nx=start.x+(end.x-start.x)*t-body.x,ny=start.y+(end.y-start.y)*t-body.y;
        const norm=Math.hypot(nx,ny);
        if(norm){nx/=norm;ny/=norm;}else{nx=-Math.cos(g.ship.angle);ny=-Math.sin(g.ship.angle);}
        const speed=Math.max(0,-(end.x-start.x)*nx-(end.y-start.y)*ny);
        if(planet && !slot && !previous.assisted){
            g.ship.x=body.x+nx*(body.size+shield+.2)-(end.x-to.x);
            g.ship.y=body.y+ny*(body.size+shield+.2)-(end.y-to.y);
            const velocity=(g.ship.vx-(body.orbit?.vx??0))*nx+(g.ship.vy-(body.orbit?.vy??0))*ny;
            // A rotating bow can strike even when the center of mass is stationary.
            const impulse=Math.max(0,.48*speed-velocity);
            g.ship.vx+=impulse*nx;g.ship.vy+=impulse*ny;
        }
        if(speed<.34)continue;
        const type=planet?'planet':'debris';
        const key=type+slot;
        if(g.frameCount<(h.nextImpact[key]??0))continue;
        h.nextImpact[key]=g.frameCount+76;
        const cost=planet?Math.min(7,2+Math.ceil(speed*.4)):2;
        // One cluster of debris can light up multiple shields, but bills the hull once.
        const damage=g.frameCount>=h.damageAfter[type]?cost:0;
        if(damage){h.damageAfter[type]=g.frameCount+75;g.resources.hull=Math.max(0,g.resources.hull-damage);}
        const hit={x:body.x+nx*body.size,y:body.y+ny*body.size,nx,ny,slot,type,damage,
            frame:g.frameCount,body:planet?body.name:'Belt debris',speed};
        hit.shards=sparkFan(hit);
        if(h.impacts.length>=8)h.impacts.shift();
        h.impacts.push(hit);
        if(damage){
            h.notice=hit;
            g.audio.playImpact(planet,speed);
            g.hudDirty=true;
        }
    }
}

const flagshipKeel=[46,0,-38], escortKeel=[17,-12];
function alongHull(pose,offset) {
    return {x:pose.x+offset*Math.cos(pose.angle),y:pose.y+offset*Math.sin(pose.angle)};
}

function sweepTime(a,b,body,r) {
    if(body.x+r<Math.min(a.x,b.x)||body.x-r>Math.max(a.x,b.x)||
       body.y+r<Math.min(a.y,b.y)||body.y-r>Math.max(a.y,b.y))return null;
    const dx=b.x-a.x,dy=b.y-a.y,ox=a.x-body.x,oy=a.y-body.y;
    const cc=ox*ox+oy*oy-r*r, dot=ox*dx+oy*dy;
    if(cc<=0)return dot<0?0:null;
    const aa=dx*dx+dy*dy, disc=dot*dot-aa*cc;
    if(dot>=0||disc<0||!aa)return null;
    const t=(-dot-Math.sqrt(disc))/aa;
    return t>=0 && t<=1?t:null;
}

function sparkFan(hit) {
    const random=createRandom(hit.frame*367+Math.round(hit.x)*71+hit.slot);
    return Array.from({length:hit.type==='debris'?22:15},()=>{
        const a=Math.atan2(hit.ny,hit.nx)+(random()-.5)*2.9;
        const speed=.9+random()*(3+Math.min(5,hit.speed)*.44);
        return {vx:Math.cos(a)*speed,vy:Math.sin(a)*speed,spin:random()*TAU,size:.8+random()*2.3};
    });
}

export function drawFleetImpacts(c,g,project,zoom) {
    for(const hit of g.hazards.impacts){
        const age=g.frameCount-hit.frame,f=age/64,p=project(hit);
        const planet=hit.type==='planet', hot=planet?'#9df6ee':'#ffcc89';
        c.save();c.translate(p.x,p.y);c.scale(zoom,zoom);
        const direction=Math.atan2(hit.ny,hit.nx);
        c.globalAlpha=Math.max(0,1-f);
        if(age<21){
            const r=6+age*.85,flash=c.createRadialGradient(0,0,0,0,0,r);
            flash.addColorStop(0,'#fff9df');flash.addColorStop(.22,hot+'c9');flash.addColorStop(1,hot+'00');
            c.fillStyle=flash;c.fillRect(-r,-r,2*r,2*r);
        }
        for(const bit of hit.shards){
            const travel=age/(1+.022*age), x=bit.vx*travel,y=bit.vy*travel;
            stroke(c,[[x-bit.vx*2.1,y-bit.vy*2.1],[x,y]],hot,bit.size*.78);
            if(!planet&&bit.size>1.8){
                c.save();c.translate(x,y);c.rotate(bit.spin+age*.09);
                polygon(c,[[-bit.size,-1],[0,-bit.size],[bit.size,1],[0,bit.size]],'#bd9171','#e7c19e');c.restore();
            }
        }
        // The planetary contact spreads sideways as an atmospheric pressure wave.
        if(planet){
            c.save();c.rotate(direction);c.beginPath();c.ellipse(0,0,4+f*8,8+f*60,0,-1.52,1.52);
            c.strokeStyle='#c0fcf2';c.lineWidth=3*(1-f)+.5;c.stroke();c.restore();
        }
        c.restore();
        const member=formationMember(g.ship,g.formationHeading,hit.slot), screen=project(member);
        const rx=(hit.slot?30:67)*zoom, ry=(hit.slot?17:36)*zoom;
        const bearing=direction+Math.PI-member.angle;
        const a=Math.atan2(Math.sin(bearing)/ry,Math.cos(bearing)/rx);
        c.save();c.translate(screen.x,screen.y);c.rotate(member.angle);c.globalAlpha=(1-f)**1.45;
        const shell=(margin,lo,hi,ink,line)=>{
            c.beginPath();c.ellipse(0,0,rx+margin,ry+margin,0,lo,hi);c.strokeStyle=ink;c.lineWidth=line;c.stroke();
        };
        shell(3+f*8,a-1.0,a+1.0,'#78d9e777',5);
        shell(1+f*4,a-.87,a+.87,planet?'#cdfff1':'#c5f4ff',2.3);
        for(let i=-3;i<=3;i++){
            const k=a+i*.19,z=(Math.abs(i)%2)*.075;
            shell(7+z*30+f*7,k-.065,k+.065,'#a1e9eea0',1.45);
        }
        c.restore();
    }
}
