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

async function handset(engine, launchOptions, agent) {
    const browser = await engine.launch(launchOptions);
    try {
        const page = await browser.newPage({ viewport: portrait, isMobile: true, hasTouch: true, userAgent: agent });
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

        // Tap physical screen coordinates, including when the phone stays upright.
        async function touch(x, y) {
            const viewport = page.viewportSize();
            if (viewport.height > viewport.width) await page.touchscreen.tap(viewport.width - y, x);
            else await page.touchscreen.tap(x, y);
        }
        async function tap(selector, fractionY = .5) {
            const control = deck.locator(selector);
            await control.waitFor({state:'visible'});
            const point = await control.evaluate((el, fy) => {
                const box = el.getBoundingClientRect();
                return [box.left + box.width / 2, box.top + box.height * fy];
            }, fractionY);
            await touch(...point);
        }

        await deck.evaluate(() => document.querySelector('#stick').addEventListener('pointerdown', () => {
            window.forwardOnPress = !!StellarDrift.game.keys.KeyW;
        }, {once:true}));
        await tap('#stick', .13);
        assert.equal(await deck.evaluate(() => window.forwardOnPress), true, 'Pushing up on the joystick must thrust forward');
        assert.equal(await deck.evaluate(() => StellarDrift.game.echo.open), false, 'Releasing the joystick must not open the adjacent signal');
        await tap('#btn-starmap');
        await deck.waitForFunction(() => StellarDrift.game.renderer.displayedMap);
        const planet = await deck.evaluate(() => {
            const g = StellarDrift.game;
            const mark = g.renderer.hits.find(hit => hit.body === g.starMap.haven);
            return [mark.x, mark.y];
        });
        await touch(...planet);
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
