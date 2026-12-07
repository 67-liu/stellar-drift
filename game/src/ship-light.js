import {surface, createRandom, TAU} from './textures.js';

// Albedo, plate bevels and grain are sampled once. Only the local stellar azimuth changes in flight.
export function bakeHullMaterial(draw) {
    const width=272, height=120, tile=surface(width,height);
    const c=tile.getContext('2d',{willReadFrequently:true});
    c.scale(2,2); c.translate(61,30); draw(c);
    const albedo=c.getImageData(0,0,width,height).data, count=width*height;
    const level=new Float32Array(count), nx=new Float32Array(count), ny=new Float32Array(count);
    const grain=new Float32Array(count), rng=createRandom(797);
    for(let i=0;i<count;i++){
        const p=i*4;
        level[i]=albedo[p+3]/255*(.65+.35*(albedo[p]*.27+albedo[p+1]*.57+albedo[p+2]*.16)/255);
        const x=i%width, y=Math.floor(i/width);
        const rolled=Math.sin(y*1.36+.31*Math.sin(x*.083)) + .58*Math.cos(x*.13+y*.17);
        grain[i]=(rng()+rng()-1)*7.5+rolled*2.8;
    }
    for(let y=3;y<height-3;y++)for(let x=3;x<width-3;x++){
        const i=y*width+x;
        if(!albedo[i*4+3])continue;
        nx[i]=.71*(level[i-1]-level[i+1])+.69*(level[i-3]-level[i+3]);
        ny[i]=.71*(level[i-width]-level[i+width])+.69*(level[i-3*width]-level[i+3*width]);
    }
    return {width,height,albedo,nx,ny,grain,sprites:[]};
}

export function drawLitHull(c, material, localSun) {
    const angle=((localSun/TAU)%1+1)%1*directions;
    const i=Math.floor(angle), blend=angle-i;
    const get=k=>material.sprites[k]??=shadeHull(material,k*TAU/directions);
    c.drawImage(get(i),-61,-30,136,60);
    if(blend>.015){
        c.save();c.globalAlpha*=blend;
        c.drawImage(get((i+1)%directions),-61,-30,136,60);c.restore();
    }
}

const directions=24;
function shadeHull(m, angle) {
    const {width,height,albedo,nx,ny,grain}=m, image=surface(width,height);
    const c=image.getContext('2d'), rgba=c.createImageData(width,height), out=rgba.data;
    const lx=Math.cos(angle), ly=Math.sin(angle);
    for(let i=0;i<nx.length;i++){
        const p=i*4;
        if(!albedo[p+3])continue;
        const x=(i%width-122)/142, y=(Math.floor(i/width)-60)/51;
        const bevel=nx[i]*lx+ny[i]*ly, rim=Math.min(1,Math.max(0,bevel));
        const face=Math.min(1,Math.max(-1,x*lx*.55+y*ly*.92));
        const key=Math.max(0,face), shade=.70+.28*face+.15*Math.min(0,bevel), dust=grain[i];
        out[p]=albedo[p]*shade+dust+rim*151+key*36;
        out[p+1]=albedo[p+1]*shade+dust+rim*105+key*14+5;
        out[p+2]=albedo[p+2]*shade+dust+rim*61+16-12*key;
        out[p+3]=albedo[p+3];
    }
    c.putImageData(rgba,0,0);return image;
}
