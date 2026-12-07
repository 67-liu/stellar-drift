import {surfaceRange} from './physics.js';

export function recordDiscovery(budget, body, multiplier) {
    body.discovered = true;
    const units = 10 * multiplier;
    budget.archive += units;
    budget.shipLog.push({body: body.name, units, choice: null});
    return units;
}

export class ExpeditionBudget {
    constructor() {
        this.fuel = 58;
        this.maxFuel = 100;
        this.hull = 100;
        this.departureDays = 15;
        this.cycle = this.departureDays;
        this.archive = 0;
        this.shipLog = [];
        this.burns = [];
        this.delivered = false;
    }

    get discoveries() { return this.shipLog.length; }

    canPay(fuel, days) {
        return this.fuel >= fuel && this.cycle >= days;
    }

    spend(fuel, days = 0) {
        this.fuel = Math.max(0, this.fuel - fuel);
        this.cycle = Math.max(0, this.cycle - days);
    }

    addFuel(units) {
        const before = this.fuel;
        this.fuel = Math.min(this.maxFuel, before + units);
        return this.fuel - before;
    }


    isVictory() { return this.delivered || this.discoveries === 6; }

    isGameOver() { return this.fuel <= 0 || this.cycle <= 0 || this.hull <= 0; }
}

export function archiveYield(body) {
    return body.yield + (body.type === 'volcanic' ? 1 : 0);
}

export function choiceForecast(g, choice) {
    const r = g.resources;
    if (choice.unlock) return '4× / ' + 10 * archiveYield(g.starMap.relay) + ' ARCHIVE';
    if (choice.fuel) return Math.floor(r.fuel) + ' → ' + Math.floor(Math.min(r.maxFuel, r.fuel + choice.fuel)) + ' F';
    if (choice.days) return r.cycle + ' → ' + (r.cycle + choice.days) + ' DAYS';
    if (choice.hull) return Math.floor(r.hull) + ' → ' + Math.min(100, Math.floor(r.hull + choice.hull)) + '% HULL';
    return g.range + ' → ' + (g.range + 90) + ' KM BASE RANGE';
}

export function discoveryChoices(g, body) {
    const key = {text: 'DECODE DEEP BEACON', detail: 'Unlocks Void Relay (4x Yield) · High fuel risk', unlock: true};
    if (!g.starMap.relay.locked) {
        key.text = 'SYNC RELAY CLOCK';
        key.detail = 'Recover 2 mission days · No fuel recovered';
        key.unlock = false;
        key.days = 2;
    }
    const fuel = (amount, text = 'SALVAGE') => ({
        text: text + ' +' + amount + ' FUEL', fuel: amount,
        detail: g.starMap.relay.locked ? 'Safe refuel · No deep relay access' : 'Safe refuel · Relay route stays open'
    });
    switch (body.type) {
        case 'volcanic': return [fuel(30, 'SIPHON'), key];
        case 'terrestrial': return [fuel(20, 'REFUEL'), key];
        case 'gas-giant': return [fuel(25, 'REFINE'), key];
        case 'desert': return [{...fuel(15), hull: 10, detail: 'Field repairs · Restore 10% hull'},
            {text: 'ALIGN CLOCK +2 DAYS', detail: 'Extend flight time · Leave the alloys', days: 2}];
        case 'ocean': return [fuel(18, 'HARVEST'),
            {text: 'EXTEND SCAN RANGE', detail: 'Phase array · Reach 90 km farther', upgrade: true}];
        case 'station': return [{text: 'REPAIR +30 HULL', detail: 'Armor for the return burn', hull: 30},
            {text: 'SYNC CLOCK +3 DAYS', detail: 'Add time for the trip home', days: 3}];
    }
}

export function applyChoice(g, body, choice) {
    const r = g.resources;
    r.shipLog.at(-1).choice = choice.text;
    if (choice.fuel) r.addFuel(choice.fuel);
    if (choice.hull) r.hull = Math.min(100, r.hull + choice.hull);
    if (choice.days) r.cycle += choice.days;
    if (choice.upgrade) { g.range += 90; g.modules.push('PHASE ARRAY'); }
    if (choice.unlock) {
        g.starMap.openRelay(g);
        g.target = g.starMap.relay;
        g.log('Beacon decoded · 4x Void Relay charted.');
    } else {
        g.log(choice.text + ' · recorded.');
    }
    if (body === g.starMap.relay) {
        g.target = g.starMap.haven;
        g.log('Flight recorder aboard · return to Haven.');
    }
    g.scanOrbit = null;
    g.ship.turn = 0;
    g.scanner.locked = false;
    g.checkEnd();
    g.display();
}

export function checkMissionReturn(g) {
    if (!g.running || g.hud.cardOpen) return;
    const r = g.resources;
    if (!g.transfer && g.starMap.relay.discovered && surfaceRange(g.ship, g.starMap.haven) <= 38) r.delivered = true;
    // A prepaid return with the last units on board can complete its flight.
    if (!r.isVictory() && r.hull > 0 && (g.transfer || !r.isGameOver())) return;
    g.running = false;
    g.mapOpen = true;
    g.transfer = null;
    g.keys = {};
    g.burning = g.overload = false;
    g.scanner.cancel();
    g.log(r.isVictory() ? 'Colony located · ' + r.archive + ' archive recovered.' : 'Mission ended. Press R to relaunch.');
}
