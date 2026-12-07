import {quoteTransfer, relayBudget, engageTransfer} from './starmap.js';
import {archiveYield} from './resources.js';
import {scanRange, surveyOrbit} from './scanner.js';
import {cruiseSpeed, reactorModes, surfaceRange} from './physics.js';
import {bodyArt, TAU} from './textures.js';
import {wakeCockpitAudio} from './audio.js';

export function renderReturnMargin(g, viaRelay) {
    const r = g.resources;
    const reserve = viaRelay ? relayBudget(g) : quoteTransfer(g.ship,g.starMap.haven);
    const fuelLeft = Math.floor(r.fuel) - reserve.fuel, daysLeft = r.cycle - reserve.days;
    byId('return-leg').textContent = viaRelay ? 'AFTER BURNS  /  RELAY → HAVEN' : 'AFTER BURN  /  DIRECT TO HAVEN';
    byId('return-margin').textContent = 'RETURN MARGIN: '+signed(fuelLeft)+' FUEL · '+daysLeft+'d LEFT';
    byId('return-margin').classList.toggle('deficit', fuelLeft < 0 || daysLeft < 0);
}

export class HUD {
    constructor() {
        this.cardOpen = false;
        const fields = [
            ['FUEL','fuel-text','#f2a06b'], ['CYCLE','cycle-text','#d4c199'],
            ['HULL','hull-text','#91d7ce'], ['SITES','discovery-count','#a4c4d6'], ['ARCHIVE','archive-text','#dfb099']
        ];
        this.meters = fields.map(([label,id,color]) => {
            const cell = document.createElement('div'); cell.className = 'meter';
            cell.style.setProperty('--meter-color',color);
            cell.innerHTML = '<label>'+label+' <strong id="'+id+'"></strong></label><div class="ticks"><i></i></div>';
            byId('meters').append(cell); return [byId(id),cell.querySelector('i')];
        });
    }

    addLogEntry(message, day) {
        const row = document.createElement('div'), time = document.createElement('time');
        row.className = 'log-entry'; time.textContent = 'D'+pad(day);
        row.append(time,document.createTextNode(message));
        const log = byId('log-content'); log.append(row);
        while (log.children.length > 3) log.firstChild.remove();
    }

    showDiscoveryCard(g, body, choices, onChoice) {
        const r = g.resources;
        this.cardOpen = true; this.cardBody = body;
        byId('file-id').textContent = 'RECORD '+pad(r.discoveries)+' / 06';
        byId('record-class').textContent = body.classification.toUpperCase()+'  /  +'+r.shipLog.at(-1).units+' ARCHIVE';
        byId('discovery-title').textContent = body.name;
        byId('discovery-text').textContent = body.discovery;
        const viaRelay = choices.some(choice => choice.unlock);
        renderReturnMargin(g, viaRelay);
        choices.forEach((item,index) => {
            const button = byId(index ? 'choice-b' : 'choice-a');
            button.querySelector('strong').textContent = item.text;
            button.querySelector('span').textContent = item.detail;
            button.onclick = () => {
                if (!this.cardOpen) return;
                this.cardOpen = false; byId('discovery-card').classList.add('hidden'); onChoice(item);
            };
        });
        byId('discovery-card').classList.remove('hidden');
        this.refresh(g);
    }

    refresh(g) {
        const {resources:r,target:b,scanner,ship,starMap} = g, t = g.frameCount/60;
        const values = [[Math.floor(r.fuel),r.fuel/r.maxFuel],[r.cycle+'d',r.cycle/r.departureDays],
            [Math.floor(r.hull)+'%',r.hull/100],[r.discoveries+'/6',r.discoveries/6],[r.archive,r.archive/160]];
        values.forEach(([value,fraction],i) => {
            this.meters[i][0].textContent = value; this.meters[i][1].style.width = Math.min(100,100*fraction)+'%';
        });
        byId('mode-label').textContent = g.mapOpen ? 'NAVIGATION / STARMAP' : scanner.scanning ? 'SCIENCE / SPECTROMETER'
            : this.cardOpen ? 'SCIENCE / FIELD RECORD' : 'NAVIGATION / FLIGHT DECK';
        byId('sector-title').textContent = g.mapOpen ? 'Sector Atlas' : scanner.scanning ? 'Orbital Scan'
            : this.cardOpen ? 'Discovery Archive' : starMap.sectorAt(ship.x,ship.y).label;
        const route = g.transfer ?? quoteTransfer(ship,b), distance = surfaceRange(ship,b);
        byId('target-id').textContent = 'T-'+pad(b.id); byId('target-name').textContent = b.name;
        byId('target-type').textContent = b.classification;
        byId('target-hazard').textContent = route.ion ? 'Ion front · −8% hull' : b.hazard;
        byId('target-value').textContent = archiveYield(b)+'x archive · '+b.value;
        byId('target-cost').textContent = route.fuel+' FUEL / '+route.days+' d';
        const lock = scanner.scanning || this.cardOpen;
        const status = lock ? ' · ORBIT LOCK' : b.locked ? ' · ENCRYPTED' : b.discovered ? ' · CATALOGUED' : '';
        byId('acquisition').textContent = 'TRACK / '+Math.round(distance)+' KM'+status;
        byId('btn-autopilot').disabled = !g.running || !!g.transfer || lock || b.locked || !route.fuel || !r.canPay(route.fuel,route.days);
        byId('btn-autopilot').title = 'Charge the plotted '+route.fuel+' fuel and '+route.days+' days on departure';
        byId('btn-scan').disabled = !g.running || !!g.transfer || lock || b.locked || b.discovered || distance>scanRange(g);
        byId('btn-starmap').disabled = lock;
        byId('btn-starmap').setAttribute('aria-pressed',String(g.mapOpen));
        const probe = byId('btn-probe'), drone = g.probes.active;
        probe.disabled = !g.running || !!g.transfer || lock || g.mapOpen || !!drone || !g.probes.nearest(ship);
        probe.firstChild.textContent = drone ? 'PROBE '+drone.phase.toUpperCase()+' ' : 'LAUNCH PROBE ';
        for (const button of document.querySelectorAll('[data-reactor]')) {
            button.setAttribute('aria-pressed',String(button.textContent===g.reactor.name));
            button.disabled = !!g.transfer; button.style.setProperty('--bus',g.reactor.color);
        }
        byId('performance').textContent = 'MAX '+Math.round(60*cruiseSpeed*g.reactor.speed*(g.overload?2:1))+' km/s · SCAN '+Math.round(scanRange(g))+' km';
        const scope = byId('target-preview'); instrument(scope.getContext('2d'),scope.width,scope.height,b,t);
        byId('flight-status').textContent = !g.running ? (r.isVictory()?'MISSION COMPLETE':'MISSION ENDED') :
            g.mapOpen?'SECTOR STARMAP':this.cardOpen?'ARCHIVE REVIEW':scanner.scanning?'SIGNAL ACQUISITION':
            g.transfer?'TRANSFER BURN':g.overload?'CURVATURE OVERLOAD':g.slipTicks?'GRAVITY ASSIST':'MANUAL FLIGHT';
        byId('coordinates').textContent = 'X '+Math.round(ship.x)+'  /  Y '+Math.round(ship.y);
        const modules = byId('modules'), names = g.modules.join('|');
        if (modules.dataset.modules !== names) {
            modules.dataset.modules = names; modules.replaceChildren(...g.modules.map(name => {
                const tag = document.createElement('span'); tag.textContent = name; return tag;
            }));
        }
        byId('scan-progress').classList.toggle('hidden',!scanner.scanning);
        if (scanner.scanning) {
            byId('calibrate').disabled = scanner.locked;
            byId('calibrate').textContent = scanner.locked?'RESONANCE LOCK · −1 DAY':scanner.ticks<scanner.retryAt?'MISSED · RETUNE':'SPACE · LOCK AT PEAK';
            byId('scan-percent').textContent = Math.floor(scanner.progress/scanner.scanDuration*100);
            scanner.renderWaveform(byId('waveform').getContext('2d'),0,0,224,45);
        }
        if (this.cardOpen) {
            const icon=byId('discovery-icon'); instrument(icon.getContext('2d'),icon.width,icon.height,this.cardBody,t,true);
        }
        this.atlasBudget(g);
        this.radar(g,t);
    }

    atlasBudget(g) {
        const show = g.mapOpen && !g.starMap.relay.locked && g.target===g.starMap.relay;
        byId('relay-budget').classList.toggle('hidden',!show);
        if (!show) return;
        const trip = relayBudget(g), fuel = Math.floor(g.resources.fuel);
        byId('budget-total').textContent = trip.fuel+' F / '+fuel+' F';
        byId('budget-total').classList.toggle('deficit',trip.fuel>fuel);
        byId('budget-out').textContent = trip.outbound.fuel+' F · '+trip.outbound.days+'d';
        byId('budget-home').textContent = trip.home.fuel+' F · '+trip.home.days+'d';
        byId('budget-reserve').textContent = 'RETURN MARGIN '+signed(fuel-trip.fuel)+' F';
    }

    radar(g,t){
        const c=byId('radarCanvas').getContext('2d');c.clearRect(0,0,156,156);c.save();c.translate(78,78);
        c.beginPath();c.arc(0,0,70,0,TAU);c.fillStyle='#09151eeb';c.fill();c.strokeStyle='#a1c6c488';c.stroke();
        c.strokeStyle='#7daba346';for(const r of [23,46,66]){c.beginPath();c.arc(0,0,r,0,TAU);c.stroke()}
        for(let i=0;i<24;i++){c.rotate(TAU/24);c.fillStyle='#91b9b8';c.fillRect(0,-69,1,i%3?3:7)}
        const a=t*.65;c.beginPath();c.moveTo(0,0);c.arc(0,0,66,a-.5,a);c.closePath();c.fillStyle='#7de8da24';c.fill();
        for(const b of g.starMap.celestialBodies){
            const x=(b.x-g.ship.x)*.065,y=(b.y-g.ship.y)*.065;if(Math.hypot(x,y)>64)continue;
            c.fillStyle=b===g.target?'#ffae74':'#91b5b4';c.fillRect(x-2,y-2,4,4);
        }
        c.rotate(g.ship.angle);c.beginPath();c.moveTo(5,0);c.lineTo(-3,-3);c.lineTo(-3,3);c.closePath();c.fillStyle='#ebfff6';c.fill();c.restore();
    }
}

const byId = id => document.getElementById(id);
const pad = n => String(n).padStart(2,'0');
const signed = n => n > 0 ? '+'+n : String(n);

function instrument(ctx,w,h,body,time,large=false){
    ctx.clearRect(0,0,w,h);ctx.strokeStyle='#9cc9c644';ctx.lineWidth=1;
    const x=w/2,y=h*.48,r=large?62:body.type==='gas-giant'?30:42;
    ctx.setLineDash([2,6]);ctx.beginPath();ctx.arc(x,y,r*1.32,0,TAU);ctx.stroke();ctx.setLineDash([]);
    for(let i=0;i<4;i++){
        ctx.save();ctx.translate(x,y);ctx.rotate(i*TAU/4);
        ctx.beginPath();ctx.moveTo(r*1.23,0);ctx.lineTo(r*1.57,0);ctx.stroke();ctx.restore();
    }
    bodyArt(ctx,body,x,y,r,time);
}

export function bindFlightControls(g, canvas) {
    const action = fn => () => { fn(); g.display(); };
    const plot = action(() => engageTransfer(g));
    const scan = action(() => surveyOrbit(g));
    const probe = action(() => g.probes.launch(g));
    const atlas = action(() => {
        if (g.hud.cardOpen || g.scanner.scanning) return;
        g.mapOpen = !g.mapOpen; g.hover = g.pointer = null; g.keys = {};
    });
    const selectMode = key => {
        if (g.running && !g.transfer) { g.reactor = reactorModes[key]; g.display(); }
    };
    canvas.addEventListener('pointermove', e => { g.pointer = {x:e.clientX, y:e.clientY}; });
    canvas.addEventListener('pointerleave', () => { g.pointer = g.hover = null; });
    canvas.addEventListener('pointerdown', e => {
        if (g.hud.cardOpen || g.scanner.scanning || g.transfer) return;
        const body = g.renderer.pick(e.clientX, e.clientY);
        if (body) { g.target = body; g.display(); }
    });
    canvas.addEventListener('dblclick', e => {
        const body = g.renderer.pick(e.clientX, e.clientY);
        if (body && body === g.target) plot();
    });
    for (const [id, handler] of Object.entries({
        'btn-scan':scan, calibrate:scan, 'btn-probe':probe, 'btn-autopilot':plot, 'btn-starmap':atlas
    })) document.getElementById(id).addEventListener('click', handler);
    for (const button of document.querySelectorAll('[data-reactor]')) {
        button.addEventListener('click', () => selectMode(button.dataset.reactor));
    }
    document.addEventListener('keydown', e => {
        if (g.hud.cardOpen && e.code === 'Space' && e.target.closest?.('button')) return;
        if (['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)) e.preventDefault();
        if (e.repeat) return;
        const mode = {Digit1:'cruise', Digit2:'overdrive', Digit3:'science'}[e.code];
        if (mode) return selectMode(mode);
        if (e.code === 'KeyE') return probe();
        if (e.code === 'KeyM') return atlas();
        if (e.code === 'Space') return scan();
        if (e.code === 'KeyR' && !g.running) return location.reload();
        if (g.running && !g.mapOpen && !g.transfer && !g.hud.cardOpen && !g.scanner.scanning) g.keys[e.code] = true;
    });
    document.addEventListener('keyup', e => { delete g.keys[e.code]; });
    window.addEventListener('blur', () => { g.keys = {}; });
    const wake = () => wakeCockpitAudio(g.audio);
    document.addEventListener('pointerdown', wake, {once:true});
    document.addEventListener('keydown', wake, {once:true});
}
