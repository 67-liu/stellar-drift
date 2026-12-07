import {resolveFleetImpacts} from './impacts.js';
import {surfaceRange} from './physics.js';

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
    if (state.heatCooldown > 0) state.heatCooldown--;
    const ember = g.starMap.ember;
    if (!state.heatCooldown && surfaceRange(ship, ember) < 25) {
        state.heatCooldown = 85;
        g.resources.hull = Math.max(0, g.resources.hull - 3);
        g.log('Thermal plume · −3% hull. Raise orbit.');
    }
    resolveFleetImpacts(g,previous);
}

export const ionStorm = {x: 780, y: 490, width: 55, length: 151, angle: .51, damage: 8};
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
