/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

export type LatLng = {lat: number; lng: number};

const EARTH_RADIUS_KM = 6371;

export const radians = (degrees: number) => degrees * Math.PI / 180;

export const degrees = (angle: number) => angle * 180 / Math.PI;

/** Along the Earth's surface. */
export const distanceKm = (from: LatLng, to: LatLng) => {
    const a = Math.sin(radians(to.lat - from.lat) / 2) ** 2
        + Math.cos(radians(from.lat)) * Math.cos(radians(to.lat)) * Math.sin(radians(to.lng - from.lng) / 2) ** 2;

    return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(a)));
};

export const pathKm = (points: LatLng[]) => points.slice(1).reduce((sum, point, index) => sum + distanceKm(points[index], point), 0);

/** The same points, their longitudes running on past ±180° instead of jumping to the other side: each within half a turn of the last. */
export const runOn = (points: LatLng[]): LatLng[] => {
    let last = points[0]?.lng ?? 0;

    return points.map(({lat, lng}) => {
        last = lng + 360 * Math.round((last - lng) / 360);

        return {lat, lng: last};
    });
};

const ROUTE_STEPS = 64;

const vectorOf = ({lat, lng}: LatLng) => [Math.cos(radians(lat)) * Math.cos(radians(lng)), Math.cos(radians(lat)) * Math.sin(radians(lng)), Math.sin(radians(lat))];

/** The shortest route along the Earth's surface. Its longitudes run on past ±180°. */
export const greatCircle = (from: LatLng, to: LatLng): LatLng[] => {
    const [start, end] = [vectorOf(from), vectorOf(to)];
    const angle = distanceKm(from, to) / EARTH_RADIUS_KM;

    // The same place, or the very opposite one, to which every way is as short.
    if (Math.sin(angle) < 1e-6) return runOn([from, to]);

    return runOn(Array.from({length: ROUTE_STEPS + 1}, (_, step) => {
        const [toStart, toEnd] = [Math.sin(angle * (1 - step / ROUTE_STEPS)), Math.sin(angle * step / ROUTE_STEPS)];
        const [x, y, z] = start.map((value, axis) => value * toStart + end[axis] * toEnd);

        return {lat: degrees(Math.atan2(z, Math.hypot(x, y))), lng: degrees(Math.atan2(y, x))};
    }));
};

const CIRCLE_STEPS = 72;

/** A closed circle on the Earth's surface. Its longitudes run on past ±180° instead of jumping to the other side. */
export const circleAround = (center: LatLng, radiusKm: number): LatLng[] => {
    const angle = radiusKm / EARTH_RADIUS_KM;
    const lat = radians(center.lat);

    return Array.from({length: CIRCLE_STEPS + 1}, (_, step) => {
        const bearing = 2 * Math.PI * step / CIRCLE_STEPS;
        const pointLat = Math.asin(Math.sin(lat) * Math.cos(angle) + Math.cos(lat) * Math.sin(angle) * Math.cos(bearing));
        const turned = Math.atan2(Math.sin(bearing) * Math.sin(angle) * Math.cos(lat), Math.cos(angle) - Math.sin(lat) * Math.sin(pointLat));

        return {lat: degrees(pointLat), lng: center.lng + degrees(turned)};
    });
};
