/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {degrees, LatLng, radians} from "./geo";

export type Size = {width: number; height: number};

/** What a map shows, in degrees, and how large it is, in px. Its longitudes can run past ±180°. */
export type MapFrame = Size & {west: number; east: number; south: number; north: number};

type Span = {min: number; max: number};

// Farther north or south, this projection stretches the land beyond recognition.
const MAX_LAT = 82;

// Antarctica has few quakes and no flights, and would take a sixth of the map.
const WORLD_SOUTH = -65;

const spanOf = (values: number[]): Span => ({min: Math.min(...values), max: Math.max(...values)});

const lengthOf = ({min, max}: Span) => max - min;

/** Widened about its middle to a length. */
const widened = (span: Span, length: number): Span => {
    const added = Math.max(0, length - lengthOf(span)) / 2;

    return {min: span.min - added, max: span.max + added};
};

/** How much narrower a degree of longitude is than one of latitude, halfway up the map. */
const squeeze = (lat: Span) => Math.cos(radians((lat.min + lat.max) / 2));

/** Shows more, to the east and west or to the north and south, to take the shape of its place: less of it when the world ends first. */
const fitFrame = (frame: MapFrame, {width, height}: Size): MapFrame => {
    const shown = {min: frame.south, max: frame.north};
    const narrower = squeeze(shown);
    const lng = widened({min: frame.west, max: frame.east}, Math.min(360, lengthOf(shown) * width / height / narrower));
    const wanted = widened(shown, lengthOf(lng) * narrower * height / width);
    const lat = {min: Math.max(wanted.min, -MAX_LAT), max: Math.min(wanted.max, MAX_LAT)};
    const scale = Math.min(width / (lengthOf(lng) * narrower), height / lengthOf(lat));

    return {
        width: Math.round(lengthOf(lng) * narrower * scale),
        height: Math.round(lengthOf(lat) * scale),
        west: lng.min,
        east: lng.max,
        south: lat.min,
        north: lat.max,
    };
};

// In degrees: two places close together don't fill the map.
const MIN_SPAN = 4;

/** Around points whose longitudes run on past ±180°, with a margin: a share of what they span. */
export const frameAround = (points: LatLng[], size: Size, margin: number): MapFrame => {
    const [lng, lat] = [points.map((point) => point.lng), points.map((point) => point.lat)]
        .map(spanOf)
        .map((span) => widened(span, Math.max(MIN_SPAN, lengthOf(span) * (1 + 2 * margin))));
    const beyond = Math.max(0, lengthOf(lng) - 360) / 2;

    return fitFrame({
        ...size,
        west: lng.min + beyond,
        east: lng.max - beyond,
        south: Math.max(lat.min, -MAX_LAT),
        north: Math.min(lat.max, MAX_LAT),
    }, size);
};

export const worldFrame = (centerLng: number, width: number): MapFrame => ({
    width,
    height: Math.round(width * (MAX_LAT - WORLD_SOUTH) / 360),
    west: centerLng - 180,
    east: centerLng + 180,
    south: WORLD_SOUTH,
    north: MAX_LAT,
});

const place = (frame: MapFrame, lng: number, lat: number): [number, number] => [
    (lng - frame.west) / (frame.east - frame.west) * frame.width,
    (frame.north - lat) / (frame.north - frame.south) * frame.height,
];

const EDGE_PX = 8;

/** Where to mark a point, on the turn of the globe the map shows; at its edge when it's too far north or south for it. */
export const project = (frame: MapFrame, {lat, lng}: LatLng): [number, number] => {
    const center = (frame.west + frame.east) / 2;
    const [x, y] = place(frame, lng + 360 * Math.round((center - lng) / 360), lat);

    return [x, y < 0 ? EDGE_PX : y > frame.height ? frame.height - EDGE_PX : y];
};

const pathThrough = (points: [number, number][]) => points.map(([x, y], index) => `${index ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("");

const TURNS = [-360, 0, 360];

/** The turns of the globe on which the longitudes are on the map: Eurasia can be on both sides of one of the Pacific. */
const turnsShown = ({west, east}: MapFrame, lng: Span) => TURNS.filter((turn) => lng.max + turn >= west && lng.min + turn <= east);

/** A line through points whose longitudes run on past ±180°. */
export const linePath = (frame: MapFrame, points: LatLng[]) => (points.length
    ? turnsShown(frame, spanOf(points.map(({lng}) => lng))).map((turn) => pathThrough(points.map(({lat, lng}) => place(frame, lng + turn, lat)))).join("")
    : ""
);

/** Of a heading on the map, clockwise from up: it stretches the north and south. */
export const screenAngle = (frame: MapFrame, {lat}: Pick<LatLng, "lat">, headingDeg: number) => {
    const acrossDegree = frame.width / (frame.east - frame.west) / Math.cos(radians(lat));
    const upDegree = frame.height / (frame.north - frame.south);

    return Math.round(degrees(Math.atan2(Math.sin(radians(headingDeg)) * acrossDegree, Math.cos(radians(headingDeg)) * upDegree)));
};

/** Points as the outline's file has them: [lng, lat, lng, lat, …]. */
export type FlatLine = number[];

const shapePath = (line: FlatLine, frame: MapFrame, isClosed: boolean) => {
    const lngs = line.filter((_, index) => index % 2 === 0);
    const lats = line.filter((_, index) => index % 2 === 1);
    const lng = spanOf(lngs);
    const lat = spanOf(lats);

    if (lat.max < frame.south || lat.min > frame.north) return "";

    // Too small to be seen, as most islands on a map of the world.
    if (Math.max(lengthOf(lng) / (frame.east - frame.west) * frame.width, lengthOf(lat) / (frame.north - frame.south) * frame.height) < 0.7) return "";

    return turnsShown(frame, lng)
        .map((turn) => pathThrough(lngs.map((value, index) => place(frame, value + turn, lats[index]))) + (isClosed ? "Z" : ""))
        .join("");
};

export const shapesPath = (lines: FlatLine[], frame: MapFrame, isClosed: boolean) => lines.map((line) => shapePath(line, frame, isClosed)).join("");
