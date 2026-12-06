// Dev dependencies: playwright-core, pngjs, and a local Chrome installation.
// Run node tools/test_planet_tap.cjs [--gpu-reset] against the built index.html.
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright-core');
const { PNG } = require('pngjs');

function litPixels(png, rect) {
    let lit = 0;
    const right = Math.min(png.width, Math.ceil(rect.x + rect.width));
    const bottom = Math.min(png.height, Math.ceil(rect.y + rect.height));
    for (let y = Math.max(0, Math.floor(rect.y)); y < bottom; y++) {
        for (let x = Math.max(0, Math.floor(rect.x)); x < right; x++) {
            const i = (y * png.width + x) * 4;
            if (Math.max(png.data[i], png.data[i + 1], png.data[i + 2]) > 100) lit++;
        }
    }
    return lit;
}

async function visiblePixels(page, regions) {
    const png = PNG.sync.read(await page.screenshot({ scale: 'css' }));
    return regions.map(rect => litPixels(png, rect));
}

async function run() {
    const browser = await chromium.launch({ channel: 'chrome' });
    try {
        const page = await browser.newPage({
            viewport: { width: 402, height: 797 }, deviceScaleFactor: 2.5,
            hasTouch: true, isMobile: true, userAgent: 'Mozilla/5.0 (Linux; Android 13; wv) Chrome/119.0 Mobile MicroMessenger/8.0'
        });
        const documents = [];
        page.on('request', request => {
            if (request.resourceType() === 'document') documents.push(request.url());
        });
        await page.goto(pathToFileURL(path.join(__dirname, '..', 'index.html')).href);
        await page.waitForFunction(() => window.StellarDrift && StellarDrift.game.renderer.hits.length === 6);
        const regions = await page.evaluate(() => ['stick-knob','btn-starmap','fuel-text'].map(id =>
            document.getElementById(id).getBoundingClientRect().toJSON()
        ));
        regions.push({ x: 80, y: 160, width: 200, height: 350 });
        const baseline = await visiblePixels(page, regions);
        assert.ok(baseline.every(n => n > 5), 'Expected the HUD and space scene in the first screenshot');

        const target = await page.evaluate(() => {
            const r = StellarDrift.game.renderer;
            const planet = r.hits.find(hit => hit.body.name === '泰坦憩所');
            const box = r.canvas.getBoundingClientRect();
            return { x: box.right - planet.y * box.width / r.h, y: box.top + planet.x * box.height / r.w };
        });
        await page.touchscreen.tap(target.x, target.y);
        await page.waitForFunction(() => document.querySelector('#target-name').textContent === '泰坦憩所');
        assert.equal(await page.evaluate(() => StellarDrift.game.audio.ctx), null);

        const reset = process.argv.includes('--gpu-reset');
        if (reset) {
            const session = await browser.newBrowserCDPSession();
            const gpuPid = async () => (await session.send('SystemInfo.getProcessInfo'))
                .processInfo.find(p => p.type.toLowerCase() === 'gpu')?.id;
            const previous = await gpuPid();
            assert.ok(previous, 'The GPU reset test requires a running GPU process');
            await session.send('Browser.crashGpuProcess');
            const until = Date.now() + 7000;
            let current;
            do {
                await page.waitForTimeout(100);
                current = await gpuPid();
            } while ((!current || current === previous) && Date.now() < until);
            assert.ok(current && current !== previous, 'The test browser did not replace its GPU process');
        }
        // The compositor itself can be briefly unavailable during the reset.
        const deadline = Date.now() + (reset ? 7000 : 1000);
        let pixels;
        do {
            try {
                pixels = await visiblePixels(page, regions);
            } catch (error) {
                if (!reset || !String(error).includes('Unable to capture screenshot')) throw error;
            }
            if (pixels && pixels.every((n, i) => n >= baseline[i] / 3)) break;
            await page.waitForTimeout(100);
        } while (Date.now() < deadline);
        assert.ok(pixels && pixels.every((n, i) => n >= baseline[i] / 3), 'A painted region stayed dark after selection');

        await page.evaluate(() => { StellarDrift.game.resources.cycle = 0; StellarDrift.step(); });
        await page.waitForTimeout(850);
        await page.touchscreen.tap(target.x, target.y);
        await page.locator('#btn-restart').tap();
        await page.waitForFunction(() => StellarDrift.game.running && StellarDrift.game.resources.cycle > 0);
        assert.equal(documents.length, 1, 'A planet tap or replay reloaded the document');
        console.log('Planet selection, visible HUD and scene, and offline replay passed.');
    } finally {
        await browser.close();
    }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
