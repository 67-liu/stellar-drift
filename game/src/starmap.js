import {archiveYield} from './resources.js';
import {insideIonStorm} from './hazards.js';
import {createRandom, circle, stroke, text, polygon, TAU} from './textures.js';

export function quoteTransfer(from, world) {
    const dx = world.x - from.x, dy = world.y - from.y;
    const distance = Math.hypot(dx, dy);
    const length = Math.max(0, distance - world.size - 36);
    const fraction = distance ? length / distance : 0;
    const end = {x: from.x + dx * fraction, y: from.y + dy * fraction};
    const vx = end.x - from.x, vy = end.y - from.y;
    const sheltered = world.type === 'terrestrial';
    // The harbor pilot takes the first clear arc. Frontier burns take the direct arc.
    const bends = sheltered ? [-.60, .60, -1.15, 1.15] : [.14];
    let route;
    for (const bend of bends) {
        route = {start: {x: from.x, y: from.y}, end, world,
            bend: {x: from.x + vx * .5 + vy * bend, y: from.y + vy * .5 - vx * bend},
            length: 0, ion: false};
        let prior = from, inStorm = insideIonStorm(from);
        for (let i = 1; i <= 32; i++) {
            const point = transferPoint(route, i / 32), inside = insideIonStorm(point);
            if (inside && !inStorm) route.ion = true;
            route.length += Math.hypot(point.x - prior.x, point.y - prior.y);
            inStorm = inside; prior = point;
        }
        if (!route.ion) break;
    }
    route.fuel = length < 1 ? 0 : world.launchFuel + Math.ceil(route.length / 150);
    route.days = length < 1 ? 0 : Math.ceil(route.length / 175);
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
    const outbound = quoteTransfer(g.ship, g.starMap.relay);
    const home = quoteTransfer(outbound.end, g.starMap.haven);
    return {outbound, home, fuel: outbound.fuel + home.fuel, days: outbound.days + home.days};
}

export function engageTransfer(g) {
    if (!g.running || g.transfer || g.target.locked || g.hud.cardOpen || g.scanner.scanning) return;
    const route = quoteTransfer(g.ship, g.target);
    if (!route.fuel || !g.resources.canPay(route.fuel, route.days)) return;
    g.mapOpen = false;
    g.keys = {};
    g.transfer = {...route, ticks: 0, duration: Math.max(36, Math.ceil(route.length / (3.5 * g.reactor.speed)))};
    g.resources.spend(route.fuel, route.days);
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
    g.burning = false;
    g.transfer = null;
    g.log(route.world.name + ' orbit acquired.');
}

export function drawTransferCorridors(c, g, project, items) {
    const {haven, ember, relay} = g.starMap;
    const other = g.target === haven ? (relay.locked ? ember : relay) : g.target;
    const labels = [];
    for (const world of [haven, other]) {
        if (world.locked) continue;
        const route = g.transfer?.world === world ? g.transfer : quoteTransfer(g.ship, world);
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
        (safe ? (b.discovered ? 'HOME PORT' : 'SAFE REFUEL') : route.ion ? 'ION HAZARD' : b.hazard.toUpperCase());
    c.save();
    c.font = 'bold 15px Consolas, monospace';
    const w = Math.max(c.measureText(detail).width + 22,
        c.measureText(destination).width + (safe ? 28 : c.measureText(yieldText).width + 64));
    const x = Math.max(8, Math.min(width - w - 10, p.x - (safe ? w * .68 : w * .34)));
    const y = Math.min(height - 118, p.y + p.r + 23);
    const anchor = Math.max(x + 9, Math.min(x + w - 10, p.x));
    stroke(c, [[p.x, p.y+p.r+3],[anchor, y]], tint + 'b3');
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
        this.haven = this.site(1, 'Haven Prime', 'terrestrial', 254, 294, 53, '#88c8e2',
            'Ocean colony', 'Sheltered orbit', 'Colony archives', 10,
            'The harbor lights still follow the evacuation code. The port can fill your tanks or triangulate the last convoy.');
        this.ember = this.site(3, 'Ember Core', 'volcanic', 724, 468, 77, '#ff814e',
            'Volcanic', 'Ion belt / thermal', 'Colony transponder', 16,
            'A fuel vein and a buried transmitter share one power bus. Divert the next pulse into your tanks or use it to wake the relay.');
        this.relay = this.site(6, 'Void Relay', 'station', 1000, 1190, 56, '#dba87d',
            'Orbital station', 'Debris field', 'Navigation core', 16,
            'The silent array answers with a chart of the evacuation fleet. Bring its flight recorder home to Haven Prime.');
        this.relay.locked = true;
        this.celestialBodies = [
            this.haven,
            this.site(2, "Titan's Rest", 'gas-giant', 802, 214, 85, '#dfa577',
                'Gas giant', 'Shear winds', 'Helium-3', 10,
                'A refinery buoy rides the upper ammonia belt. Its tanks hold fuel and its transponder carries a deep-space route.'),
            this.ember,
            this.site(4, 'Crimson Dunes', 'desert', -267, 755, 62, '#da9773',
                'Canyon world', 'Dust storms', 'Relic alloys', 10,
                'Erosion has uncovered a navigation observatory. Its master clock still ticks beneath the ceramic vault.'),
            this.site(5, 'Cryo Veil', 'ocean', -570, -300, 72, '#7bdedb',
                'Ice world', 'Cryofracture', 'Phase crystals', 14,
                'Coherent pulses cross the frozen rift. Its crystals can extend the survey array beyond the ice.'),
            this.relay
        ];
        this.asteroids = generateAsteroidBelt(this.center);
    }

    sectorAt(x, y) {
        const distance = Math.hypot(x - this.center.x, y - this.center.y);
        return this.sectorRings.find(ring => distance <= ring.radius) ?? this.sectorRings.at(-1);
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
    const target = g.target;
    if (target.locked) return;
    const route = quoteTransfer(g.ship, target);
    const leg = (route, color, width, dash) => {
        c.beginPath();
        for (let k=0;k<=40;k++) {
            const p=plot(transferPoint(route,k/40)); if (k) c.lineTo(p.x,p.y); else c.moveTo(p.x,p.y);
        }
        const p=plot(route.world); c.lineTo(p.x,p.y);
        c.strokeStyle=color; c.lineWidth=width; c.setLineDash(dash); c.stroke();
    };
    c.save();
    if (target === g.starMap.relay) {
        leg(quoteTransfer(route.end, g.starMap.haven),'#a8d7d9af',1.5,[3,6]);
    }
    leg(route,'#ffaf533b',7,[]); leg(route,'#ffc77e',2.4,[10,4]); c.restore();
}
