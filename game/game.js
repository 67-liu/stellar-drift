import {installBridgeActivities, loadBridgeArt} from './src/bridge.js';
import {advanceSolarSystem} from './src/orbits.js';
import {newRescue, receivePortLight} from './src/echo.js';
import {StarMap, quoteTransfer, advanceTransfer} from './src/starmap.js';
import {ExpeditionBudget, checkMissionReturn} from './src/resources.js';
import {updateFlightHazards, advanceFlightWeather} from './src/hazards.js';
import {ReconProbes} from './src/probes.js';
import {Scanner, advanceOrbitalScan, detectEmberCarrier} from './src/scanner.js';
import {flyManual, reactorModes} from './src/physics.js';
import {recordFlightTrail} from './src/ship.js';
import {Audio} from './src/audio.js';
import {Renderer} from './src/renderer.js';
import {HUD, bindFlightControls} from './src/hud.js';
import {prepareOrbitalArt} from './src/textures.js';

export function runFlightFrame(now) {
    if (last !== null) accumulator += Math.min(150, now - last);
    last = now;
    while (accumulator >= fixedStep) {
        step();
        accumulator -= fixedStep;
    }
    if (game.echo.open || game.landing.open || game.migration.open) {
        if(game.echo.open)game.echoView.paint(game);
        if(game.migration.open)game.migration.paint(game);
        if(game.landing.open)game.landing.paintArrival(game);
        requestAnimationFrame(runFlightFrame);
        return;
    }
    const refresh = game.hudDirty || game.frameCount - lastHudFrame >= 6 || game.scanner.scanning;
    if (refresh) {
        game.hud.refresh(game);
        lastHudFrame = game.frameCount;
        game.hudDirty = false;
    }
    const flying = game.running && !game.mapOpen && !game.hud.cardOpen;
    if (flying || refresh || game.repaint || game.renderer.viewportChanged()) {
        game.renderer.render(game);
        game.repaint = false;
    }
    requestAnimationFrame(runFlightFrame);
}

export function step() {
    const g = game;
    if (g.landing.open) {g.landing.stepArrival();return;}
    if (g.migration.open) {g.migration.step(g);return;}
    if (g.echo.open) {
        if (g.echo.playing) g.echo.frame=(g.echo.frame+1)%481;
        return;
    }
    if (!g.running || g.mapOpen || g.hud.cardOpen) return;
    g.frameCount++;
    const previous = {x:g.ship.x, y:g.ship.y, angle:g.ship.angle, formationHeading:g.formationHeading,
        assisted:!!g.transfer||g.scanner.scanning, orbitTarget:g.transfer?.world??g.scanner.target};
    advanceSolarSystem(g);
    g.probes.advance(g);
    if (g.scanner.scanning) {
        advanceOrbitalScan(g);
    } else {
        if (g.transfer) advanceTransfer(g);
        else {
            flyManual(g);
            if (Math.hypot(g.ship.vx, g.ship.vy) > .45) advanceFlightWeather(g);
        }
        recordFlightTrail(g);
    }
    const turn=g.ship.angle-g.formationHeading;
    g.formationHeading+=Math.atan2(Math.sin(turn),Math.cos(turn))*.17;
    updateFlightHazards(g, previous);
    g.starMap.recordPosition(g.ship);
    detectEmberCarrier(g);
    receivePortLight(g);
    checkMissionReturn(g);
    g.landing.afterFlight(g);
    if (g.echo.returningToScope && !g.transfer) {
        g.echo.returningToScope=false;
        g.echoView.open(g);
    }
}

export function display() {
    game.display();
}

function launchExpedition(renderer, hud) {
    const starMap = new StarMap();
    const g = {
        starMap, renderer, hud, echo:newRescue(), resources: new ExpeditionBudget(), probes: new ReconProbes(starMap),
        scanner: new Scanner(), audio: new Audio(),
        ship: {x: 177, y: 406, vx: 0, vy: 0, angle: .06, thrust: .12, rotationSpeed: .06, turn: 0},
        formationHeading:.06, target: starMap.ember, hover: null, pointer: null, reactor: reactorModes.cruise, range: 128, approach: 'cut',
        hazards: {inStorm: false, impacts:[], nextImpact:{}, damageAfter:{planet:0,debris:0}, notice:null, heatCooldown: 0, solarTicks: 0, nextEvent: 1200}, gravityPasses: new Set(),
        transfer: null, scanOrbit: null, slipTicks: 0, shipTrail: [], clock: 0, frameCount: 0,
        keys: {}, modules: ['ION DRIVE'], emberSignal: false, running: true, mapOpen: false, burning: false, overload: false
    };
    g.log = message => {
        hud.addLogEntry(message, Math.max(0, g.resources.departureDays - g.resources.cycle));
        g.hudDirty = true;
    };
    g.display = () => { hud.refresh(g); renderer.render(g); };
    g.checkEnd = () => checkMissionReturn(g);
    starMap.recordPosition(g.ship);
    const home = quoteTransfer(g.ship, starMap.haven);
    g.log('Haven fuel port · ' + home.fuel + ' F / ' + home.days + 'd.');
    g.log('Kestrel Quay went dark · two drifting contacts.');
    installBridgeActivities(g);
    return g;
}

const canvas = document.getElementById('gameCanvas');
const fixedStep = 1000 / 60;
let last = null, accumulator = 0, lastHudFrame = 0;
await loadBridgeArt();
prepareOrbitalArt();
export const game = launchExpedition(new Renderer(canvas), new HUD());
bindFlightControls(game, canvas);
display();
requestAnimationFrame(runFlightFrame);
