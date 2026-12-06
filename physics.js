// Physics engine for ship movement and momentum

export class Physics {
    constructor() {
        // Low friction: the ship keeps its momentum (half its speed after ~4 s of coasting)
        this.friction = 0.997;
        this.maxSpeed = 6;
    }

    updateShip(ship, keys, power = 1, limit = this.maxSpeed, ring = false) {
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
        ship.vx *= this.friction;
        ship.vy *= this.friction;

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

    surfaceRange(ship, body) {
        return Math.max(0, Math.hypot(ship.x-body.x,ship.y-body.y)-body.size);
    }

    getDistanceBetween(x1, y1, x2, y2) {
        const dx = x2 - x1;
        const dy = y2 - y1;
        return Math.sqrt(dx * dx + dy * dy);
    }

    getAngleBetween(x1, y1, x2, y2) {
        return Math.atan2(y2 - y1, x2 - x1);
    }
}
