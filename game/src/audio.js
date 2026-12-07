// Audio system using Web Audio API

export function wakeCockpitAudio(audio) {
    try {
        audio.ctx ??= new (window.AudioContext || window.webkitAudioContext)();
        audio.enabled = true;
        if (audio.ctx.state === 'suspended') audio.ctx.resume().catch(() => {});
    } catch {
        audio.enabled = false;
    }
}

export class Audio {
    constructor() {
        this.ctx = null;
        this.enabled = false;
    }

    playThrust() {
        if (!this.enabled) return;

        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = 'sawtooth';
        osc.frequency.value = 80;
        gain.gain.value = 0.05;

        osc.connect(gain);
        gain.connect(this.ctx.destination);

        osc.start();
        gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.1);
        osc.stop(this.ctx.currentTime + 0.1);
    }

    playScan() {
        if (!this.enabled) return;

        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(400, this.ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(800, this.ctx.currentTime + 0.3);

        gain.gain.value = 0.1;
        gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.3);

        osc.connect(gain);
        gain.connect(this.ctx.destination);

        osc.start();
        osc.stop(this.ctx.currentTime + 0.3);
    }

    playDiscovery() {
        if (!this.enabled) return;

        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(600, this.ctx.currentTime);
        osc.frequency.setValueAtTime(800, this.ctx.currentTime + 0.1);
        osc.frequency.setValueAtTime(1000, this.ctx.currentTime + 0.2);

        gain.gain.value = 0.15;
        gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.4);

        osc.connect(gain);
        gain.connect(this.ctx.destination);

        osc.start();
        osc.stop(this.ctx.currentTime + 0.4);
    }

    playMigrationCall(band,fold) {
        if(!this.enabled||this.ctx?.state!=='running')return;
        const t=this.ctx.currentTime,base=[156,196,247][band];
        for(const [harmonic,level] of [[1,.065],[1.5,.025],[2,.018]]){
            const voice=this.ctx.createOscillator(),amp=this.ctx.createGain();
            voice.type='sine';voice.frequency.setValueAtTime(base*harmonic*(1+fold*.04),t);
            voice.frequency.exponentialRampToValueAtTime(base*harmonic*1.28,t+.44);
            amp.gain.setValueAtTime(.001,t);amp.gain.exponentialRampToValueAtTime(level,t+.10);
            amp.gain.exponentialRampToValueAtTime(.001,t+.71);voice.connect(amp);amp.connect(this.ctx.destination);
            voice.onended=()=>{voice.disconnect();amp.disconnect();};voice.start(t);voice.stop(t+.73);
        }
    }

    playImpact(surface, speed) {
        if (!this.enabled || this.ctx?.state!=='running') return;
        const now=this.ctx.currentTime, note=this.ctx.createOscillator(), gain=this.ctx.createGain();
        note.type=surface?'sine':'triangle';
        note.frequency.setValueAtTime(surface?126:340,now);
        note.frequency.exponentialRampToValueAtTime(surface?35:57,now+.19);
        gain.gain.setValueAtTime(Math.min(.11,.045+speed*.008),now);
        gain.gain.exponentialRampToValueAtTime(.001,now+.23);
        note.connect(gain);gain.connect(this.ctx.destination);
        note.onended=()=>{note.disconnect();gain.disconnect();};
        note.start(now);note.stop(now+.24);
    }

    playAlert() {
        if (!this.enabled) return;

        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = 'square';
        osc.frequency.value = 200;
        gain.gain.value = 0.08;

        osc.connect(gain);
        gain.connect(this.ctx.destination);

        osc.start();
        gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.2);
        osc.stop(this.ctx.currentTime + 0.2);
    }
}
