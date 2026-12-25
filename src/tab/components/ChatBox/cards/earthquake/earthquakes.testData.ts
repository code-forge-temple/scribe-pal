/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

/** 18:00 UTC */
export const CHECKED_AT = Date.UTC(2026, 11, 25, 18);

const hoursAgo = (hours: number) => CHECKED_AT - hours * 3_600_000;

export const WORLD = {
    source: "usgs", minMagnitude: 4.5, days: 7, checkedAt: CHECKED_AT,
    quakes: [
        {id: "a", mag: 4.9, region: "135 km SW of Puerto Madero, Mexico", time: hoursAgo(0.5), lat: 13.7, lng: -93.2, depthKm: 10, url: "https://earthquake.usgs.gov/a"},
        {id: "b", mag: 6.8, region: "54 km W of Atka, Alaska", time: hoursAgo(60), lat: 52.2, lng: -175, depthKm: -0.4, alert: "yellow", tsunami: true, url: "javascript:alert(1)"},
        {id: "c", mag: 5.5, region: "Fiji region", time: hoursAgo(5), lat: -17.9, lng: -178.6, alert: "green"},
    ],
};

export const TOKYO = {
    source: "emsc", minMagnitude: 3, days: 30, checkedAt: CHECKED_AT,
    place: {name: "Tokyo", country: "Japan", lat: 35.69, lng: 139.69, radiusKm: 300},
    quakes: [
        {id: "d", mag: 5.1, region: "NEAR EAST COAST OF HONSHU, JAPAN", time: hoursAgo(36), lat: 36.2, lng: 141.4, depthKm: 42.4},
        {id: "e", mag: 3.2, region: "NEAR S. COAST OF HONSHU, JAPAN", time: hoursAgo(300), lat: 35.6, lng: 139.8, depthKm: 110},
    ],
};
