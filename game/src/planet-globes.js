// All views project the same longitudes, atmosphere and sunlight onto an orthographic disk.
import {solarBearing, sunDepth, sunPlanar} from './orbits.js';
import {homeLatitude, homeMeridian} from './haven-globe.js';

export function drawPlanetGlobe(ctx, body, x, y, radius, seconds, chartLongitude) {
    const style = worlds[body.type], map = maps[body.type];
    if (!style || !map) return false;
    const chart = chartLongitude !== undefined;
    const size = chart ? 440 : radius <= 48 ? 88 : radius <= 125 ? 208 : 312;
    const key = body.type + '/' + size;
    let globe = globes.get(key);
    if (!globe) { globe = makeGlobe(size, style); globes.set(key, globe); }
    const sample = Math.floor(seconds * 12) / 12;
    const longitude = chart ? chartLongitude : planetLongitude(body.type, sample);
    const light = Math.round(solarBearing(body) * 32);
    const shift = Math.round(longitude * mapWidth / 360);
    if (globe.light !== light) illuminate(globe, style, light);
    if (globe.shift !== shift || globe.sample !== sample) {
        paintSurface(globe, body.type, map, shift, sample);
    }
    ctx.drawImage(globe.canvas, x - radius, y - radius, radius * 2, radius * 2);
    return true;
}

export function planetLongitude(type, seconds) {
    const w = worlds[type];
    return (w.meridian + w.spin * seconds) % 360;
}

export async function loadPlanetMaps() {
    const [haven, clouds, vents, atlas] = await Promise.all([
        readImage('haven-surface.png'), readImage('haven-weather.png'), readImage('ember-heat.png'), readImage('survey-surfaces.png')
    ]);
    if (haven) maps.terrestrial = readRect(haven, 0, 0, haven.width, haven.height);
    weather = readChannel(clouds);
    heat = readChannel(vents);
    if (atlas) {
        const w = atlas.width / 2, h = atlas.height / 2;
        ['gas-giant', 'volcanic', 'desert', 'ocean'].forEach((type, i) => {
            maps[type] = readRect(atlas, (i % 2) * w, (i >> 1) * h, w, h);
        });
    }
}

const worlds = {
    terrestrial: {tilt: homeLatitude, roll: 0, spin: 4.4, meridian: homeMeridian, air: [56, 139, 225]},
    'gas-giant': {tilt: 20, roll: -18, spin: 7.2, meridian: 2, air: [119, 94, 74]},
    volcanic: {tilt: -11, roll: 15, spin: 3.2, meridian: 14, air: [131, 78, 54]},
    desert: {tilt: 18, roll: -14, spin: 3.9, meridian: -15, air: [136, 83, 61]},
    ocean: {tilt: 24, roll: 16, spin: -2.8, meridian: 23, air: [75, 131, 163]}
};
const rad = Math.PI / 180, mapWidth = 1024, mapHeight = 512, mask = mapWidth - 1;
const maps = {}, globes = new Map();
const jet = Float32Array.from({length: mapHeight}, (_, row) => .77 * Math.sin(row * .093) + .36 * Math.sin(row * .156));
let weather, heat;

function readImage(name) {
    return new Promise(resolve => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => resolve(null);
        image.src = new URL('../art/' + name, import.meta.url).href;
    });
}

function readRect(image, x, y, w, h) {
    const canvas = document.createElement('canvas');
    canvas.width = mapWidth; canvas.height = mapHeight;
    const c = canvas.getContext('2d', {willReadFrequently: true});
    c.drawImage(image, x, y, w, h, 0, 0, mapWidth, mapHeight);
    return c.getImageData(0, 0, mapWidth, mapHeight).data;
}

function readChannel(image) {
    if (!image) return null;
    const rgba = readRect(image, 0, 0, image.width, image.height);
    const channel = new Uint8Array(mapWidth * mapHeight);
    for (let i = 0; i < channel.length; i++) channel[i] = rgba[i * 4];
    return channel;
}

function makeGlobe(size, style) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d'), image = ctx.createImageData(size, size), n = size * size;
    const g = {canvas, ctx, image, size, light: null, shift: null, sample: null,
        u: new Uint16Array(n), row: new Uint16Array(n), z: new Float32Array(n),
        rim: new Float32Array(n), shade: new Float32Array(n), air: new Float32Array(n),
        night: new Float32Array(n), shine: new Float32Array(n), wind: new Int32Array(mapHeight)};
    const cr = Math.cos(style.roll * rad), sr = Math.sin(style.roll * rad);
    const ct = Math.cos(style.tilt * rad), st = Math.sin(style.tilt * rad);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const nx = (x + .5) * 2 / size - 1, ny = (y + .5) * 2 / size - 1;
        const d = nx * nx + ny * ny;
        if (d >= 1) continue;
        const i = y * size + x, nz = Math.sqrt(1 - d);
        const east = nx * cr + ny * sr, down = ny * cr - nx * sr;
        const lat = Math.asin(-down * ct + nz * st), lon = Math.atan2(east, nz * ct + down * st);
        g.u[i] = Math.round((.5 + lon / (2 * Math.PI)) * mapWidth) & mask;
        g.row[i] = Math.round((.5 - lat / Math.PI) * (mapHeight - 1));
        g.z[i] = nz; g.rim[i] = (1 - nz) ** 2.8;
        image.data[4 * i + 3] = Math.min(255, (1 - d) * size * 115);
    }
    return g;
}

function illuminate(g, style, light) {
    const lx = sunPlanar * Math.cos(light / 32), ly = sunPlanar * Math.sin(light / 32), lz = sunDepth;
    const half = 1 / Math.hypot(lx, ly, lz + 1);
    const tilt = style.tilt * rad, roll = style.roll * rad;
    const rx = -Math.sin(roll) * Math.cos(tilt), ry = Math.cos(roll) * Math.cos(tilt), rz = -Math.sin(tilt);
    const ray = lx * rx + ly * ry + lz * rz;
    for (let y = 0; y < g.size; y++) for (let x = 0; x < g.size; x++) {
        const i = y * g.size + x, nz = g.z[i];
        if (!nz) continue;
        const nx = (x + .5) * 2 / g.size - 1, ny = (y + .5) * 2 / g.size - 1;
        const cosine = nx * lx + ny * ly + nz * lz, day = Math.max(0, cosine);
        let shade = .13 + 1.01 * day ** .69;
        if (style === worlds['gas-giant'] && Math.abs(ray) > .012) {
            const t = -(rx * nx + ry * ny + rz * nz) / ray;
            if (t > 0) {
                const d = (nx + lx*t)**2 + (ny + ly*t)**2 + (nz + lz*t)**2;
                if (d > 1.18**2 && d < 2.09**2) shade *= d > 1.73**2 && d < 1.80**2 ? .93 : .74;
            }
        }
        g.shade[i] = shade;
        g.night[i] = Math.max(0, Math.min(1, (.17 - cosine) * 3));
        g.air[i] = g.rim[i] * (.13 + .87 * Math.sqrt(day));
        if (style === worlds.terrestrial) {
            g.shine[i] = 127 * Math.max(0, (nx*lx + ny*ly + nz*(lz+1)) * half) ** 41;
        }
    }
    g.light = light;
    g.shift = null;
}

function paintSurface(g, type, src, shift, time) {
    const out = g.image.data, atmosphere = worlds[type].air;
    const home = type === 'terrestrial', giant = type === 'gas-giant', lava = type === 'volcanic';
    for (let row = 0; row < mapHeight; row++) {
        // Bounded shear lets the bands drift without tearing a vortex apart over a long voyage.
        const shear = Math.sin(time*.083) * jet[row];
        const offset = home ? 1.45*time + 3*shear : 7*shear;
        g.wind[row] = Math.round(offset * mapWidth / 360);
    }
    for (let i = 0; i < g.z.length; i++) {
        if (!g.z[i]) continue;
        const row = g.row[i], base = row * mapWidth, u = g.u[i] + shift, wind = g.wind[row];
        const p = (base + ((u + (giant ? wind : 0)) & mask)) * 4;
        let r = src[p], green = src[p+1], b = src[p+2];
        let light = g.shade[i], redGlow = 0, greenGlow = 0, blueGlow = 0;
        if (home) {
            const density = weather ? weather[base + ((u + wind) & mask)] / 255 : 0;
            const shadow = weather ? weather[base + ((u + wind + 4) & mask)] / 255 : 0;
            light *= 1 - .14 * shadow * (1 - density);
            const water = Math.min(1, Math.max(0, (b - r - 20) / 57));
            const sun = g.shine[i] * water * (1 - density);
            const city = (255 - src[p+3]) * g.night[i] * (1 - density);
            r += (239 - r) * density; green += (243 - green) * density; b += (247 - b) * density;
            redGlow = sun + city*3.4; greenGlow = sun + city*2.25; blueGlow = sun + city*.75;
        } else if (lava) {
            const active = heat ? heat[p >> 2] / 255 : 0;
            redGlow = 314*active;
            greenGlow = 171*active**2;
            blueGlow = 74*active**4;
        }
        const j = i * 4, air = g.air[i];
        out[j] = r * light + air * atmosphere[0] + redGlow;
        out[j+1] = green * light + air * atmosphere[1] + greenGlow;
        out[j+2] = b * light + air * atmosphere[2] + blueGlow;
    }
    g.ctx.putImageData(g.image, 0, 0);
    g.shift = shift; g.sample = time;
}
