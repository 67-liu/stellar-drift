import {bindSolarOrbits, orbitPosition} from './orbits.js';
import {courseEntersIonStorm} from './hazards.js';
import {createRandom, circle, stroke, TAU} from './textures.js';

export function quoteTransfer(from, world, approach = 'cut', speed = 1, departureIn = 0) {
    const now = orbitPosition(world, departureIn);
    let route = courseTo(from, world, now, approach);
    const duration = route.fuel ? Math.max(36, Math.ceil(route.length / (6.6 * speed))) : 0;
    if (duration && world.orbit) {
        route = courseTo(from, world, orbitPosition(world, departureIn + duration), approach);
    }
    route.duration = duration;
    return route;
}

function courseTo(from, world, arrival, approach) {
    const dx = arrival.x - from.x, dy = arrival.y - from.y;
    const distance = Math.hypot(dx, dy);
    const length = Math.max(0, distance - world.size - 36);
    const fraction = distance ? length / distance : 0;
    const end = {x: from.x + dx * fraction, y: from.y + dy * fraction};
    const vx = end.x - from.x, vy = end.y - from.y;
    const port = world.type === 'terrestrial';
    // The harbor pilot takes the first clear arc. Frontier burns take the direct arc.
    const bends = port ? [-.60, .60, -1.15, 1.15] : [.14];
    if (!port && approach === 'skirt') bends.push(-.65, .65, -1.05, 1.05, -1.65, 1.65);
    let route, first;
    for (const bend of bends) {
        route = {start: {x: from.x, y: from.y}, end, world, arrival,
            bend: {x: from.x + vx * .5 + vy * bend, y: from.y + vy * .5 - vx * bend},
            length: 0, ion: false, skirted: false};
        route.ion = courseEntersIonStorm(route);
        let prior = from;
        for (let i = 1; i <= 32; i++) {
            const point = transferPoint(route, i / 32);
            route.length += Math.hypot(point.x - prior.x, point.y - prior.y);
            prior = point;
        }
        first ??= route;
        if (!route.ion) break;
    }
    if (route.ion) route = first;
    route.skirted = !port && route !== first && !route.ion;
    // A screened approach adds a correction burn and one day coasting outside the front.
    route.fuel = length < 1 ? 0 : world.launchFuel + Math.ceil(route.length / 300) + (route.skirted ? 2 : 0);
    route.days = length < 1 ? 0 : Math.ceil(route.length / 410) + (route.skirted ? 1 : 0);
    route.wakeSaving=from.wakeChart&&route.ion&&route.fuel>=4?4:0;
    route.fuel-=route.wakeSaving;
    return route;
}

export function transferPoint(route, t) {
    const s = 1 - t;
    return {
        x: s*s*route.start.x + 2*s*t*route.bend.x + t*t*route.end.x,
        y: s*s*route.start.y + 2*s*t*route.bend.y + t*t*route.end.y
    };
}

export function relayBudget(g) {
    const outbound = quoteTransfer(g.ship, g.starMap.relay, g.approach, g.reactor.speed);
    const home = quoteTransfer({...outbound.end,wakeChart:g.ship.wakeChart&&!outbound.wakeSaving}, g.starMap.haven, g.approach, g.reactor.speed, outbound.duration);
    return {outbound, home, fuel: outbound.fuel + home.fuel, days: outbound.days + home.days};
}

export function engageTransfer(g) {
    if (!g.running || g.transfer || g.target.locked || g.hud.cardOpen || g.scanner.scanning) return;
    const route = quoteTransfer(g.ship, g.target, g.approach, g.reactor.speed);
    if (!route.fuel || !g.resources.canPay(route.fuel, route.days)) return;
    g.mapOpen = false;
    g.keys = {};
    g.ship.mooredTo = null;
    g.transfer = {...route, ticks: 0};
    g.resources.spend(route.fuel, route.days);
    if(route.wakeSaving){
        g.ship.wakeChart=false;g.modules=g.modules.filter(name=>name!=='LEE CHART · 4 F');
        g.log('Lee chart used · 4 fuel saved on the ion crossing.');
    }
    g.resources.burns.push({site: g.target.name, fuel: route.fuel, days: route.days});
    g.log(g.target.name + ' burn committed · ' + route.fuel + ' F / ' + route.days + 'd.');
}

export function advanceTransfer(g) {
    const route = g.transfer, ship = g.ship;
    const progress = Math.min(1, ++route.ticks / route.duration);
    const position = transferPoint(route, progress * progress * (3 - 2 * progress));
    ship.vx = position.x - ship.x;
    ship.vy = position.y - ship.y;
    ship.angle = Math.atan2(ship.vy, ship.vx);
    ship.turn = 0;
    Object.assign(ship, position);
    g.overload = false;
    g.burning = progress < .84;
    if (progress < 1) return;
    ship.vx = ship.vy = 0;
    ship.mooredTo = route.world.orbit ? route.world : null;
    g.burning = false;
    g.transfer = null;
    g.log(route.world.name + ' orbit acquired.');
}

export function flightCourses(g) {
    if (g.transfer) {
        const leg=g.transfer, progress=leg.ticks/leg.duration, u=progress*progress*(3-2*progress);
        return [{...leg, start:g.ship, bend:{x:leg.bend.x+(leg.end.x-leg.bend.x)*u,y:leg.bend.y+(leg.end.y-leg.bend.y)*u}}];
    }
    if (g.target.locked) return [];
    const leg=quoteTransfer(g.ship,g.target,g.approach,g.reactor.speed);
    if (!leg.length) return [];
    if (leg.ion || leg.skirted) {
        // Near launch the sheltered port is a genuine alternative to the frontier destination.
        const haven=g.starMap.haven;
        if (g.target!==haven && Math.hypot(g.ship.x-haven.x,g.ship.y-haven.y)<560) {
            const refuge=quoteTransfer(g.ship,haven,'cut',g.reactor.speed);
            if (refuge.fuel && !refuge.ion) return [leg,refuge];
        }
        const other=quoteTransfer(g.ship,g.target,leg.skirted?'cut':'skirt',g.reactor.speed);
        if (other.skirted || (leg.skirted && other.ion)) return [leg,other];
    }
    return [leg];
}

export function drawFlightCourses(c, courses, project, home) {
    if (!courses.length) return;
    const trace = (leg, ink, width, dash) => {
        const start=project(leg.start), bend=project(leg.bend), tip=project(leg.end);
        c.beginPath(); c.moveTo(start.x,start.y); c.quadraticCurveTo(bend.x,bend.y,tip.x,tip.y);
        c.strokeStyle=ink; c.lineWidth=width; c.setLineDash(dash); c.stroke();
    };
    const [leg,other]=courses;
    c.save();
    if(other){
        const ink=other.ion?'#dab08580':'#9bddcdb5';
        trace(other,ink,1.35,[3,6]);
        if(other.world!==leg.world){
            const arrival=project(other.end);
            circle(c,arrival.x,arrival.y,3,ink,1);
        }
    }
    const tint=leg.echo || (leg.world===home && !leg.ion) ? '#9ad5c8' : '#e6bd88';
    trace(leg,tint,1.65,[9,6]);c.setLineDash([]);
    const tip=project(leg.end);circle(c,tip.x,tip.y,3.5,tint,1.3);
    c.restore();
}

export function generateAsteroidBelt(center) {
    const random = createRandom(3374);
    return Array.from({length: 185}, () => {
        const angle = random() * Math.PI * 2;
        const radius = 542 + (random() + random() - 1) * 105;
        return {
            x: center.x + Math.cos(angle) * radius, y: center.y + Math.sin(angle) * radius,
            size: 1.5 + 7 * random() ** 2, rotation: random() * 6.28,
            spin: (random() - .5) * .24, shape: Math.floor(random() * 8)
        };
    });
}

export class StarMap {
    constructor() {
        this.center = {x: -14, y: 736, size: 54, type: 'star'};
        this.sectorRings = [
            {radius: 560, label: 'Inner Ring', yield: 1, risk: 'SAFE'},
            {radius: 1580, label: 'Amber Frontier', yield: 2, risk: 'HAZARD'},
            {radius: 2700, label: 'Deep Void', yield: 4, risk: 'ANCIENT SIGNAL'}
        ];
        this.haven = this.site(1, 'Haven Prime', 'terrestrial', 254, 294, 80, '#88c8e2',
            'Ocean colony', 'Sheltered orbit', 'Colony archives', 10,
            'The harbor lights still follow the evacuation code. The port can fill your tanks or triangulate the last convoy.');
        this.ember = this.site(3, 'Ember Core', 'volcanic', 1238, 648, 95, '#ff814e',
            'Volcanic', 'Ion belt / thermal', 'Colony transponder', 16,
            'A fuel vein and a buried transmitter share one power bus. Divert the next pulse into your tanks or use it to wake the relay.');
        this.relay = this.site(6, 'Void Relay', 'station', 1746, 2086, 56, '#dba87d',
            'Orbital station', 'Debris field', 'Navigation core', 16,
            'The silent array answers with a chart of the evacuation fleet. Bring its flight recorder home to Haven Prime.');
        this.relay.locked = true;
        this.track = [];
        this.forecastSeconds = 0;
        this.relayPlan = null;
        this.celestialBodies = [
            this.haven,
            this.site(2, "Titan's Rest", 'gas-giant', 1180, -185, 104, '#dfa577',
                'Gas giant', 'Shear winds', 'Helium-3', 10,
                'A refinery buoy rides the upper ammonia belt. Its tanks hold fuel and its transponder carries a deep-space route.'),
            this.ember,
            this.site(4, 'Crimson Dunes', 'desert', -788, 1216, 74, '#da9773',
                'Canyon world', 'Dust storms', 'Relic alloys', 10,
                'Erosion has uncovered a navigation observatory. Its master clock still ticks beneath the ceramic vault.'),
            this.site(5, 'Cryo Veil', 'ocean', -1394, -894, 86, '#7bdedb',
                'Ice world', 'Cryofracture', 'Phase crystals', 14,
                'Coherent pulses cross the frozen rift. Its crystals can extend the survey array beyond the ice.'),
            this.relay
        ];
        this.asteroids = generateAsteroidBelt(this.center);
        bindSolarOrbits(this);
    }

    sectorAt(x, y) {
        const distance = Math.hypot(x - this.center.x, y - this.center.y);
        return this.sectorRings.find(ring => distance <= ring.radius) ?? this.sectorRings.at(-1);
    }

    recordPosition(ship) {
        const last = this.track.at(-1);
        if (last && Math.hypot(last.x - ship.x, last.y - ship.y) < 18) return;
        if (this.track.length >= 512) this.track = this.track.filter((_, i) => i % 2 === 0);
        this.track.push({x: ship.x, y: ship.y});
    }

    openRelay(g) {
        if (!this.relay.locked) return;
        this.relay.locked = false;
        g.modules.push('RELAY KEY');
        this.relayPlan = {...relayBudget(g), available: Math.floor(g.resources.fuel), daysAvailable: g.resources.cycle};
    }

    site(id, name, type, x, y, size, color, classification, hazard, value, launchFuel, discovery) {
        const sector = this.sectorAt(x, y);
        return {id, name, type, x, y, size, color, classification, hazard, value, launchFuel, discovery,
            sector: sector.label, yield: sector.yield, locked: false, discovered: false};
    }
}

export function projectSector(point, center, origin, radius, rings) {
    const dx = point.x - center.x, dy = point.y - center.y;
    const distance = Math.hypot(dx, dy);
    if (!distance) return {...origin};
    const [inner, frontier, deep] = rings;
    let r;
    if (distance <= inner.radius) r = .42 * distance / inner.radius;
    else if (distance <= frontier.radius) r = .42 + .30 * (distance - inner.radius) / (frontier.radius - inner.radius);
    else r = .72 + .28 * Math.min(1, (distance - frontier.radius) / (deep.radius - frontier.radius));
    return {x: origin.x + dx / distance * radius * r, y: origin.y + dy / distance * radius * r};
}

export function drawOrbitForecast(c, map, project, selected, scale) {
    const hits = [], seconds = map.forecastSeconds;
    if (!seconds) return hits;
    c.save();
    for (const body of map.celestialBodies) {
        if (!body.orbit) continue;
        const color = body === selected ? '#ffe1a5' : '#a9d6d2';
        c.strokeStyle=color; c.globalAlpha=body===selected?.86:.57;
        c.lineWidth=body===selected?1.8:1; c.setLineDash([3,4]); c.beginPath();
        let point;
        for (let i=0;i<=20;i++) {
            point=project(orbitPosition(body,seconds*60*i/20));
            if(i===0)c.moveTo(point.x,point.y); else c.lineTo(point.x,point.y);
        }
        c.stroke(); c.setLineDash([]);
        const r=Math.max(4,7*scale);
        circle(c,point.x,point.y,r,color,1.4);
        hits.push({...point,r,body});
    }
    c.restore(); return hits;
}

export function drawSectorRings(c, origin, radius) {
    const {x,y} = origin, fractions = [.42,.72,1], colors = ['#98dbd2','#ebba89','#c0ace7'];
    c.save();
    for (let i = 2; i >= 0; i--) {
        const r = radius * fractions[i], tint = colors[i];
        c.beginPath(); c.arc(x,y,r,0,TAU);
        if (i) c.arc(x,y,radius*fractions[i-1],0,TAU,true);
        c.fillStyle=tint+'0b'; c.fill();
        circle(c,x,y,r,tint+'92',1.1);
        c.setLineDash([2,7]); circle(c,x,y,r+3,tint+'4a'); c.setLineDash([]);
        for (let k = 0; k < 80; k++) {
            const a = k*TAU/80, dx = Math.cos(a), dy = Math.sin(a), tick = k%5 ? 2 : 6;
            stroke(c,[[x+(r-tick)*dx,y+(r-tick)*dy],[x+r*dx,y+r*dy]],tint+'56');
        }
    }
    for(let k=0;k<4;k++){
        const a=k*TAU/4-Math.PI/2, dx=Math.cos(a), dy=Math.sin(a);
        c.setLineDash([2,7]); stroke(c,[[x,y],[x+dx*radius,y+dy*radius]],'#b0bdcb49'); c.setLineDash([]);
    }
    c.restore();
}

export function drawAtlasCourse(c, g, plot) {
    c.save();
    const path = (points, color, width, dash) => {
        c.beginPath();
        points.forEach((point, index) => {
            const p = plot(point);
            if (index === 0) c.moveTo(p.x, p.y); else c.lineTo(p.x, p.y);
        });
        c.strokeStyle = color; c.lineWidth = width; c.setLineDash(dash); c.stroke();
    };
    const plotLeg = (route, color, width) => {
        const samples = Array.from({length: 41}, (_, i) => transferPoint(route, i / 40));
        path([...samples, route.arrival], color, width, [8, 5]);
    };
    // The amber plot is the navigator's proposal. The mint trace uses recorded ship positions.
    const chart = g.starMap;
    const filed = !g.running && g.resources.delivered && chart.relayPlan;
    if (filed) {
        plotLeg(filed.outbound, '#efb272', 2.2);
        plotLeg(filed.home, '#efb272', 2.2);
    } else if (g.running && !g.target.locked) {
        const route = quoteTransfer(g.ship, g.target, g.approach, g.reactor.speed);
        if (g.target === chart.relay) plotLeg(relayBudget(g).home, '#daae868c', 1.8);
        plotLeg(route, '#ffc77e', 3);
    }
    if (chart.track.length > 1) {
        const points = [...chart.track, g.ship];
        c.lineJoin = 'round'; c.lineCap = 'round';
        path(points, '#0a1d32', 5.5, []);
        path(points, '#91e0d8', 2.7, []);
        if (filed) {
            const relay = plot(chart.relay);
            circle(c,relay.x,relay.y,31,'#efb476',1.8);
        }
    }
    c.restore();
}
