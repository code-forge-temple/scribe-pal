/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {allRead, isRecord, numberOf, textOf} from "../../../../utils/readers";
import type {LatLng} from "../../../WorldMap/geo";

export type Airport = LatLng & {
    /** "LHR", or "EGLL" when it has no such short one. */
    code: string;
    city: string;
    /** Minutes east of UTC when the flight was checked; none when its time zone isn't known. */
    utcOffsetMinutes?: number;
};

/** Where a receiver last heard it. */
export type LivePosition = LatLng & {
    altitudeFt?: number;
    speedKmh?: number;
    headingDeg?: number;
    isOnGround: boolean;
    seenAt: number;
};

/** Its times are in ms since 1970. */
export type FlightData = {
    /** "BA117", or its callsign. */
    flight: string;
    callsign: string;
    airline?: string;
    aircraft?: string;
    registration?: string;
    from: Airport;
    to: Airport;
    checkedAt: number;
    live?: LivePosition;
    /** Since its takeoff. */
    track?: {takeoffAt: number; path: LatLng[]};
    /** "20:45", in each airport's local time, as a web search found them. */
    usual: {departs?: string; arrives?: string};
};

const KMH_PER_KNOT = 1.852;

// A date past this can't be formatted.
const MAX_TIME = 8.64e15;

const pointOf = (lat: unknown, lng: unknown) => allRead({lat: numberOf(lat, 90), lng: numberOf(lng, 360)});

const readAirport = (data: unknown): Airport | undefined => {
    if (!isRecord(data)) return undefined;

    const known = allRead({point: pointOf(data.lat, data.lng), code: textOf(data.iata) ?? textOf(data.icao), city: textOf(data.city) ?? textOf(data.name)});

    return known && {...known.point, code: known.code, city: known.city, utcOffsetMinutes: numberOf(data.utcOffsetMinutes, 24 * 60)};
};

const readLive = (data: unknown): LivePosition | undefined => {
    if (!isRecord(data)) return undefined;

    const known = allRead({point: pointOf(data.lat, data.lng), seenAt: numberOf(data.seenAt, MAX_TIME)});
    const knots = numberOf(data.groundSpeedKt);

    return known && {
        ...known.point,
        seenAt: known.seenAt,
        altitudeFt: numberOf(data.altitudeFt),
        speedKmh: knots === undefined ? undefined : knots * KMH_PER_KNOT,
        headingDeg: numberOf(data.headingDeg),
        isOnGround: data.onGround === true,
    };
};

const readTrack = (data: unknown): FlightData["track"] => {
    if (!isRecord(data) || !Array.isArray(data.path)) return undefined;

    const path = data.path.map((point: unknown) => (Array.isArray(point) ? pointOf(point[0], point[1]) : undefined));
    const takeoffAt = numberOf(data.takeoffAt, MAX_TIME);

    return takeoffAt !== undefined && path.length > 1 && path.every((point) => point !== undefined) ? {takeoffAt, path} : undefined;
};

/** A flight as Agentic Signal's /flight returns it; undefined for anything else. */
export const readFlight = (data: unknown): FlightData | undefined => {
    if (!isRecord(data)) return undefined;

    const [live, track] = [readLive(data.live), readTrack(data.track)];

    // Left out, they would say that it isn't in the air.
    if ((data.live && !live) || (data.track && !track)) return undefined;

    const known = allRead({
        flight: textOf(data.flight),
        callsign: textOf(data.callsign),
        from: readAirport(data.from),
        to: readAirport(data.to),
        checkedAt: numberOf(data.checkedAt, MAX_TIME),
    });
    const [aircraft, usual] = [data.aircraft, data.usual].map((part) => (isRecord(part) ? part : {}));

    return known && {
        ...known,
        airline: textOf(data.airline),
        aircraft: textOf(aircraft.type),
        registration: textOf(aircraft.registration),
        live,
        track,
        usual: {departs: textOf(usual.departs), arrives: textOf(usual.arrives)},
    };
};
