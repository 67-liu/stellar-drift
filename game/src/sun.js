import {createRandom, surface, TAU} from './textures.js';

export function drawCentralSun(c, position, radius, time) {
    const extent=3*radius;
    if(position.x < -extent || position.y < -extent || position.x > c.canvas.clientWidth+extent || position.y > c.canvas.clientHeight+extent)return;
    photosphere ??= bakePhotosphere();
    c.save();c.translate(position.x,position.y);c.scale(radius/70,radius/70);
    c.drawImage(photosphere,-210,-210);
    // Arched ribbons have two roots on the limb, with a moving knot of plasma.
    for (const [azimuth,height,span,phase] of prominences) {
        c.save();c.rotate(azimuth);
        const rise=height*(1+.08*Math.sin(time*.6+phase));
        const a={x:67,y:-span}, b={x:73+rise,y:-span*2.8}, d={x:69+rise*.84,y:span*2.1}, e={x:67,y:span};
        for(const [width,ink] of [[6,'#fc713923'],[2.1,'#ff9c61bb'],[.7,'#ffdc9b']]){
            c.beginPath();c.moveTo(a.x,a.y);c.bezierCurveTo(b.x,b.y,d.x,d.y,e.x,e.y);
            c.lineWidth=width;c.strokeStyle=ink;c.stroke();
        }
        const t=(time*.16+phase)%1,s=1-t;
        const x=s*s*s*a.x+3*s*s*t*b.x+3*s*t*t*d.x+t*t*t*e.x;
        const y=s*s*s*a.y+3*s*s*t*b.y+3*s*t*t*d.y+t*t*t*e.y;
        c.fillStyle='#fff0b9';c.beginPath();c.arc(x,y,1.25,0,TAU);c.fill();c.restore();
    }
    c.restore();
}

let photosphere;
const prominences=[[-.76,39,17,.17],[1.98,24,18,.69],[2.27,14,10,.46],[.63,14,13,.91]];
function bakePhotosphere() {
    const cvs=surface(420), c=cvs.getContext('2d'), rng=createRandom(597);
    c.translate(210,210);
    const glow=c.createRadialGradient(0,0,61,0,0,201);
    for(const [p,col] of [[0,'#ffe4a7'],[.08,'#ffc25edc'],[.2,'#ff9c426a'],[.42,'#ed703629'],[.77,'#bd56360a'],[1,'#bb4d3500']])glow.addColorStop(p,col);
    c.fillStyle=glow;c.fillRect(-210,-210,420,420);
    for(let i=0;i<680;i++){
        const a=rng()*TAU,stream=.5+.5*Math.sin(5*a+.9*Math.sin(3*a));
        const len=73+rng()**2*(18+78*stream), curl=.05+.12*rng();
        c.beginPath();c.moveTo(68*Math.cos(a),68*Math.sin(a));
        c.quadraticCurveTo(len*.88*Math.cos(a+curl),len*.88*Math.sin(a+curl),len*Math.cos(a+.06),len*Math.sin(a+.06));
        c.strokeStyle=i%3?'#ffc17b1a':'#ff854d27';c.lineWidth=.3+rng()*1.3;c.stroke();
    }
    const tile=surface(146), tc=tile.getContext('2d'), pixels=tc.createImageData(146,146);
    const grain=Array.from({length:38*38},()=>({x:rng(),y:rng()}));
    const spots=[[-.30,.13,.12],[-.44,.21,.059],[.43,-.28,.085],[.54,-.34,.044]];
    for(let y=0;y<146;y++)for(let x=0;x<146;x++){
        const u=(x-72.5)/70,v=(y-72.5)/70,dist=u*u+v*v;
        if(dist>=1)continue;
        const depth=Math.sqrt(1-dist);
        const sx=17+Math.atan2(u,depth)*9.5+.7*Math.sin(v*11),sy=17+Math.asin(v)*9+.6*Math.sin(u*12);
        const ix=Math.floor(sx),iy=Math.floor(sy);
        let first=5,second=5;
        for(let j=iy-1;j<=iy+1;j++)for(let i=ix-1;i<=ix+1;i++){
            const p=grain[j*38+i];
            const d=(sx-i-p.x)**2+(sy-j-p.y)**2;
            if(d<first){second=first;first=d;}else if(d<second)second=d;
        }
        const cell=Math.min(1,(Math.sqrt(second)-Math.sqrt(first))*6);
        let spot=0;
        for(const [a,b,r] of spots) {
            const d=((u-a)/r)**2+((v-b+(u-a)*.35)/(r*.70))**2;
            spot+=Math.exp(-d*1.6)*.55+Math.exp(-d*6)*.22;
        }
        const active=.045*Math.sin(11*u+3*Math.sin(5*v))*Math.cos(7*v-2*u)+.035*Math.sin(9*v+Math.sin(9*u));
        const heat=Math.min(1,Math.max(0,.20+.48*depth+.21*cell+active+.075*rng()-spot));
        const n=(y*146+x)*4;
        pixels.data[n]=181+74*Math.min(1,heat*1.7);
        pixels.data[n+1]=57+190*heat;
        pixels.data[n+2]=18+161*heat**1.8;
        pixels.data[n+3]=Math.min(255,(1-Math.sqrt(dist))*70*255);
    }
    tc.putImageData(pixels,0,0);c.drawImage(tile,-73,-73);
    c.beginPath();c.arc(0,0,70,0,TAU);c.strokeStyle='#ffcf88d9';c.lineWidth=1.5;c.stroke();
    return cvs;
}
