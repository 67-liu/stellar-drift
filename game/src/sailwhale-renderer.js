import {drawSurveyShip} from './ship.js';
import {wakeBands, wakeGap} from './migration.js';

export async function loadMigrationArt() {
    const read = name => new Promise(resolve=>{
        const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>resolve(null);
        im.src=new URL('../art/'+name,import.meta.url).href;
    });
    [whale,sky]=await Promise.all([read('sailwhale.webp'),read('auroral-wake.webp')]);
}
let whale, sky;
const tau=Math.PI*2;
const shipX=211,stageW=1120,stageH=530;

export function drawSailwhale(c,x,y,width,time) {
    c.save();c.translate(x,y);c.rotate(-.055+.018*Math.sin(time*.65));
    if(whale){
        const h=width*whale.height/whale.width,strips=width>260?22:9;
        for(let i=0;i<strips;i++){
            const phase=i/strips,source=Math.floor(whale.width*phase),end=Math.floor(whale.width*(i+1)/strips);
            const motion=Math.sin(time*1.6-phase*5.1)*h*.037*(1-phase)**1.55;
            c.drawImage(whale,source,0,end-source,whale.height,-width/2+width*phase,-h/2+motion,width/strips+.42,h);
        }
    }else{
        c.scale(width/190,width/190);c.fillStyle='#96d8d2';c.beginPath();c.moveTo(87,0);
        c.bezierCurveTo(42,-11,24,-57,-27,-43);c.quadraticCurveTo(-10,-10,-86,3);
        c.quadraticCurveTo(-17,12,-24,43);c.bezierCurveTo(24,55,53,10,87,0);c.fill();
    }
    c.restore();
}

export function drawWakeScene(c,run,mode,sun,returning=false) {
    const time=run.clock/60, band=wakeBands[run.band], riding=run.phase==='riding';
    c.clearRect(0,0,stageW,stageH);
    if(sky){
        const factor=Math.max((stageW+28)/sky.width,(stageH+18)/sky.height);
        const w=sky.width*factor,h=sky.height*factor;
        c.drawImage(sky,(stageW-w)/2-5*Math.sin(time*.09),(stageH-h)/2+3*Math.sin(time*.17),w,h);
    }else{
        const mist=c.createLinearGradient(0,0,stageW,stageH);
        mist.addColorStop(0,'#091725');mist.addColorStop(.60,'#244356');mist.addColorStop(1,'#8a715d');c.fillStyle=mist;c.fillRect(0,0,stageW,stageH);
    }
    const shadow=c.createLinearGradient(0,0,0,stageH);shadow.addColorStop(0,'#08102169');
    shadow.addColorStop(.34,'#0b1b2c12');shadow.addColorStop(1,'#03132258');c.fillStyle=shadow;c.fillRect(0,0,stageW,stageH);
    const gy=wakeGap(run)*stageH, whaleY=riding?188+(gy-240)*.22+7*Math.sin(time*.75):204+18*Math.sin(time*.52);
    // The forward wake curls away from the tail toward the opening in the next front.
    const xFront=riding?shipX+(1-run.tick/band.travel)*548:460;
    const pocket=riding?gy:247+38*Math.sin(time*.52),tailY=whaleY+25;
    c.save();
    for(let j=0;j<5;j++){
        const spread=(j-2)*5,flutter=Math.sin(time*1.8+j)*4;
        c.beginPath();c.moveTo(551,tailY+spread*.4);
        c.bezierCurveTo(511,tailY+16+spread+flutter,xFront+66,pocket+spread+flutter,xFront,pocket+spread);
        c.strokeStyle=['#91fde528','#9befea69','#e5ffde96','#ffe1b95b','#90dfd92d'][j];c.lineWidth=j===2?1.6:2.4;c.stroke();
    }
    for(let i=0;i<44;i++){
        const x=((i*151-time*(16+i%5*14))%1160+1160)%1160;
        const y=53+(i*73)%410+7*Math.sin(time*.5+i);c.fillStyle=i%5?'#e0fffc64':'#ffe0adbb';
        c.fillRect(x,y,i%5?1.5:3,1.4);
    }
    c.restore();
    drawSailwhale(c,returning?890:810,whaleY,returning?420:586,time);
    if(riding)drawFront(c,xFront,gy,band.width*stageH,time,run.band);
    c.save();const plume=c.createLinearGradient(shipX-178,0,shipX-25,0);
    plume.addColorStop(0,'#8ce3d900');plume.addColorStop(1,'#c4fff0b8');
    c.strokeStyle=plume;c.lineWidth=2;c.beginPath();
    run.trail.forEach((v,i)=>{
        const x=shipX-34-(run.trail.length-1-i)*6,y=v*stageH;
        if(!i)c.moveTo(x,y);
        else c.quadraticCurveTo(x-3,run.trail[i-1]*stageH,x,(y+run.trail[i-1]*stageH)/2);
    });c.stroke();c.restore();
    const y=run.y*stageH,pitch=Math.max(-.35,Math.min(.35,run.speed*14));
    c.save();c.translate(shipX,y);c.scale(.72,.72);
    drawSurveyShip(c,{x:-46,y:30,angle:pitch},false,true,time,mode,false,sun);
    drawSurveyShip(c,{x:-59,y:-35,angle:pitch},false,true,time,mode,false,sun);
    drawSurveyShip(c,{x:0,y:0,angle:pitch},true,true,time,mode,false,sun);c.restore();
    if(run.pulse){
        const success=run.pulse>0,power=Math.abs(run.pulse)/(success?40:33),tone=success?'#ffe4a0':'#f9a99c';
        c.save();c.translate(shipX-25,y);c.globalAlpha=power;c.strokeStyle=tone;c.lineWidth=2;
        c.beginPath();c.ellipse(0,0,16+(1-power)*15,27+(1-power)*16,-.21,0,tau);c.stroke();
        if(success){
            c.fillStyle=tone;
            for(let j=0;j<5;j++){const a=j*tau/5+power*4;c.beginPath();c.arc(Math.cos(a)*power*55,Math.sin(a)*power*38,2+power,0,tau);c.fill();}
            c.font='bold 13px Consolas,monospace';c.fillText('HARMONIC HELD',-44,-41);
        }
        c.restore();
    }
    if(riding){
        const aim=run.aim*stageH;c.strokeStyle='#b7eee6a8';c.beginPath();
        c.moveTo(129,aim);c.lineTo(140,aim);c.moveTo(143,aim-4);c.lineTo(148,aim);c.lineTo(143,aim+4);c.stroke();
    }
}

function drawFront(c,x,y,half,time,band) {
    const ink=band===2?'#ffc486':'#baeeea';
    c.save();c.lineCap='round';
    for(const [from,to] of [[20,y-half],[y+half,stageH-15]]){
        if(to<=from)continue;
        const sheet=c.createLinearGradient(x-24,0,x+32,0);
        sheet.addColorStop(0,'#ac7cce00');sheet.addColorStop(.38,'#a08ed940');sheet.addColorStop(.68,'#e8b6b137');sheet.addColorStop(1,'#c19acd00');
        const edge=(py,j)=>Math.sin(py*.039+time*1.4+j*.42)*(8+j*2.6)+Math.sin(py*.083-time*1.6)*3;
        c.beginPath();c.moveTo(x+edge(from,0)-14,from);
        for(let py=from;py<=to;py+=5)c.lineTo(x+edge(py,0)-14,py);
        for(let py=to;py>=from;py-=5)c.lineTo(x+edge(py,3)+14,py);
        c.closePath();c.fillStyle=sheet;c.fill();
        for(let j=0;j<5;j++){
            c.beginPath();
            for(let py=from;py<=to;py+=5){
                const wiggle=edge(py,j)+Math.sin(py*.20-time*2.4)*1.4;
                if(py===from)c.moveTo(x+wiggle+j*3,py);else c.lineTo(x+wiggle+j*3,py);
            }
            c.strokeStyle=j===0?'#ffebd8cb':j===1?'#f5b69b96':'#d8a5e44d';c.lineWidth=j===0?1.4:1.2+j*.45;c.stroke();
        }
    }
    for(const side of [-1,1]){
        const py=y+half*side;c.strokeStyle=ink;c.lineWidth=2.3;
        c.beginPath();c.moveTo(x-14,py+side*6);c.lineTo(x,py);c.lineTo(x+14,py+side*6);c.stroke();
    }
    const rad=7+2*Math.sin(time*4);c.translate(x,y);c.rotate(Math.PI/4);
    c.fillStyle='#1f4a50ce';c.strokeStyle=ink;c.fillRect(-rad/2,-rad/2,rad,rad);c.strokeRect(-rad/2,-rad/2,rad,rad);
    c.restore();
}
