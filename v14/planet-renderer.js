import { getTextures, surface } from './src/textures.js';
import { createRandom } from './src/random.js';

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
function ringSprites() {
    const back=surface(448,180), front=surface(448,180);
    for(const [layer,near] of [[back,false],[front,true]]) {
        const c=layer.getContext('2d'), image=c.createImageData(448,180);
        for(let y=0;y<180;y++) for(let x=0;x<448;x++) {
            const px=(x-224)/100, py=(y-90)/100;
            if ((py>0)!==near) continue;
            const z=py/.34, radius=Math.hypot(px,z);
            if(radius<1.18 || radius>2.09) continue;
            // Ring-plane point and the ray toward the star, in view space.
            const pz=z*.94, t=-(-.55*px-.65*py+.525*pz);
            const shadow=t>0 && (px-.55*t)**2+(py-.65*t)**2+(pz+.525*t)**2<1;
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
let rings;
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
export function prepareOrbitalArt(rebuild=false){
    if(rebuild){rings=null;relay=null}
    const maps=getTextures();
    if(rings==null)rings=(maps.ringBack?[maps.ringBack,maps.ringFront]:ringSprites());
    if(relay==null)relay=(maps.chassis?{chassis:maps.chassis,ring:maps.wheel}:makeStation());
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
export function bodyArt(c,body,x,y,r,time=0) {
    if(r<=0) return;
    const maps=getTextures(); c.save(); c.translate(x,y);
    if(body.type==='station') station(c,r,time);
    else {
        if(body.type==='gas-giant'){if(rings==null)rings=(ringSprites());drawRing(c,rings[0],r)}
        const halo=c.createRadialGradient(0,0,r*.86,0,0,r*1.19);
        halo.addColorStop(0,body.color+'36'); halo.addColorStop(1,body.color+'00');
        c.fillStyle=halo;c.fillRect(-1.2*r,-1.2*r,2.4*r,2.4*r);
        c.drawImage(maps[body.type],-r,-r,2*r,2*r);
        if(body.type==='terrestrial'){
            c.save();c.rotate(time*.017);c.drawImage(maps.clouds,-r,-r,2*r,2*r);c.restore();
        }
        if(body.type==='ocean'){
            c.save(); c.rotate(-.27);
            for(let i=0;i<7;i++){
                c.beginPath();c.ellipse(0,-r*.63,r*(.73+i*.008),r*.18,i*.006,3.3,6.2);
                c.strokeStyle='rgba(124,255,224,'+(.08+.06*Math.sin(time+i)**2)+')';c.lineWidth=r*.024;c.stroke();
            }
            c.restore();
        }
        if(body.type==='gas-giant')drawRing(c,rings[1],r);
    }
    c.restore();
}
