/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

export type LatLng = {lat: number; lng: number};

const EARTH_RADIUS_KM = 6371;

export const radians = (degrees: number) => degrees * Math.PI / 180;

const degrees = (angle: number) => angle * 180 / Math.PI;

/** Along the Earth's surface. */
export const distanceKm = (from: LatLng, to: LatLng) => {
    const a = Math.sin(radians(to.lat - from.lat) / 2) ** 2
        + Math.cos(radians(from.lat)) * Math.cos(radians(to.lat)) * Math.sin(radians(to.lng - from.lng) / 2) ** 2;

    return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(a)));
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
