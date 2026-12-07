// The waves run on the same fixed flight clock as the ship. Coordinates are normalized altitudes.
export const wakeBands = [
    {name:'Outer current', marks:[.37], width:.135, travel:190, drift:.035, archive:6},
    {name:'Crosswind', marks:[.70,.37], width:.095, travel:158, drift:.070, archive:15},
    {name:'Eye of the wake', marks:[.31,.72,.47], width:.075, travel:138, drift:.095, archive:30}
];

export function newMigration() {
    return {phase:'sighted',band:0,fold:0,tick:0,clock:0,y:.55,aim:.55,speed:0,held:0,
        gathered:0,filed:0,mirror:false,trail:[],pulse:0,notice:''};
}

export function wakeGap(run) {
    const band=wakeBands[run.band],mark=band.marks[run.fold];
    const wave=mark+band.drift*Math.sin(run.tick*.027+run.fold*1.78+run.band*.48);
    return run.mirror?1-wave:wave;
}

export function enterWakeBand(run) {
    if(!['sighted','retry','choice'].includes(run.phase))return;
    if(run.phase==='choice')run.band++;
    run.phase='riding';run.tick=0;run.fold=0;run.speed=0;run.held=0;run.trail=[];
    run.notice='';
}

export function steerWake(run, aim) {
    run.aim=Math.max(.12,Math.min(.87,aim));
}

export function advanceWakeHelm(run) {
    if(run.held)steerWake(run,run.aim+run.held*.011);
    const old=run.y;
    run.y+=(run.aim-run.y)*.105;run.speed=run.y-old;
    if(run.clock%3===0){run.trail.push(run.y);if(run.trail.length>25)run.trail.shift();}
}

export function advanceWake(g) {
    const run=g.migration.run;
    run.clock++;
    run.pulse-=Math.sign(run.pulse);
    if(run.phase!=='riding')return;
    const band=wakeBands[run.band];
    advanceWakeHelm(run);
    run.tick++;
    if(run.tick===Math.round(band.travel*.48))g.audio.playMigrationCall(run.band,run.fold);
    if(run.tick!==band.travel)return;
    if(Math.abs(run.y-wakeGap(run))>band.width){
        run.held=0;run.pulse=-33;
        if(run.band===0){run.phase='retry';run.notice='The wake slipped past. The outer current is safe to try again.';return;}
        run.phase='scattered';run.gathered=0;run.notice='Ion shear scattered the unfiled samples. Hull −6%.';
        g.resources.hull=Math.max(0,g.resources.hull-6);
        g.log('Migration wake lost · loose samples scattered / −6% hull.');g.audio.playImpact(false,4);g.checkEnd();
        return;
    }
    run.pulse=40;g.audio.playMigrationCall(run.band,run.fold);
    if(run.fold+1<band.marks.length){run.fold++;run.tick=0;return;}
    run.gathered=band.archive;run.held=0;run.phase=run.band===2?'complete':'choice';
    run.notice=run.band===2?'The full song reveals a sheltered line across the ion front.':'Sample held. File it now, or follow the next call.';
}

export function fileWakeSamples(g) {
    const run=g.migration.run;
    if(!['choice','complete'].includes(run.phase)||run.filed||!run.gathered)return;
    run.filed=run.gathered;g.resources.archive+=run.filed;
    if(run.phase==='complete'){
        g.ship.wakeChart=true;g.modules.push('LEE CHART · 4 F');
        g.log('Sailwhale lee chart · next ion crossing costs 4 less fuel.');
    }
    run.phase='filed';run.notice='Migration recording filed in the expedition archive.';
    g.log('Sailwhale song · +'+run.filed+' archive.');g.hudDirty=true;
}
