// Only a close, unplotted encounter can take the foreground away from the selected destination.
export function flightSubject(g, previous) {
    const target=g.target, ship=g.ship, chart=g.starMap;
    if (g.transfer || ship.mooredTo || g.scanner.scanning || g.hud.cardOpen || clearance(ship,target)<155) return target;
    const star=chart.center;
    if (Math.hypot(ship.x-star.x,ship.y-star.y)<(previous===star?190:132)) return star;
    if (previous && previous!==star && previous!==target && clearance(ship,previous)<78) return previous;
    let nearest=34, subject=target;
    for (const world of chart.celestialBodies) {
        const altitude=clearance(ship,world);
        if (altitude<nearest) { nearest=altitude; subject=world; }
    }
    return subject;
}

export function frameFlight(ship, subject, view, scanning, courses = []) {
    const dx=subject.x-ship.x, dy=subject.y-ship.y;
    const size=subject.size, giant=subject.type==='gas-giant';
    const rx=size*(giant?2.08:scanning?1.46:1.12);
    const ry=size*(scanning?1.46:1.13);
    // Include escort stations, nacelles and the entire illuminated limb before choosing the lens.
    let left=Math.min(-117,dx-rx), right=Math.max(92,dx+rx);
    let top=Math.min(-101,dy-ry), bottom=Math.max(101,dy+ry);
    for (const leg of courses) {
        const [x0,x1]=curveBounds(leg.start.x,leg.bend.x,leg.end.x);
        const [y0,y1]=curveBounds(leg.start.y,leg.bend.y,leg.end.y);
        left=Math.min(left,x0-ship.x);right=Math.max(right,x1-ship.x);
        top=Math.min(top,y0-ship.y);bottom=Math.max(bottom,y1-ship.y);
    }
    const unit=Math.min(1.26,view.width/850,view.height/369);
    const zoom=Math.min(unit*(scanning?1.76:1.39),view.width*.90/(right-left),view.height*.89/(bottom-top));
    const x=view.left+view.width*.5-(left+right)*.5*zoom;
    const y=view.top+view.height*.50-(top+bottom)*.5*zoom;
    return {x,y,zoom};
}

function clearance(ship, world) {
    return Math.hypot(ship.x-world.x,ship.y-world.y)-world.size;
}

// The control point can sit well outside a Bézier skirt. Fit the actual extremum.
function curveBounds(a,b,c) {
    const t=(a-b)/(a-2*b+c);
    if (!(t>0 && t<1)) return [Math.min(a,c),Math.max(a,c)];
    const v=(1-t)**2*a+2*(1-t)*t*b+t*t*c;
    return [Math.min(a,c,v),Math.max(a,c,v)];
}
