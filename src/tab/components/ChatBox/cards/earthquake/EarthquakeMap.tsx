/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import React, {useMemo, useRef} from "react";
import {circleAround, frameAround, linePath, MapFrame, project, Size, useBoxSize, WorldMap, worldFrame} from "../../../WorldMap";
import {ageOf, EarthquakeData, Quake, SearchedPlace} from "./earthquakeData";
import {magnitudeText, quakeDetails, regionText, titleText} from "./earthquakeText";

// Until its place is measured.
const FIRST_WIDTH = 480;

// Of a place's map in a reply; the world's has its own shape.
const PLACE_HEIGHT = 260;

const PLACE_MARGIN = 0.1;

// The Pacific in the middle, with most of the world's quakes around it.
const WORLD_CENTER_LNG = 150;

const placeCircle = (place: SearchedPlace) => circleAround(place, place.radiusKm);

const frameOf = ({place}: EarthquakeData, size: Size): MapFrame => (place
    ? frameAround(placeCircle(place), size, PLACE_MARGIN)
    : worldFrame(WORLD_CENTER_LNG, size.width)
);

// A step of magnitude is 32 times the energy: drawn to scale, a strong quake would cover the map or a weak one couldn't be seen.
const radiusOf = ({magnitude}: Quake, {width}: MapFrame) => (
    Math.min(24, 2.5 + 1.25 * 1.5 ** (magnitude - 2)) * Math.min(1.6, Math.max(1, Math.sqrt(width / 600)))
);

const QuakeMark = ({data, quake, frame}: {data: EarthquakeData; quake: Quake; frame: MapFrame}) => {
    const [x, y] = project(frame, quake);

    return (
        <circle className="quake-mark" cx={x} cy={y} r={radiusOf(quake, frame)} fill={ageOf(data, quake).color}>
            <title>{[`${magnitudeText(quake)} ${regionText(quake)}`, ...quakeDetails(data, quake)].join(" · ")}</title>
        </circle>
    );
};

const PlaceMark = ({place, frame}: {place: SearchedPlace; frame: MapFrame}) => {
    const [x, y] = project(frame, place);

    return (
        <g className="quake-place">
            <circle cx={x} cy={y} r={4} />
            <text x={x + 9} y={y + 4}>{place.name}</text>
        </g>
    );
};

/** The quakes on a map of the world, or of the circle searched around a place: larger for stronger ones, in the color of their age. */
export const EarthquakeMap = ({data, isLarge}: {data: EarthquakeData; isLarge: boolean}) => {
    const stageRef = useRef<HTMLSpanElement>(null);
    const box = useBoxSize(stageRef);
    const width = box?.width ?? FIRST_WIDTH;
    // Only a place's large map has a height of its own to fill: the others are as high as they are drawn.
    const height = (isLarge && data.place && box?.height) || PLACE_HEIGHT;
    const frame = useMemo(() => frameOf(data, {width, height}), [data, width, height]);

    return (
        <span ref={stageRef} className={`card-stage quake-stage${data.place ? " of-place" : ""}`}>
            <WorldMap frame={frame} label={`${titleText(data)}, on a map`}>
                {data.place && <path className="quake-area" d={linePath(frame, placeCircle(data.place))} />}
                {/* The strongest first, so that the smaller ones lie on them. */}
                {data.quakes.map((quake) => <QuakeMark key={quake.id} data={data} quake={quake} frame={frame} />)}
                {data.place && <PlaceMark place={data.place} frame={frame} />}
            </WorldMap>
        </span>
    );
};
