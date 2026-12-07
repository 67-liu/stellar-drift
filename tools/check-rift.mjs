import assert from 'node:assert/strict';
import {MigrationFlight} from '../game/src/migration-flight.js';
import {newMigration, steerWake, wakeGap} from '../game/src/migration.js';

// Drive the flight state machine without mounting its Canvas and dialog.
function expedition() {
    const flight = Object.assign(Object.create(MigrationFlight.prototype), {
        stage: 'outside', available: true, run: newMigration(), paint() {},
        dialog: {open: false, showModal() { this.open = true; }, close() { this.open = false; }}
    });
    const game = {
        migration: flight, running: true, ship: {x: 177, y: 406, vx: .4, vy: -.1},
        starMap: {haven: {y: 294}}, scanner: {}, hud: {}, landing: {}, echo: {},
        resources: {fuel: 52, cycle: 13, archive: 3, hull: 100}, modules: [],
        audio: {playMigrationCall() {}, playImpact() {}}, log() {}, display() {}
    };
    return {flight, game};
}

function travelUntil(game, condition, limit = 240) {
    for (let i = 0; i < limit && !condition(); i++) game.migration.step(game);
    assert.ok(condition(), 'expected flight state within ' + limit + ' ticks');
}

function crossThreshold(game) {
    const flight = game.migration;
    flight.show(game);
    assert.equal(flight.stage, 'threshold');
    flight.advance(game);
    assert.equal(flight.stage, 'inbound');
    travelUntil(game, () => flight.stage === 'wake');
    assert.equal(flight.run.phase, 'sighted');
}

function followBand(game) {
    const flight = game.migration;
    flight.advance(game);
    for (let i = 0; i < 650 && flight.run.phase === 'riding'; i++) {
        steerWake(flight.run, wakeGap(flight.run));
        flight.step(game);
    }
    assert.ok(['choice','complete'].includes(flight.run.phase));
}

for (const [depth, reward] of [[1, 6], [2, 15], [3, 30]]) {
    const {flight, game} = expedition();
    const origin = {...game.ship};
    crossThreshold(game);
    for (let i = 0; i < depth; i++) followBand(game);
    flight.findExit(game, true);
    assert.equal(flight.stage, 'align');
    for (let i = 0; i < 35; i++) flight.step(game);
    assert.equal(flight.lock, 0);
    steerWake(flight.run, flight.exitY);
    travelUntil(game, () => flight.stage === 'outbound');
    assert.equal(game.resources.archive, 3, 'recording is still aboard');
    travelUntil(game, () => flight.stage === 'outside');
    assert.equal(game.resources.archive, 3 + reward);
    assert.equal(!!game.ship.wakeChart, depth === 3);
    for (const key of Object.keys(origin)) assert.equal(game.ship[key], origin[key]);
    assert.equal(game.resources.fuel, 52);
    assert.equal(game.resources.cycle, 13);
    flight.show(game);
    assert.equal(flight.stage, 'outside', 'a filed song cannot pay out twice');
}

const {flight, game} = expedition();
flight.show(game);
flight.withdraw(game);
assert.equal(flight.stage, 'outside');
crossThreshold(game);
followBand(game);
flight.findExit(game, true);
flight.withdraw(game);
travelUntil(game, () => flight.stage === 'outside');
assert.equal(game.resources.archive, 3, 'tether recall gives up the loose recording');
crossThreshold(game);
assert.equal(flight.run.gathered, 0, 'an abandoned crossing can be retried');
console.log('Rift entry, three filed passages, exit alignment, recall and retry passed.');
