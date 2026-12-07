// Orthographic globe used by the bridge, surface charts and target telescope.
export function drawHavenGlobe(ctx, x, y, radius, longitude=homeMeridian, chart=false) {
    if (!source) return false;
    const size=chart?496:radius>118?336:224;
    let sphere=spheres.get(size);
    if(!sphere) {sphere=prepareHemisphere(size); spheres.set(size,sphere);}
    const shift=Math.round(longitude/360*source.width);
    if(sphere.shift!==shift) shadeHemisphere(sphere,shift);
    ctx.drawImage(sphere.canvas,x-radius,y-radius,2*radius,2*radius);
    return true;
}

export const homeMeridian=8;
const tilt=17*Math.PI/180, southern=Math.sin(tilt), equator=Math.cos(tilt);
const spheres=new Map();
let source;

export function projectSurfaceSite(site, longitude) {
    const lat=site.lat*Math.PI/180,angle=(site.lon-longitude)*Math.PI/180;
    const east=Math.cos(lat)*Math.sin(angle),ahead=Math.cos(lat)*Math.cos(angle),up=Math.sin(lat);
    return {x:east,y:-(up*equator-ahead*southern),z:up*southern+ahead*equator};
}

export async function loadHavenGlobe() {
    const texture=new Image();
    const ready=new Promise(resolve=>{texture.onload=()=>resolve(true);texture.onerror=()=>resolve(false);});
    texture.src=new URL('../art/haven-surface.png',import.meta.url).href;
    if(!await ready)return false;
    const layer=document.createElement('canvas');layer.width=texture.width;layer.height=texture.height;
    const ctx=layer.getContext('2d',{willReadFrequently:true});
    ctx.drawImage(texture,0,0);
    source=ctx.getImageData(0,0,texture.width,texture.height);
    return true;
}

function prepareHemisphere(size) {
    const canvas=document.createElement('canvas'); canvas.width=canvas.height=size;
    const ctx=canvas.getContext('2d'),image=ctx.createImageData(size,size),n=size*size;
    const sphere={canvas,ctx,image,row:new Int32Array(n).fill(-1),u:new Uint16Array(n),shade:new Float32Array(n),
        sky:new Float32Array(n),glint:new Float32Array(n),dark:new Float32Array(n),shift:null};
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
        const nx=(x+.5)*2/size-1,ny=(y+.5)*2/size-1,d=nx*nx+ny*ny;
        if(d>=1)continue;
        const nz=Math.sqrt(1-d),lat=Math.asin(-ny*equator+nz*southern);
        const lon=Math.atan2(nx,nz*equator+ny*southern),i=y*size+x;
        sphere.row[i]=Math.round((.5-lat/Math.PI)*(source.height-1))*source.width;
        sphere.u[i]=Math.round((.5+lon/(Math.PI*2))*source.width)%source.width;
        const light=-.53*nx-.40*ny+.63*nz;
        sphere.shade[i]=.095+1.04*Math.max(0,light)**.72;
        sphere.dark[i]=Math.min(1,Math.max(0,.20-light)*3);
        sphere.sky[i]=(1-nz)**2.6*(.28+.72*Math.max(0,light));
        sphere.glint[i]=Math.max(0,-.34*nx-.23*ny+.912*nz)**36;
        image.data[i*4+3]=Math.min(255,(1-d)*size*110);
    }
    return sphere;
}

function shadeHemisphere(sphere,shift) {
    const src=source.data,out=sphere.image.data,mask=source.width-1;
    for(let i=0;i<sphere.row.length;i++){
        if(sphere.row[i]<0)continue;
        const p=(sphere.row[i]+((sphere.u[i]+shift)&mask))*4,to=i*4;
        const r=src[p],g=src[p+1],b=src[p+2],sky=sphere.sky[i],s=sphere.shade[i];
        const water=Math.min(1,Math.max(0,(b-r-24)/55));
        const shine=sphere.glint[i]*water*111,city=(255-src[p+3])*sphere.dark[i];
        out[to]=r*s+sky*59+shine+city*4.1;
        out[to+1]=g*s+sky*162+shine+city*2.8;
        out[to+2]=b*s+sky*244+shine+city*.85;
    }
    sphere.ctx.putImageData(sphere.image,0,0);sphere.shift=shift;
}
