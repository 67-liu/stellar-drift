import {surfaceRange} from './physics.js';

// Kestrel Quay's light crosses these baselines before it reaches the bridge.
// Captured exposures stay in the ring buffer after the fleet turns home.
export function receivePortLight(g) {
    const e = g.echo;
    const distance = Math.hypot(g.ship.x-e.port.x, g.ship.y-e.port.y);
    const days = distance >= outerBaseline ? 8 : distance >= 220 ? 4 : 0;
    if (days > e.oldest) {
        e.oldest = days;
        e.exposure = days;
        e.frame = 0;
        e.playing = true;
        g.hudDirty = true;
    }
    if (e.phase === 'escorting' && !g.transfer && surfaceRange(g.ship,g.starMap.haven) <= 38) {
        e.phase = 'home';
        g.resources.archive += rescueArchive;
        g.log('Six survivors landed at Haven · +20 archive.');
    }
}

const outerBaseline = 425;
export const rescueArchive = 20;
export const bearings = {
    north: {name:'North', x:168, y:84},
    southeast: {name:'Southeast', x:470, y:555}
};

export function newRescue() {
    return {port:{x:160,y:388}, oldest:0, exposure:0, frame:0, playing:true, open:false,
        returningToScope:false, phase:'ready', selected:null, marked:false, receivedAt:null};
}

export function sailForOlderLight(g) {
    const e = g.echo;
    if (!e.open || g.hud.cardOpen || e.phase!=='ready' || e.oldest===8 || g.transfer || !g.resources.canPay(4,1)) return;
    const dx=g.ship.x-e.port.x, dy=g.ship.y-e.port.y, distance=Math.hypot(dx,dy);
    const nx=distance>1?dx/distance:1, ny=distance>1?dy/distance:0;
    const start={x:g.ship.x,y:g.ship.y};
    const end={x:e.port.x+nx*(outerBaseline+8), y:e.port.y+ny*(outerBaseline+8)};
    const length=Math.hypot(end.x-start.x,end.y-start.y);
    const bend={x:(start.x+end.x)/2+(end.y-start.y)*.12, y:(start.y+end.y)/2-(end.x-start.x)*.12};
    g.transfer={start,end,bend,length,fuel:4,days:1,ion:false,skirted:false,echo:true,
        world:{name:'Outer light baseline'},ticks:0,duration:Math.max(36,Math.ceil(length/5))};
    g.resources.spend(4,1);
    g.resources.burns.push({site:'Outer light baseline',fuel:4,days:1});
    g.log('Ring burn · 4 fuel / 1 day to intercept older light.');
    e.returningToScope = true;
    g.echoView.close(g);
}

export function sendRescueProbe(g) {
    const e=g.echo, bearing=bearings[e.selected];
    if (!e.open || g.hud.cardOpen || !g.running || !bearing || e.phase!=='ready' || g.probes.active) return;
    g.probes.active={x:g.ship.x,y:g.ship.y,target:bearing,phase:'outbound',rescue:true};
    e.phase='searching';
    g.log('Rescue probe away · '+bearing.name+' bearing.');
    g.echoView.close(g);
}

export function advanceRescueProbe(g, probe) {
    const outbound=probe.phase==='outbound', dest=outbound ? probe.target : g.ship;
    const dx=dest.x-probe.x, dy=dest.y-probe.y, distance=Math.hypot(dx,dy);
    const speed=outbound?8:18;
    if (distance>speed) {
        probe.x+=speed*dx/distance; probe.y+=speed*dy/distance;
        return;
    }
    probe.x=dest.x; probe.y=dest.y;
    if (outbound) {
        probe.phase='returning';
        g.log(g.echo.selected==='north'?'Contact replies · six life signs.':'Contact identified · detached harbor lamp.');
        return;
    }
    g.probes.active=null;
    if (g.echo.selected==='north') {
        g.echo.phase='escorting';
        g.echo.receivedAt=g.frameCount;
        g.target=g.starMap.haven;
        g.log('Lifeboat in formation · escort six survivors to Haven.');
    } else {
        g.echo.phase='empty';
        g.log('Lamp recovered · rescue charge spent.');
    }
}
