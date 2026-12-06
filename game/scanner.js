// Scanner system for planetary discovery

export class Scanner {
    constructor() {
        this.scanning = false;
        this.target = null;
        this.progress = 0;
        this.scanDuration = 180; // frames (3 seconds at 60fps)
        this.waveformData = [];
    }

    startScan(target) {
        if (this.scanning) return false;
        this.scanning = true;
        this.ticks=0;this.locked=false;this.retryAt=0;
        this.target = target;
        this.progress = 0;
        this.waveformData = this.generateWaveform();
        return true;
    }

    get frequency(){
        // A triangle sweep keeps the cursor speed constant through the lock band.
        return 1-Math.abs((this.ticks%84)/42-1);
    }

    tryLock(){
        if(!this.scanning||this.locked||this.ticks<this.retryAt)return false;
        if(this.frequency<.70||this.frequency>.88){this.retryAt=this.ticks+12;return false}
        this.locked=true;
        return true;
    }

    update(rate=1) {
        if (!this.scanning) return null;

        this.ticks++;
        this.progress += rate*(this.locked?2:1);
        const percent = Math.min(100, Math.floor((this.progress / this.scanDuration) * 100));

        if (this.progress >= this.scanDuration) {
            this.scanning = false;
            const result = { target: this.target, complete: true };
            this.target = null;
            return result;
        }

        return { target: this.target, complete: false, percent };
    }

    generateWaveform() {
        const data = [];
        for (let i = 0; i < 50; i++) {
            data.push(Math.random() * 0.8 + 0.2);
        }
        return data;
    }

    renderWaveform(ctx, x, y, width, height) {
        if (!this.waveformData.length) return;

        ctx.save();
        ctx.translate(x, y);

        // Background
        ctx.fillStyle = 'rgba(10, 14, 26, 0.6)';
        ctx.fillRect(0, 0, width, height);

        // Grid lines
        ctx.strokeStyle = 'rgba(210, 165, 100, 0.2)';
        ctx.lineWidth = 1;
        for (let i = 0; i <= 4; i++) {
            const gy = (i / 4) * height;
            ctx.beginPath();
            ctx.moveTo(0, gy);
            ctx.lineTo(width, gy);
            ctx.stroke();
        }

        // Waveform
        ctx.strokeStyle = '#d2a564';
        ctx.lineWidth = 2;
        ctx.beginPath();

        const step = width / this.waveformData.length;
        const offset = Math.floor(this.progress / 3) % this.waveformData.length;

        this.waveformData.forEach((value, i) => {
            const index = (i + offset) % this.waveformData.length;
            const px = i * step;
            const baseY = height / 2;

            // Create complex waveform with multiple frequencies
            const wave1 = Math.sin((index + this.progress * 0.1) * 0.3) * value;
            const wave2 = Math.sin((index + this.progress * 0.15) * 0.7) * value * 0.5;
            const wave3 = Math.sin((index + this.progress * 0.05) * 1.2) * value * 0.3;

            const py = baseY + (wave1 + wave2 + wave3) * height * 0.35;

            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
        });

        ctx.stroke();

        // Highlight current scan position
        const scanPos = (this.progress / this.scanDuration) * width;
        ctx.strokeStyle = 'rgba(210, 165, 100, 0.6)';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(scanPos, 0);
        ctx.lineTo(scanPos, height);
        ctx.stroke();
        ctx.setLineDash([]);

        const yBar=height-5;
        ctx.fillStyle='#293a47';ctx.fillRect(0,yBar,width,5);
        ctx.fillStyle=this.locked?'#7af0d4':'#cba56b';ctx.fillRect(width*.70,yBar,width*.18,5);
        ctx.fillStyle=this.ticks<this.retryAt?'#ff8260':'#e8ffff';
        ctx.fillRect(this.frequency*(width-2),yBar-5,2,10);
        ctx.restore();
    }

    isScanning() {
        return this.scanning;
    }

    cancel() {
        this.scanning = false;
        this.target = null;
        this.progress = 0;
    }
}
