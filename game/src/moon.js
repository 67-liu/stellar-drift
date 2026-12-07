import {sunPlanar, sunDepth} from './orbits.js';

export function moonPosition(seconds) {
    const phase = seconds * .205 + .51, roll = -.31;
    const x = 1.62 * Math.cos(phase), depth = 1.62 * Math.sin(phase);
    const y = depth * .27;
    return {x: x*Math.cos(roll) - y*Math.sin(roll), y: x*Math.sin(roll) + y*Math.cos(roll), z: depth*Math.sqrt(1-.27**2)};
}

export function moonShadow(moon, bearing) {
    const lx = sunPlanar * Math.cos(bearing), ly = sunPlanar * Math.sin(bearing), lz = sunDepth;
    const along = moon.x*lx + moon.y*ly + moon.z*lz;
    const d = along*along - (moon.x**2 + moon.y**2 + moon.z**2 - 1);
    if (along < 0 || d <= 0) return null;
    const t = along - Math.sqrt(d);
    const z = moon.z - t*lz;
    return z > 0 ? {x: moon.x - t*lx, y: moon.y - t*ly, z} : null;
}

export function drawMoonShadow(c, moon, r, bearing) {
    const s = moonShadow(moon, bearing);
    if (!s) return;
    c.save();
    c.beginPath(); c.arc(0,0,r,0,2*Math.PI); c.clip();
    c.translate(s.x*r,s.y*r); c.rotate(Math.atan2(s.y,s.x)); c.scale(Math.max(.18,s.z),1);
    const edge = .084*r, ink=c.createRadialGradient(0,0,0,0,0,edge);
    ink.addColorStop(0,'#16141bf0'); ink.addColorStop(.54,'#201a23da'); ink.addColorStop(1,'#2b202400');
    c.fillStyle=ink; c.fillRect(-edge,-edge,2*edge,2*edge); c.restore();
}

export function drawMoon(c, moon, r, bearing) {
    const x = moon.x*r, y = moon.y*r, size = r*.082;
    const light = c.createRadialGradient(x+.47*size*Math.cos(bearing),y+.47*size*Math.sin(bearing),0,x,y,size);
    light.addColorStop(0,'#e1d2b3'); light.addColorStop(.50,'#aa9982');
    light.addColorStop(.85,'#514d4d'); light.addColorStop(1,'#282a33');
    c.fillStyle=light; c.beginPath(); c.arc(x,y,size,0,2*Math.PI); c.fill();
    c.fillStyle='#4c45454d';
    for(const [a,b,k] of [[-.25,.34,.20],[.24,-.4,.14],[.38,.02,.11]]){
        c.beginPath(); c.arc(x+a*size,y+b*size,k*size,0,2*Math.PI); c.fill();
    }
}
