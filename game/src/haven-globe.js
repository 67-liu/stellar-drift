// The hand-operated chart uses the same pole and latitude as the moving globe on the bridge.
export function projectSurfaceSite(site, longitude) {
    const lat = site.lat * Math.PI / 180, angle = (site.lon - longitude) * Math.PI / 180;
    const east = Math.cos(lat) * Math.sin(angle), ahead = Math.cos(lat) * Math.cos(angle), up = Math.sin(lat);
    return {x: east, y: -(up*equator - ahead*southern), z: up*southern + ahead*equator};
}

export const homeMeridian = 8, homeLatitude = 17;
const tilt = homeLatitude * Math.PI / 180, southern = Math.sin(tilt), equator = Math.cos(tilt);
