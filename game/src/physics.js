export function integrateShipMotion(ship, keys, power, limit, ring) {
    const { thrust, rotationSpeed } = ship;

    // Rotation
    if (keys['KeyA'] || keys['ArrowLeft']) {
        ship.angle -= rotationSpeed;
    }
    if (keys['KeyD'] || keys['ArrowRight']) {
        ship.angle += rotationSpeed;
    }

    // Thrust
    // burn: 1 for the main engine, 0.5 for the reverse thrusters (both cost fuel)
    let burn = 0;
    if (ring || keys['KeyW'] || keys['ArrowUp']) {
        ship.vx += Math.cos(ship.angle) * thrust * power;
        ship.vy += Math.sin(ship.angle) * thrust * power;
        burn += 1;
    }
    if (keys['KeyS'] || keys['ArrowDown']) {
        ship.vx -= Math.cos(ship.angle) * thrust * power * 0.5;
        ship.vy -= Math.sin(ship.angle) * thrust * power * 0.5;
        burn += 0.5;
    }

    // Positive turn is clockwise in Canvas coordinates.
    ship.turn=Number(Boolean(keys.KeyD||keys.ArrowRight))-Number(Boolean(keys.KeyA||keys.ArrowLeft));

    // Apply friction
    ship.vx *= coastingFriction;
    ship.vy *= coastingFriction;

    // Speed limit
    const speed = Math.sqrt(ship.vx * ship.vx + ship.vy * ship.vy);
    if (speed > limit) {
        const scale = limit / speed;
        ship.vx *= scale;
        ship.vy *= scale;
    }

    // Update position
    ship.x += ship.vx;
    ship.y += ship.vy;

    return { thrusting: burn > 0, burn, speed: Math.min(speed,limit) };
}

export function surfaceRange(ship, body) {
    return Math.max(0, Math.hypot(ship.x - body.x, ship.y - body.y) - body.size);
}

export const cruiseSpeed = 6;
const coastingFriction = .997;

export function flyManual(g) {
    const ship = g.ship;
    g.overload = Boolean(g.keys.ShiftLeft || g.keys.ShiftRight);
    const boost = g.overload ? 2 : 1;
    const limit = cruiseSpeed * g.reactor.speed * boost + (g.slipTicks ? 3 : 0);
    const motion = integrateShipMotion(ship, g.keys, g.reactor.thrust * boost, limit, g.overload);
    g.burning = motion.thrusting;
    tryGravityAssist(g);
    if (g.burning) {
        if (!g.slipTicks) g.resources.spend(.052 * motion.burn * g.reactor.burn * (g.overload ? 3 : 1) * (g.hazards.solarTicks ? 2 : 1));
        if (g.frameCount % 8 === 0 && g.audio.ctx?.state === 'running') g.audio.playThrust();
    }
    if (g.slipTicks > 0) g.slipTicks--;
    if (motion.speed > .45) {
        g.clock += g.overload ? .65 : 1;
        if (g.clock >= 240) { g.clock -= 240; g.resources.spend(0, 1); }
    }
}

function tryGravityAssist(g) {
    const s = g.ship, speed = Math.hypot(s.vx, s.vy);
    for (const world of g.starMap.celestialBodies) {
        const dx = s.x - world.x, dy = s.y - world.y;
        const distance = Math.hypot(dx, dy), altitude = distance - world.size;
        if (altitude > 105) g.gravityPasses.delete(world);
        if (world.type === 'station' || g.gravityPasses.has(world) || altitude < 18 || altitude > 75 || speed < 2.3) continue;
        if (Math.abs(dx * s.vx + dy * s.vy) > .48 * distance * speed) continue;
        const tx = s.vx / speed - .20 * dx / distance, ty = s.vy / speed - .20 * dy / distance;
        const gain = (speed + 2.8) / Math.hypot(tx, ty);
        s.vx = tx * gain; s.vy = ty * gain;
        g.slipTicks = 85;
        g.gravityPasses.add(world);
        g.log(world.name.split(' ')[0] + ' slingshot · fuel-free thrust.');
        return;
    }
}

export const reactorModes = {
    cruise:    {name:'CRUISE',    speed:1,    thrust:1,    burn:.8, scan:1,   range:1,    color:'#93e9df'},
    overdrive: {name:'OVERDRIVE', speed:1.25, thrust:1.45, burn:1.4,scan:1,   range:1,    color:'#ffb878'},
    science:   {name:'DEEP SCAN', speed:.85,  thrust:.85,  burn:1,  scan:1.5, range:1.55, color:'#a9bbff'}
};
