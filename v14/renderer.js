import {surface,getNebula,materialGeneration} from './src/textures.js';
import {createRandom} from './src/random.js';
import {SurveyFleet,resetShipArt} from './src/ship.js';
import {TAU,polygon,bodyArt,prepareOrbitalArt} from './planet-renderer.js';

const chartLabelRise={terrestrial:-40,'gas-giant':-31,volcanic:24};

function stroke(c,points,color,width=1){
    c.beginPath();c.moveTo(...points[0]);for(let i=1;i<points.length;i++)c.lineTo(...points[i]);
    c.strokeStyle=color;c.lineWidth=width;c.stroke();
}
function circle(c,x,y,r,color,width=1,start=0,end=TAU){
    c.beginPath();c.arc(x,y,r,start,end);c.strokeStyle=color;c.lineWidth=width;c.stroke();
}
function text(c,s,x,y,color='#d8dedc',size=11){
    c.font=size+'px Consolas, monospace';c.fillStyle=color;c.fillText(s,x,y);
}
function star(c,x,y,r,tint){
    const glow=c.createRadialGradient(x,y,0,x,y,r);
    glow.addColorStop(0,'#fffaed');glow.addColorStop(.12,tint+'e0');glow.addColorStop(.35,tint+'40');glow.addColorStop(1,tint+'00');
    c.fillStyle=glow;c.fillRect(x-r,y-r,2*r,2*r);
    polygon(c,[[x-r*1.45,y],[x-1,y-1],[x,y-r],[x+1,y-1],[x+r*1.45,y],[x+1,y+1],[x,y+r],[x-1,y+1]],tint+'bb');
}
function spaceDust(){
    const atlas=surface(1450,890), c=atlas.getContext('2d'),rng=createRandom(9231);
    for(let i=0;i<2400;i++){
        const x=rng()*atlas.width,y=rng()*atlas.height,r=rng();
        if(i%117===0)star(c,x,y,3+7*r,i%2?'#ffd9ae':'#b6dbff');
        else{c.fillStyle=i%4?'#c8d8e5':'#efbc9a';c.globalAlpha=.24+r*.65;c.fillRect(x,y,.5+r, .5+r)}
        c.globalAlpha=1;
    }
    return atlas;
}
function spaceBackdrop(nebula,stars,opacity){
    const backdrop=surface(nebula.width,nebula.height,{alpha:false});
    const c=backdrop.getContext('2d');
    c.fillStyle='#080c18';
    c.fillRect(0,0,backdrop.width,backdrop.height);
    c.globalAlpha=opacity;
    c.globalCompositeOperation='screen';
    c.drawImage(nebula,0,0);
    c.globalAlpha=1;
    c.globalCompositeOperation='source-over';
    c.drawImage(stars,0,0,backdrop.width,backdrop.height);
    return backdrop;
}
function rocks(){
    const rng=createRandom(407);
    return Array.from({length:8},()=>{
        const cvs=surface(48), c=cvs.getContext('2d'),points=[];
        for(let j=0;j<8;j++){const a=j*TAU/8,r=13+rng()*9;points.push([24+Math.cos(a)*r,24+Math.sin(a)*r*.78])}
        for(let j=0;j<8;j++){
            const shade=56+Math.cos(j*TAU/8+2.1)*26+rng()*20;
            polygon(c,[[19,21],points[j],points[(j+1)%8]],'rgb('+[shade*1.12,shade,shade*1.02].join(',')+')');
        }
        return cvs;
    });
}
function corona(){
    const canvas=surface(300),c=canvas.getContext('2d'),rng=createRandom(887);c.translate(150,150);
    const glow=c.createRadialGradient(0,0,0,0,0,142);
    [[0,'#ffffe6'],[.115,'#fff9bf'],[.145,'#ffca6d'],[.20,'#ff9a3d9c'],[.42,'#e36c303e'],[1,'#d56c2100']].forEach(([v,h])=>glow.addColorStop(v,h));
    c.fillStyle=glow;c.fillRect(-150,-150,300,300);
    for(let j=0;j<360;j++){const a=rng()*TAU,b=a+.02+rng()*.34,r=21+rng()**3*61;
        c.beginPath();c.moveTo(18*Math.cos(a),18*Math.sin(a));c.quadraticCurveTo(r*Math.cos(b),r*Math.sin(b),20*Math.cos(b+.14),20*Math.sin(b+.14));
        c.strokeStyle='rgba(255,185,87,'+(.04+rng()*.19)+')';c.lineWidth=.7;c.stroke();
    }
    for(let i=0;i<850;i++){
        const a=rng()*TAU,r=19*Math.sqrt(rng());c.fillStyle=i%3?'#faad441f':'#fffcdb63';
        c.fillRect(Math.cos(a)*r,Math.sin(a)*r,1.6,1.1);
    }
    for(let i=0;i<8;i++){
        const a=i*.79+.21;c.save();c.rotate(a);
        c.beginPath();c.moveTo(19,-3);c.bezierCurveTo(45,-18,52,1,23,6);
        c.strokeStyle='#ffb55c79';c.lineWidth=1;c.stroke();c.restore();
    }
    return canvas;
}
function lock(c,x,y,r,t){
    c.save();c.translate(x,y); c.rotate(.12*Math.sin(t*.62));
    const a=r*1.13,k=Math.max(9,r*.19);
    for(let i=0;i<4;i++){stroke(c,[[-a,-a+k],[-a,-a],[-a+k,-a]],'#9de5df',1.5);c.rotate(Math.PI/2)}
    c.restore();
}
function scanCone(c,s,b,r,p,t){
    const dx=b.x-s.x,dy=b.y-s.y,d=Math.hypot(dx,dy); if(d<5)return;
    const a=Math.atan2(dy,dx), reach=Math.max(1,d-r*.25);
    c.save();c.translate(s.x,s.y);c.rotate(a);
    const fan=c.createLinearGradient(0,0,reach,0);
    fan.addColorStop(0,'#c8ffffd4');fan.addColorStop(.25,'#6de1e85a');fan.addColorStop(1,'#e9ba673c');
    polygon(c,[[0,0],[reach,-r*.72],[reach,r*.72]],fan);
    for(let i=-4;i<=4;i++)stroke(c,[[0,0],[reach,r*.18*i]],i%4?'#90eae333':'#c6fff1b8');
    for(let i=1;i<=9;i++){const f=(i/9+t*.18)%1;stroke(c,[[reach*f,-r*.72*f],[reach*f,r*.72*f]],'#c6fff154')}
    c.restore();
    for(let i=0;i<3;i++){const f=(p*2+i/3)%1;circle(c,b.x,b.y,r*(1.1+.60*f),'rgba(131,243,230,'+(.62*(1-f))+')',1.3)}
    circle(c,b.x,b.y,r*1.22,'#e6a36042',4);
    circle(c,b.x,b.y,r*1.22,'#ffd68e',3,-Math.PI/2,-Math.PI/2+TAU*p);
    const label='扫描中 '+Math.floor(p*100+1e-5)+'%';
    c.font='bold 14px Consolas';const w=c.measureText(label).width;
    c.fillStyle='#091720ee';c.fillRect(b.x-w/2-8,b.y+r*1.34,w+16,24);
    text(c,label,b.x-w/2,b.y+r*1.34+17,'#c9fff2',14);
}
function polar(c,x,y,rings,map){
    c.save();
    for(let i=0;i<rings.length;i++){
        const {r,label}=rings[i];
        circle(c,x,y,r,map?'#bdd5d582':'#9fb3ba36');
        c.setLineDash([2,9]);circle(c,x,y,r+4,'#adbec24a');c.setLineDash([]);
        for(let k=0;k<120;k++){
            const a=k*TAU/120,major=k%10===0,dx=Math.cos(a),dy=Math.sin(a),len=major?7:2.5;
            stroke(c,[[x+(r-len)*dx,y+(r-len)*dy],[x+r*dx,y+r*dy]],major?'#b3c3c473':'#b3c3c432');
        }
        const a=map?1.43:i===0?.37:2.12;
        text(c,label.toUpperCase(),x+Math.cos(a)*r+4,y+Math.sin(a)*r-4,map?'#abbfc5':'#84959d',10);
    }
    const r=rings[rings.length-1].r;
    if(map){
        for(let k=0;k<4;k++){const a=k*TAU/4-Math.PI/2,dx=Math.cos(a),dy=Math.sin(a);
            c.setLineDash([2,6]);stroke(c,[[x,y],[x+dx*r,y+dy*r]],'#819aa050');c.setLineDash([]);
            const lx=x+dx*(r+14),ly=y+dy*(r+14)+(k===1?-16:0);c.textAlign='center';text(c,('00'+k*90).slice(-3)+'°',lx,ly+4,'#a9b7b9',10);
        }
    }else{
        const r=rings[0].r;
        for(let k=0;k<4;k++){const a=k*TAU/4-Math.PI/2;text(c,('00'+k*90).slice(-3)+'°',x+Math.cos(a)*(r+7),y+Math.sin(a)*(r+7),'#92a2aa',10)}
    }
    c.restore();
}
function route(c,a,b,selected,map){
    const mx=(a.x+b.x)/2, my=(a.y+b.y)/2, bend=map?.09:.13;
    const cx=mx+(b.y-a.y)*bend,cy=my-(b.x-a.x)*bend;
    c.beginPath();c.moveTo(a.x,a.y);c.quadraticCurveTo(cx,cy,b.x,b.y);
    c.strokeStyle=selected?'#ffbc7be0':map?'#9adedab3':'#b6cdcc66';c.lineWidth=selected?1.6:1;c.setLineDash(selected?[7,5]:[3,6]);c.stroke();c.setLineDash([]);
    if(selected&&!map && Math.hypot(a.x-b.x,a.y-b.y)>160){
        const x=(mx+cx)/2,y=(my+cy)/2;
        c.fillStyle='#161923dd';c.fillRect(x-40,y-10,80,18);
        text(c,b.body.fuel+' F / '+b.body.days+' d',x-32,y+3,'#ffc798',11);
    }
}
export class Renderer{
    constructor(canvas,isTouch=false){
        this.canvas=canvas;
        const embeddedAndroid=isTouch&&/Android/i.test(navigator.userAgent)&&/MicroMessenger|TapTap|;\s*wv\b/i.test(navigator.userAgent);
        this.software=embeddedAndroid&&!('oncontextlost' in canvas);
        this.c=canvas.getContext('2d',{alpha:false,willReadFrequently:this.software});
        if(!this.c)throw new Error('The flight display requires a 2D canvas.');
        if(isTouch&&!this.software){
            // Keep fast rasterization during normal play. If the host drops the
            // surface, reattach a CPU-backed display to the same input surface.
            canvas.addEventListener('contextlost',event=>{
                if(!canvas.parentNode)return;
                const replacement=canvas.cloneNode(false);
                const context=replacement.getContext('2d',{alpha:false,willReadFrequently:true});
                if(!context)return;
                canvas.parentNode.replaceChild(replacement,canvas);
                this.canvas=replacement;this.c=context;this.software=true;
                if(event.cancelable)event.preventDefault();
            },{once:true});
        }
        this.fleet=new SurveyFleet();
        this.hits=[];
        this.isTouch=isTouch;
        this.chartVisible=false;
        this.chartLabelWidths=new Map();
        this.loadArt();
    }
    loadArt(){
        prepareOrbitalArt(true);
        resetShipArt();
        this.nebula=getNebula();this.stars=spaceDust();this.rocks=rocks();this.sun=corona();
        this.backdrops=this.isTouch?[spaceBackdrop(this.nebula,this.stars,.96),spaceBackdrop(this.nebula,this.stars,.24)]:null;
        this.artGeneration=materialGeneration;
    }
    resize(){
        const width=this.canvas.clientWidth,height=this.canvas.clientHeight;
        if(width<2||height<2)return false;
        const nativeDpr=window.devicePixelRatio||1;
        const dpr=this.isTouch?Math.min(nativeDpr,this.software?1:1.5):nativeDpr;
        const pixelsWide=Math.round(width*dpr),pixelsHigh=Math.round(height*dpr);
        if(this.canvas.width!==pixelsWide)this.canvas.width=pixelsWide;
        if(this.canvas.height!==pixelsHigh)this.canvas.height=pixelsHigh;
        this.rotated=this.isTouch&&document.documentElement.classList.contains('portrait');
        this.w=this.rotated?height:width;
        this.h=this.rotated?width:height;
        // Restoring a 2D context also resets its matrix, even without a resize.
        const sx=pixelsWide/width,sy=pixelsHigh/height;
        if(this.rotated)this.c.setTransform(0,sy,-sx,0,pixelsWide,0);
        else this.c.setTransform(sx,0,0,sy,0,0);
        return true;
    }
    clientPoint(clientX,clientY){
        const box=this.canvas.getBoundingClientRect();
        if(!box.width||!box.height)return null;
        const u=(clientX-box.left)/box.width,v=(clientY-box.top)/box.height;
        return this.rotated?{x:v*this.w,y:(1-u)*this.h}:{x:u*this.w,y:v*this.h};
    }
    planetLabel(p,selected,map,originX,available){
        const {body,x,y,r}=p;
        const room=body.name.length*7.3+(selected?105:28);
        // On a phone the two inner planets are too close to label both on the right.
        const compactGasLabel=this.isTouch&&body.type==='gas-giant';
        const left=map?(x<originX||compactGasLabel):x+r+room>available-8;
        const side=left?-1:1;
        const chartRise=compactGasLabel?-6:(chartLabelRise[body.type]??-12);
        const rise=map?chartRise:Math.min(32,r*.52);
        const elbowX=x+side*(r+13),yLine=y+rise,textX=elbowX+side*13;
        const name=(body.locked?'◇ ':body.discovered?'◆ ':'')+body.name.toUpperCase();
        const cost=body.fuel+' F · '+body.days+' d';
        const detail=map?(body.type==='station'?(body.locked?'ENCRYPTED / ':'DECODED / '):'')+cost:
            selected?'T'+String(body.id).padStart(2,'0')+' / '+body.classification.toUpperCase()+' / '+cost:'';
        const label={side,rise,elbowX,yLine,textX,name,detail};
        if(map){
            const key=name+'|'+detail;
            let width=this.chartLabelWidths.get(key);
            if(width===undefined){
                this.c.font='13px Consolas, monospace';
                const nameWidth=this.c.measureText(name).width;
                this.c.font='10px Consolas, monospace';
                width=Math.max(nameWidth,this.c.measureText(detail).width);
                this.chartLabelWidths.set(key,width);
            }
            const start=left?textX-width:textX;
            label.bounds={left:start-4,right:start+width+4,top:yLine-19,bottom:yLine+16};
        }
        return label;
    }
    render(g){
        if(!this.resize()){this.hits=[];return}
        if(this.artGeneration!==materialGeneration)this.loadArt();
        const {c,w,h}=this,t=g.frameCount/60,map=g.mapOpen;
        const avail=document.getElementById('tactical-panel').offsetLeft;
        const backdrop=this.backdrops&&this.backdrops[map?1:0];
        if(avail<=0||(backdrop&&(!backdrop.width||!backdrop.height))){
            this.hits=[];
            return;
        }
        const sceneScale=Math.min(w/1280,h/800);
        const zoom=sceneScale*(g.scanner.isScanning()||g.hud.cardOpen?1.65:1);
        const ship={x:avail*(g.scanner.isScanning()?.40:.465),y:h*.508};
        const origin={x:avail*.49,y:h*.503}, mr=Math.min(avail*.35,h*.315);
        if(g.scanner.isScanning()){
            ship.x=avail*.70-(g.target.x-g.ship.x)*zoom;
            ship.y=h*.56-(g.target.y-g.ship.y)*zoom;
        }else if(g.hud.cardOpen){
            const card=document.getElementById('discovery-card').getBoundingClientRect();
            const edge=this.clientPoint(card.left,card.top);
            ship.x=Math.max(78,Math.min((edge?edge.x:avail)-78,avail*.25-(g.target.x-g.ship.x)*zoom));
            ship.y=Math.max(175,Math.min(h-164,h*.50-(g.target.y-g.ship.y)*zoom));
        }
        const project=(p)=>map?{x:origin.x+(p.x-g.starMap.center.x)*mr/1350,y:origin.y+(p.y-g.starMap.center.y)*mr/1350}:
            {x:ship.x+(p.x-g.ship.x)*zoom,y:ship.y+(p.y-g.ship.y)*zoom};
        // The chart expands the inner system so neighboring orbits stay legible.
        const plot=(b)=>{
            if(!map)return project(b);
            const dx=b.x-g.starMap.center.x,dy=b.y-g.starMap.center.y,a=Math.atan2(dy,dx);
            const d=Math.hypot(dx,dy), radius=d<=280?d/280*.41:d<=790?.43+(d-280)/510*.28:.73+Math.min(1,(d-790)/560)*.27;
            return {x:origin.x+Math.cos(a)*mr*radius,y:origin.y+Math.sin(a)*mr*radius};
        };
        if(backdrop){
            c.drawImage(backdrop,0,0,w,h);
        }else{
            c.fillStyle='#080c18';c.fillRect(0,0,w,h);
            c.globalCompositeOperation='screen';c.globalAlpha=map?.24:.96;
            c.drawImage(this.nebula,0,0,w,h);c.globalAlpha=1;c.globalCompositeOperation='source-over';
            const sx=((g.ship.x*.026%70)+70)%70,sy=((g.ship.y*.025%60)+60)%60;
            c.drawImage(this.stars,-sx,-sy,w+70,h+60);
        }
        const center=project(g.starMap.center), bodies=g.starMap.celestialBodies;
        polar(c,center.x,center.y,g.starMap.sectorRings.map((ring,i)=>({r:map?mr*[.42,.72,1][i]:ring.radius*zoom,label:ring.label})),map);
        for(const ast of g.starMap.asteroids){
            const pos=plot(ast),size=map?ast.size*.33:ast.size*zoom*1.8;
            if(pos.x < -size||pos.x>w+size||pos.y< -size||pos.y>h+size)continue;
            c.save();c.translate(pos.x,pos.y);c.rotate(ast.rotation+ast.spin*t);c.drawImage(this.rocks[ast.shape],-size,-size,size*2,size*2);c.restore();
        }
        const sr=map?52:105*zoom;c.drawImage(this.sun,center.x-sr,center.y-sr,2*sr,2*sr);
        const items=bodies.map(body=>({...plot(body),body,r:map?(body.type==='gas-giant'?21:body.type==='station'?24:18)*sceneScale:body.size*zoom}));
        this.hits=items;this.chartVisible=map;
        const target=items.find(p=>p.body===g.target),scan=g.scanner.isScanning();
        if(map){
            for(const p of items)p.label=this.planetLabel(p,p===target,true,origin.x,avail);
            for(const [i,j] of [[0,1],[1,2],[2,0],[1,3],[3,4],[2,5],[4,5]]){
                if(items[i].body.locked||items[j].body.locked)continue;
                route(c,items[i],items[j],items[j]===target||items[i]===target,true);
            }
        }
        else if(!scan&&!g.hud.cardOpen){for(const b of items)if(b!==target&&!b.body.locked&&Math.hypot(b.x-ship.x,b.y-ship.y)<420*zoom)route(c,ship,b,false,false);route(c,ship,target,true,false)}
        g.hover=g.pointer&&!scan&&!g.hud.cardOpen?this.pick(g.pointer.x,g.pointer.y):null;
        if(!this.isTouch)this.canvas.style.cursor=g.hover?'pointer':'';
        const preview=items.find(p=>p.body===g.hover);
        if(preview&&!scan&&!g.hud.cardOpen){
            route(c,map?plot(g.ship):ship,preview,true,map);
            lock(c,preview.x,preview.y,preview.r+3,t);
        }
        for(const p of items){
            const {body,x,y,r}=p;if(x<-r*2||x>w+2*r||y<40-r||y>h+r)continue;
            bodyArt(c,body,x,y,r,t);
            if((p===target||(!map&&!scan&&Math.hypot(x-ship.x,y-ship.y)<r+42*zoom))&&!g.hud.cardOpen)lock(c,x,y,r,t);
            if(scan || g.hud.cardOpen)continue;
            const label=p.label||this.planetLabel(p,p===target,false,origin.x,avail);
            const {side,rise,elbowX,yLine,textX}=label;
            stroke(c,[[x+side*r*.72,y+rise*.34],[elbowX,yLine],[elbowX+side*10,yLine]],'#b9c6c080');
            c.textAlign=side<0?'right':'left';
            text(c,label.name,textX,yLine-3,p===target?'#ffbe8e':'#dee3e0',map?13:12);
            if(label.detail)text(c,label.detail,textX,yLine+11,'#afc0c1',10);
            c.textAlign='left';
        }
        if(map){
            const p=plot(g.ship);polygon(c,[[p.x,p.y-6],[p.x+5,p.y+6],[p.x,p.y+3],[p.x-5,p.y+6]],'#a6fff1');
            for(const side of [-1,1]){
                const x=p.x+side*5,y=p.y+5;
                polygon(c,[[x,y-1],[x+2.5,y+4],[x,y+2.8],[x-2.5,y+4]],'#99d6d3');
            }
            text(c,'勘测舰',p.x-49,p.y+17,'#a4e1dd',9);return;
        }
        if(!scan&&!g.hud.cardOpen){
            for(const site of g.survey.sites){
                if(site.recovered||Math.hypot(site.x-g.ship.x,site.y-g.ship.y)>460)continue;
                const p=project(site),tint=site.cargo==='fuel'?'#ffd19b':'#8edfdc';
                polygon(c,[[p.x,p.y-3.4],[p.x+3.4,p.y],[p.x,p.y+3.4],[p.x-3.4,p.y]],'#293a47',tint);
            }
            const p=g.survey.probe;
            if(p){
                const drone=project(p),goal=p.returning?ship:project(p.target);
                c.save();c.setLineDash([2,7]);stroke(c,[[drone.x,drone.y],[goal.x,goal.y]],'#9de5d74d');c.restore();
                polygon(c,[[drone.x-4,drone.y-4],[drone.x+7,drone.y],[drone.x-4,drone.y+4]],'#d1f5ef');
                text(c,'探测器',drone.x-8,drone.y-8,'#a6dfd8',9);
            }
            for(const p of items){
                const range=g.physics.surfaceRange(g.ship,p.body);
                if(range>145||p.body.type==='station')continue;
                c.save();c.setLineDash([3,11]);circle(c,p.x,p.y,p.r+75*zoom,'#9fced332');c.restore();
                if(p.body.type==='volcanic')circle(c,p.x,p.y,p.r+25*zoom,'#ffa16a58',1);
            }
        }
        this.fleet.draw(c,g,ship,target,project,scanCone);
        if(!g.hud.cardOpen&&g.survey.alertTicks){
            text(c,g.survey.alert,ship.x+8,ship.y-48,'#ffe3ad',12);
        }
    }
    pick(x,y){
        if(!this.chartVisible)return this.hits.find(p=>Math.hypot(x-p.x,y-p.y)<Math.max(18,p.r*1.25))?.body;
        let marker,nearest=Infinity;
        for(const p of this.hits){
            const d=Math.hypot(x-p.x,y-p.y);
            if(d<nearest&&d<=Math.max(this.isTouch?24:18,p.r*1.25)){marker=p;nearest=d}
        }
        if(marker&&nearest<=marker.r)return marker.body;
        const label=this.hits.find(p=>{
            const b=p.label.bounds;
            return x>=b.left&&x<=b.right&&y>=b.top&&y<=b.bottom;
        });
        return (label||marker)?.body;
    }
}
