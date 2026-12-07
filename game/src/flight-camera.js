// Cruise follows the fleet with a short look ahead. Neighbouring worlds stay at their charted scale.
export function frameFlight(ship, target, view, survey = false) {
    const dx = target.x - ship.x, dy = target.y - ship.y;
    if (!survey) {
        const zoom = Math.min(1.35, view.width / 968, view.height / 465);
        const look = (delta, span) => Math.max(-span * .15, Math.min(span * .15, delta * zoom * .24));
        return {
            x: view.left + view.width * .435 - look(dx, view.width),
            y: view.top + view.height * .54 - look(dy, view.height), zoom
        };
    }
    const halfWidth = target.size * (target.type === 'gas-giant' ? 2.08 : 1.46);
    const halfHeight = target.size * 1.46;
    const left = Math.min(-117, dx - halfWidth), right = Math.max(92, dx + halfWidth);
    const top = Math.min(-101, dy - halfHeight), bottom = Math.max(101, dy + halfHeight);
    const zoom = Math.min(2.2, view.width * .90 / (right-left), view.height * .89 / (bottom-top));
    return {
        x: view.left + (view.width - (left+right)*zoom) / 2,
        y: view.top + (view.height - (top+bottom)*zoom) / 2, zoom
    };
}
