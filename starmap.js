import {createRandom} from './src/random.js';
export class StarMap {
    constructor(){
        this.center={x:120,y:515};
        this.sectorRings=[{radius:280,label:'Inner Ring'},{radius:790,label:'Amber Frontier'},{radius:1350,label:'Deep Void'}];
        const definitions=[
            ['Haven Prime','terrestrial',792,214,53,'#88c8e2','Ocean colony','Low','Colony archives',15,2,'A cloud break exposes the flooded launch silos. One evacuation ledger still names the colony’s last outbound relay.'],
            ["Titan's Rest",'gas-giant',254,294,85,'#dfa577','Gas giant','Shear winds','Helium-3',12,1,'A refinery buoy rides the upper ammonia belt. Its tanks hold fuel and its transponder still carries a deep-space route.'],
            ['Ember Core','volcanic',653,468,77,'#ff814e','Volcanic','Thermal surge','Geothermal fuel',18,2,'Beneath the basalt, a colony transponder pulses in time with the magma tides. Its carrier points beyond the frontier.'],
            ['Crimson Dunes','desert',-267,755,62,'#da9773','Canyon world','Dust storms','Relic alloys',14,2,'Erosion has uncovered a buried navigation observatory. The last sky chart survives inside its ceramic vault.'],
            ['Cryo Veil','ocean',-570,-300,72,'#7bdedb','Ice world','Cryofracture','Phase crystals',17,3,'Coherent pulses cross the frozen rift. The trapped crystals can extend the survey array’s baseline.'],
            ['Void Relay','station',1000,1190,56,'#dba87d','Orbital station','Debris field','Navigation core',19,3,'The docking bus wakes to the colony call sign. A surviving flight recorder carries the final approach solution.']
        ];
        this.celestialBodies=definitions.map(([name,type,x,y,size,color,classification,hazard,value,fuel,days,discovery],i)=>({
            name,type,x,y,size,color,classification,hazard,value,fuel,days,discovery,id:i+1,
            sector:this.sectorOf(x,y),discovered:false,locked:type==='station'
        }));
        const rng=createRandom(3374);
        this.asteroids=Array.from({length:185},()=>{
            const angle=rng()*Math.PI*2, radius=413+(rng()+rng()-1)*91;
            return {x:this.center.x+Math.cos(angle)*radius,y:this.center.y+Math.sin(angle)*radius,
                size:1.5+7*rng()**2,rotation:rng()*6.28,spin:(rng()-.5)*.24,shape:Math.floor(rng()*8)};
        });
    }
    sectorOf(x,y){
        const d=Math.hypot(x-this.center.x,y-this.center.y);
        return (this.sectorRings.find(r=>d<=r.radius)??this.sectorRings[2]).label;
    }
}
