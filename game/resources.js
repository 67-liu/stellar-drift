// Resource management system

export class Resources {
    constructor() {
        this.fuel = 100;
        this.maxFuel = 100;
        this.hull = 100;
        this.maxHull = 100;
        this.cycle = 30; // days remaining
        this.discoveries = 0;
        this.maxDiscoveries = 6;
        this.shipLog = [];
    }

    consumeFuel(amount) {
        this.fuel = Math.max(0, this.fuel - amount);
        return this.fuel > 0;
    }

    consumeTime(days) {
        this.cycle = Math.max(0, this.cycle - days);
        return this.cycle > 0;
    }

    addFuel(amount) {
        this.fuel = Math.min(this.maxFuel, this.fuel + amount);
    }

    repairHull(amount) {
        this.hull = Math.min(this.maxHull, this.hull + amount);
    }

    makeDiscovery(body, choice) {
        this.discoveries++;
        this.shipLog.push({
            body: body.name,
            discovery: body.discovery,
            choice: choice,
            timestamp: Date.now()
        });
    }

    addLogEntry(text, type = 'info') {
        this.shipLog.push({
            text,
            type,
            timestamp: Date.now()
        });
    }

    isGameOver() {
        return this.fuel <= 0 || this.cycle <= 0 || this.hull <= 0;
    }

    isVictory() {
        return this.discoveries >= this.maxDiscoveries;
    }

    getStatus() {
        return {
            fuel: this.fuel,
            hull: this.hull,
            cycle: this.cycle,
            discoveries: this.discoveries,
            maxDiscoveries: this.maxDiscoveries
        };
    }
}
