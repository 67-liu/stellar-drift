import {quoteTransfer, relayBudget, engageTransfer} from './starmap.js';
import {archiveYield, choiceForecast} from './resources.js';
import {scanRange, surveyOrbit, resonanceReadout} from './scanner.js';
import {cruiseSpeed, reactorModes, surfaceRange} from './physics.js';
import {bodyArt, TAU} from './textures.js';
import {wakeCockpitAudio} from './audio.js';
import {drawPortExposure} from './port-light.js';
import {drawSurveyPlate, surveyContact} from './specimens.js';

export function renderReturnMargin(g, viaRelay) {
    const r = g.resources;
    const reserve = viaRelay ? relayBudget(g) : quoteTransfer(g.ship,g.starMap.haven,g.approach,g.reactor.speed);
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
        this.cardOpen = true;
        byId('file-id').textContent = 'RECORD '+pad(r.discoveries)+' / 06';
        byId('record-class').textContent = body.name.toUpperCase()+'  /  +'+r.shipLog.at(-1).units+' ARCHIVE';
        const contact = surveyContact(body);
        byId('sample-site').textContent = contact.place.toUpperCase() + '  /  SURVEY RECONSTRUCTION';
        byId('discovery-title').textContent = contact.name;
        const plate=byId('discovery-icon'), transmission=body===g.starMap.ember;
        byId('discovery-card').classList.toggle('port-record',transmission);
        byId('record-transmission').hidden=!transmission;
        plate.width=transmission?1000:960;plate.height=transmission?480:255;
        if(transmission) {
            byId('sample-site').textContent='EMBER CORE  /  RECEIVED FROM KESTREL QUAY';
            drawPortExposure(plate,g.echo.oldest,g.frameCount%481,g.echo.marked?g.echo.selected:null);
        } else drawSurveyPlate(plate,body);
        byId('discovery-text').textContent = body.discovery;
        const viaRelay = choices.some(choice => choice.unlock);
        renderReturnMargin(g, viaRelay);
        choices.forEach((item,index) => {
            const button = byId(index ? 'choice-b' : 'choice-a');
            button.querySelector('strong').textContent = item.text;
            button.querySelector('.forecast').textContent = choiceForecast(g, item);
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
        const view = !g.running ? 'debrief' : this.cardOpen ? 'record' : scanner.scanning ? 'scan' : g.mapOpen ? 'atlas' : 'flight';
        if (document.body.dataset.view !== view) document.body.dataset.view = view;
        const key = byId('sector-key');
        key.hidden = view !== 'atlas' && view !== 'debrief';
        if (!key.hidden && !key.childElementCount) {
            for (const ring of starMap.sectorRings) {
                const item=document.createElement('span'), value=document.createElement('b');
                value.textContent=ring.yield+'x '+ring.risk;
                item.append(ring.label.toUpperCase(),value); key.append(item);
            }
        }
        const reading = byId('scan-reading');
        reading.hidden = !scanner.scanning;
        if (scanner.scanning) reading.textContent = resonanceReadout(scanner);
        byId('cargo-state').textContent = r.delivered ? 'RECORDER FILED' : starMap.relay.discovered ? 'RECORDER ABOARD'
            : starMap.relay.locked ? 'SEEKING BEACON' : 'RELAY KEY ACTIVE';
        const values = [[Math.floor(r.fuel),r.fuel/r.maxFuel],[r.cycle+'d',r.cycle/r.departureDays],
            [Math.floor(r.hull)+'%',r.hull/100],[r.discoveries+'/6',r.discoveries/6],[r.archive,r.archive/160]];
        values.forEach(([value,fraction],i) => {
            this.meters[i][0].textContent = value; this.meters[i][1].style.width = Math.min(100,100*fraction)+'%';
        });
        byId('mode-label').textContent = view === 'debrief' ? 'MISSION RECORD / FLOWN TRACK' : g.mapOpen ? 'NAVIGATION / STARMAP' : scanner.scanning ? 'SCIENCE / SPECTROMETER'
            : this.cardOpen ? 'SCIENCE / FIELD RECORD' : g.transfer ? (g.hazards.inStorm?'NAVIGATION / ION FIELD':'NAVIGATION / PLOTTED BURN')
            : g.slipTicks && g.burning ? 'GRAVITY ASSIST / FUEL-FREE THRUST' : 'NAVIGATION / FLIGHT DECK';
        byId('sector-title').textContent = g.mapOpen ? 'Sector Atlas' : scanner.scanning ? 'Orbital Scan'
            : this.cardOpen ? 'Discovery Archive' : starMap.sectorAt(ship.x,ship.y).label;
        const impact=g.hazards.notice, notice=byId('impact-notice');
        notice.hidden=view!=='flight'||!impact||g.frameCount-impact.frame>75;
        if(!notice.hidden){
            const shipName=impact.slot===0?'FLAGSHIP':impact.slot===-1?'PORT ESCORT':'STARBOARD ESCORT';
            notice.textContent=shipName+' / '+(impact.type==='planet'?'SURFACE CONTACT':'DEBRIS STRIKE')+' · −'+impact.damage+'% HULL';
        }
        const objective = byId('flight-objective');
        if (view === 'scan') objective.textContent = b.name+' / '+surveyContact(b).place;
        else if (view === 'flight') objective.textContent = starMap.relay.discovered ? 'Deliver the flight recorder to Haven Prime.'
            : starMap.relay.locked ? 'Find the beacon that leads to the lost convoy.' : 'Retrieve the recorder from Void Relay.';
        else objective.textContent = '';
        if(view==='flight' && g.echo.phase==='escorting')objective.textContent='Escort the lifeboat to Haven Prime.';
        if(view==='flight')g.echoView.refreshBridge(g);
        if(view==='flight' && !g.transfer && !g.starMap.ember.discovered && g.echo.phase==='ready')
            objective.textContent='Kestrel Quay went dark. Two contacts remain.';
        const route = g.transfer ?? quoteTransfer(ship,b,g.approach,g.reactor.speed), distance = surfaceRange(ship,b);
        byId('target-id').textContent = 'T-'+pad(b.id); byId('target-name').textContent = b.name;
        byId('target-type').textContent = b.classification;
        byId('target-hazard').textContent = route.ion ? 'Ion front · −8% hull' : route.skirted ? 'Clears the ion front' : b.hazard;
        byId('target-value').textContent = archiveYield(b)+'x archive · '+b.value;
        byId('target-cost').textContent = route.fuel+' FUEL / '+route.days+' d'+(route.wakeSaving?' · −4 F LEE':'');
        const lock = scanner.scanning || this.cardOpen;
        for (const step of document.querySelectorAll('[data-target-step]')) {
            step.disabled = !g.running || !!g.transfer || lock;
        }
        const status = lock ? ' · ORBIT LOCK' : b.locked ? ' · ENCRYPTED' : b.discovered ? ' · CATALOGUED' : '';
        byId('acquisition').textContent = 'TRACK / '+Math.round(distance)+' KM'+status;
        if(g.transfer?.echo){
            byId('sector-title').textContent='Chasing the light';
            objective.textContent='Reaching the outer baseline for the eight-day exposure.';
            byId('target-id').textContent='E-08';byId('target-name').textContent='Outer baseline';
            byId('target-type').textContent='Optical intercept';byId('target-hazard').textContent='Flying through open space';
            byId('target-value').textContent='Earlier light from Kestrel Quay';
            byId('acquisition').textContent='RING BURN / '+Math.floor(100*g.transfer.ticks/g.transfer.duration)+'%';
        }
        byId('btn-autopilot').disabled = !g.running || !!g.transfer || lock || b.locked || !route.fuel || !r.canPay(route.fuel,route.days);
        byId('btn-autopilot').title = 'Charge the plotted '+route.fuel+' fuel and '+route.days+' days on departure';
        const surfacePorts=byId('btn-surface');
        surfacePorts.hidden=b!==starMap.haven || lock || !g.running;
        surfacePorts.disabled=!!g.transfer;
        byId('btn-scan').disabled = !g.running || !!g.transfer || lock || b.locked || b.discovered || distance>scanRange(g);
        byId('btn-starmap').disabled = lock || !g.running || !!g.transfer?.echo;
        byId('btn-starmap').setAttribute('aria-pressed',String(g.mapOpen));
        const probe = byId('btn-probe'), drone = g.probes.active;
        probe.disabled = !g.running || !!g.transfer || lock || g.mapOpen || !!drone || !g.probes.nearest(ship);
        probe.firstChild.textContent = drone ? (drone.relay ?? 'PROBE '+drone.phase.toUpperCase())+' ' : 'LAUNCH PROBE ';
        for (const button of document.querySelectorAll('[data-reactor]')) {
            button.setAttribute('aria-pressed',String(button.textContent===g.reactor.name));
            button.disabled = !!g.transfer; button.style.setProperty('--bus',g.reactor.color);
        }
        byId('performance').textContent = 'MAX '+Math.round(60*cruiseSpeed*g.reactor.speed*(g.overload?2:1))+' km/s · SCAN '+Math.round(scanRange(g))+' km';
        const scope = byId('target-preview'); if(g.transfer?.echo)drawPortExposure(scope,g.echo.oldest,g.frameCount%481,null);
        else if (view === 'atlas') instrument(scope.getContext('2d'),scope.width,scope.height,b,t);
        byId('flight-status').textContent = !g.running ? (r.isVictory()?'MISSION COMPLETE':'MISSION ENDED') :
            g.mapOpen?'SECTOR STARMAP':this.cardOpen?'ARCHIVE REVIEW':scanner.scanning?'SIGNAL ACQUISITION':
            g.hazards.inStorm?'INSIDE ION FIELD':g.transfer?'TRANSFER BURN':g.overload?'CURVATURE OVERLOAD':g.slipTicks?'GRAVITY ASSIST':'MANUAL FLIGHT';
        byId('coordinates').textContent = 'X '+Math.round(ship.x)+'  /  Y '+Math.round(ship.y);
        const modules = byId('modules'), names = g.modules.join('|');
        if (modules.dataset.modules !== names) {
            modules.dataset.modules = names; modules.replaceChildren(...g.modules.map(name => {
                const tag = document.createElement('span'); tag.textContent = name; return tag;
            }));
        }
        byId('scan-progress').classList.toggle('hidden',!scanner.scanning);
        this.approaches(g, view);
        if (scanner.scanning) {
            byId('calibrate').disabled = scanner.locked;
            byId('calibrate').textContent = scanner.locked?'RESONANCE LOCK · −1 DAY':scanner.ticks<scanner.retryAt?'MISSED · RETUNE':'SPACE · LOCK AT PEAK';
            byId('scan-percent').textContent = Math.floor(scanner.progress/scanner.scanDuration*100);
            const wave = byId('waveform');
            scanner.renderWaveform(wave.getContext('2d'),0,0,wave.width,wave.height);
        }
        this.atlasBudget(g);
        if (!g.running && byId('voyage-report').classList.contains('hidden')) this.debrief(g);
        this.radar(g,t);
    }

    approaches(g, view) {
        const group = byId('approach-options');
        const direct = (view === 'flight' || view === 'atlas') && !g.transfer && !g.target.locked
            ? quoteTransfer(g.ship, g.target, 'cut', g.reactor.speed) : null;
        const skirt = direct?.ion ? quoteTransfer(g.ship, g.target, 'skirt', g.reactor.speed) : null;
        group.classList.toggle('hidden', !skirt?.skirted);
        if (!skirt?.skirted) return;
        for (const button of group.querySelectorAll('button')) {
            const cut = button.dataset.approach === 'cut', leg = cut ? direct : skirt;
            button.setAttribute('aria-pressed', String(button.dataset.approach === g.approach));
            button.querySelector('span').textContent = leg.fuel + ' F / ' + leg.days + 'd';
            button.title = cut ? 'Cross the ion front: lose 8% hull.' : 'Clear the ion front with a longer coast and a correction burn.';
        }
    }

    atlasBudget(g) {
        const filed = !g.running && g.resources.delivered && g.starMap.relayPlan;
        const show = g.mapOpen && (filed || (g.running && !g.starMap.relay.locked && g.target === g.starMap.relay));
        byId('relay-budget').classList.toggle('hidden',!show);
        if (!show) return;
        const trip = filed || relayBudget(g), fuel = filed ? trip.available : Math.floor(g.resources.fuel);
        byId('budget-label').textContent = filed ? 'BEACON FIX / FILED' : 'RELAY KEY / ROUTE OPEN';
        byId('budget-caption').textContent = filed ? 'PLANNED BURN / FUEL AT DECODE' : 'ROUND TRIP / FUEL ON BOARD';
        byId('budget-total').textContent = trip.fuel+' F / '+fuel+' F';
        byId('budget-total').classList.toggle('deficit',trip.fuel>fuel);
        byId('budget-out').textContent = trip.outbound.fuel+' F · '+trip.outbound.days+'d';
        byId('budget-home').textContent = trip.home.fuel+' F · '+trip.home.days+'d';
        byId('budget-reserve').textContent = (filed ? 'PLANNED RESERVE ' : 'RETURN MARGIN ') + signed(fuel-trip.fuel)+' F';
    }

    debrief(g) {
        const r = g.resources, won = r.isVictory();
        byId('voyage-report').classList.remove('hidden');
        byId('report-title').textContent = r.delivered ? 'Recorder delivered' : won ? 'Sector charted' : 'Contact lost';
        byId('report-story').textContent = r.delivered ? 'Haven has the last convoy’s flight record.' : won ? 'The fleet surveyed all six sites.'
            : r.hull <= 0 ? 'Hull integrity failed.' : r.fuel <= 0 ? 'The fleet exhausted its fuel.' : 'The survey window closed.';
        byId('report-archive').textContent = r.archive;
        const entries = byId('report-sites');
        for (const item of r.shipLog) {
            const row = document.createElement('li'), value = document.createElement('b');
            value.textContent = '+' + item.units;
            row.append(document.createTextNode(item.body), value); entries.append(row);
        }
        if (g.echo.phase==='home') {
            const row=document.createElement('li'), award=document.createElement('b');
            award.textContent='+20';row.append('Kestrel survivors',award);entries.append(row);
        }
        if(g.migration.run.filed){
            const row=document.createElement('li'),award=document.createElement('b');
            award.textContent='+'+g.migration.run.filed;row.append('Migration recording',award);entries.append(row);
        }
        const ledger = byId('report-ledger');
        const burned = r.burns.reduce((sum, leg) => sum + leg.fuel, 0);
        for (const [label, value] of [['Surveyed', r.discoveries + ' / 6 sites'], ['Transfer burns', r.burns.length + ' · ' + burned + ' F'],
            ['Fuel remaining', Math.floor(r.fuel) + ' F'], ['Time remaining', r.cycle + 'd']]) {
            const term = document.createElement('dt'), detail = document.createElement('dd');
            term.textContent = label; detail.textContent = value; ledger.append(term, detail);
        }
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

function instrument(ctx,w,h,body,time){
    ctx.clearRect(0,0,w,h);ctx.strokeStyle='#9cc9c644';ctx.lineWidth=1;
    const x=w/2,y=h*.48,r=body.type==='gas-giant'?30:42;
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
        if (!g.running || g.hud.cardOpen || g.scanner.scanning || g.transfer?.echo) return;
        g.mapOpen = !g.mapOpen; g.hover = g.pointer = null; g.keys = {};
    });
    const canPick = () => g.running && !g.hud.cardOpen && !g.scanner.scanning && !g.transfer;
    let lastPick = null;
    const sameTap = e => lastPick && lastPick.body===g.target && lastPick.atlas===g.mapOpen &&
        e.timeStamp-lastPick.time<500 && Math.hypot(e.clientX-lastPick.x,e.clientY-lastPick.y)<7;
    for (const button of document.querySelectorAll('[data-target-step]')) {
        button.addEventListener('click', action(() => {
            if (!canPick()) return;
            const worlds=g.starMap.celestialBodies, index=worlds.indexOf(g.target);
            g.target=worlds[(index+Number(button.dataset.targetStep)+worlds.length)%worlds.length];
            g.pointer=g.hover=null; lastPick=null;
        }));
    }
    const selectMode = key => {
        if (g.running && !g.transfer) { g.reactor = reactorModes[key]; g.display(); }
    };
    canvas.addEventListener('pointermove', e => { g.pointer = {x:e.clientX, y:e.clientY}; g.repaint = true; });
    canvas.addEventListener('pointerleave', () => { g.pointer = g.hover = null; g.repaint = true; });
    canvas.addEventListener('pointerdown', e => {
        if (!canPick()) return;
        if (g.migration.hit(e.clientX,e.clientY)) { lastPick=null; g.migration.show(g); return; }
        // The first tap may reframe the destination before the second tap arrives.
        const body = sameTap(e) ? lastPick.body : g.renderer.pick(e.clientX, e.clientY);
        lastPick = body ? {body,x:e.clientX,y:e.clientY,time:e.timeStamp,atlas:g.mapOpen} : null;
        if (body) { g.target=body; g.display(); }
    });
    canvas.addEventListener('dblclick', e => {
        if (!canPick()) return;
        const body = sameTap(e) ? lastPick.body : g.renderer.pick(e.clientX,e.clientY);
        if (body && body===g.target) { lastPick=null; plot(); }
    });
    for (const [id, handler] of Object.entries({
        'btn-scan':scan, calibrate:scan, 'btn-probe':probe, 'btn-autopilot':plot, 'btn-starmap':atlas
    })) document.getElementById(id).addEventListener('click', handler);
    for (const button of document.querySelectorAll('[data-reactor]')) {
        button.addEventListener('click', () => selectMode(button.dataset.reactor));
    }
    for (const button of document.querySelectorAll('[data-approach]')) {
        button.addEventListener('click', action(() => {
            if (g.running && !g.transfer && !g.scanner.scanning && !g.hud.cardOpen) g.approach = button.dataset.approach;
        }));
    }
    byId('relaunch').addEventListener('click', () => location.reload());
    byId('orbit-time').addEventListener('input', e => {
        const seconds = Number(e.target.value);
        g.starMap.forecastSeconds = seconds;
        byId('orbit-offset').textContent = seconds ? '+' + seconds + ' s' : 'Now';
        e.target.setAttribute('aria-valuetext',seconds ? seconds+' seconds ahead' : 'Current positions');
        g.repaint = true;
    });
    document.addEventListener('keydown', e => {
        if (g.echo.open || g.landing.open || g.migration.open) return;
        if (e.target.id==='orbit-time' && ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(e.code)) return;
        if(e.code==='KeyG'&&!e.repeat){g.migration.show(g);return;}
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
