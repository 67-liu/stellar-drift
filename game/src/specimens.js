import {surface, createRandom, polygon, stroke, TAU} from './textures.js';

export function drawSurveyPlate(canvas, world) {
    // Survey plates are reconstructions of the contact, drawn once at acquisition.
    let plate = plates.get(world.type);
    if (!plate) {
        plate = exposePlate(world);
        plates.set(world.type, plate);
    }
    canvas.getContext('2d').drawImage(plate, 0, 0, canvas.width, canvas.height);
}

export function scanInterior(ctx, target, scanner) {
    const profile = surveyContact(target.body);
    const progress = Math.min(1, scanner.progress / scanner.scanDuration);
    const r = target.r, sweep = Math.max(0, (progress - .16) / .84) * 2.16;
    if (sweep <= 0) return;
    ctx.save();
    ctx.translate(target.x, target.y);
    ctx.rotate(-1.14);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, r * .99, 0, sweep);
    ctx.closePath();
    ctx.clip();
    let echoes = echoMaps.get(target.body.type);
    if (!echoes) {
        echoes = bakeEchoMap(target.body, profile);
        echoMaps.set(target.body.type, echoes);
    }
    ctx.drawImage(echoes, -r, -r, r*2, r*2);
    // Each radial return exposes another interface through the planet or station shell.
    for (let band = 0; band < 10; band++) {
        const fraction = .16 + band * .085;
        ctx.beginPath();
        for (let k = 0; k <= 46; k++) {
            const a = k * 2.2 / 46;
            const roughness = .014 * Math.sin(a * 9 + band) + .012 * Math.sin(a * 21 - band * .5);
            const range = (fraction + roughness) * r;
            const x = Math.cos(a) * range, y = Math.sin(a) * range;
            if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = (band % 3 === 0 ? profile.light : profile.haze) + (band===5?'bd':'70');
        ctx.lineWidth = band === 5 ? r * .027 : Math.max(1, r * .009);
        ctx.stroke();
    }
    const rim = [r * Math.cos(sweep), r * Math.sin(sweep)];
    stroke(ctx, [[0, 0], rim], '#fff3ba', 2.5);
    if (progress >= .60) {
        const x = r * .36, y = r * .39;
        ctx.translate(x, y); ctx.rotate(1.14);
        const beat = 1 + .15 * Math.sin(scanner.ticks / 6);
        ctx.strokeStyle = '#fff2ce'; ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.arc(0, 0, r * .065 * beat, 0, TAU); ctx.stroke();
        polygon(ctx, [[0,-5],[5,0],[0,5],[-5,0]], '#fff3ba');
    }
    ctx.restore();
}

export function surveyContact(world) {
    return contacts[world.type];
}

const plates = new Map();
const echoMaps = new Map();
const contacts = {
    volcanic: {name: 'Buried transponder', place: 'Basalt rift', sky: '#281f38', haze: '#e68e6b', ridge: '#9c5460', layer: '#331d32', light: '#ffba65'},
    terrestrial: {name: 'Harbor array', place: 'Tidal shelf', sky: '#173744', haze: '#a6d9c0', ridge: '#588990', layer: '#203d49', light: '#b8eee0'},
    'gas-giant': {name: 'Refinery buoy', place: 'Ammonia belt', sky: '#4b3b50', haze: '#e7bd9d', ridge: '#ac7969', layer: '#4a3749', light: '#ffe1aa'},
    desert: {name: 'Vault chronometer', place: 'Ceramic canyon', sky: '#372b46', haze: '#ebb378', ridge: '#a65e56', layer: '#49303b', light: '#ffe4aa'},
    ocean: {name: 'Phase crystal', place: 'Frozen rift', sky: '#1d3454', haze: '#a4d8e1', ridge: '#598ca4', layer: '#20394f', light: '#a4fff2'},
    station: {name: 'Convoy flight recorder', place: 'Silent relay', sky: '#151b36', haze: '#665d80', ridge: '#574b6c', layer: '#283247', light: '#ffcc87'}
};

function bakeEchoMap(world, profile) {
    const size = 288, canvas = surface(size), ctx = canvas.getContext('2d');
    const pixels = ctx.createImageData(size,size), rng = createRandom(7919*world.id);
    const rgb = hex => [1,3,5].map(i => parseInt(hex.slice(i,i+2),16));
    const ink = rgb(profile.layer), glint = rgb(profile.light);
    for (let y=0; y<size; y++) for (let x=0; x<size; x++) {
        const dx=(x+.5)*2/size-1, dy=(y+.5)*2/size-1;
        const a=Math.atan2(dy,dx), radius=Math.hypot(dx,dy);
        const fault=.07*Math.sin(4*a+world.id)+.023*Math.sin(11*a+radius*12);
        const returning=Math.max(0,Math.cos((radius+fault)*72))**4;
        const signal=.08+.37*returning+.19*rng()+.08*Math.cos(a*14+radius*11);
        const offset=(y*size+x)*4;
        for (let ch=0; ch<3; ch++) pixels.data[offset+ch]=ink[ch]+(glint[ch]-ink[ch])*signal;
        pixels.data[offset+3]=255;
    }
    ctx.putImageData(pixels,0,0);
    return canvas;
}

function exposePlate(world) {
    const canvas = surface(960, 255), c = canvas.getContext('2d');
    const {width:w, height:h} = canvas, p = surveyContact(world), rng = createRandom(world.id * 2309);
    const sky = c.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, p.sky); sky.addColorStop(.82, p.haze); sky.addColorStop(1, p.layer);
    c.fillStyle = sky; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 95; i++) {
        c.fillStyle = i % 5 ? '#fbeaff66' : '#fff5dccc';
        const size = .6 + rng() * 1.8; c.fillRect(rng() * w, rng() * h * .56, size, size);
    }
    const x = w * .72;
    let ground = h * .68;
    if (world.type === 'station') {
        c.save(); c.translate(x, ground); c.rotate(-.14);
        for (let i = -4; i <= 4; i++) {
            const bx = i * 78;
            c.fillStyle = '#293746'; c.fillRect(bx-36, -22, 72, 47);
            c.strokeStyle = '#7d9b9e'; c.strokeRect(bx-36, -22, 72, 47);
            stroke(c, [[bx-36,22],[bx,-21],[bx+36,22]], '#ad977e', 2);
        }
        c.restore();
    } else {
        const moon = c.createRadialGradient(w*.56-4, h*.31-5, 2, w*.56, h*.31, 17);
        moon.addColorStop(0, '#fff0d9'); moon.addColorStop(1, p.ridge);
        c.beginPath(); c.arc(w*.56, h*.31, 17, 0, TAU); c.fillStyle=moon; c.fill();
        for (let layer = 0; layer < 3; layer++) {
            const baseline = [.53, .63, .74][layer] * h;
            const edge = [];
            for (let xx = -10; xx <= w + 10; xx += 10) {
                const a = xx * .012 + layer * 2.6 + world.id;
                const elevation = world.type === 'gas-giant' ? Math.sin(a) * 10 :
                    Math.sin(a) * 11 + Math.sin(a * 2.53) * 10 + (rng() - .5) * (layer === 2 ? 9 : 5);
                edge.push([xx, baseline + elevation]);
            }
            polygon(c, [...edge, [w+10,h], [-10,h]], [p.ridge, p.layer+'91', p.layer][layer]);
            if (layer === 2) {
                stroke(c, edge, p.light+'b5', 1.7);
                for (const offset of [9, 21, 40, 63]) {
                    const seam = edge.map(([xx, yy]) => [xx, yy + offset + 4 * Math.sin(xx*.026+offset)]);
                    stroke(c, seam, offset === 21 ? p.light+'ce' : p.haze+'59', offset === 21 ? 3 : 1.3);
                }
                const groundAt = px => edge[Math.min(edge.length-1,Math.max(0,Math.round((px+10)/10)))][1];
                ground = groundAt(x) + (world.type === 'gas-giant' ? -34 : 1);
                if (world.type === 'volcanic') drawBasaltOutcrop(c,w,h,groundAt,rng);
            }
        }
    }
    c.save(); c.translate(x, ground); drawContact(c, world.type, p.light); c.restore();
    const shade = c.createLinearGradient(0, 0, w, 0);
    shade.addColorStop(0, '#0c1024b0'); shade.addColorStop(.48, '#0c102452'); shade.addColorStop(.69, '#0c102400');
    c.fillStyle = shade; c.fillRect(0, 0, w, h);
    return canvas;
}

function drawBasaltOutcrop(c, w, h, groundAt, random) {
    // Light catches only the fracture faces. The vein returns to the surface at the antenna.
    for (let i=0; i<46; i++) {
        const x=random()*w, y=groundAt(x)+3, height=3+random()**3*32, width=3+height*.27;
        polygon(c,[[x-width,y],[x-width*.65,y-height],[x+1,y-height-3],[x+width,y-1]],'#423143');
        polygon(c,[[x+1,y-height-3],[x+width*.62,y-height+2],[x+width,y-1]],'#9e685e');
    }
    for (let i=0; i<6; i++) {
        const points=[];
        let x=w*(.63+i*.034), y=groundAt(x)+1;
        points.push([x,y]);
        while (y<h) { x+=random()*19-13; y+=5+random()*9; points.push([x,y]); }
        stroke(c,points,'#ac583053',5);
        stroke(c,points,i%2?'#e79454ad':'#f7b966c2',1.4);
    }
    for(let i=0;i<65;i++){
        const x=w*(.62+.17*random()), lift=random()**2;
        c.fillStyle=i%3?'#ffc67e76':'#ffe3a5b5';
        c.fillRect(x+lift*17,groundAt(x)-lift*63,1.2+random(),1.2);
    }
}

function drawContact(c, type, light) {
    const metal='#d8b38a', shadow='#373247', rim='#ffdc9e';
    if (type === 'ocean' || type === 'desert') {
        for (let i=0; i<4; i++) {
            const x = i*15 - 21, h = [37,69,50,26][i];
            polygon(c, [[x-8,3],[x-5,-h+9],[x+1,-h],[x+8,-h+9],[x+6,3]], type==='ocean'?'#6ec4c7':metal, light);
            stroke(c, [[x+1,-h+4],[x+1,3]], shadow, 2);
        }
    } else {
        // Collapsed tripod, exposed antenna and the recorder's stacked induction rings.
        c.save(); c.rotate(type === 'volcanic' ? .17 : -.08);
        polygon(c, [[-47,7],[-15,-21],[-7,-22],[-26,8]], '#8c766e', metal);
        polygon(c, [[9,-23],[18,-20],[45,8],[29,8]], '#685e65', metal);
        if (type === 'gas-giant') {
            c.beginPath(); c.ellipse(0,-67,37,22,0,0,TAU); c.fillStyle='#d1a482'; c.fill(); c.strokeStyle=rim; c.stroke();
            stroke(c,[[-24,-50],[-10,-25],[11,-25],[24,-50]],metal,2);
        }
        polygon(c, [[-23,-36],[-13,-52],[17,-52],[24,-38],[17,-8],[-16,-7]], shadow, metal);
        polygon(c, [[-23,-36],[-7,-33],[-6,-9],[-16,-7]], '#886e67');
        c.fillStyle=metal; c.fillRect(-5,-65,5,26);
        for(let i=0;i<3;i++) {
            c.beginPath(); c.ellipse(-2,-59+i*10,29-i*3,9,-.09,0,TAU);
            c.strokeStyle=i===1?rim:metal; c.lineWidth=i===1?4:3; c.stroke();
        }
        c.fillStyle=light; c.fillRect(-2,-31,10,6); c.restore();
    }
    c.save(); c.translate(0,-34);
    for (const radius of [47,60]) {
        c.strokeStyle=light+'8c'; c.lineWidth=1;
        c.beginPath(); c.arc(0,0,radius,-2.65,-1.54); c.stroke();
        c.beginPath(); c.arc(0,0,radius,-1.15,-.28); c.stroke();
    }
    c.restore();
}
