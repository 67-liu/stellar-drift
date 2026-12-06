// Deterministic, CPU-generated materials. All samples and all caches stay local.
import { createRandom } from './random.js';

const TAU = Math.PI * 2;
const N = 256;
const F = new Uint8Array(N * N);
const craterRelief = new Int8Array(N * N);
export let materialGeneration = 0;
let cache;
const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
export function surface(w, h = w, options = {}) {
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    // These canvases hold the originals for later frames. Prefer CPU backing so a
    // compositor reset doesn't erase the art together with the on-screen frame.
    canvas.getContext('2d', {...options, willReadFrequently:true});
    // A WebView may ignore the backing-store hint. A restored source has lost its
    // pixels; invalidate all dependent sprites once for this generation.
    const generation = materialGeneration;
    canvas.addEventListener('contextrestored', () => {
        if (generation === materialGeneration) {
            materialGeneration++;
            cache = null;
        }
    });
    return canvas;
}

function buildNoise() {
    const rng = createRandom(82741);
    craterRelief.fill(0);
    const sum = new Float32Array(F.length);
    for (let cells = 4, amplitude = 0.48; cells <= N; cells *= 2, amplitude *= 0.54) {
        const grid = Float32Array.from({length: cells * cells}, () => rng());
        const mask = cells - 1, cell = new Uint8Array(N), smooth = new Float32Array(N);
        for(let x=0;x<N;x++){
            const at=x*cells/N,f=at%1;cell[x]=at|0;smooth[x]=f*f*(3-2*f);
        }
        for (let y = 0; y < N; y++) {
            const row=cell[y]*cells,next=((cell[y]+1)&mask)*cells,sy=smooth[y];
            for (let x = 0; x < N; x++) {
                const col=cell[x],right=(col+1)&mask,sx=smooth[x];
                const top = grid[row + col] * (1 - sx) + grid[row + right] * sx;
                const base = grid[next + col] * (1 - sx) + grid[next + right] * sx;
                sum[y * N + x] += amplitude * (top + sy * (base - top));
            }
        }
    }
    for (let i = 0; i < F.length; i++) F[i] = clamp((sum[i] - 0.23) * 1.72) * 255;
    for (let i = 0; i < 190; i++) {
        const cx = rng() * N, cy = rng() * N, radius = 1.2 + rng() ** 3 * 12;
        for (let y = Math.floor(cy-radius-1); y <= cy+radius+1; y++)
            for (let x = Math.floor(cx-radius-1); x <= cx+radius+1; x++) {
                const dx = (x-cx)/radius, dy = (y-cy)/radius, d = Math.hypot(dx,dy);
                if (d > 1.12) continue;
                const relief = (dx+dy) * (d < .77 ? 19 : -33) * (1 - Math.abs(d-.83));
                craterRelief[((y & 255)<<8) + (x & 255)] += relief;
            }
    }
}
const address = (x, y) => (((y | 0) & 255) << 8) + ((x | 0) & 255);
const noise = (x, y) => F[address(x,y)] / 255;
function put(data, i, r, g, b, a) {
    data[i] = r; data[i+1] = g; data[i+2] = b; data[i+3] = a;
}

function makePlanets() {
    const maps = Array.from({length:6}, () => surface(N));
    const images = maps.map(canvas => canvas.getContext('2d').createImageData(N,N));
    const [sea, lava, dunes, gas, ice, cloud] = images.map(im => im.data);
    for (let y = 0; y < N; y++) {
        const ny = (y-127.5)/127.5, lat = Math.asin(ny)*84;
        for (let x = 0; x < N; x++) {
            const nx = (x-127.5)/127.5, rr = nx*nx + ny*ny;
            if (rr >= 1) continue;
            const nz = Math.sqrt(1-rr), lon = Math.atan2(nx,nz)*75;
            const u = lon+121, v = lat+127, i = (y*N+x)*4;
            const light = -0.67*nx - 0.48*ny + .565*nz;
            const sun = Math.max(0,light), shade = .092 + .95*sun;
            const rim = (1-nz)**3 * (.16+.84*sun);
            const alpha = Math.min(255,(1-rr)*16200);
            const broad = noise(u,v), fine = noise(u*4.3,v*4.3);
            const warp = noise(u*1.7+48,v*1.6+93);
            const terrain = noise(u*1.3+warp*32,v*1.7+fine*9);
            const land = terrain > .446;
            const spec = Math.max(0, -.38*nx-.27*ny+.883*nz)**30 * (land ? 0 : 190);
            const coast = land ? Math.max(0,1-(terrain-.446)*22) : 0;
            put(sea,i, (land?43+114*fine+53*coast:9)*shade+spec+48*rim,
                (land?63+92*terrain+28*coast:42+terrain*95)*shade+spec+138*rim,
                (land?35+47*fine:83+terrain*117)*shade+spec+235*rim,alpha);
            const cloudPhase = lat*.061 + lon*.029 + broad*5;
            const cloudCover = clamp((noise(u*1.3+28*Math.sin(cloudPhase),v*2.6+25*warp)-.47)*4);
            put(cloud,i,209,230,237,alpha*cloudCover*(.13+.78*sun));
            const ridge = Math.abs(noise(u*1.8+23*warp,v*1.8+14*fine)-.48);
            const hair = Math.abs(noise(u*4.1+12*warp,v*3.6)-.52);
            const fire = clamp(1-ridge*12)**2, seam = clamp(1-hair*32)*.4;
            const ember = Math.max(fire,seam*(.5+broad));
            const rock = (24+85*fine+38*terrain)*shade;
            put(lava,i,rock*1.1+335*ember+70*rim,rock*.77+186*ember**2+26*rim,
                rock*.76+84*ember**4+13*rim,alpha);
            const ridgeLayer = Math.sin(lat*.99+17*broad+fine*1.4)*.5+.5;
            const sediment = (.51+.28*fine+.21*ridgeLayer)*shade;
            const pit = craterRelief[address(u*1.3,v*1.4)]*(.4+sun);
            put(dunes,i,210*sediment+pit+60*rim,103*sediment+pit+28*rim,
                67*sediment+pit+25*rim,alpha);
            const stormX=(lon-6)/27, stormY=(lat-17)/10;
            const vortex = Math.exp(-(stormX*stormX+stormY*stormY)*.83);
            const belt = lat*.156 + .9*warp + fine*.17 + vortex*5;
            const band = .5+.5*Math.sin(belt);
            const silk = Math.sin(belt*7+warp*4)*.5 + .5;
            const pearl = clamp(.09+.72*band+.22*silk+.19*(fine-.5));
            put(gas,i,(145+107*pearl)*shade+85*rim,(78+153*pearl)*shade+74*rim,
                (55+153*pearl)*shade+75*rim,alpha);
            const fault = Math.abs(noise(u*2+warp*19,v*2.8)-.51);
            const frost = Math.max(0,1-20*fault)**2;
            const facet = Math.floor(terrain*8)/8;
            put(ice,i,(45+153*facet)*shade+106*frost+66*rim,
                (119+108*facet)*shade+159*frost+156*rim,
                (170+80*facet)*shade+166*frost+185*rim,alpha);
        }
    }
    images.forEach((im,i)=>maps[i].getContext('2d').putImageData(im,0,0));
    return maps;
}

function makeNebula() {
    const w = 640, h = 400, canvas = surface(w,h), ctx = canvas.getContext('2d');
    const im = ctx.createImageData(w,h);
    for (let y=0;y<h;y++) for (let x=0;x<w;x++) {
        const a=noise(x*.35+90,y*.48+50), b=noise(x*.94+24*a,y*.87-32*a);
        const c=noise(x*2.1+40*b,y*2.3+30*a);
        const axis = y-(h*.87-x*.48+50*Math.sin(x*.009+.4));
        const drift = axis + (a-.5)*91 + (b-.5)*40;
        const plume = Math.exp(-drift*drift/5350);
        const filaments = clamp((a*.38+b*.43+c*.19-.31)*2.3);
        const dust = clamp(.95-Math.abs(drift+(b-.5)*37)/21);
        const veil = plume*(.15+filaments**1.7)*(1-dust*.81);
        const gold = clamp(.65+.51*Math.sin(x*.012+.5)+(b-.5)*.8);
        const sparks = plume*Math.max(0,c-.60)*.44;
        put(im.data,(y*w+x)*4,6+veil*(77+106*gold)+sparks*121,
            8+veil*(40+68*gold)+sparks*69,19+veil*(108-56*gold)+31*a*a,255);
    }
    ctx.putImageData(im,0,0);
    return canvas;
}

export function getTextures() {
    if (cache) return cache;
    buildNoise();
    const [terrestrial, volcanic, desert, giant, ocean, clouds] = makePlanets();
    cache = { terrestrial, volcanic, desert, 'gas-giant':giant, ocean, clouds };
    return cache;
}
export function getNebula() {
    getTextures();
    if(cache.nebula==null)cache.nebula=makeNebula();return cache.nebula;
}

// The local bank is a lossless bake of this module and the orbital geometry.
// Header: eight ASCII bytes, then tightly packed RGBA planes in this order.
export const materialPlanes=[
    ...['terrestrial','volcanic','desert','gas-giant','ocean','clouds'].map(name=>[name,256,256]),
    ['nebula',640,400],['ringBack',448,180],['ringFront',448,180],['chassis',256,256],['wheel',160,160]
];
export async function loadMaterialBank(){
    try{
        const response=await fetch(new URL('./survey-materials.bin',import.meta.url));
        if(!response.ok)return false;
        const bytes=await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
        const total=materialPlanes.reduce((n,[,w,h])=>n+w*h*4,8);
        if(bytes.byteLength!==total||new TextDecoder().decode(bytes.slice(0,8))!=='SDRGBA01')return false;
        const loaded={};let offset=8;
        for(const [name,w,h] of materialPlanes){
            const pixels=new Uint8ClampedArray(bytes,offset,w*h*4),canvas=surface(w,h);
            canvas.getContext('2d',{willReadFrequently:true}).putImageData(new ImageData(pixels,w,h),0,0);
            loaded[name]=canvas;offset+=pixels.length;
        }
        cache=loaded;return true;
    }catch{return false}
}
