import {drawPortExposure, contactAt} from './port-light.js';
import {bearings, sailForOlderLight, sendRescueProbe} from './echo.js';

export class EchoReceiver {
    constructor(g) {
        this.dialog=el('echo-scope');
        this.image=el('echo-image');
        this.slider=el('echo-frame');
        el('echo-open').onclick=()=>this.open(g);
        el('record-transmission').onclick=()=>this.open(g,true);
        el('echo-close').onclick=()=>this.close(g);
        this.dialog.addEventListener('cancel',event=>{event.preventDefault();this.close(g);});
        el('echo-burn').onclick=()=>sailForOlderLight(g);
        el('echo-send').onclick=()=>sendRescueProbe(g);
        el('echo-play').onclick=()=>{g.echo.playing=!g.echo.playing;this.paint(g);};
        this.slider.oninput=()=>{g.echo.frame=Number(this.slider.value);g.echo.playing=false;this.paint(g);};
        for(const btn of this.dialog.querySelectorAll('[data-bearing]')) {
            btn.onclick=()=>this.mark(g,btn.dataset.bearing);
        }
        for(const btn of this.dialog.querySelectorAll('[data-exposure]')) {
            btn.onclick=()=>{
                const days=Number(btn.dataset.exposure);
                if(days>g.echo.oldest)return;
                g.echo.exposure=days;g.echo.frame=0;g.echo.playing=true;this.paint(g);
            };
        }
        this.image.onpointerdown=event=>{
            const rect=this.image.getBoundingClientRect();
            const key=contactAt((event.clientX-rect.left)/rect.width,(event.clientY-rect.top)/rect.height,g.echo.exposure,g.echo.frame);
            if(key)this.mark(g,key);
        };
    }

    open(g, fromRecord=false) {
        if (!g.running || g.transfer || g.mapOpen || (g.hud.cardOpen&&!fromRecord) || g.scanner.scanning || g.echo.open) return;
        g.keys={};g.echo.open=true;
        el('echo-close').textContent=fromRecord?'Return to field record ↗':'Return to bridge ↗';
        g.display();
        this.dialog.showModal();
        this.lastPaint=null;this.lastStatus=null;
        this.paint(g);
    }

    close(g) {
        g.echo.open=false;g.keys={};
        if(this.dialog.open)this.dialog.close();
        g.display();
    }

    mark(g,bearing) {
        if(g.echo.phase!=='ready')return;
        g.echo.selected=bearing;g.echo.marked=true;
        this.paint(g);
    }

    refreshBridge(g) {
        const e=g.echo, btn=el('echo-open');
        btn.disabled=!!g.transfer;
        const title=e.phase==='ready'?'Inspect the light echo':e.phase==='escorting'?'Lifeboat in formation':e.phase==='searching'?'Rescue probe in flight':'View rescue record';
        el('echo-open-title').textContent=title;
        const label=e.oldest ? e.oldest+'d exposure buffered' : 'Two contacts · one rescue probe';
        el('echo-open-note').textContent=e.phase==='escorting'?'Six aboard · return to Haven':e.phase==='home'?'Six landed at Haven':e.phase==='empty'?'Harbor lamp recovered':label;
        if(this.previewDays!==e.oldest){
            this.previewDays=e.oldest;
            drawPortExposure(el('echo-preview'),e.oldest,255,null);
        }
    }

    paint(g) {
        const e=g.echo;
        const signature=[e.frame,e.exposure,e.selected,e.playing,e.phase,e.oldest].join('/');
        if(signature===this.lastPaint)return;
        this.lastPaint=signature;
        drawPortExposure(this.image,e.exposure,e.frame,e.marked?e.selected:null);
        this.slider.value=e.frame;
        el('echo-time').textContent=(e.frame/60).toFixed(1)+' / 8.0 s';
        el('echo-play').textContent=e.playing?'Pause':'Play';
        const status=[e.exposure,e.selected,e.playing,e.phase,e.oldest,g.resources.canPay(4,1),!!g.probes.active].join('/');
        if(status===this.lastStatus)return;
        this.lastStatus=status;
        for(const btn of this.dialog.querySelectorAll('[data-exposure]')){
            const days=Number(btn.dataset.exposure);
            btn.disabled=days>e.oldest;
            btn.setAttribute('aria-pressed',String(days===e.exposure));
        }
        for(const btn of this.dialog.querySelectorAll('[data-bearing]')){
            btn.disabled=e.phase!=='ready';
            btn.setAttribute('aria-pressed',String(e.selected===btn.dataset.bearing));
        }
        const burn=el('echo-burn'), send=el('echo-send');
        burn.hidden=e.oldest===8||e.phase!=='ready';
        burn.disabled=g.hud.cardOpen || !g.resources.canPay(4,1);
        send.hidden=e.phase!=='ready';
        send.disabled=g.hud.cardOpen||!e.selected||!!g.probes.active;
        send.textContent=g.hud.cardOpen?'File record to launch':g.probes.active?'Probe away · resume flight':e.selected?'Send probe · '+bearings[e.selected].name:'Choose a bearing';
        el('echo-instruction').textContent=g.hud.cardOpen && e.phase==='ready'
            ?'This transponder caught the harbor light. Mark a bearing here, then file the record to dispatch from the bridge.'
            :e.phase==='ready'?(e.oldest===8
            ?'Follow the unmooring ships. Mark a contact in the lens or choose its bearing.'
            :'Two returns from a dark port. Commit the probe now, or fly farther to see the departure.')
            :e.phase==='escorting'?'The lifeboat is on your wing. Bring its six passengers to Haven Prime.'
            :e.phase==='home'?'Six survivors reached Haven Prime. Their flight record is in your archive.'
            :e.phase==='empty'?'The probe brought back the flashing mooring lamp. Its rescue charge is spent.'
            :'Your probe is on its way. Return to the bridge to follow it.';
    }
}

const el=id=>document.getElementById(id);
