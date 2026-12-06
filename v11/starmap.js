import {createRandom} from './src/random.js';
export class StarMap {
    constructor(){
        this.center={x:120,y:515};
        this.sectorRings=[{radius:280,label:'内环'},{radius:790,label:'琥珀边疆'},{radius:1350,label:'深空虚域'}];
        const definitions=[
            ['港湾主星','terrestrial',792,214,53,'#88c8e2','海洋殖民地','低','殖民档案',15,2,'云层裂开，露出被淹没的发射井。一份撤离名册上仍记着殖民地最后一座外发中继站。'],
            ['泰坦憩所','gas-giant',254,294,85,'#dfa577','气态巨行星','切变风暴','氦-3',12,1,'一座精炼浮标漂浮在高层氨云带中。它的储罐里还有燃料，应答器里仍存着一条深空航线。'],
            ['余烬之核','volcanic',653,468,77,'#ff814e','火山星','热浪涌动','地热燃料',18,2,'玄武岩之下，一台殖民地应答器随岩浆潮汐脉动。它的载波指向边疆之外。'],
            ['赤红沙丘','desert',-267,755,62,'#da9773','峡谷星','沙尘暴','遗迹合金',14,2,'风蚀让一座被掩埋的导航天文台重见天日。最后一张星图仍完好地保存在陶瓷保险库中。'],
            ['冰霜之幕','ocean',-570,-300,72,'#7bdedb','冰封星','冰裂','相位晶体',17,3,'相干脉冲穿过冰封的裂谷。封存其中的晶体可以延长勘测阵列的基线。'],
            ['虚空中继站','station',1000,1190,56,'#dba87d','轨道空间站','残骸带','导航核心',19,3,'对接总线被殖民地呼号唤醒。一台幸存的飞行记录仪保存着最终进场方案。']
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
        return (this.sectorRings.find(r=>d<=r.radius)||this.sectorRings[2]).label;
    }
}
