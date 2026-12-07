// Run with playwright-core, a local Chrome installation and Playwright WebKit.
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium, webkit } = require('playwright-core');

const entry = process.argv[2] || pathToFileURL(path.resolve(__dirname, '../index.html')).href;
const portrait = { width: 390, height: 844 };
const landscape = { width: 844, height: 390 };

async function findDeck(page) {
    for (const frame of page.frames()) {
        if (await frame.locator('#gameCanvas').count()) return frame;
    }
    throw new Error('The share link did not load the flight deck');
}

async function dragAcrossStick(page, deck) {
    const input = await page.context().newCDPSession(page);
    const box = await deck.locator('#stick').evaluate(el => el.getBoundingClientRect().toJSON());
    const drag = (type, fx, fy) => {
        const x = box.left + box.width * fx, y = box.top + box.height * fy;
        return input.send('Input.dispatchTouchEvent', {type, touchPoints: [{id: 1, x: portrait.width - y, y: x}]});
    };
    try {
        await drag('touchStart', .5, .5);
        await drag('touchMove', .64, .5);
        await deck.waitForFunction(() => {
            const s = StellarDrift.game.ship;
            return s.vx > .35 && s.vx < 2.5 && Math.abs(s.vy) < .2;
        });
        await drag('touchMove', .97, .5);
        await deck.waitForFunction(() => StellarDrift.game.ship.vx > 4);
        await drag('touchMove', .16, .18);
        await deck.waitForFunction(() => {
            const s = StellarDrift.game.ship;
            return s.vx < -1.5 && s.vy < -1.5;
        });
        await input.send('Input.dispatchTouchEvent', {type:'touchEnd', touchPoints:[]});
        await deck.waitForFunction(() => !StellarDrift.game.burning && Math.hypot(StellarDrift.game.ship.vx, StellarDrift.game.ship.vy) < .1);
    } finally {
        await input.detach();
    }
}

async function handset(engine, launchOptions, agent) {
    const browser = await engine.launch(launchOptions);
    try {
        const page = await browser.newPage({ viewport: portrait, deviceScaleFactor: 3, isMobile: true, hasTouch: true, userAgent: agent });
        page.setDefaultTimeout(10000);
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.goto(entry);
        const deck = await findDeck(page);
        await deck.locator('#startup').waitFor({state:'hidden'});
        assert.equal(await deck.locator('#orientation-screen[open]').count(), 0, 'Portrait launch blocks play with a rotation prompt');
        const moving = () => window.StellarDrift.game.frameCount > 5;
        await deck.waitForFunction(moving);
        assert.deepEqual(await deck.evaluate(() => [document.documentElement.clientWidth, document.documentElement.clientHeight]), [844, 390]);
        assert.ok(await deck.evaluate(() => {
            const c = document.querySelector('#gameCanvas');
            return c.width >= 2 * c.clientWidth && c.height >= 2 * c.clientHeight;
        }), 'A high-density phone should get at least two scene pixels per CSS pixel');

        // Tap physical screen coordinates, including when the phone stays upright.
        async function touch(x, y) {
            const viewport = page.viewportSize();
            if (viewport.height > viewport.width) await page.touchscreen.tap(viewport.width - y, x);
            else await page.touchscreen.tap(x, y);
        }
        async function tap(selector, fractionY = .5, fractionX = .5) {
            const control = deck.locator(selector);
            await control.waitFor({state:'visible'});
            const point = await control.evaluate((el, [fx, fy]) => {
                const box = el.getBoundingClientRect();
                return [box.left + box.width * fx, box.top + box.height * fy];
            }, [fractionX, fractionY]);
            await touch(...point);
        }

        // A tap can begin and end within one video frame. Advance the real flight
        // simulation while that physical touch is down to observe its direction.
        await deck.evaluate(() => document.querySelector('#stick').addEventListener('pointerdown', () => {
            const ship = StellarDrift.game.ship;
            const start = [ship.x, ship.y];
            for (let i = 0; i < 5; i++) StellarDrift.step();
            window.stickTravel = [ship.x - start[0], ship.y - start[1]];
        }));
        await tap('#stick', .13);
        const [dx, dy] = await deck.evaluate(() => window.stickTravel);
        assert.ok(dy < -1 && Math.abs(dx) < -dy * .15, 'Pushing up must fly up even when the ship initially faces right');
        assert.equal(await deck.evaluate(() => StellarDrift.game.echo.open), false, 'Releasing the joystick must not open the adjacent signal');
        await deck.waitForFunction(() => Math.hypot(StellarDrift.game.ship.vx, StellarDrift.game.ship.vy) < .1);
        await tap('#stick', .73, .23);
        const diagonal = await deck.evaluate(() => window.stickTravel);
        assert.ok(diagonal[0] < -1 && diagonal[1] > 1, 'Dragging diagonally must move along both screen axes');
        await deck.waitForFunction(() => Math.hypot(StellarDrift.game.ship.vx, StellarDrift.game.ship.vy) < .1);
        if (engine === chromium) await dragAcrossStick(page, deck);

        async function pickWorld(type, tapRing = false) {
            const planet = await deck.evaluate(({type,tapRing}) => {
                const g = StellarDrift.game;
                const mark = g.renderer.hits.find(hit => hit.body.type === type);
                const offset = tapRing ? -1.65 * mark.r : 0;
                return {name:mark.body.name, x:mark.x + offset * Math.cos(-.31), y:mark.y + offset * Math.sin(-.31)};
            }, {type,tapRing});
            await touch(planet.x,planet.y);
            await deck.waitForFunction(name => {
                const g = StellarDrift.game, frame = document.getElementById('planet-focus');
                if (!frame || frame.hidden || frame.textContent.trim() !== name || document.getElementById('target-name').textContent !== name) return false;
                const b = frame.getBoundingClientRect(), point = g.renderer.hits.find(h => h.body.name === name);
                return point && point.x > b.left && point.x < b.right && point.y > b.top && point.y < b.bottom;
            }, planet.name, {timeout:5000});
            assert.ok(await deck.locator('#target-cost').isVisible(), 'The chosen route cost must be readable with the instrument drawer closed');
        }
        await pickWorld('terrestrial');
        await pickWorld('gas-giant', true);
        await tap('#btn-starmap');
        await deck.waitForFunction(() => StellarDrift.game.renderer.displayedMap);
        await pickWorld('terrestrial');
        await deck.waitForFunction(() => document.querySelector('#target-name').textContent === StellarDrift.game.starMap.haven.name);
        await tap('#btn-starmap');
        await deck.waitForFunction(() => !StellarDrift.game.mapOpen);
        await tap('#wake-call');
        await deck.waitForFunction(() => StellarDrift.game.migration.stage === 'threshold');
        await tap('#wake-next');
        await deck.waitForFunction(() => StellarDrift.game.migration.stage === 'wake');

        await page.setViewportSize(landscape);
        await tap('#wake-close');
        await deck.waitForFunction(() => StellarDrift.game.migration.stage === 'outside');
        await page.setViewportSize(portrait);
        await tap('#btn-starmap');
        await deck.waitForFunction(() => StellarDrift.game.mapOpen);
        assert.equal(await deck.evaluate(() => StellarDrift.game.target === StellarDrift.game.starMap.haven), true,
            'Changing the physical orientation must preserve the expedition');
        assert.deepEqual(errors, []);
        console.log(engine.name() + ': instant landscape, joystick, planet taps, rift and rotation passed');
    } finally {
        await browser.close();
    }
}

(async () => {
    await handset(chromium, {channel:'chrome'}, 'Mozilla/5.0 (Linux; Android 13; wv) AppleWebKit/537.36 Chrome/119.0 Mobile Safari/537.36 MicroMessenger/8.0');
    await handset(webkit, {}, 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1');
})().catch(error => { console.error(error); process.exitCode = 1; });
