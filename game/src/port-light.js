import {surface, createRandom, polygon, stroke, circle, TAU} from './textures.js';

export function drawPortExposure(canvas, days, frame, marked = null) {
    const c=canvas.getContext('2d');
    c.save(); c.scale(canvas.width/1000,canvas.height/480);
    c.drawImage(portPlate(0),0,0);
    const t=frame/60, cx=542, cy=235, r=204;
    if (days) {
        c.save(); c.beginPath(); c.arc(cx,cy,r,0,TAU); c.clip();
        c.drawImage(portPlate(days),0,0);
        drawTracks(c,t,days,marked);
        c.restore();
    } else drawTracks(c,t,0,marked);
    drawLensRim(c,cx,cy,r,days);
    c.fillStyle='#0b1625ce';c.fillRect(15,13,280,57);
    label(c,27,36,'KESTREL QUAY',19,'#e7f0ed');
    label(c,28,59,'NEAR-FIELD REFERENCE  /  NOW',12,'#9cc1cf');
    label(c,27,450,'BERTH 07',16,'#d2e3e4');
    c.fillStyle='#08121fd9'; c.fillRect(717,21,260,57);
    c.fillStyle=days?'#efbd86':'#8edcdb'; c.fillRect(717,21,3,57);
    label(c,731,43,'RING APERTURE',12,'#b6d7d9');
    label(c,730,66,days?days+' DAYS AGO':'PRESENT LIGHT',21,days?'#ffcf9a':'#c4f2ee');
    c.restore();
}

const plates=new Map();
function label(c,x,y,msg,size,color) {
    c.fillStyle=color; c.font='bold '+size+'px Consolas, monospace'; c.fillText(msg,x,y);
}
function lamp(c,x,y,r,color) {
    const glow=c.createRadialGradient(x,y,0,x,y,r);
    glow.addColorStop(0,color+'df'); glow.addColorStop(.23,color+'80'); glow.addColorStop(1,color+'00');
    c.fillStyle=glow; c.fillRect(x-r,y-r,r*2,r*2);
    c.fillStyle='#fff0cd'; c.fillRect(x-1.4,y-1,2.8,2);
}
// Both halves of the local atlas use the same camera. Register the concourse
// breach and docking finger before cutting the earlier light into the ring.
let harborAtlas;
export async function loadHarborExposure() {
    const image=new Image();
    image.src=new URL('../art/kestrel-quay.webp',import.meta.url).href;
    try {await image.decode();harborAtlas=image;}
    catch {harborAtlas=null;}
}

function portPlate(days) {
    if(plates.has(days))return plates.get(days);
    const canvas=surface(1000,480), c=canvas.getContext('2d');
    if(harborAtlas) {
        const strip=Math.floor(harborAtlas.height/2), origin=days===8?0:harborAtlas.height-strip;
        c.drawImage(harborAtlas,harborAtlas.width*.137,origin,strip*1000/480,strip,0,0,1000,480);
    } else {
        // A local optical schematic keeps both bearings usable if a browser cannot decode WebP.
        const lit=days===8;
        c.fillStyle=lit?'#81575a':'#1d3043';c.fillRect(0,0,1000,480);
        polygon(c,[[12,331],[301,204],[687,221],[959,310],[805,328],[310,246],[32,360]],lit?'#a47565':'#344554','#809598');
        for(let i=0;i<15;i++)stroke(c,[[280+i*22,221],[287+i*22,194],[296+i*22,224]],lit?'#ffbe83':'#536978',3);
        stroke(c,[[233,270],[235,93],[lit?390:295,lit?69:132]],'#a2aba8',8);
    }
    if(days===4) {
        const flare=c.createRadialGradient(569,288,2,569,288,156);
        flare.addColorStop(0,'#fff0c3');flare.addColorStop(.10,'#ffb677bc');
        flare.addColorStop(.42,'#ff774355');flare.addColorStop(1,'#eb6b3200');
        c.fillStyle=flare;c.fillRect(412,131,315,315);
        const rng=createRandom(409);
        for(let i=0;i<46;i++){
            const a=rng()*TAU,r=9+rng()*115,x=569+Math.cos(a)*r,y=288+Math.sin(a)*r;
            stroke(c,[[x,y],[x+Math.cos(a)*(2+r*.06),y+Math.sin(a)*(2+r*.06)]],'#ffbc838c',1.4);
        }
    }
    plates.set(days,canvas);return canvas;
}

function trackPositions(t,days) {
    const u=Math.min(1,t/6);
    return days===8 ? {north:{x:537+42*u,y:303-187*u},southeast:{x:539+124*u,y:308+56*u}}
        : {north:{x:579,y:116},southeast:{x:663,y:364}};
}

function drawTracks(c,t,days,marked) {
    const p=trackPositions(t,days), a=p.north, b=p.southeast;
    const powered=days===8 && t<2.7;
    if(powered) {
        stroke(c,[[a.x-2,a.y+6],[a.x-11,a.y+33]],'#ffb26092',5);
        stroke(c,[[a.x-2,a.y+6],[a.x-8,a.y+23]],'#ffefc8',2);
        lamp(c,a.x-3,a.y+10,15,'#ffbc77');
    }
    c.save();c.translate(a.x,a.y);c.rotate(-1.35);
    polygon(c,[[-13,-6],[-4,-9],[9,-5],[16,-1],[15,3],[5,7],[-12,5]],'#22374b',days===8?'#ebd7b0':'#778e9d');
    polygon(c,[[-12,-4],[-2,-6],[9,-4],[13,-1],[-3,0],[-12,-1]],days===8?'#bdac91':'#657582');
    c.fillStyle=powered?'#ffe1a2':'#84a0a6';c.fillRect(1,-4,6,2);c.restore();
    const pulse=(Math.cos(t*4)+1)/2;
    c.save();c.translate(b.x,b.y);c.rotate(t*.45);
    polygon(c,[[-5,-6],[5,-6],[5,6],[-5,6]],'#94674b','#d9c199');
    c.restore();lamp(c,b.x,b.y,9+pulse*13,'#ffba70');
    if(marked) {
        const point=p[marked];circle(c,point.x,point.y,17,'#aaf9e6',1.8);
        stroke(c,[[point.x+15,point.y-7],[point.x+28,point.y-20],[point.x+46,point.y-20]],'#aaf9e6',1.2);
    }
}

export function contactAt(u,v,days,frame) {
    const pos=trackPositions(frame/60,days);
    return Object.keys(pos).sort((a,b)=>distance(a)-distance(b)).find(key=>distance(key)<=36);
    function distance(key) {return Math.hypot(u*1000-pos[key].x,v*480-pos[key].y);}
}

function drawLensRim(c,x,y,r,days) {
    c.save();c.translate(x,y);
    circle(c,0,0,r+5,'#101d29',13);
    for(let i=0;i<48;i++){
        const a=i*TAU/48;
        circle(c,0,0,r+5,i%6===0?'#e0c39c':i%3===0?'#7a8b92':'#4b5f70',7,a,a+.106);
        if(i%2===0)stroke(c,[[Math.cos(a)*(r+10),Math.sin(a)*(r+10)],[Math.cos(a)*(r+15),Math.sin(a)*(r+15)]],'#b0c3c8',1.3);
    }
    circle(c,0,0,r-1,days?'#ffd49a':'#98dcd8',2);
    circle(c,0,0,r+14,'#8abac183',1);
    c.restore();
}
