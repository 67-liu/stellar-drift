import {surfaceRange} from './physics.js';
import {surface, stroke, polygon, TAU} from './textures.js';

export function insideIonStorm(point) {
    const p = stormCoordinates(point);
    return p.x*p.x + p.y*p.y <= 1;
}

function stormCoordinates(point) {
    const dx = point.x - ionStorm.x, dy = point.y - ionStorm.y;
    return {x:(dx*stormCos + dy*stormSin) / ionStorm.width, y:(dy*stormCos - dx*stormSin) / ionStorm.length};
}

// In storm coordinates the front is a unit circle. On a quadratic flight path
// distance squared is quartic: testing its extrema catches even a grazing entry.
export function courseEntersIonStorm(course) {
    const start = stormCoordinates(course.start), bend = stormCoordinates(course.bend), end = stormCoordinates(course.end);
    if (Math.min(start.x,bend.x,end.x)>1 || Math.max(start.x,bend.x,end.x)<-1 ||
        Math.min(start.y,bend.y,end.y)>1 || Math.max(start.y,bend.y,end.y)<-1) return false;
    const ax = start.x - 2*bend.x + end.x, ay = start.y - 2*bend.y + end.y;
    const bx = 2*(bend.x-start.x), by = 2*(bend.y-start.y);
    const a = 2*(ax*ax+ay*ay), b = 3*(ax*bx+ay*by);
    const c = bx*bx+by*by+2*(ax*start.x+ay*start.y), d = bx*start.x+by*start.y;
    const slope = t => ((a*t+b)*t+c)*t+d;
    const insideAt = t => ((ax*t+bx)*t+start.x)**2 + ((ay*t+by)*t+start.y)**2 <= 1+1e-10;
    const cuts = [0,1], split = t => { if (t>0 && t<1) cuts.push(t); };
    if (a>1e-12) {
        const disc = b*b - 3*a*c;
        if (disc>0) { split((-b-Math.sqrt(disc))/(3*a)); split((-b+Math.sqrt(disc))/(3*a)); }
    } else if (Math.abs(b)>1e-12) split(-c/(2*b));
    cuts.sort((x,y) => x-y);
    let wasInside = insideAt(0);
    for (let i=1; i<cuts.length; i++) {
        let lo=cuts[i-1], hi=cuts[i];
        const lowSlope=slope(lo);
        // The distance derivative is monotone between these cuts, hence at most one root.
        if (lowSlope*slope(hi)<0) {
            for (let n=0; n<32; n++) {
                const mid=(lo+hi)/2;
                if (lowSlope*slope(mid)>0) lo=mid; else hi=mid;
            }
            const atTurn=insideAt((lo+hi)/2);
            if (atTurn && !wasInside) return true;
            wasInside=atTurn;
        }
        const atEnd=insideAt(cuts[i]);
        if (atEnd && !wasInside) return true;
        wasInside=atEnd;
    }
    return false;
}

function crossesStormSegment(start, end) {
    const a=stormCoordinates(start), b=stormCoordinates(end);
    const dx=b.x-a.x, dy=b.y-a.y, span=dx*dx+dy*dy;
    if (!span) return false;
    const t=Math.max(0,Math.min(1,-(a.x*dx+a.y*dy)/span));
    return (a.x+t*dx)**2 + (a.y+t*dy)**2 <= 1;
}

export function updateFlightHazards(g, previous) {
    const state = g.hazards, ship = g.ship;
    const inside = insideIonStorm(ship);
    if (!state.inStorm && (inside || crossesStormSegment(previous,ship))) {
        g.resources.hull = Math.max(0, g.resources.hull - ionStorm.damage);
        g.log('Ion front crossed · −' + ionStorm.damage + '% hull.');
    }
    state.inStorm = inside;
    if (state.impactCooldown > 0) state.impactCooldown--;
    if (state.heatCooldown > 0) state.heatCooldown--;
    const ember = g.starMap.ember;
    if (!state.heatCooldown && surfaceRange(ship, ember) < 25) {
        state.heatCooldown = 85;
        g.resources.hull = Math.max(0, g.resources.hull - 3);
        g.log('Thermal plume · −3% hull. Raise orbit.');
    }
    if (state.impactCooldown || (ship.x === previous.x && ship.y === previous.y)) return;
    const dx = ship.x - previous.x, dy = ship.y - previous.y, length2 = dx * dx + dy * dy;
    const hit = g.starMap.asteroids.some(rock => {
        const u = Math.max(0, Math.min(1, ((rock.x - previous.x) * dx + (rock.y - previous.y) * dy) / length2));
        return Math.hypot(previous.x + u * dx - rock.x, previous.y + u * dy - rock.y) < rock.size + 3;
    });
    if (hit) {
        state.impactCooldown = 75;
        g.resources.hull = Math.max(0, g.resources.hull - 2);
        g.log('Debris grazed the shield · −2% hull.');
    }
}

export const ionStorm = {x: 562, y: 420, width: 32, length: 91, angle: .51, damage: 8};
const stormCos = Math.cos(ionStorm.angle), stormSin = Math.sin(ionStorm.angle);

export function advanceFlightWeather(g) {
    const h = g.hazards, r = g.resources;
    if (h.solarTicks) h.solarTicks--;
    if (--h.nextEvent > 0) return;
    h.nextEvent = 1200 + Math.floor(Math.random() * 600);
    switch (Math.floor(Math.random() * 4)) {
        case 0: h.solarTicks = 420; g.log('Solar storm · manual thrust costs double.'); break;
        case 1: { const fuel = r.addFuel(15); g.log('Drift depot · +' + Number(fuel.toFixed(1)) + ' F.'); break; }
        case 2: r.cycle += 2; g.log('Beacon clock synchronized · +2 days.'); break;
        case 3: r.hull = Math.min(100, r.hull + 15); g.log('Repair nanites recovered.'); break;
    }
}

export function drawIonStorm(c, project, zoom, time) {
    const p = project(ionStorm), w = ionStorm.width, h = ionStorm.length;
    c.save(); c.translate(p.x, p.y); c.scale(zoom, zoom); c.rotate(ionStorm.angle);
    c.beginPath(); c.ellipse(0,0,w,h,0,0,TAU);
    c.fillStyle='#40274b79'; c.fill();
    stormSprite ??= bakeStormCloud();
    c.drawImage(stormSprite,-w*1.32,-h*1.15,w*2.64,h*2.30);
    c.beginPath(); c.ellipse(0,0,w,h,0,0,TAU);
    c.strokeStyle='#eab6baab'; c.setLineDash([5,7]); c.lineWidth=1.25; c.stroke(); c.setLineDash([]);
    c.save(); c.clip();
    for (let y=-h; y<h; y+=19) {
        stroke(c,[[-w,y+17],[w,y-16]],'#eda6d527',1.3);
    }
    c.restore();
    const pulse = .65 + .25 * Math.sin(time*1.9);
    c.globalAlpha=pulse;
    for (const side of [-1,1]) {
        const fork = [[side*8,-h*.86],[side*3,-52],[side*14,-37],[side*4,-32],
            [side*11,-15],[side*4,-9],[side*10,8],[-side*6,24],[side*2,34],[-side*9,52],[-side*6,73]];
        stroke(c,fork,side>0?'#e9a77151':'#a77bf257',4);
        stroke(c,fork,side>0?'#ffd6a5':'#e2c4ff',1.25);
        stroke(c,[[side*4,-32],[side*18,-26],[side*20,-18]],'#e5bef79e');
        stroke(c,[[-side*6,24],[-side*18,30],[-side*22,39]],'#e7b3edab');
    }
    c.restore();
}

export function labelIonStorm(c, project, zoom, width, height) {
    const p = project(ionStorm), x = p.x + 3 * zoom, y = p.y - 88 * zoom;
    if (x < 85 || x > width - 85 || y < 170 || y > height - 130) return;
    c.save(); c.font = 'bold 13px Consolas, monospace';
    const title = 'ION STORM ZONE · −'+ionStorm.damage+'% HULL', w = c.measureText(title).width + 30;
    c.fillStyle = '#24182de8'; c.strokeStyle = '#db9f9880';
    c.fillRect(x - w/2, y - 18, w, 25); c.strokeRect(x - w/2, y - 18, w, 25);
    polygon(c, [[x-w/2+8, y],[x-w/2+12,y-8],[x-w/2+16,y]], '#ffbb85');
    c.fillStyle = '#ffe1c0'; c.fillText(title, x - w/2 + 21, y);
    stroke(c, [[x,y+7],[x-9,y+21]], '#f1ad98ac'); c.restore();
}

let stormSprite;
function bakeStormCloud() {
    const canvas=surface(128,260), ctx=canvas.getContext('2d');
    const image=ctx.createImageData(128,260);
    const hash=(x,y)=>{
        const wave=Math.sin(x*127.1+y*311.7)*43758.5453;
        return wave-Math.floor(wave);
    };
    function noise(x,y) {
        const i=Math.floor(x),j=Math.floor(y);
        let u=x-i,v=y-j; u=u*u*(3-2*u); v=v*v*(3-2*v);
        return (hash(i,j)*(1-u)+hash(i+1,j)*u)*(1-v)+(hash(i,j+1)*(1-u)+hash(i+1,j+1)*u)*v;
    }
    for(let y=0;y<260;y++) for(let x=0;x<128;x++) {
        const u=(x/127-.5)*2.64,v=(y/259-.5)*2.30;
        const grain=.52*noise(u*3,v*5)+.31*noise(u*8+5,v*12)+.17*noise(u*19,v*25-3);
        const mass=Math.max(0,1.08-u*u-v*v+(.5-grain)*.5);
        const vein=Math.max(0,1-Math.abs(u+.26*Math.sin(v*7+grain*5)) * 2.5);
        const heat=vein*grain, i=(y*128+x)*4;
        image.data[i]=130+115*heat;
        image.data[i+1]=63+120*heat;
        image.data[i+2]=187+42*grain-60*heat;
        image.data[i+3]=Math.min(216,Math.pow(mass,1.15)*(49+191*grain)*(.58+.7*vein));
    }
    ctx.putImageData(image,0,0); return canvas;
}
