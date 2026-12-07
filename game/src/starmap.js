import {archiveYield} from './resources.js';
import {bindSolarOrbits, orbitPosition} from './orbits.js';
import {courseEntersIonStorm} from './hazards.js';
import {createRandom, circle, stroke, text, polygon, TAU} from './textures.js';

export function quoteTransfer(from, world, approach = 'cut', speed = 1, departureIn = 0) {
    const now = orbitPosition(world, departureIn);
    let route = courseTo(from, world, now, approach);
    const duration = route.fuel ? Math.max(36, Math.ceil(route.length / (3.5 * speed))) : 0;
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
    route.fuel = length < 1 ? 0 : world.launchFuel + Math.ceil(route.length / 150) + (route.skirted ? 2 : 0);
    route.days = length < 1 ? 0 : Math.ceil(route.length / 175) + (route.skirted ? 1 : 0);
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

export function drawTransferCorridors(c, g, project, items) {
    const {haven, ember, relay} = g.starMap;
    const other = g.target === haven ? (relay.locked ? ember : relay) : g.target;
    const labels = [];
    if(g.transfer?.echo) {
        const r=g.transfer,a=project(r.start),b=project(r.bend),z=project(r.end);
        c.save();c.strokeStyle='#92e4de';c.lineWidth=2;c.setLineDash([8,6]);c.beginPath();
        c.moveTo(a.x,a.y);c.quadraticCurveTo(b.x,b.y,z.x,z.y);c.stroke();c.setLineDash([]);
        circle(c,z.x,z.y,13,'#91e1dc',2);text(c,'8d / LIGHT INTERCEPT',z.x+16,z.y+3,'#baf1e4',12);c.restore();
        return labels;
    }
    for (const world of [haven, other]) {
        if (world.locked) continue;
        const route = g.transfer?.world === world ? g.transfer : quoteTransfer(g.ship, world, g.approach, g.reactor.speed);
        const p = items.find(item => item.body === world);
        if (!route.length) continue;
        const start = project(route.start), bend = project(route.bend), end = project(route.end);
        const safe = world === haven && !route.ion, tint = safe ? '#8ffff0' : '#ffb870';
        c.save();
        c.beginPath(); c.moveTo(start.x, start.y); c.quadraticCurveTo(bend.x, bend.y, end.x, end.y);
        c.lineWidth = 6; c.strokeStyle = '#08111fb3'; c.stroke();
        c.lineWidth = 2.7; c.strokeStyle = tint; c.setLineDash(safe ? [7, 6] : [13, 6]); c.stroke();
        c.setLineDash([3, 4]);
        stroke(c, [[end.x,end.y],[p.x,p.y]], tint + 'c9', 1.6);
        c.setLineDash([]);
        circle(c, end.x, end.y, 3.5, tint, 1.5);
        if (route.length > 52) {
            const mark = project(transferPoint(route, .62)), next = project(transferPoint(route, .65));
            c.translate(mark.x, mark.y); c.rotate(Math.atan2(next.y-mark.y, next.x-mark.x));
            polygon(c, [[-5,-4],[5,0],[-5,4],[-2,0]], tint);
        }
        c.restore();
        labels.push({p, route, safe, tint});
    }
    return labels;
}

export function drawRouteCaption(c, label, width, height) {
    const {p, route, safe, tint} = label, b = p.body;
    if (p.x < p.r || p.x > width - p.r / 3 || p.y < 96 || p.y > height - 85) return;
    const yieldText = b.discovered ? 'CHARTED' : archiveYield(b) + 'x ARCHIVE';
    const destination = b.name.toUpperCase();
    const detail = route.fuel + ' F · ' + route.days + 'd · ' +
        (safe ? (b.discovered ? 'HOME PORT' : 'SAFE REFUEL') : route.skirted ? 'SKIRT ION FRONT' : route.ion ? 'ION HAZARD' : b.hazard.toUpperCase());
    c.save();
    c.font = 'bold 15px Consolas, monospace';
    const w = Math.max(c.measureText(detail).width + 22,
        c.measureText(destination).width + (safe ? 28 : c.measureText(yieldText).width + 64));
    const beside = safe && p.x - p.r > w - 36;
    const lowerLimb = beside && p.x - p.r < w + 12;
    const x = Math.max(12, Math.min(width - w - 10, beside ? p.x - p.r - w - 13 : p.x - w * .34));
    const y = Math.min(height - 118, lowerLimb ? p.y + p.r*.53 : beside ? p.y - 6 : p.y + p.r + 23);
    const anchor = Math.max(x + 9, Math.min(x + w - 10, p.x));
    if (beside) stroke(c, [[p.x - p.r*(lowerLimb ? .74 : 1)-2, p.y+(lowerLimb ? p.r*.66 : 7)],[x+w, y+15]], tint + 'b3');
    else stroke(c, [[p.x, p.y+p.r+3],[anchor, y]], tint + 'b3');
    c.fillStyle = '#0b1524ef'; c.fillRect(x, y, w, 51);
    c.strokeStyle = tint + '81'; c.strokeRect(x + .5, y + .5, w - 1, 50);
    c.fillStyle = tint; c.fillRect(x, y, 3, 51);
    c.font = 'bold 18px Consolas, monospace'; c.fillStyle = '#f1f3e9';
    c.fillText(destination, x + 10, y + 22);
    if (!safe) {
        c.font = 'bold 14px Consolas, monospace'; c.fillStyle = tint; c.textAlign = 'right';
        c.fillText(yieldText, x + w - 9, y + 21);
    }
    c.textAlign = 'left'; c.font = 'bold 15px Consolas, monospace'; c.fillStyle = tint;
    c.fillText(detail, x + 10, y + 41); c.restore();
    return {x, y, w, h:51, body:b};
}

export function generateAsteroidBelt(center) {
    const random = createRandom(3374);
    return Array.from({length: 185}, () => {
        const angle = random() * Math.PI * 2;
        const radius = 413 + (random() + random() - 1) * 91;
        return {
            x: center.x + Math.cos(angle) * radius, y: center.y + Math.sin(angle) * radius,
            size: 1.5 + 7 * random() ** 2, rotation: random() * 6.28,
            spin: (random() - .5) * .24, shape: Math.floor(random() * 8)
        };
    });
}

export class StarMap {
    constructor() {
        this.center = {x: 120, y: 515};
        this.sectorRings = [
            {radius: 280, label: 'Inner Ring', yield: 1, risk: 'SAFE'},
            {radius: 790, label: 'Amber Frontier', yield: 2, risk: 'HAZARD'},
            {radius: 1350, label: 'Deep Void', yield: 4, risk: 'ANCIENT SIGNAL'}
        ];
        this.haven = this.site(1, 'Haven Prime', 'terrestrial', 254, 294, 80, '#88c8e2',
            'Ocean colony', 'Sheltered orbit', 'Colony archives', 10,
            'The harbor lights still follow the evacuation code. The port can fill your tanks or triangulate the last convoy.');
        this.ember = this.site(3, 'Ember Core', 'volcanic', 746, 471, 95, '#ff814e',
            'Volcanic', 'Ion belt / thermal', 'Colony transponder', 16,
            'A fuel vein and a buried transmitter share one power bus. Divert the next pulse into your tanks or use it to wake the relay.');
        this.relay = this.site(6, 'Void Relay', 'station', 1000, 1190, 56, '#dba87d',
            'Orbital station', 'Debris field', 'Navigation core', 16,
            'The silent array answers with a chart of the evacuation fleet. Bring its flight recorder home to Haven Prime.');
        this.relay.locked = true;
        this.track = [];
        this.forecastSeconds = 0;
        this.relayPlan = null;
        this.celestialBodies = [
            this.haven,
            this.site(2, "Titan's Rest", 'gas-giant', 802, 214, 104, '#dfa577',
                'Gas giant', 'Shear winds', 'Helium-3', 10,
                'A refinery buoy rides the upper ammonia belt. Its tanks hold fuel and its transponder carries a deep-space route.'),
            this.ember,
            this.site(4, 'Crimson Dunes', 'desert', -267, 755, 74, '#da9773',
                'Canyon world', 'Dust storms', 'Relic alloys', 10,
                'Erosion has uncovered a navigation observatory. Its master clock still ticks beneath the ceramic vault.'),
            this.site(5, 'Cryo Veil', 'ocean', -570, -300, 86, '#7bdedb',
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
        if(body===selected)text(c,'+'+seconds+' s',point.x+r+4,point.y-3,color,12);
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

export function labelSectorYields(c, origin, radius, sectors) {
    const angles = [Math.PI*.96, Math.PI*1.14, Math.PI*1.305];
    for (const [i, sector] of sectors.entries()) {
        const r = radius * [.42,.72,1][i], a = angles[i];
        const x = origin.x + Math.cos(a)*r, y = origin.y + Math.sin(a)*r;
        const label = sector.yield + 'x ' + sector.risk;
        c.save(); c.font='bold 18px Consolas, monospace';
        const width = Math.max(c.measureText(label).width + 21, 114);
        const end = x - 14, top = y - 31;
        const tint = ['#a2e1d7','#ffbb83','#d1bcff'][i];
        stroke(c,[[x,y],[end,y-6],[end-12,y-6]],tint+'b0');
        c.fillStyle = '#0c1525f0'; c.fillRect(end-width,top,width,42);
        c.fillStyle = tint; c.fillRect(end-width,top,2,42);
        text(c,sector.label.toUpperCase(),end-width+8,top+14,tint,12);
        c.font='bold 18px Consolas, monospace'; c.fillStyle='#f0efea';
        c.fillText(label,end-width+8,top+34); c.restore();
    }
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
