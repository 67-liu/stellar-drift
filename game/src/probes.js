import {advanceRescueProbe} from './echo.js';
import {polygon, circle, stroke} from './textures.js';

export function locateSalvageSites(map) {
    // Mark real belt rocks so each fuel pod has a fixed, once-only salvage site.
    const anchors = [[491, 555], [330, 845], [-262, 430], [-118, 162]];
    const sites = anchors.map(([x, y]) => {
        const near = map.asteroids.reduce((a, b) => Math.hypot(a.x-x, a.y-y) < Math.hypot(b.x-x, b.y-y) ? a : b);
        return {x: near.x + 8, y: near.y + 4, cargo: 'fuel', recovered: false};
    });
    for (const world of map.celestialBodies.filter(b => b.type === 'ocean' || b.type === 'desert' || b.type === 'gas-giant')) {
        sites.push({get x() {return world.x - world.size - 70;}, get y() {return world.y + 64;}, cargo: 'data', recovered: false});
    }
    return sites;
}

export class ReconProbes {
    constructor(map) {
        this.sites = locateSalvageSites(map);
        this.data = 0;
        this.active = null;
    }

    nearest(ship) {
        const range = p => Math.hypot(p.x - ship.x, p.y - ship.y);
        return this.sites.filter(p => !p.recovered && range(p) <= 380).sort((a, b) => range(a) - range(b))[0];
    }

    launch(g) {
        if (this.active || !g.running || g.transfer || g.mapOpen || g.hud.cardOpen || g.scanner.scanning) return;
        const target = this.nearest(g.ship);
        if (!target) return;
        this.active = {x: g.ship.x, y: g.ship.y, target, phase: 'outbound', ticks: 0, relay: null};
    }

    advance(g) {
        const p = this.active;
        if (!p) return;
        if (p.rescue) return advanceRescueProbe(g,p);
        if (p.phase === 'extracting') {
            p.x = p.target.x - 58;
            p.y = p.target.y - 27;
            p.ticks++;
            if (p.ticks === 18) {
                p.target.recovered = true;
                if (p.target.cargo === 'fuel') {
                    const received = g.resources.addFuel(8);
                    p.relay = 'PROBE +' + Number(received.toFixed(1)) + ' FUEL';
                    g.log('Wreck fuel transferred · +' + Number(received.toFixed(1)) + ' F.');
                } else {
                    this.data++;
                    p.relay = 'PROBE +1 DATA';
                    g.log('Buoy recovered · scan reach +12 km.');
                }
            }
            if (p.ticks >= 96) p.phase = 'returning';
            return;
        }
        const returning = p.phase === 'returning';
        const dest = returning ? g.ship : {x: p.target.x - 58, y: p.target.y - 27};
        const dx = dest.x - p.x, dy = dest.y - p.y, distance = Math.hypot(dx, dy);
        const speed = returning ? 22 : 8;
        if (distance > speed) {
            p.x += speed * dx / distance;
            p.y += speed * dy / distance;
        } else if (returning) {
            this.active = null;
        } else {
            Object.assign(p, dest);
            p.phase = 'extracting';
        }
    }
}

export function drawReconProbe(c, probes, project, time, fleet) {
    const active = probes.active;
    for (const site of probes.sites) {
        if (site.recovered && site !== active?.target) continue;
        const p = project(site), isTarget = active?.target === site;
        const tint = site.cargo === 'fuel' ? '#ffcd88' : '#98eee5';
        if (isTarget) {
            const aura = c.createRadialGradient(p.x, p.y, 1, p.x, p.y, 24);
            aura.addColorStop(0, '#ffd59a9c'); aura.addColorStop(1, '#ffaf5200');
            c.fillStyle = aura; c.fillRect(p.x-24,p.y-24,48,48);
        }
        c.save(); c.translate(p.x,p.y); c.rotate(-.48); c.scale(isTarget?1.4:.8,isTarget?1.4:.8);
        polygon(c,[[-8,-4],[3,-5],[8,-2],[7,4],[-4,5],[-9,2]],'#6b574e',tint);
        if (isTarget) {
            polygon(c,[[-8,-4],[-15,-10],[-10,-11],[-4,-5]],'#755e54','#e3bd89');
            polygon(c,[[3,4],[8,10],[15,8],[8,3]],'#5a5661','#c2af96');
        }
        c.fillStyle='#ffddaa'; c.fillRect(-3,-4,2,8); c.fillRect(2,-4,2,7);
        c.restore();
    }
    if (!active) return;
    const p = project(active), goal = active.phase==='returning' ? project(fleet) : project(active.target);
    c.save();
    if (active.phase === 'extracting') {
        const beam = c.createLinearGradient(p.x,p.y,goal.x,goal.y);
        beam.addColorStop(0,'#87f4f2b0'); beam.addColorStop(1,'#ffe1a6');
        stroke(c,[[p.x,p.y],[goal.x,goal.y]],'#a4ffff35',7);
        stroke(c,[[p.x,p.y],[goal.x,goal.y]],beam,1.8);
        const t = (time * .75) % 1;
        circle(c,goal.x,goal.y,8+t*8,'#fbd39795');
    } else {
        c.setLineDash([2,5]); stroke(c,[[p.x,p.y],[goal.x,goal.y]],'#acded95c'); c.setLineDash([]);
    }
    c.save(); c.translate(p.x,p.y); c.rotate(Math.atan2(goal.y-p.y,goal.x-p.x)); c.scale(1.48,1.48);
    c.shadowBlur=10; c.shadowColor='#a0f9f2';
    for (const side of [-1, 1]) {
        polygon(c,[[-9,side*8],[0,side*8],[4,side*4],[-6,side*4]],'#8bb4bd','#c4f4f1');
        c.fillStyle='#a4fff8'; c.fillRect(-11,side*7-1,3,3);
    }
    polygon(c,[[-6,-4],[4,-4],[10,0],[3,4],[-6,4]],'#d7e8df','#60838e');
    c.fillStyle='#ffcb80'; c.fillRect(1,-2,4,3); c.restore();
    const x = p.x - 97, y = p.y + 23;
    stroke(c,[[p.x-5,p.y+8],[p.x-16,y+4]],'#a1d8d7a0');
    c.font = 'bold 16px Consolas, monospace';
    const detail = active.rescue ? (active.phase==='returning'?'RETURNING':'ON INTERCEPT') : active.relay ?? (active.target.cargo === 'fuel' ? 'WRECK · 8 FUEL' : 'SIGNAL BUOY');
    const w = Math.max(c.measureText('RECON PROBE').width, c.measureText(detail).width) + 16;
    c.fillStyle='#0b1828ed'; c.fillRect(x,y,w,45);
    c.fillStyle='#9de1d7'; c.font='bold 13px Consolas, monospace'; c.fillText(active.rescue?'RESCUE PROBE':'RECON PROBE',x+7,y+15);
    c.fillStyle='#ffe1a6'; c.font='bold 16px Consolas, monospace'; c.fillText(detail,x+7,y+36); c.restore();
}
