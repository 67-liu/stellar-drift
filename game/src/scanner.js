import {recordDiscovery, archiveYield, discoveryChoices, applyChoice} from './resources.js';
import {surfaceRange} from './physics.js';
import {polygon, TAU, stroke, circle, createRandom} from './textures.js';

export function lockSpectralPeak(scanner) {
    if(!scanner.scanning||scanner.locked||scanner.ticks<scanner.retryAt)return false;
    if(scanner.frequency<.70||scanner.frequency>.88){scanner.retryAt=scanner.ticks+12;return false}
    scanner.locked=true;
    scanner.lockQuality=scanner.resonance;
    return true;
}


// Scanner system for planetary discovery

export class Scanner {
    constructor() {
        this.scanning = false;
        this.target = null;
        this.progress = 0;
        this.scanDuration = 180; // frames (3 seconds at 60fps)
        this.waveformData = [];
    }

    startScan(target) {
        if (this.scanning) return false;
        this.scanning = true;
        this.ticks=0;this.locked=false;this.retryAt=0;
        this.target = target;
        this.progress = 0;
        this.waveformData = this.generateWaveform();
        return true;
    }

    get frequency(){
        // A triangle sweep keeps the cursor speed constant through the lock band.
        return 1-Math.abs((this.ticks%84)/42-1);
    }

    get resonance() {
        // Correlation with the center of the lock band, normalized to its peak.
        return Math.max(0, Math.round(100 * (1 - Math.abs(this.frequency - .79) / .79)));
    }

    update(rate=1) {
        if (!this.scanning) return null;

        this.ticks++;
        this.progress += rate*(this.locked?2:1);
        const percent = Math.min(100, Math.floor((this.progress / this.scanDuration) * 100));

        if (this.progress >= this.scanDuration) {
            this.scanning = false;
            const result = { target: this.target, complete: true };
            this.target = null;
            return result;
        }

        return { target: this.target, complete: false, percent };
    }

    generateWaveform() {
        const random = createRandom(3191 * this.target.id);
        const data = [];
        for (let i = 0; i < 50; i++) {
            data.push(random() * 0.8 + 0.2);
        }
        return data;
    }

    renderWaveform(ctx, x, y, width, height) {
        if (!this.waveformData.length) return;

        ctx.save();
        ctx.translate(x, y);

        // Background
        ctx.fillStyle = 'rgba(10, 14, 26, 0.6)';
        ctx.fillRect(0, 0, width, height);

        // Grid lines
        ctx.strokeStyle = 'rgba(210, 165, 100, 0.2)';
        ctx.lineWidth = 1;
        for (let i = 0; i <= 4; i++) {
            const gy = (i / 4) * height;
            ctx.beginPath();
            ctx.moveTo(0, gy);
            ctx.lineTo(width, gy);
            ctx.stroke();
        }

        // Waveform
        ctx.strokeStyle = '#d2a564';
        ctx.lineWidth = 2;
        ctx.beginPath();

        const step = width / this.waveformData.length;
        const offset = Math.floor(this.progress / 3) % this.waveformData.length;

        this.waveformData.forEach((value, i) => {
            const index = (i + offset) % this.waveformData.length;
            const px = i * step;
            const baseY = height / 2;

            // Create complex waveform with multiple frequencies
            const wave1 = Math.sin((index + this.progress * 0.1) * 0.3) * value;
            const wave2 = Math.sin((index + this.progress * 0.15) * 0.7) * value * 0.5;
            const wave3 = Math.sin((index + this.progress * 0.05) * 1.2) * value * 0.3;

            const py = baseY + (wave1 + wave2 + wave3) * height * 0.35;

            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
        });

        ctx.stroke();

        // Highlight current scan position
        const scanPos = (this.progress / this.scanDuration) * width;
        ctx.strokeStyle = 'rgba(210, 165, 100, 0.6)';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(scanPos, 0);
        ctx.lineTo(scanPos, height);
        ctx.stroke();
        ctx.setLineDash([]);

        const yBar=height-5;
        ctx.fillStyle='#293a47';ctx.fillRect(0,yBar,width,5);
        ctx.fillStyle=this.locked?'#7af0d4':'#cba56b';ctx.fillRect(width*.70,yBar,width*.18,5);
        ctx.fillStyle=this.ticks<this.retryAt?'#ff8260':'#e8ffff';
        ctx.fillRect(this.frequency*(width-2),yBar-5,2,10);
        ctx.restore();
    }

    isScanning() {
        return this.scanning;
    }

    cancel() {
        this.scanning = false;
        this.target = null;
        this.progress = 0;
    }
}

export function scanRange(g) {
    return (g.range + g.probes.data * 12) * g.reactor.range;
}

export function surveyOrbit(g) {
    if (!g.running || g.transfer || g.hud.cardOpen) return;
    const scanner = g.scanner, body = g.target;
    if (scanner.scanning) {
        if (lockSpectralPeak(scanner)) {
            g.audio.playScan();
            g.log('Resonance locked · one survey day saved.');
        }
        return;
    }
    if (body.locked || body.discovered || surfaceRange(g.ship, body) > scanRange(g)) return;
    scanner.startScan(body);
    g.mapOpen = false;
    g.burning = g.overload = false;
    g.keys = {};
    g.hover = null;
    const dx = g.ship.x - body.x, dy = g.ship.y - body.y;
    g.scanOrbit = {bearing: Math.atan2(dy, dx), radius: Math.max(body.size + 12, Math.hypot(dx, dy))};
    g.audio.playScan();
    g.log('Ground track acquired · ' + body.name + '.');
}

export function advanceOrbitalScan(g) {
    const body = g.scanner.target, orbit = g.scanOrbit, ship = g.ship;
    const arc = (g.scanner.ticks + 1) * .0032;
    const radius = orbit.radius / (1 + .045 * Math.sin(arc)), angle = orbit.bearing - arc;
    const x = body.x + radius * Math.cos(angle), y = body.y + radius * Math.sin(angle);
    ship.vx = x - ship.x; ship.vy = y - ship.y;
    ship.x = x; ship.y = y;
    const error = Math.atan2(ship.vy, ship.vx) - ship.angle;
    const yaw = Math.atan2(Math.sin(error), Math.cos(error));
    ship.angle += Math.max(-ship.rotationSpeed, Math.min(ship.rotationSpeed, yaw));
    ship.turn = Math.abs(yaw) > .025 ? Math.sign(yaw) : 0;
    if (g.shipTrail.length) g.shipTrail.shift();
    if (!g.scanner.update(g.reactor.scan).complete) return;
    ship.mooredTo = body.orbit ? body : null;
    ship.vx = ship.vy = 0;

    const r = g.resources;
    r.spend(0, g.scanner.locked ? 0 : 1);
    const units = recordDiscovery(r, body, archiveYield(body));
    g.audio.playDiscovery();
    g.log(body.name + ' · +' + units + ' archive.');
    // A comprehensive safe survey can also triangulate the last site.
    if (r.discoveries === 5 && g.starMap.relay.locked) {
        g.starMap.openRelay(g);
        g.log('Five surveys triangulated the Void Relay.');
    }
    g.hud.showDiscoveryCard(g, body, discoveryChoices(g, body), choice => applyChoice(g, body, choice));
}

export function drawResonanceReadout(c, scanner, target, room, height) {
    const quality = scanner.locked ? scanner.lockQuality : scanner.resonance;
    const reward = scanner.locked ? '−1 CYCLE SAVED' : 'AWAITING LOCK';
    const result = 'RESONANCE ' + quality + '% · ' + reward;
    const progress = Math.floor(100 * scanner.progress / scanner.scanDuration);
    c.save();
    c.font = 'bold 23px Consolas, monospace';
    const width = Math.min(room-16, c.measureText(result).width + 30);
    const x = Math.max(8, Math.min(room - width - 12, target.x - width/2));
    const y = Math.max(Math.min(98, height*.15), target.y - target.r * 1.35 - 68);
    c.fillStyle = '#0a1727f3'; c.fillRect(x,y,width,60);
    c.strokeStyle = '#9fe3d9a1'; c.strokeRect(x+.5,y+.5,width-1,59);
    c.font = 'bold 14px Consolas, monospace'; c.fillStyle = '#b2dbd6';
    c.fillText((progress>=60?'CONTACT RESOLVED':'ORBITAL SPECTRUM')+'  /  '+progress+'%',x+12,y+18);
    c.font = 'bold 23px Consolas, monospace'; c.fillStyle = scanner.locked ? '#ffcf90' : '#e1f7f0';
    c.fillText(result,x+12,y+45,width-24);
    c.fillStyle='#78d8cd'; c.fillRect(x,y+57,width*progress/100,3); c.restore();
}

export function scanCone(c,s,b,r,p,t){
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
}

export function detectEmberCarrier(g) {
    if (!g.emberSignal && surfaceRange(g.ship, g.starMap.ember) <= 310) {
        g.emberSignal = true;
        g.log('Ember carrier resolved · 3x archive.');
    }
}
