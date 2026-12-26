/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import type {LatLng} from "../../../WorldMap/geo";
import type {Airport, FlightData, LivePosition} from "./flightData";
import {FlightState, flightState} from "./flightState";

type InAir = Extract<FlightState, {name: "inAir"}>;

const twoDigits = (value: number) => String(value).padStart(2, "0");

/** "21:49", on the airport's own clock; on the user's when its time zone isn't known. */
export const clockText = (time: number, {utcOffsetMinutes}: Airport) => {
    const offset = utcOffsetMinutes ?? -new Date(time).getTimezoneOffset();
    const shifted = new Date(time + offset * 60_000);

    return `${twoDigits(shifted.getUTCHours())}:${twoDigits(shifted.getUTCMinutes())}`;
};

const isZoneKnown = ({utcOffsetMinutes}: Airport) => utcOffsetMinutes !== undefined;

/** The clock, marked when it isn't the airport's own. */
const clockLabel = (time: number, airport: Airport) => `${clockText(time, airport)}${isZoneKnown(airport) ? "" : " your time"}`;

const timeAt = (time: number, airport: Airport) => `${clockText(time, airport)}, ${isZoneKnown(airport) ? `${airport.city} time` : "your time"}`;

const wholeText = (value: number) => Math.round(value).toLocaleString("en-US");

const kmText = (km: number) => `${wholeText(km)} km`;

export const statusText = (state: FlightState) => {
    switch (state.name) {
        case "inAir": return state.lastSeenAt === undefined ? "In the air" : "Out of range";
        case "onGround": return `On the ground at ${state.at.code}`;
        case "landed":
        case "usuallyLanded": return "Probably landed";
        case "usuallyNotYet": return "Not taken off yet";
        case "usuallyInAir": return "Not seen in the air";
        default: return "Not in the air";
    }
};

const usualText = ({usual: {departs, arrives}}: FlightData) => {
    const times = [departs && `takes off at ${departs}`, arrives && `lands at ${arrives}`].filter(Boolean).join(" and ");

    return times && `It usually ${times} (local times, from a web search).`;
};

/** What there is to say of a flight besides its figures; "" for one a receiver hears in the air. */
export const detailText = (data: FlightData, state: FlightState): string => {
    const {from, to} = data;

    switch (state.name) {
        case "inAir": return state.lastSeenAt === undefined ? "" : `Last seen at ${timeAt(state.lastSeenAt, from)}: it has been out of the receivers' range since.`;
        case "onGround": return `A receiver hears it on the ground at ${state.at.city}.`;
        case "landed": return `Last seen at ${timeAt(state.lastSeenAt, from)}: at its speed then, it landed at about ${timeAt(state.landingAt, to)}.`;
        case "usuallyInAir": return `${usualText(data)} No receiver hears it, though: it may be late, or out of their range.`;
        case "unknown": return usualText(data) || "No receiver hears it: it may not have taken off yet, or it has landed. The free data has no timetable.";
        default: return usualText(data);
    }
};

/** When it took off and when it should land, or when it usually does. */
export const routeTimes = ({from, to, track, usual}: FlightData, state: FlightState): [string, string] => {
    const landingAt = "landingAt" in state ? state.landingAt : undefined;

    return [
        track ? clockLabel(track.takeoffAt, from) : usual.departs ? `usually ${usual.departs}` : "",
        landingAt === undefined ? (usual.arrives ? `usually ${usual.arrives}` : "") : `≈ ${clockLabel(landingAt, to)}`,
    ];
};

/** What the card shows of a flight in the air: "Altitude", "36,000 ft". */
export const figuresOf = ({live, leftKm}: InAir): [string, string][] => [
    ["Altitude", live.altitudeFt === undefined ? "–" : `${wholeText(live.altitudeFt)} ft`],
    ["Speed", live.speedKmh === undefined ? "–" : `${wholeText(live.speedKmh)} km/h`],
    ["Left", kmText(leftKm)],
];

export const footText = ({from, to, checkedAt}: FlightData) => (
    `${[from, to].some(isZoneKnown) ? "Local times, checked" : "Checked"} ${clockLabel(checkedAt, from)}`
);

const degreesText = ({lat, lng}: LatLng) => (
    `${Math.abs(lat).toFixed(1)}°${lat < 0 ? "S" : "N"} ${Math.abs(lng).toFixed(1)}°${lng < 0 ? "W" : "E"}`
);

const positionText = (live: LivePosition) => [
    `near ${degreesText(live)}`,
    live.altitudeFt !== undefined && `at ${wholeText(live.altitudeFt)} ft`,
    live.speedKmh !== undefined && `at ${wholeText(live.speedKmh)} km/h`,
].filter(Boolean).join(", ");

const inAirLine = ({track, from, to}: FlightData, {live, flownKm, leftKm, landingAt}: InAir) => [
    `Position: ${positionText(live)}; ${kmText(flownKm)} flown, ${kmText(leftKm)} left.`,
    track && `Took off at ${timeAt(track.takeoffAt, from)}.`,
    landingAt !== undefined && `Should land at about ${timeAt(landingAt, to)}, by its speed and the distance left.`,
].filter(Boolean).join(" ");

/** What the model reads in place of the data, which can hold hundreds of points of its path. */
export const flightSummary = (data: FlightData) => {
    const {flight, callsign, airline, from, to, aircraft, registration, checkedAt} = data;
    const state = flightState(data);
    const plane = [aircraft, registration].filter(Boolean).join(", ");
    const known = [airline, callsign !== flight && `callsign ${callsign}`, plane].filter(Boolean).join("; ");

    // "Your time" is for the user, on the card.
    return [
        `Flight ${flight}${known ? ` (${known})` : ""} from ${from.city} (${from.code}) to ${to.city} (${to.code}), checked at ${timeAt(checkedAt, from)}, from adsb.fi.`,
        `Status: ${statusText(state)}.`,
        state.name === "inAir" && inAirLine(data, state),
        detailText(data, state),
    ].filter(Boolean).join("\n").replaceAll(", your time", ", the user's time");
};
