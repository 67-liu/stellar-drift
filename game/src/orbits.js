// Positions are sampled on the flight clock. Docking charts and mission decisions pause that clock.
export function orbitPosition(world, framesAhead = 0) {
    const o = world.orbit;
    if (!o || !framesAhead) return {x: world.x, y: world.y};
    return positionAt(o, o.tick + framesAhead);
}

export function bindSolarOrbits(map) {
    for (const body of map.celestialBodies) {
        if (body.type === 'station') continue;
        const x = body.x - map.center.x, y = body.y - map.center.y;
        const radius = Math.hypot(x, y);
        // Compressed expedition time, with Kepler's period/radius relationship.
        const period = 480 * (radius / 258.45) ** 1.5;
        body.orbit = {center: map.center, x, y, rate: 2 * Math.PI / (60 * period), tick: 0, vx: 0, vy: 0};
    }
}

export function advanceSolarSystem(g) {
    for (const world of g.starMap.celestialBodies) {
        const o = world.orbit;
        if (!o) continue;
        const next = positionAt(o, g.frameCount);
        o.vx = next.x - world.x;
        o.vy = next.y - world.y;
        o.tick = g.frameCount;
        world.x = next.x;
        world.y = next.y;
    }
    const ship = g.ship, parent = ship.mooredTo?.orbit;
    if (!parent) return;
    if (g.transfer || g.scanner.scanning) { ship.mooredTo = null; return; }
    const thrust = g.keys.KeyW || g.keys.KeyS || g.keys.ArrowUp || g.keys.ArrowDown || g.keys.ShiftLeft || g.keys.ShiftRight;
    if (thrust) {
        ship.vx += parent.vx;
        ship.vy += parent.vy;
        ship.mooredTo = null;
    } else {
        ship.x += parent.vx;
        ship.y += parent.vy;
    }
}

export function solarBearing(world) {
    const origin = world.orbit?.center;
    return origin ? Math.atan2(origin.y - world.y, origin.x - world.x) : -2.52;
}

export const sunPlanar = .82, sunDepth = Math.sqrt(1 - sunPlanar ** 2);

function positionAt(orbit, tick) {
    const phase = orbit.rate * tick, c = Math.cos(phase), s = Math.sin(phase);
    return {x: orbit.center.x + orbit.x * c - orbit.y * s, y: orbit.center.y + orbit.x * s + orbit.y * c};
}
