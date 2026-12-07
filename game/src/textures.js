import {drawPlanetGlobe} from './planet-globes.js';
import {solarBearing, sunPlanar, sunDepth} from './orbits.js';
import {moonPosition, drawMoon, drawMoonShadow} from './moon.js';

// Deterministic, CPU-generated materials. All samples and all caches stay local.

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

const N = 256;
const F = new Uint8Array(N * N);
const craterRelief = new Int8Array(N * N);
const rng = createRandom(82741);
const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
export function surface(w, h = w) {
    if (typeof OffscreenCanvas === 'function') return new OffscreenCanvas(w, h);
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    return canvas;
}

let noiseReady = false;
function buildNoise() {
    if (noiseReady) return;
    noiseReady = true;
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
    paintSurveyPlanes(images.map(im=>im.data),N,N,true);
    images.forEach((im,i)=>maps[i].getContext('2d').putImageData(im,0,0));
    return maps;
}

export function bakeSurveySurfaces(width,height) {
    buildNoise();
    const planes = Array.from({length:6},()=>new Uint8ClampedArray(width*height*4));
    const thermal = new Uint8Array(width*height);
    paintSurveyPlanes(planes,width,height,false,thermal);
    return {quadrants:[planes[3],planes[1],planes[2],planes[4]],thermal};
}

function smoothNoise(x,y) {
    const ix=Math.floor(x), iy=Math.floor(y), fx=x-ix, fy=y-iy;
    const a=F[((iy&255)<<8)+(ix&255)], b=F[((iy&255)<<8)+((ix+1)&255)];
    const c=F[(((iy+1)&255)<<8)+(ix&255)], d=F[(((iy+1)&255)<<8)+((ix+1)&255)];
    return ((a+(b-a)*fx)*(1-fy)+(c+(d-c)*fx)*fy)/255;
}

// A globe for the original sprite bank and the unlit rotating maps share this material recipe.
function paintSurveyPlanes(planes, width, height, globe, thermal) {
    const [sea,lava,dunes,gas,ice,cloud] = planes;
    const sample = globe ? noise : smoothNoise;
    for (let y=0; y<height; y++) {
        const ny=globe ? y*2/(height-1)-1 : (y+.5)*2/height-1;
        const lat=(globe ? Math.asin(ny) : ny*Math.PI/2)*84;
        for (let x=0; x<width; x++) {
            const nx=globe ? x*2/(width-1)-1 : (x+.5)*2/width-1, rr=nx*nx+ny*ny;
            if (globe && rr>=1) continue;
            const nz=globe?Math.sqrt(1-rr):1;
            const lon=(globe ? Math.atan2(nx,nz) : nx*Math.PI)*75;
            const u = lon+121, v = lat+127, i = (y*width+x)*4;
            const light = -0.67*nx - 0.48*ny + .565*nz;
            const sun = globe ? Math.max(0,light) : 1, shade = globe ? .092 + .95*sun : 1;
            const rim = globe ? (1-nz)**3 * (.16+.84*sun) : 0;
            const alpha = globe ? Math.min(255,(1-rr)*16200) : 255;
            const broad = sample(u,v), fine = sample(u*4.3,v*4.3);
            const warp = sample(u*1.7+48,v*1.6+93);
            const terrain = sample(u*1.3+warp*32,v*1.7+fine*9);
            const land = terrain > .446;
            const spec = globe ? Math.max(0, -.38*nx-.27*ny+.883*nz)**30 * (land ? 0 : 190) : 0;
            const coast = land ? Math.max(0,1-(terrain-.446)*22) : 0;
            put(sea,i, (land?43+114*fine+53*coast:9)*shade+spec+48*rim,
                (land?63+92*terrain+28*coast:42+terrain*95)*shade+spec+138*rim,
                (land?35+47*fine:83+terrain*117)*shade+spec+235*rim,alpha);
            const cloudPhase = lat*.061 + lon*.029 + broad*5;
            const cloudCover = clamp((sample(u*1.3+28*Math.sin(cloudPhase),v*2.6+25*warp)-.47)*4);
            put(cloud,i,209,230,237,alpha*cloudCover*(.13+.78*sun));
            const ridge = Math.abs(sample(u*1.8+23*warp,v*1.8+14*fine)-.48);
            const hair = Math.abs(sample(u*4.1+12*warp,v*3.6)-.52);
            const fire = clamp(1-ridge*12)**2, seam = clamp(1-hair*32)*.4;
            const ember = Math.max(fire,seam*(.5+broad));
            const rock = (24+85*fine+38*terrain)*shade;
            if(thermal)thermal[i/4]=Math.round(255*ember);
            const glow = globe ? ember : 0;
            put(lava,i,rock*1.1+335*glow+70*rim,rock*.77+186*glow**2+26*rim,
                rock*.76+84*glow**4+13*rim,alpha);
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
            const fault = Math.abs(sample(u*2+warp*19,v*2.8)-.51);
            const frost = Math.max(0,1-20*fault)**2;
            const facet = Math.floor(terrain*8)/8;
            put(ice,i,(45+153*facet)*shade+106*frost+66*rim,
                (119+108*facet)*shade+159*frost+156*rim,
                (170+80*facet)*shade+166*frost+185*rim,alpha);
        }
    }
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

let cache;
export function getTextures() {
    if (cache) return cache;
    const start = performance.now();
    buildNoise();
    const [terrestrial, volcanic, desert, giant, ocean, clouds] = makePlanets();
    cache = { terrestrial, volcanic, desert, 'gas-giant':giant, ocean, clouds };
    performance.measure('planet-texture-cache',{start,end:performance.now()});
    return cache;
}
export function getNebula() {
    getTextures();
    return cache.nebula ??= makeNebula();
}

// The local bank is a lossless bake of this module and the orbital geometry.
// Header: eight ASCII bytes, then tightly packed RGBA planes in this order.
export const materialPlanes=[
    ...['terrestrial','volcanic','desert','gas-giant','ocean','clouds'].map(name=>[name,256,256]),
    ['nebula',640,400],['ringBack',448,180],['ringFront',448,180],['chassis',256,256],['wheel',160,160]
];

// A small seeded random number generator (mulberry32): the same seed gives the same game,
// which is what makes the screenshot scenes repeatable.

export function createRandom(seed) {
  let a = seed | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function bodyArt(c,body,x,y,r,time=0) {
    if(r<=0) return;
    const maps=getTextures(); c.save(); c.translate(x,y);
    if(body.type==='station') station(c,r,time);
    else {
        const giant=body.type==='gas-giant', bearing=solarBearing(body);
        const moon=giant ? moonPosition(time) : null;
        if(giant){
            if(moon.z<0)drawMoon(c,moon,r,bearing);
            const key=Math.round(bearing*12);
            if(ringBearing!==key){rings=ringSprites(key/12);ringBearing=key;}
            drawRing(c,rings[0],r);
        }
        const halo=c.createRadialGradient(0,0,r*.86,0,0,r*1.19);
        halo.addColorStop(0,body.color+'36'); halo.addColorStop(1,body.color+'00');
        c.fillStyle=halo;c.fillRect(-1.2*r,-1.2*r,2.4*r,2.4*r);
        if(!drawPlanetGlobe(c,body,0,0,r,time)) {
            c.drawImage(maps[body.type],-r,-r,2*r,2*r);
            if(body.type==='terrestrial'){
                c.save();c.rotate(time*.017);c.drawImage(maps.clouds,-r,-r,2*r,2*r);c.restore();
            }
        }
        if(body.type==='ocean'){
            c.save(); c.rotate(-.27);
            for(let i=0;i<7;i++){
                c.beginPath();c.ellipse(0,-r*.63,r*(.73+i*.008),r*.18,i*.006,3.3,6.2);
                c.strokeStyle='rgba(124,255,224,'+(.08+.06*Math.sin(time+i)**2)+')';c.lineWidth=r*.024;c.stroke();
            }
            c.restore();
        }
        if(giant){
            drawMoonShadow(c,moon,r,bearing);
            drawRing(c,rings[1],r);
            if(moon.z>=0)drawMoon(c,moon,r,bearing);
        }
    }
    c.restore();
}

export const TAU = Math.PI * 2;
export function polygon(c, points, fill, edge) {
    c.beginPath(); c.moveTo(...points[0]);
    for (let i=1;i<points.length;i++) c.lineTo(...points[i]);
    c.closePath(); if(fill){c.fillStyle=fill;c.fill()} if(edge){c.strokeStyle=edge;c.stroke()}
}
function line(c,x,y,u,v,color,width=1) {
    c.beginPath(); c.moveTo(x,y); c.lineTo(u,v);
    c.strokeStyle=color; c.lineWidth=width; c.stroke();
}
function ringSprites(bearing=-2.52) {
    const back=surface(448,180), front=surface(448,180);
    const lx=sunPlanar*Math.cos(bearing+.31),ly=sunPlanar*Math.sin(bearing+.31);
    for(const [layer,near] of [[back,false],[front,true]]) {
        const c=layer.getContext('2d'), image=c.createImageData(448,180);
        for(let y=0;y<180;y++) for(let x=0;x<448;x++) {
            const px=(x-224)/100, py=(y-90)/100;
            if ((py>0)!==near) continue;
            const z=py/.34, radius=Math.hypot(px,z);
            if(radius<1.18 || radius>2.09) continue;
            // Ring-plane point and the ray toward the star, in view space.
            const pz=z*Math.sqrt(1-.34**2), t=-(lx*px+ly*py+sunDepth*pz);
            const shadow=t>0 && (px+lx*t)**2+(py+ly*t)**2+(pz+sunDepth*t)**2<1;
            const grain=.58+.21*Math.sin(radius*131)+.13*Math.cos(radius*287)+.08*Math.sin(radius*87);
            const gap=radius>1.73 && radius<1.80 ? .13 : radius<1.37 ? .37:1;
            const light=shadow?.22:1, i=(y*448+x)*4;
            image.data[i]=(133+113*grain)*light;
            image.data[i+1]=(112+105*grain)*light;
            image.data[i+2]=(111+90*grain)*light;
            image.data[i+3]=223*grain*gap;
        }
        c.putImageData(image,0,0);
    }
    return [back,front];
}
let rings, ringBearing;
function drawRing(c,layer,r) {
    c.save(); c.rotate(-.31);
    c.drawImage(layer,-2.24*r,-.9*r,4.48*r,1.8*r); c.restore();
}

function makeStation() {
    const chassis=surface(256), ring=surface(160), c=chassis.getContext('2d',{willReadFrequently:true});
    c.translate(128,128);c.lineWidth=1;
    for(const side of [-1,1]) {
        c.save(); c.scale(side,1);
        polygon(c,[[18,-3],[88,-4],[88,4],[18,5]],'#63767d','#b4b9a9');
        for(let x=24;x<86;x+=7) line(c,x,-3,x+5,4,'#26394a');
        for(const y of [-34,7]) {
            polygon(c,[[43,y],[96,y-4],[96,y+23],[43,y+27]],'#1e4356','#aac5c5');
            for(let k=1;k<9;k++) line(c,43+k*5.9,y-k*.44,43+k*5.9,y+27-k*.44,'#a29161',.85);
            for(let k=1;k<5;k++) line(c,43,y+k*5.4,96,y-4+k*5.4,'#59889a',.7);
        }
        c.restore();
    }
    const metal=c.getImageData(0,0,256,256),rng=createRandom(913);
    for(let i=0;i<metal.data.length;i+=4){
        if(!metal.data[i+3])continue;
        const grain=(rng()-.5)*15;
        for(let j=0;j<3;j++)metal.data[i+j]+=grain;
    }
    c.putImageData(metal,0,0);
    const wheel=ring.getContext('2d');wheel.translate(80,80);
    for(let i=0;i<16;i++) {
        const a=i*TAU/16, b=a+TAU/16;
        const p=(a,r)=>[Math.cos(a)*r,Math.sin(a)*r];
        polygon(wheel,[p(a,48),p(b,48),p(b,32),p(a,32)],i%3?'#61747b':'#baa58a','#14222a');
        line(wheel,...p(a,46),...p(b,46),'#e2e4c7',2);
        if(i%2===0) {
            polygon(wheel,[p(a-.04,35),p(a+.04,35),p(a+.12,7),p(a-.12,7)],'#9aa397');
            wheel.fillStyle=i%3?'#ffad57':'#fe5445'; wheel.fillRect(...p(a,42),3,3);
        }
    }
    polygon(wheel,[[0,-15],[13,-8],[14,8],[2,16],[-14,8],[-14,-7]],'#cad5c5','#304757');
    wheel.fillStyle='#f9bb74';wheel.fillRect(-4,-4,8,8);return {chassis,ring};
}
let relay;
export function prepareOrbitalArt(){
    const maps=getTextures();
    rings??=maps.ringBack?[maps.ringBack,maps.ringFront]:ringSprites();
    relay??=maps.chassis?{chassis:maps.chassis,ring:maps.wheel}:makeStation();
}
export function orbitalLayers(){
    prepareOrbitalArt();return {ringBack:rings[0],ringFront:rings[1],chassis:relay.chassis,wheel:relay.ring};
}
function station(c,r,time){
    prepareOrbitalArt();c.save();c.scale(r/78,r/78);c.rotate(-.22);
    c.drawImage(relay.chassis,-128,-128);c.scale(1,.69);c.rotate(time*.16);
    c.drawImage(relay.ring,-80,-80);
    for(let i=0;i<4;i++){
        c.rotate(Math.PI/2);c.globalAlpha=.3+.7*Math.max(0,Math.sin(time*4+i));
        c.fillStyle=i%2?'#ff5f4d':'#ffc37c';c.fillRect(40,-2,5,4);
    }
    c.restore();
}

export function stroke(c,points,color,width=1){
    c.beginPath();c.moveTo(...points[0]);for(let i=1;i<points.length;i++)c.lineTo(...points[i]);
    c.strokeStyle=color;c.lineWidth=width;c.stroke();
}
export function circle(c,x,y,r,color,width=1,start=0,end=TAU){
    c.beginPath();c.arc(x,y,r,start,end);c.strokeStyle=color;c.lineWidth=width;c.stroke();
}
export function text(c,s,x,y,color='#d8dedc',size=11){
    c.font=size+'px Consolas, monospace';c.fillStyle=color;c.fillText(s,x,y);
}
export function lock(c,x,y,r,t){
    c.save();c.translate(x,y); c.rotate(.12*Math.sin(t*.62));
    const a=r*1.13,k=Math.max(9,r*.19);
    for(let i=0;i<4;i++){stroke(c,[[-a,-a+k],[-a,-a],[-a+k,-a]],'#9de5df',1.5);c.rotate(Math.PI/2)}
    c.restore();
}
