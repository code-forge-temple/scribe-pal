/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {distanceKm, pathKm} from "../../../WorldMap/geo";
import type {Airport, FlightData, LivePosition} from "./flightData";

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MINUTES = 24 * 60;

// Slower, it's climbing, landing or taxiing: its speed says nothing of when it lands.
const MIN_CRUISE_KMH = 200;

// Heard longer ago than this, it has flown out of the receivers' range.
const OUT_OF_RANGE_MS = 2 * MINUTE_MS;

export type FlightState =
    /** Its receiver may have lost it since: `lastSeenAt`. */
    | {name: "inAir"; live: LivePosition; flownKm: number; leftKm: number; landingAt?: number; lastSeenAt?: number}
    | {name: "onGround"; at: Airport}
    /** By the speed it was last seen at. */
    | {name: "landed"; lastSeenAt: number; landingAt: number}
    /** No receiver hears it: by its usual times, or without any to go by. */
    | {name: "usuallyNotYet" | "usuallyInAir" | "usuallyLanded" | "unknown"};

const inAirState = ({from, to, track, checkedAt}: FlightData, live: LivePosition): FlightState => {
    const flownKm = track ? pathKm([...track.path, live]) : distanceKm(from, live);
    const leftKm = distanceKm(live, to);
    const landingAt = live.speedKmh && live.speedKmh >= MIN_CRUISE_KMH ? live.seenAt + leftKm / live.speedKmh * HOUR_MS : undefined;
    const lastSeenAt = checkedAt - live.seenAt > OUT_OF_RANGE_MS ? live.seenAt : undefined;

    if (lastSeenAt !== undefined && landingAt !== undefined && landingAt < checkedAt) return {name: "landed", lastSeenAt, landingAt};

    return {name: "inAir", live, flownKm, leftKm, landingAt, lastSeenAt};
};

/** "20:45", as minutes after midnight. */
const minutesOf = (time?: string) => {
    const [, hours, minutes] = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(time ?? "") ?? [];

    return hours === undefined ? undefined : Number(hours) * 60 + Number(minutes);
};

const withinDay = (minutes: number) => (minutes % DAY_MINUTES + DAY_MINUTES) % DAY_MINUTES;

/** Of its usual takeoff or landing, as minutes after midnight in UTC; undefined without the time or its airport's time zone. */
const usualUtc = (time: string | undefined, {utcOffsetMinutes}: Airport) => {
    const minutes = minutesOf(time);

    return minutes === undefined || utcOffsetMinutes === undefined ? undefined : withinDay(minutes - utcOffsetMinutes);
};

const unseenState = ({usual, from, to, checkedAt}: FlightData): FlightState => {
    const departs = usualUtc(usual.departs, from);
    const arrives = usualUtc(usual.arrives, to);

    if (departs === undefined || arrives === undefined || departs === arrives) return {name: "unknown"};

    const inAir = withinDay(arrives - departs);
    const sinceTakeoff = withinDay(Math.floor(checkedAt / MINUTE_MS) - departs);

    if (sinceTakeoff < inAir) return {name: "usuallyInAir"};

    // Nearer to its next takeoff than to its last landing.
    return {name: DAY_MINUTES - sinceTakeoff < sinceTakeoff - inAir ? "usuallyNotYet" : "usuallyLanded"};
};

/** Where the flight stood when it was checked. */
export const flightState = (data: FlightData): FlightState => {
    const {live, from, to} = data;

    if (!live) return unseenState(data);

    if (live.isOnGround) return {name: "onGround", at: distanceKm(live, to) < distanceKm(live, from) ? to : from};

    return inAirState(data, live);
};
