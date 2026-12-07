import {polygon} from './textures.js';
import {bakeHullMaterial, drawLitHull} from './ship-light.js';
import {solarBearing} from './orbits.js';

export function drawCurvatureRing(c,front,time,thrust,overload,color,sun){
    c.save();c.translate(-33,0);c.rotate(-.23);
    const start=front?-Math.PI/2:Math.PI/2, end=start+Math.PI;
    const arc=(rx,ry,a,b,ink,width)=>{
        c.beginPath();c.ellipse(0,0,rx,ry,0,a,b);c.strokeStyle=ink;c.lineWidth=width;c.stroke();
    };
    if(!front&&thrust){
        c.save();c.scale(1,1.75);
        const glow=c.createRadialGradient(0,0,1,0,0,27);
        glow.addColorStop(0,overload?'#dcfffac9':'#bdfff870');glow.addColorStop(.55,'#65f6ea4a');glow.addColorStop(1,'#65f6ea00');
        c.fillStyle=glow;c.fillRect(-28,-28,56,56);c.restore();
    }
    arc(16,37,start,end,'#344a59',8);
    for(let i=0;i<10;i++){
        const a=start+i*Math.PI/10,b=a+Math.PI/10-.037;
        arc(16.4,37.4,a,b,i%3===0?'#9eaeae':'#687b88',5.3);
        const normal=Math.atan2(16*Math.sin((a+b)*.5),37*Math.cos((a+b)*.5));
        const incident=Math.max(0,Math.cos(normal-sun-.23));
        arc(18,39,a+.04,b-.04,'rgba(255,215,162,'+(.08+.87*incident)+')',.8+.8*incident);
        if(i%2===0){
            const m=a+.14,x=17*Math.cos(m),y=39*Math.sin(m);
            c.save();c.translate(x,y);c.rotate(Math.atan2(39*Math.cos(m),-17*Math.sin(m)));
            panel(c,'#536878',[[-4,-2.5],[3,-2.5],[4,-1],[3,2.5],[-4,2]]);
            c.fillStyle='#ffd69c';c.fillRect(-1.9,-2.4,3.5,1.5);c.restore();
        }
    }
    const flux=overload?3.6:thrust?2.7:1.7;
    c.shadowBlur=overload?10:4;c.shadowColor='#51e9ed';
    arc(13,33,start,end,'#62f0ed',flux);
    arc(13,33,start,end,overload?'#efffff':color,1.1);
    for(let i=0;i<4;i++){
        const a=start+((time*.7+i*.25)%1)*Math.PI;
        arc(14,34,a,Math.min(end,a+.09),'#eaffff',1.6);
    }
    c.restore();
}

// Render-only attitude damping also works when the player turns in place.
// Moving formations use the fixed-step flight track, so capture and high-refresh displays agree.
export class SurveyFleet {
    constructor(){this.heading=null;this.frame=null}

    draw(c,g,center,target,project,drawCone){
        const scanning=g.scanner.isScanning();
        const progress=scanning?g.scanner.progress/g.scanner.scanDuration:0;
        const spread=Math.min(1,progress*6);
        const bearing=Math.atan2(target.y-center.y,target.x-center.x);
        const angle=turnToward(g.ship.angle,bearing,spread);
        const lead={...center,angle};
        const tracks=[[],[],[]];
        let lag;
        for(const sample of g.shipTrail){
            const p={...project(sample),angle:sample.heading};
            lag=turnToward(lag??p.angle,p.angle,.16);
            tracks[0].push(local(p,exhaustPlane,0));
            for(const [index,side] of [[1,-1],[2,1]]){
                const escort=wing(p,lag,side,0);
                tracks[index].push(local(escort,exhaustPlane*escortScale,0));
            }
        }
        const dt=this.frame===null?60:Math.max(0,g.frameCount-this.frame);
        // Decayed trail samples can outlive a stopped ship.
        const moving=g.shipTrail.at(-1);
        const current=moving&&Math.hypot(moving.x-g.ship.x,moving.y-g.ship.y)<.01;
        const goal=current&&!scanning?lag:angle;
        this.heading=current&&!scanning?goal:turnToward(this.heading??goal,goal,1-Math.exp(-dt/6));
        this.frame=g.frameCount;
        const formationHeading=g.hud.cardOpen?angle:turnToward(this.heading,angle,spread);
        const escorts=[-1,1].map(side=>{
            if(scanning||g.hud.cardOpen)return wing(lead,formationHeading,side,spread);
            return {...project(formationMember(g.ship,g.formationHeading,side)),angle:g.formationHeading};
        });
        for(let i=0;i<tracks.length;i++)ribbon(c,tracks[i],i===0?4.4:1.7);
        if(scanning){
            const aperture=local(lead,63,0);
            drawCone(c,aperture,target,target.r,progress,g.frameCount/60);
            for(const [i,escort] of escorts.entries()){
                const side=i===0?-1:1;
                const hit=local({...target,angle:bearing},-target.r*.65,side*target.r*.62);
                const aim=Math.atan2(hit.y-escort.y,hit.x-escort.x);
                escort.angle=turnToward(escort.angle,aim,spread);
                const from=local(escort,62*escortScale,0);
                c.save();c.globalCompositeOperation='screen';
                c.beginPath();c.moveTo(from.x,from.y);c.lineTo(hit.x,hit.y);
                c.strokeStyle='#69dbe03d';c.lineWidth=3;c.stroke();
                c.strokeStyle='#adfff0b0';c.lineWidth=.95;c.stroke();
                c.fillStyle='#c8fff3';c.fillRect(hit.x-1.2,hit.y-1.2,2.4,2.4);c.restore();
            }
        }
        if(g.echo.phase==='escorting'){
            const settle=Math.min(1,(g.frameCount-g.echo.receivedAt)/50);
            const boat=local(lead,-114-40*(1-settle),74+26*(1-settle),formationHeading);
            drawLifeboat(c,boat,g.frameCount/60);
        }
        for(const escort of escorts)drawSurveyShip(c,escort,false,g.burning,g.frameCount/60,g.reactor,g.overload,solarBearing(escort,g.starMap.center));
        drawSurveyShip(c,lead,true,g.burning,g.frameCount/60,g.reactor,g.overload,solarBearing(g.ship,g.starMap.center));
    }
}

const escortScale = .45;
const exhaustPlane = -57;
const white = '#e6e9dc', titanium = '#b4c1c0', gunmetal = '#536470';
let cruiser, scout;

function panel(c, color, points) {
    polygon(c, points, color);
}

// All plate boundaries are cut from adjoining planes of different value.
function engine(c, y) {
    panel(c, '#718490', [[-57,y-4],[-53,y-5],[-37,y-4],[-33,y],[-39,y+4],[-56,y+4]]);
    panel(c, '#c3cdca', [[-55,y-3.8],[-51,y-4.4],[-38,y-3.3],[-40,y-1.6],[-53,y-1.6]]);
    panel(c, '#374e63', [[-58,y-3.7],[-54,y-3.1],[-54,y+3],[-58,y+3.8]]);
    c.fillStyle='#629dcc'; c.fillRect(-58,y-3.2,2,6.4);
    c.fillStyle='#ecffff'; c.fillRect(-58.4,y-2,1.2,4);
}

// Twin load-bearing bows enclose an open docking channel. The aft truss
// passes through the split ring so the near rim can occlude the machinery.
function cruiserHull(c){
    panel(c,'#52636f',[[-55,-14],[-39,-18],[0,-16],[19,-11],[26,0],[17,13],[-37,18],[-54,12]]);
    for(const side of [-1,1]){
        c.save();c.scale(1,side);
        panel(c,'#a1afae',[[-54,7],[-18,7],[-2,14],[-43,15],[-53,12]]);
        for(let i=0;i<4;i++){
            const x=-49+i*9;
            panel(c,'#405663',[[x,8],[x+8,8],[x+5,13]]);
        }
        // Blunt armored forward sponsons, with a bevel on the end face.
        panel(c,'#526470',[[-13,9],[0,5],[61,6],[71,10],[71,20],[58,22],[11,24],[-9,20]]);
        panel(c,side<0?'#e0e5da':'#b6c3c4',[[-10,10],[2,7],[32,8],[28,17],[6,20],[-9,17]]);
        panel(c,side<0?'#d6ded2':'#b0bdbb',[[33,8],[59,8],[67,11],[64,17],[31,17]]);
        panel(c,'#82949a',[[6,20],[62,17],[70,15],[70,19],[58,21],[16,23]]);
        panel(c,side<0?'#efaa63':'#82e5df',[[47,8],[54,8],[50,18],[43,18]]);
        panel(c,'#4d626f',[[61,9],[69,11],[69,16],[64,15]]);
        // Service hatches, ram plating and recessed navigation lamps on each bow.
        panel(c,'#798c94',[[5,9],[19,9],[16,13],[2,14]]);
        panel(c,'#c5d2cb',[[5.5,9.6],[16.6,9.6],[14.3,11.2],[4,11.8]]);
        for(let i=0;i<3;i++){
            const x=23+i*2.8;panel(c,'#536977',[[x,15],[x+1.3,15],[x+.1,17],[x-1.3,17]]);
        }
        panel(c,'#465966',[[52,19],[64,17],[64,18.6],[54,20.4]]);
        c.fillStyle='#e7b683';for(let i=0;i<3;i++)c.fillRect(54+i*3,18.4-i*.45,1.6,1);
        c.fillStyle='#d7fff5';c.fillRect(68.5,11.5,2.4,3.2);
        c.restore();
    }
    panel(c,'#445965',[[-24,-6],[-15,-13],[10,-12],[29,-6],[30,4],[11,10],[-15,10],[-23,5]]);
    panel(c,'#99aab0',[[-22,-7],[-13,-13],[9,-12],[26,-6],[8,-2],[-16,-2]]);
    panel(c,white,[[-15,-10],[-6,-16],[8,-15],[19,-9],[12,-6],[-11,-6]]);
    panel(c,'#768993',[[-11,-6],[12,-6],[19,-9],[17,-4],[10,-1],[-9,-2]]);
    c.fillStyle='#ffd19a';for(let i=0;i<5;i++)c.fillRect(-8+i*4,-4.5,2.5,1.6);
    panel(c,'#44545e',[[-2,-8],[11,-9],[21,-5],[18,-2],[1,-3]]);
    panel(c,'#cbd4c9',[[-4,-10],[7,-12],[18,-7],[13,-5],[-3,-6]]);
    for(const y of [-10,0,10])engine(c,y);
}

function scoutHull(c){
    panel(c,gunmetal,[[-42,-17],[-18,-20],[8,-12],[16,0],[7,14],[-22,21],[-43,15]]);
    for(const side of [-1,1]){
        c.save();c.scale(1,side);
        panel(c,'#748895',[[-49,7],[16,4],[55,8],[60,12],[58,20],[1,23],[-43,23],[-51,17]]);
        panel(c,side<0?white:titanium,[[-44,9],[14,6],[52,10],[54,15],[-9,17],[-43,19]]);
        panel(c,side<0?'#e8a169':'#75dbd4',[[28,8],[35,8.6],[31,16],[24,16]]);
        engine(c,14);c.restore();
    }
    panel(c,'#dae0d4',[[-26,-7],[-13,-12],[10,-7],[20,-2],[8,2],[-20,3]]);
    panel(c,'#687e8a',[[-20,3],[8,2],[20,-2],[15,4],[-14,7]]);
    c.fillStyle='#ffd499';c.fillRect(-8,2,14,1.5);
}

function curvatureWake(c,time,power){
    c.save();c.globalCompositeOperation='screen';
    if (power) {
        const wake = c.createLinearGradient(-170,0,-42,0);
        wake.addColorStop(0,'#486ffc00'); wake.addColorStop(.58,'#5ca7f841'); wake.addColorStop(1,'#85fff77d');
        c.fillStyle=wake; c.beginPath();
        c.moveTo(-43,-22); c.quadraticCurveTo(-113,-18,-170,0);
        c.quadraticCurveTo(-112,18,-43,22); c.closePath(); c.fill();
    }
    for(let i=0;i<2;i++){
        const phase=(time*(power?1.8:.8)+i*.5)%1;
        c.beginPath();c.ellipse(-51-phase*65,0,10+phase*5,27+phase*12,-.23,0,2*Math.PI);
        c.strokeStyle='rgba(133,255,242,'+((1-phase)*(power?.82:.35))+')';c.lineWidth=power?2.1:1.2;c.stroke();
    }
    c.restore();
}

function exhaust(c,y,time,thrust) {
    const length=thrust?40+2.8*Math.sin(time*23+y):6;
    const x=exhaustPlane;
    const glow=c.createLinearGradient(x,0,x-length,0);
    glow.addColorStop(0,'#f6ffff');glow.addColorStop(.18,'#c7eeff');
    glow.addColorStop(.45,'#70abffc9');glow.addColorStop(1,'#416bc600');
    panel(c,glow,[[x,y-3.1],[x-6,y-3.7],[x-length,y],[x-6,y+3.7],[x,y+3.1]]);
    if(thrust)for(let i=0;i<3;i++){
        const x0=x-4-6*i,w=1.9-i*.37;
        panel(c,'rgba(244,252,255,'+(.92-i*.18)+')',[[x0+2,y],[x0,y-w],[x0-2.5,y],[x0,y+w]]);
    }
}

export function drawSurveyShip(c,pose,flagship,thrust,time,mode,overload,starAngle){
    const sun=starAngle-pose.angle;
    const scale=flagship?1:escortScale;
    c.save();c.translate(pose.x,pose.y);c.rotate(pose.angle);c.scale(scale,scale);
    if(flagship){
        cruiser??=bakeHullMaterial(cruiserHull);
        if(thrust)curvatureWake(c,time,overload);
        drawCurvatureRing(c,false,time,thrust,overload,mode.color,sun);
        for(const y of [-11,0,11])exhaust(c,y,time,thrust);
    }else{
        scout??=bakeHullMaterial(scoutHull);for(const y of [-14,14])exhaust(c,y,time,thrust);
    }
    drawLitHull(c,flagship?cruiser:scout,sun);
    if(flagship)drawCurvatureRing(c,true,time,thrust,overload,mode.color,sun);
    c.fillStyle=mode.color;c.shadowColor=mode.color;c.shadowBlur=5;
    for(const side of [-1,1])c.fillRect(32,side*13,8,1.8);
    c.restore();
}

function local(pose,along,across,angle=pose.angle){
    const dx=Math.cos(angle),dy=Math.sin(angle);
    return {x:pose.x+along*dx-across*dy,y:pose.y+along*dy+across*dx,angle};
}
function turnToward(a,b,f){
    return a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*f;
}
export function formationMember(pose,heading,slot) {
    return slot ? wing(pose,heading,slot,0) : pose;
}

function drawLifeboat(c,pose,time) {
    c.save();c.translate(pose.x,pose.y);c.rotate(pose.angle);
    panel(c,'#506780',[[-18,-5],[-6,-8],[11,-6],[20,0],[11,6],[-17,6]]);
    panel(c,'#dbc3a0',[[-12,-5],[-4,-8],[10,-5],[14,-1],[0,1],[-14,0]]);
    panel(c,'#263c4e',[[1,-5],[8,-4],[12,-2],[3,-2]]);
    c.fillStyle='#acdcd3';c.fillRect(-19,-3,3,6);
    c.shadowBlur=8;c.shadowColor='#cffbe8';c.fillStyle=Math.sin(time*3)>.3?'#e8ffea':'#72b6a8';c.fillRect(-3,3,5,2);
    c.restore();
}
function wing(pose,heading,side,spread){
    return local(pose,-73+15*spread,side*(46+22*spread),heading);
}

function ribbon(c,samples,width){
    if(samples.length<2)return;
    const points=samples.map((p,i)=>{
        const n=Math.min(5,i,samples.length-1-i);
        let x=p.x,y=p.y;
        for(let k=1;k<=n;k++){x+=samples[i-k].x+samples[i+k].x;y+=samples[i-k].y+samples[i+k].y}
        return {x:x/(2*n+1),y:y/(2*n+1)};
    });
    // Stroke a rounded variable-width strip in three translucent layers.
    c.save();c.globalCompositeOperation='screen';c.lineCap='round';c.lineJoin='round';
    for(const [size,ink,alpha] of [[2.3,'119,161,248',.17],[1,'158,201,255',.68],[.35,'233,248,255',.94]]){
        for(let i=1;i<points.length;i++){
            const f=i/points.length;
            const a=points[i-1],b=points[i],next=points[i+1]??b;
            const x0=i===1?a.x:(a.x+b.x)/2,y0=i===1?a.y:(a.y+b.y)/2;
            c.beginPath();c.moveTo(x0,y0);c.quadraticCurveTo(b.x,b.y,(b.x+next.x)/2,(b.y+next.y)/2);
            c.strokeStyle='rgba('+ink+','+alpha*f+')';c.lineWidth=Math.max(.25,width*size*f);c.stroke();
        }
    }
    c.restore();
}

export function recordFlightTrail(g) {
    if (Math.hypot(g.ship.vx, g.ship.vy) > .45) {
        g.shipTrail.push({x: g.ship.x, y: g.ship.y, heading: g.ship.angle});
        if (g.shipTrail.length > 72) g.shipTrail.shift();
    } else if (g.shipTrail.length) g.shipTrail.shift();
}
