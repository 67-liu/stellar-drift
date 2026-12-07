import {MigrationFlight} from './migration-flight.js';
import {loadMigrationArt} from './sailwhale-renderer.js';
import {HavenLanding} from './landing.js';
import {loadPlanetMaps} from './planet-globes.js';
import {EchoReceiver} from './echo-view.js';
import {loadHarborExposure} from './port-light.js';
import {loadMaterialBank} from './textures.js';

export function installBridgeActivities(g) {
    g.echoView=new EchoReceiver(g);
    g.landing=new HavenLanding(g);
    g.migration=new MigrationFlight(g);
}

export async function loadBridgeArt() {
    await Promise.all([loadMaterialBank(),loadHarborExposure(),loadPlanetMaps(),loadMigrationArt()]);
}
