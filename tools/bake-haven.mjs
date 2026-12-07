// Bake rotating survey surfaces, Haven's independent clouds and Ember's night-side fissures.
import {writeFileSync} from 'node:fs';
import {deflateSync} from 'node:zlib';
import {bakeSurveySurfaces} from '../game/src/textures.js';

const width = 1024, height = 512;
const table = Uint8Array.from({length:256}, (_, i) => i);
let seed = 7129345;
function random() { seed = (Math.imul(seed,1664525)+1013904223)>>>0; return seed/4294967296; }
for (let i=255;i>0;i--) {const j=Math.floor(random()*(i+1));[table[i],table[j]]=[table[j],table[i]];}
const wrap = i => table[i&255];
const fade = t => t*t*(3-2*t);
const mix = (a,b,t) => a+(b-a)*t;
const clamp = n => Math.max(0,Math.min(1,n));
function noise(x,y,z) {
    const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z);
    const u=fade(x-i),v=fade(y-j),w=fade(z-k);
    const layer=h=>{
        const a=wrap(wrap(i)+j),b=wrap(wrap(i+1)+j),c=wrap(wrap(i)+j+1),d=wrap(wrap(i+1)+j+1);
        return mix(mix(wrap(a+h),wrap(b+h),u),mix(wrap(c+h),wrap(d+h),u),v)/255;
    };
    return mix(layer(k),layer(k+1),w);
}
function fbm(x,y,z,octaves) {
    let weight=1,sum=0,n=0;
    for(let i=0;i<octaves;i++){
        sum+=weight*noise(x,y,z);n+=weight;weight*=.51;
        const nx=y*1.92-z*.63+13; y=z*1.93+x*.64+23; z=x*1.94+y*.09+31; x=nx;
    }
    return sum/n;
}
const stride=1+width*4, pixels=Buffer.alloc(stride*height);
const weather=Buffer.alloc((width+1)*height);
for (let row=0;row<height;row++){
    const lat=(.5-row/(height-1))*Math.PI,ny=Math.sin(lat),q=Math.cos(lat);
    for (let col=0;col<width;col++){
        const lon=(col/width-.5)*2*Math.PI,x=q*Math.sin(lon),z=q*Math.cos(lon);
        const broad=fbm(x*1.85+25,ny*1.85+60,z*1.85+12,5);
        const warp=fbm(x*4.1+17,ny*4.1+9,z*4.1+42,4)-.5;
        const finer=fbm(x*13.8+45,ny*13.8+4,z*13.8+92,5)-.5;
        const land=broad+warp*.28+finer*.16-.521;
        const ridge=1-2*Math.abs(fbm(x*22+47,ny*22+31,z*22,4)-.5);
        const climate=clamp(.18+Math.abs(ny)*.36+fbm(x*2+17,ny*3+82,z*3+19,3)-.28);
        let r,g,b;
        if(land>0){
            const hills=clamp(land*5.5+(ridge-.75)*1.5);
            const sand=clamp((climate-.42)*2.8);
            r=mix(45,171,sand)+hills*32+finer*83;
            g=mix(105,151,sand)+hills*17+finer*72;
            b=mix(73,95,sand)+hills*39+finer*57;
            const coast=clamp(1-land/.014)*.64;
            r=mix(r,196,coast);g=mix(g,190,coast);b=mix(b,139,coast);
        }else{
            const shelf=Math.exp(land*43),blue=fbm(x*7+12,ny*7+20,z*7+8,3);
            r=8+14*shelf+blue*6;g=34+101*shelf+blue*20;b=71+78*shelf+blue*31;
        }
        const ice=clamp((Math.abs(ny)+warp*.17-.901)*12);
        r=mix(r,215,ice);g=mix(g,231,ice);b=mix(b,237,ice);
        // Two warped cloud decks wrap continuously around the sphere.
        const front=fbm(x*5+5*Math.sin(4*ny+2*z)+12,ny*9+warp*8+21,z*5+4*x,5);
        let clouds=clamp((front-.47)*4.2)*.84;
        const stormX=q*Math.sin(lon+.30),stormY=ny-.27;
        if(q*Math.cos(lon+.30)>.72) {
            const rad=Math.hypot(stormX,stormY), arm=.5+.5*Math.cos(Math.atan2(stormY,stormX)*3+rad*39-4*finer);
            clouds=Math.max(clouds,clamp((.39-rad)*5)*clamp((rad-.03)*20)*arm*.86);
        }
        weather[row*(width+1)+1+col]=Math.round(255*clamp(clouds*(1+finer*.32)));
        const coastal=land>0 && land<.045 && Math.abs(ny)<.84;
        const lights=coastal && random()>.77 ? Math.floor(45*random()) : 0;
        const i=row*stride+1+4*col;
        pixels[i]=Math.round(clamp(r/255)*255);pixels[i+1]=Math.round(clamp(g/255)*255);
        pixels[i+2]=Math.round(clamp(b/255)*255);pixels[i+3]=255-lights;
    }
}
const crcTable=Uint32Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0;});
function chunk(name,bytes){
    const type=Buffer.from(name);let crc=0xffffffff;
    for(const data of [type,bytes])for(const b of data)crc=crcTable[(crc^b)&255]^(crc>>>8);
    const out=Buffer.alloc(bytes.length+12);out.writeUInt32BE(bytes.length);type.copy(out,4);bytes.copy(out,8);
    out.writeUInt32BE((crc^0xffffffff)>>>0,8+bytes.length);return out;
}
function writeMap(name,colorType,data,w=width,h=height) {
    const header=Buffer.alloc(13);header.writeUInt32BE(w);header.writeUInt32BE(h,4);
    header[8]=8;header[9]=colorType;
    const png=Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',deflateSync(data,{level:9})),chunk('IEND',Buffer.alloc(0))]);
    writeFileSync(new URL('../game/art/'+name,import.meta.url),png);
}
writeMap('haven-surface.png',6,pixels);
writeMap('haven-weather.png',0,weather);
const {quadrants,thermal}=bakeSurveySurfaces(width,height);
// Blend both sides of the wrap in map coordinates, including the separate lava emission.
function joinMeridian(pixels, channels) {
    for(let row=0;row<height;row++) for(let x=0;x<24;x++) {
        const left=(row*width+x)*channels, right=(row*width+width-1-x)*channels;
        const mix=.5*(1-x/24)**2;
        for(let c=0;c<channels;c++) {
            const delta=mix*(pixels[right+c]-pixels[left+c]);
            pixels[left+c]=Math.round(pixels[left+c]+delta);
            pixels[right+c]=Math.round(pixels[right+c]-delta);
        }
    }
}
for(const plane of quadrants)joinMeridian(plane,4);
joinMeridian(thermal,1);
const atlasStride=width*8+1, atlas=Buffer.alloc(atlasStride*height*2);
for (const [i,plane] of quadrants.entries()) {
    const x=(i%2)*width*4, y=(i>>1)*height;
    for(let row=0;row<height;row++)
        atlas.set(plane.subarray(row*width*4,(row+1)*width*4),(y+row)*atlasStride+1+x);
}
const glow=Buffer.alloc((width+1)*height);
for(let row=0;row<height;row++)glow.set(thermal.subarray(row*width,(row+1)*width),row*(width+1)+1);
writeMap('survey-surfaces.png',6,atlas,width*2,height*2);
writeMap('ember-heat.png',0,glow);
