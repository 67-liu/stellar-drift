export const reactorModes = {
    cruise:    {name:'CRUISE',    speed:1,    thrust:1,    burn:.8,  scan:1,   range:1,    color:'#93e9df'},
    overdrive: {name:'OVERDRIVE', speed:1.25, thrust:1.45, burn:1.4, scan:1,   range:1,    color:'#ffb878'},
    science:   {name:'DEEP SCAN', speed:.85,  thrust:.85,  burn:1,   scan:1.5, range:1.55, color:'#a9bbff'}
};

export function scanRange(g){
    return (g.range+g.survey.data*12)*g.reactor.range;
}

export class FieldSurvey {
    constructor(map){
        // Each wreck and transmitter can be recovered once.
        const wrecks=map.asteroids.filter((a,i)=>i%26===0).map(a=>({x:a.x,y:a.y,cargo:'fuel'}));
        const buoys=map.celestialBodies.map(b=>({x:b.x-b.size-100,y:b.y+64,cargo:'data'}));
        this.sites=[...wrecks,...buoys];
        this.probe=null;this.data=0;this.gravityPasses=new Set();
        this.slipTicks=0;this.impactCooldown=0;this.heatCooldown=0;
        this.alert='';this.alertTicks=0;
    }

    notify(text,log){
        this.alert=text;this.alertTicks=90;log(text);
    }

    launch(g,log){
        if(this.probe||g.mapOpen||g.hud.cardOpen||g.scanner.scanning||!g.running)return;
        const dist=s=>Math.hypot(g.ship.x-s.x,g.ship.y-s.y);
        const target=this.sites.filter(s=>!s.recovered).sort((a,b)=>dist(a)-dist(b))[0];
        if(!target){log('All probe contacts recovered.');return}
        this.probe={x:g.ship.x,y:g.ship.y,target,returning:false};
        log(target.cargo==='fuel'?'Probe outbound to belt wreck.':'Probe outbound to signal buoy.');
    }

    advanceProbe(g,log){
        const p=this.probe;
        if(!p)return;
        const dest=p.returning?g.ship:p.target;
        const dx=dest.x-p.x,dy=dest.y-p.y,d=Math.hypot(dx,dy);
        const speed=p.returning?21:9;
        if(d>speed){p.x+=speed*dx/d;p.y+=speed*dy/d;return}
        p.x=dest.x;p.y=dest.y;
        if(!p.returning){p.returning=true;return}
        p.target.recovered=true;
        if(p.target.cargo==='fuel'){
            const old=g.resources.fuel;g.resources.addFuel(8);
            const received=g.resources.fuel-old;
            log(received>0?'Probe docked. +'+Number(received.toFixed(1))+' FUEL.':'Probe docked. Fuel tank full.');
        }else{
            this.data++;log('Probe docked. +1 DATA / +12 km scan range.');
        }
        this.probe=null;
    }

    flight(g,previous,log){
        const s=g.ship, speed=Math.hypot(s.vx,s.vy);
        this.slipTicks=Math.max(0,this.slipTicks-1);
        this.alertTicks=Math.max(0,this.alertTicks-1);
        this.impactCooldown=Math.max(0,this.impactCooldown-1);
        this.heatCooldown=Math.max(0,this.heatCooldown-1);
        for(const b of g.starMap.celestialBodies){
            const dx=s.x-b.x,dy=s.y-b.y,d=Math.hypot(dx,dy),alt=d-b.size;
            if(b.type==='volcanic'&&alt<25&&!this.heatCooldown){
                this.heatCooldown=85;g.resources.hull=Math.max(0,g.resources.hull-3);
                this.notify('THERMAL WARNING / -3 HULL',log);
            }
            if(alt>105){this.gravityPasses.delete(b);continue}
            // A fast tangential flyby earns one assist until the ship leaves the well.
            if(g.scanner.scanning||b.type==='station'||this.gravityPasses.has(b)||alt<18||alt>75||speed<2.3)continue;
            if(Math.abs(dx*s.vx+dy*s.vy)>.48*d*speed)continue;
            // Bend the track toward the primary while retaining the side of the pass.
            const bx=s.vx/speed-.20*dx/d,by=s.vy/speed-.20*dy/d;
            const scale=(speed+2.8)/Math.hypot(bx,by);
            s.vx=bx*scale;s.vy=by*scale;this.slipTicks=85;this.gravityPasses.add(b);
            this.notify('SLINGSHOT +SPEED',log);
            break;
        }
        if(this.impactCooldown)return;
        const vx=s.x-previous.x,vy=s.y-previous.y,segment=vx*vx+vy*vy;
        // Test the swept path, including short crossings at full ring thrust.
        const hit=g.starMap.asteroids.some(a=>{
            const u=segment?Math.max(0,Math.min(1,((a.x-previous.x)*vx+(a.y-previous.y)*vy)/segment)):0;
            return Math.hypot(previous.x+u*vx-a.x,previous.y+u*vy-a.y)<a.size+3;
        });
        if(hit){
            this.impactCooldown=75;g.resources.hull=Math.max(0,g.resources.hull-2);
            this.notify('DEBRIS IMPACT / -2 HULL',log);
        }
    }
}
