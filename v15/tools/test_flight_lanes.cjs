// Run against the local share page or pass its public URL.
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright-core');

async function main() {
    const browser = await chromium.launch({channel:'chrome'});
    try {
        const entry = process.argv[2] || pathToFileURL(path.resolve(__dirname, '../index.html')).href;
        const page = await browser.newPage({viewport:{width:844,height:390}, hasTouch:true, isMobile:true});
        await page.goto(entry);
        const deck = page.frames().find(f => f.parentFrame() === page.mainFrame());
        await deck.waitForFunction(() => window.StellarDrift?.game?.frameCount > 1);
        const result = await deck.evaluate(() => {
            const {game:g, step} = StellarDrift;
            const reset = () => { g.running = false; g.restart(); };
            const until = predicate => {
                for (let i=0; i<1200 && !predicate(); i++) step();
                if (!predicate()) throw new Error('Flight maneuver did not complete');
            };
            const press = id => {
                g.hud.refresh(g);
                const button = document.getElementById(id);
                if (button.disabled) throw new Error(id+' unavailable: '+button.title);
                button.click();
            };
            const travel = () => {
                press('btn-autopilot');
                if (!g.transfer) throw new Error('The selected course did not start');
                until(() => !g.transfer);
            };
            const drift = (heading, frames) => {
                g.keys.helm = {x:Math.cos(heading), y:Math.sin(heading)};
                const contacts = new Set();
                for (let i = 0; i < frames; i++) {
                    step();
                    for (const hit of g.hazards.impacts) if (hit.type === 'planet') contacts.add(hit.body);
                }
                return [...contacts];
            };
            reset();
            const worlds = g.starMap.celestialBodies;
            const lanes = [];
            for (let i = 0; i < worlds.length; i++) {
                for (const b of worlds.slice(i+1)) {
                    const a = worlds[i], center = g.starMap.center;
                    const radius = w => Math.hypot(w.x-center.x, w.y-center.y);
                    // Circular tracks with different speeds eventually align. Bodies
                    // on a shared track keep their separation as they orbit.
                    const sameRate = Math.abs((a.orbit?.rate || 0)-(b.orbit?.rate || 0)) < 1e-14;
                    const nearest = sameRate ? Math.hypot(a.x-b.x, a.y-b.y) : Math.abs(radius(a)-radius(b));
                    lanes.push({pair:[a.name,b.name], gap:nearest-a.size-b.size});
                }
            }
            const launchContacts = [];
            for (let i = 0; i < 16; i++) {
                reset();
                launchContacts.push(...drift(i*Math.PI/8, 20));
            }
            const crossings = [];
            for (const sign of [-1,1]) {
                reset();
                const a = g.starMap.ember, b = g.starMap.celestialBodies.find(w => w.type === 'gas-giant');
                const distance = Math.hypot(b.x-a.x, b.y-a.y);
                const dx = (b.x-a.x)/distance, dy = (b.y-a.y)/distance;
                const gap = distance-a.size-b.size, offset = a.size+gap/2;
                const mid = {x:a.x+dx*offset, y:a.y+dy*offset};
                const ux = -dy*sign, uy = dx*sign, heading = Math.atan2(uy,ux);
                Object.assign(g.ship, {x:mid.x-ux*145, y:mid.y-uy*145, angle:heading});
                g.formationHeading = heading;
                const contacts = drift(heading, 54);
                const beyond = (g.ship.x-mid.x)*ux+(g.ship.y-mid.y)*uy;
                crossings.push({gap, contacts, beyond});
            }
            const undocking = [];
            for (const turn of [-Math.PI/2, 0, Math.PI/2]) {
                reset();
                g.target = g.starMap.haven;
                travel();
                const port = g.starMap.haven;
                const altitude = Math.hypot(g.ship.x-port.x, g.ship.y-port.y)-port.size;
                const away = Math.atan2(g.ship.y-port.y, g.ship.x-port.x);
                const contacts = drift(away+turn, 18);
                undocking.push({altitude, contacts});
            }
            // A deliberate, sustained approach still reaches a solid planetary surface.
            reset();
            const b = g.starMap.haven;
            const towardPort = Math.atan2(b.y-g.ship.y, b.x-g.ship.x);
            const direct = drift(towardPort, 80);
            const impact = direct.includes(b.name), hull = g.resources.hull;
            // Spreading the worlds must still leave a round trip in the starting budget.
            reset();
            for (const choice of ['choice-b', 'choice-a']) {
                travel();
                press('btn-scan');
                until(() => g.scanner.frequency >= .72);
                press('calibrate');
                until(() => g.hud.cardOpen);
                press(choice);
            }
            travel();
            return {closest:lanes.sort((a,b) => a.gap-b.gap)[0], launchContacts, crossings, undocking,
                impact, hull, delivered:g.resources.delivered, archive:g.resources.archive};
        });
        console.log(JSON.stringify(result));
        assert.deepEqual(result.launchContacts, [], 'A brief stick input after launch should leave room to turn');
        for (const pass of result.crossings) {
            assert.deepEqual(pass.contacts, [], 'Both escorts must clear the gap in either direction');
            assert.ok(pass.beyond > 100, 'The flagship should actually emerge on the far side');
        }
        assert.ok(result.closest.gap >= 135, 'The whole formation must have room to turn even at conjunction');
        for (const exit of result.undocking)
            assert.deepEqual(exit.contacts, [], 'Undocking outward or along the orbit must clear the planet');
        assert.ok(result.impact && result.hull < 100, 'Intentionally flying into a planet should still cause a collision');
        assert.ok(result.delivered && result.archive === 70, 'The beacon route must bring the recorder back to port');
    } finally {
        await browser.close();
    }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
