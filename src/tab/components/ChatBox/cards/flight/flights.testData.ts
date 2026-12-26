/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

/** 20:00 UTC */
export const CHECKED_AT = Date.UTC(2026, 11, 25, 20);

const MINUTE_MS = 60_000;

export const minutesAgo = (minutes: number) => CHECKED_AT - minutes * MINUTE_MS;

const LONDON = {iata: "LHR", icao: "EGLL", city: "London", name: "London Heathrow", lat: 51.47, lng: -0.45, utcOffsetMinutes: 0};
const NEW_YORK = {iata: "JFK", icao: "KJFK", city: "New York", name: "John F. Kennedy International", lat: 40.64, lng: -73.78, utcOffsetMinutes: -300};
const SINGAPORE = {iata: "SIN", icao: "WSSS", city: "Singapore", name: "Singapore Changi", lat: 1.36, lng: 103.99, utcOffsetMinutes: 480};

/** Over the Atlantic. */
export const LONDON_NEW_YORK = {
    flight: "BA117", callsign: "BAW117", airline: "British Airways", from: LONDON, to: NEW_YORK, checkedAt: CHECKED_AT,
    aircraft: {type: "Boeing 777-200", registration: "G-VIIA"},
    live: {lat: 53.1, lng: -30.2, altitudeFt: 36000, groundSpeedKt: 480, headingDeg: 268, onGround: false, seenAt: minutesAgo(0.5)},
    track: {takeoffAt: minutesAgo(150), path: [[51.47, -0.45], [52.4, -8], [53.2, -18], [53.3, -25]]},
    usual: {departs: "17:20", arrives: "20:05"},
};

/** The long way round, over the Pacific and the 180° line. */
export const SINGAPORE_NEW_YORK = {
    flight: "SQ24", callsign: "SIA24", airline: "Singapore Airlines", from: SINGAPORE, to: NEW_YORK, checkedAt: CHECKED_AT,
    live: {lat: 47, lng: -170, altitudeFt: 39000, groundSpeedKt: 520, headingDeg: 65, onGround: false, seenAt: minutesAgo(1)},
    track: {takeoffAt: minutesAgo(560), path: [[1.36, 103.99], [15, 120], [30, 138], [41, 158], [45.5, 175], [46.5, -178]]},
};

/** Whatever its state is without a receiver. */
export const unseen = (extra: Record<string, unknown> = {}) => ({...LONDON_NEW_YORK, live: undefined, track: undefined, ...extra});
