import {drawSurveyShip} from './ship.js';

export function loadHarborArt() {
    return loading??=new Promise(resolve=>{
        const image=new Image();
        image.onload=()=>{coasts=image;resolve(true);};
        image.onerror=()=>resolve(false);
        image.src=new URL('../art/haven-harbors.webp',import.meta.url).href;
    });
}
let coasts,loading;

export function drawPortArrival(canvas,site,north,tick,mode,sun) {
    const c=canvas.getContext('2d'),w=canvas.width,h=canvas.height,time=tick/60;
    const t=Math.min(1,tick/100),ease=1-(1-t)**3;
    c.fillStyle=north?'#172e49':'#24474c';c.fillRect(0,0,w,h);
    if(coasts){
        const half=coasts.height/2,scale=Math.max(w/coasts.width,h/half)*(1.025+.03*ease);
        const dw=coasts.width*scale,dh=half*scale;
        c.drawImage(coasts,0,north?half:0,coasts.width,half,(w-dw)*(.40+.08*ease),(h-dh)*.43,dw,dh);
    }
    const x=-60+ease*w*.70,y=h*(.39+.13*ease);
    c.save();c.translate(x,y);c.scale(.44,.44);
    drawSurveyShip(c,{x:-55,y:-23,angle:.03},false,t<.97,time,mode,false,sun);
    drawSurveyShip(c,{x:-63,y:21,angle:.04},false,t<.97,time,mode,false,sun);
    drawSurveyShip(c,{x:0,y:0,angle:.045*(1-ease)},true,t<.96,time,mode,false,sun);c.restore();
    const shadow=c.createLinearGradient(0,0,0,h*.43);shadow.addColorStop(0,'#06131ac9');shadow.addColorStop(1,'#06131a00');
    c.fillStyle=shadow;c.fillRect(0,0,w,h*.43);
    c.fillStyle='#bfe4d9';c.font='bold 12px Consolas, monospace';c.fillText('HAVEN PRIME   /   '+(t<.96?'FINAL APPROACH':'ON STATION'),16,23);
    c.fillStyle='#fbf0dc';c.font='600 30px "Segoe UI", sans-serif';c.fillText(site.name,16,57);
}
