import assert from 'node:assert/strict';
import {advanceSolarSystem, orbitPosition} from '../game/src/orbits.js';
import {StarMap, advanceTransfer, engageTransfer, quoteTransfer, relayBudget} from '../game/src/starmap.js';
import {ExpeditionBudget} from '../game/src/resources.js';
import {moonPosition, moonShadow} from '../game/src/moon.js';

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const near = (a, b) => assert.ok(Math.abs(a-b)<1e-7, a+' vs '+b);
function expedition() {
    return {starMap:new StarMap(), frameCount:0, ship:{x:177,y:406,vx:0,vy:0}, keys:{},
        resources:new ExpeditionBudget(), running:true, reactor:{speed:1}, scanner:{}, hud:{}, approach:'cut', log(){}};
}

let intercepts = 0;
for (const epoch of [0, 2100, 16870, 50400]) {
    const g = expedition();
    g.frameCount = epoch; advanceSolarSystem(g);
    for (const world of g.starMap.celestialBodies) for (const speed of [.85, 1, 1.25]) {
        for (const mode of ['cut', 'skirt']) {
            const leg = quoteTransfer(g.ship,world,mode,speed);
            const target = orbitPosition(world,leg.duration);
            near(distance(target,leg.arrival),0);
            if (leg.fuel) near(distance(leg.end,target),world.size+36);
            intercepts++;
        }
    }
    const trip = relayBudget(g), afterBurn = orbitPosition(g.starMap.haven,trip.outbound.duration+trip.home.duration);
    near(distance(afterBurn,trip.home.arrival),0);
}

const g = expedition(), home = g.starMap.haven;
g.target = home;
const quote = quoteTransfer(g.ship,home), fuel = g.resources.fuel, cycle = g.resources.cycle;
engageTransfer(g);
for(let i=0;i<quote.duration;i++){g.frameCount++; advanceSolarSystem(g); advanceTransfer(g);}
near(distance(home,quote.arrival),0); near(distance(home,g.ship),home.size+36);
assert.equal(g.resources.fuel,fuel-quote.fuel); assert.equal(g.resources.cycle,cycle-quote.days);
assert.equal(g.ship.mooredTo,home);
for(let i=0;i<480;i++){g.frameCount++; advanceSolarSystem(g);}
near(distance(home,g.ship),home.size+36);
g.keys.KeyW=true; g.frameCount++; advanceSolarSystem(g);
assert.equal(g.ship.mooredTo,null); near(g.ship.vx,home.orbit.vx);

let transits=0, clear=0;
for(let t=0;t<32;t+=.2) {
    const moon=moonPosition(t), shade=moonShadow(moon,2.73);
    if(shade){near(Math.hypot(shade.x,shade.y,shade.z),1); assert.ok(shade.z>0);transits++;}
    else clear++;
}
assert.ok(transits&&clear);
console.log(intercepts+' intercepts, delayed return, docking, release and moon-shadow geometry passed.');
