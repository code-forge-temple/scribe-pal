/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {allRead, isRecord, numberOf, textOf, webPageOf} from "../../../../utils/readers";
import {distanceKm, LatLng} from "../../../WorldMap/geo";

export type Quake = LatLng & {
    id: string;
    magnitude: number;
    /** Where it was, as its source names it: "104 km E of Tomioka, Japan". */
    region: string;
    /** In ms since 1970. */
    time: number;
    depthKm?: number;
    url?: string;
    /** USGS's PAGER alert: how many deaths and losses it expects, green the least. */
    alert?: "green" | "yellow" | "orange" | "red";
    /** USGS marks a large quake at sea for tsunami information: no warning, nor a sign that there was one. */
    hasTsunamiInfo: boolean;
};

export type SearchedPlace = LatLng & {
    name: string;
    /** Its state and country, as far as they're known: "Alaska, United States". */
    area: string;
    radiusKm: number;
    /** What was asked about, "California", when the place is only one point of it. */
    partOf?: string;
};

export type EarthquakeData = {
    source: "usgs" | "emsc";
    /** None for the whole world. */
    place?: SearchedPlace;
    minMagnitude: number;
    days: number;
    checkedAt: number;
    /** The strongest first. */
    quakes: Quake[];
    /** Whether its source had more: these are the strongest. */
    isCapped: boolean;
};

/** How many of the strongest a card lists. */
export const LISTED = 5;

const ALERTS = ["green", "yellow", "orange", "red"] as const;

// A date past this can't be formatted.
const MAX_TIME = 8.64e15;

const pointOf = ({lat, lng}: Record<string, unknown>) => allRead({lat: numberOf(lat, 90), lng: numberOf(lng, 360)});

const readQuake = (data: unknown, index: number): Quake | undefined => {
    if (!isRecord(data)) return undefined;

    const known = allRead({point: pointOf(data), magnitude: numberOf(data.mag), region: textOf(data.region), time: numberOf(data.time, MAX_TIME)});

    if (!known) return undefined;

    const {point, ...quake} = known;

    return {
        ...point,
        ...quake,
        id: textOf(data.id) ?? String(index),
        depthKm: numberOf(data.depthKm),
        url: webPageOf(data.url),
        alert: ALERTS.find((alert) => alert === data.alert),
        hasTsunamiInfo: data.tsunami === true,
    };
};

const readPlace = (data: unknown): SearchedPlace | undefined => {
    if (!isRecord(data)) return undefined;

    const known = allRead({point: pointOf(data), name: textOf(data.name), radiusKm: numberOf(data.radiusKm)});

    if (!known || known.radiusKm <= 0) return undefined;

    const {point, name, radiusKm} = known;
    const area = [textOf(data.area), textOf(data.country)].filter((part) => part && part !== name).join(", ");

    return {...point, name, area, radiusKm, partOf: textOf(data.partOf)};
};

const byStrength = (a: Quake, b: Quake) => b.magnitude - a.magnitude || b.time - a.time;

const readQuakes = (data: unknown): Quake[] | undefined => {
    const quakes = Array.isArray(data) ? data.map(readQuake) : [undefined];

    return quakes.every((quake) => quake !== undefined) ? quakes.sort(byStrength) : undefined;
};

/** Earthquakes as Agentic Signal's /earthquake returns them; undefined for anything else. */
export const readEarthquakes = (data: unknown): EarthquakeData | undefined => {
    if (!isRecord(data)) return undefined;

    const place = readPlace(data.place);

    // It mustn't pass for the whole world.
    if (data.place && !place) return undefined;

    const known = allRead({
        source: (["usgs", "emsc"] as const).find((source) => source === data.source),
        minMagnitude: numberOf(data.minMagnitude),
        days: numberOf(data.days),
        checkedAt: numberOf(data.checkedAt, MAX_TIME),
        quakes: readQuakes(data.quakes),
    });

    return known && {...known, place, isCapped: data.capped === true};
};

const HOUR_MS = 3_600_000;

/** By how long before the check a quake was, in the colors of USGS's own map. */
const AGES = [
    {name: "past hour", color: "#ef5350", withinMs: HOUR_MS},
    {name: "past day", color: "#ffa726", withinMs: 24 * HOUR_MS},
    {name: "past week", color: "#ffee58", withinMs: 7 * 24 * HOUR_MS},
    {name: "older", color: "#b0bec5", withinMs: Infinity},
];

export const ageOf = ({checkedAt}: EarthquakeData, {time}: Quake) => AGES.find(({withinMs}) => checkedAt - time < withinMs) ?? AGES[AGES.length - 1];

export const agesShown = (data: EarthquakeData) => AGES.filter((age) => data.quakes.some((quake) => ageOf(data, quake) === age));

export const kmAway = (place: SearchedPlace, quake: Quake) => distanceKm(place, quake);
