import {ionStorm} from './hazards.js';
import {createRandom, surface} from './textures.js';

// The analytic hazard and these moving charges share a center, bearing and scale.
export function drawIonField(c, project, scale, seconds, view) {
    const center = project(ionStorm), reach = ionStorm.length * scale * 1.6;
    if (center.x + reach < view.left || center.x - reach > view.right ||
        center.y + reach < view.top || center.y - reach > view.bottom) return;
    glows ??= colors.map(makeGlow);
    c.save();
    c.translate(center.x, center.y);
    c.scale(scale, scale);
    c.rotate(ionStorm.angle);
    c.globalCompositeOperation = 'screen';
    c.lineCap = 'round';
    drawStreamlines(c, seconds);
    for (const p of particles) {
        const phase = (p.start + seconds * p.speed) % 1;
        const along = phase * 2 - 1;
        const fade = Math.sin(Math.PI * phase) ** 1.35;
        const y = along * p.span;
        const x = flowX(p.lane, y, seconds);
        const size = p.size;
        if (p.dust) {
            c.globalAlpha = fade * p.opacity * .61;
            const w = size*8.2, h = size*14;
            c.drawImage(glows[p.color],x-w,y-h,w*2,h*2);
        }
        const tail = y - p.streak;
        c.globalAlpha = fade * p.opacity;
        c.lineWidth = size * .65;
        c.strokeStyle = colors[p.color];
        c.beginPath(); c.moveTo(flowX(p.lane,tail,seconds),tail);
        c.quadraticCurveTo(flowX(p.lane,(tail+y)/2,seconds),(tail+y)/2,x,y); c.stroke();
        if (p.dust) c.drawImage(glows[p.color],x-size*3,y-size*3,size*6,size*6);
    }
    for (const arc of discharges) drawArc(c,arc,seconds);
    c.restore();
}

const colors = ['#92aadd','#bba7f4','#eed2aa'];
const random = createRandom(41027);
const particles = Array.from({length:126}, (_, i) => ({
    lane:(random()+random()-1)*1.24, span:ionStorm.length*(.83+.63*random()),
    start:random(), speed:.052+random()*.125, size:.64+random()*1.65,
    opacity:.29+random()*.68, streak:2+random()**2*22, color:i%5===0?2:i%3===0?0:1, dust:i%4===0
}));
const discharges = Array.from({length:5}, (_, i) => ({
    seed:311+i*971, lane:(random()-.5)*.95, y:(i-2)*ionStorm.length*.32,
    period:1.8+random()*1.1, start:random(), extent:30+36*random()
}));
let glows;

function flowX(lane, y, t) {
    const z = y / ionStorm.length;
    const waist = Math.max(.17,1-.54*z*z);
    const curl = .17*Math.sin(5.7*z+t*.53+1.6*lane) + .085*Math.sin(9*z-t*.34-2*lane);
    return ionStorm.width*(lane*waist+curl);
}

function drawStreamlines(c, time) {
    const h=ionStorm.length;
    for(const [lane,ink] of [[-.52,'#819ccf'],[-.19,'#a895df'],[.11,'#c6b0df'],[.48,'#dfa173']]){
        const a=-h*(1.19+.14*Math.sin(lane*7)), b=h*(1.22-.19*Math.sin(lane*5));
        const gradient=c.createLinearGradient(0,a,0,b);
        gradient.addColorStop(0,ink+'00');gradient.addColorStop(.28,ink+'88');
        gradient.addColorStop(.62,ink+'d4');gradient.addColorStop(1,ink+'00');
        c.beginPath();
        for(let i=0;i<=34;i++){
            const y=a+(b-a)*i/34, x=flowX(lane,y,time);
            if(i)c.lineTo(x,y);else c.moveTo(x,y);
        }
        c.strokeStyle=gradient;
        for(const [width,alpha] of [[12,.045],[4,.11],[1.1,.38]]){
            c.lineWidth=width;c.globalAlpha=alpha;c.stroke();
        }
    }
}

function makeGlow(color) {
    const tile=surface(40), c=tile.getContext('2d');
    const g=c.createRadialGradient(20,20,0,20,20,20);
    g.addColorStop(0,color+'a8'); g.addColorStop(.32,color+'58'); g.addColorStop(1,color+'00');
    c.fillStyle=g; c.fillRect(0,0,40,40); return tile;
}

function drawArc(c, arc, time) {
    const beat=time/arc.period+arc.start, cycle=Math.floor(beat), phase=beat-cycle;
    if (phase>.56) return;
    const power=Math.sin(Math.PI*phase/.56)**1.15;
    const rng=createRandom(arc.seed+cycle*1327);
    const y=arc.y+(rng()-.5)*27, end=y+arc.extent, lane=arc.lane+(rng()-.5)*.32;
    const points=[];
    for(let i=0;i<=9;i++){
        const f=i/9, v=y+(end-y)*f;
        points.push([flowX(lane+.34*f,v,time)+(rng()-.5)*13*Math.sin(Math.PI*f),v]);
    }
    const fork=points[5];
    c.beginPath(); c.moveTo(...points[0]);
    for(let i=1;i<points.length;i++)c.lineTo(...points[i]);
    c.moveTo(...fork); c.lineTo(fork[0]-6,fork[1]+7); c.lineTo(fork[0]-13,fork[1]+10);
    c.lineTo(fork[0]-15,fork[1]+16);
    for(const [ink,width,opacity] of [['#b39be5',7,.14],['#b2b0ff',2.7,.51],['#ffe5c5',1.05,.94]]){
        c.globalAlpha=power*opacity; c.strokeStyle=ink; c.lineWidth=width; c.stroke();
    }
}
