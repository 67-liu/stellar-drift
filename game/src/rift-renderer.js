import {createRandom, getNebula} from './textures.js';
import {drawSurveyShip} from './ship.js';

// A split in the sky. The two banks drift independently around a strip of lensed starlight.
export function drawRiftMouth(c, x, y, height, seconds, returning = false) {
    const t=seconds, length=height/2, breadth=length*.30;
    const cold=returning?'#e6ab6e':'#72cbd6', hot=returning?'#fff2bc':'#c9fff5';
    c.save();c.translate(x,y);c.rotate(returning?.31:-.34);
    c.scale(breadth,length);
    const widthAt=u=>Math.max(0,1-u*u)**.78*(.80+.15*Math.sin(u*5.2+t*.53));
    const spine=u=>u*.38+.41*Math.sin(u*3.6+t*.21)+.10*Math.sin(u*12-t*.64);
    const bank=(u,side)=>spine(u)+side*widthAt(u);
    const ink=(side,offset,from=-1,to=1)=>{
        c.beginPath();
        for(let k=0;k<=30;k++){
            const u=from+(to-from)*k/30,w=widthAt(u);
            const px=bank(u,side)+offset*w*(.58+.22*Math.sin(u*10+side+t));
            if(k)c.lineTo(px,u);else c.moveTo(px,u);
        }
    };
    c.save();c.globalCompositeOperation='screen';
    const haze=c.createRadialGradient(0,0,0,0,0,1.35);
    haze.addColorStop(0,cold+'64');haze.addColorStop(.55,cold+'1b');haze.addColorStop(1,cold+'00');
    c.scale(2,1.15);c.fillStyle=haze;c.fillRect(-1.35,-1.35,2.7,2.7);c.restore();
    c.beginPath();
    for(let k=0;k<=32;k++){const u=k/16-1;if(k)c.lineTo(bank(u,-1),u);else c.moveTo(bank(u,-1),u);}
    for(let k=32;k>=0;k--){const u=k/16-1;c.lineTo(bank(u,1),u);}
    c.closePath();c.save();c.clip();
    const inside=c.createLinearGradient(-1,-.7,1,.65);
    inside.addColorStop(0,'#10213b');inside.addColorStop(.28,returning?'#805744':'#315461');
    inside.addColorStop(.45,'#112639');inside.addColorStop(.62,'#090e29');inside.addColorStop(.82,'#524061');inside.addColorStop(1,cold);
    c.fillStyle=inside;c.fillRect(-3,-1,6,2);
    for(const mote of lensStars){
        const u=((mote.y+t*.025)%1)*2-1, px=spine(u)+mote.x*widthAt(u);
        c.fillStyle=mote.warm?'#ffd5a1':'#d4fff3';
        c.globalAlpha=.50+.46*Math.sin(mote.y*11+t*.8)**2;
        c.fillRect(px,u,mote.size*.9,mote.size*.22);
    }
    c.restore();
    for(const side of [-1,1]){
        ink(side,0);c.strokeStyle=cold+'51';c.lineWidth=.20;c.stroke();
        ink(side,0);c.strokeStyle=side<0?hot:'#dab9e9';c.lineWidth=.047;c.stroke();
        for(let j=1;j<=3;j++){
            const fade=j===1?'9c':j===2?'55':'29';
            ink(side,side*j*.32,-.96+j*.048,.98-j*.071);
            c.strokeStyle=(side<0?cold:'#b694d9')+fade;c.lineWidth=.028;c.stroke();
        }
    }
    for(const facet of fractures){
        const u=facet.u+.031*Math.sin(t*.41+facet.ph),side=facet.side,w=widthAt(u);
        const px=bank(u,side)+side*w*facet.offset;
        c.beginPath();c.moveTo(px,u);c.lineTo(px+side*facet.dx,u-facet.span);c.lineTo(px+side*facet.dx*.52,u-facet.span*.28);c.closePath();
        c.fillStyle=(side<0?cold:'#e0b9eb')+(facet.warm?'78':'38');c.fill();
    }
    c.restore();
}

const rng=createRandom(28091);
const lensStars=Array.from({length:78},()=>({x:rng()*2-1,y:rng(),size:.012+rng()*.039,warm:rng()<.19}));
const fractures=Array.from({length:15},(_,i)=>({u:rng()*1.63-.80,side:i%2?1:-1,offset:.22+rng()*.77,dx:.10+rng()*.32,span:.042+rng()*.13,ph:rng()*6,warm:i%4===0}));
const trails=Array.from({length:108},()=>({angle:rng()*Math.PI*2,depth:rng(),speed:.8+rng()*.55,warm:rng()<.23}));

export function drawRiftPassage(c, stage, clock, ticks, duration, reactor, sun) {
    const width=1120,height=530,t=clock/60;
    const crossing=stage!=='threshold', out=stage==='outbound';
    const u=crossing?Math.min(1,ticks/duration):0, ease=u*u*(3-2*u);
    const cx=width*(.65-.09*ease),cy=height*(.49+.018*Math.sin(t*.32));
    c.save();c.fillStyle='#080f20';c.fillRect(0,0,width,height);
    c.globalAlpha=.67;c.drawImage(getNebula(),0,0,width,height);c.globalAlpha=1;
    for(const s of trails){
        const depth=(s.depth+t*(crossing?.52:.025)*s.speed)%1;
        const speed=crossing?Math.sin(Math.PI*u):0, rad=12+depth*depth*930;
        const ex=Math.cos(s.angle),ey=Math.sin(s.angle)*.65;
        const x=cx+ex*rad,y=cy+ey*rad,len=1+depth**2*(crossing?18+95*speed:4);
        c.strokeStyle=s.warm?'#ffd9a7':'#a7e9eb';c.globalAlpha=.23+.63*depth;
        c.lineWidth=.65+depth*.9;c.beginPath();c.moveTo(x-ex*len,y-ey*len);c.lineTo(x,y);c.stroke();
    }
    c.globalAlpha=1;
    const aperture=stage==='threshold'?306:out?285+445*ease:306+815*ease**2;
    drawRiftMouth(c,cx,cy,aperture,t,out);
    const sx=crossing?242+(cx-242)*ease:242,sy=cy+60*(1-ease);
    const scale=crossing?.92-.53*ease:.92;
    c.save();c.translate(sx,sy);c.scale(scale,scale);
    for(const side of [-1,1])drawSurveyShip(c,{x:-60,y:side*35,angle:-.15},false,crossing,t,reactor,false,sun);
    drawSurveyShip(c,{x:0,y:0,angle:-.15},true,crossing,t,reactor,false,sun);c.restore();
    if(crossing && u>.80){
        c.globalAlpha=(u-.80)*2.25;c.fillStyle=out?'#dbc49c':'#94d5ce';c.fillRect(0,0,width,height);
    }
    c.restore();
}

export function drawReturnGuide(c,y,lock,clock) {
    const cx=458-lock*230;
    drawRiftMouth(c,cx,y,119,clock/60,true);
    c.save();c.strokeStyle='#ffe6a5';c.lineWidth=2;
    for(const side of [-1,1]){
        c.beginPath();c.moveTo(164,y+side*35);c.lineTo(179,y+side*35);c.lineTo(185,y+side*29);c.stroke();
    }
    c.setLineDash([5,8]);c.strokeStyle='#f8da9596';c.beginPath();c.moveTo(190,y);c.lineTo(cx-12,y);c.stroke();c.restore();
}
