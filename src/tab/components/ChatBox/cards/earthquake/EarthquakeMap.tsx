/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import React, {CSSProperties, useMemo, useRef} from "react";
import {circleAround, frameAround, linePath, MapFrame, project, Size, useBoxSize, WorldMap, worldFrame} from "../../../WorldMap";
import {ageOf, EarthquakeData, Quake, SearchedPlace} from "./earthquakeData";
import {magnitudeText, quakeDetails, regionText, titleText} from "./earthquakeText";
import {radiusOf} from "./quakeSizes";
import {POP_MS, popDelays, WAVE_MS} from "./quakeTimes";
import {QuakeWaves} from "./QuakeWaves";
import {Stage, useQuakePlay} from "./useQuakePlay";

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

// For the animations in EarthquakeCard.scss.
const PLAY_TIMES = {"--quake-pop": `${POP_MS}ms`, "--quake-wave": `${WAVE_MS}ms`} as CSSProperties;

const popStyle = (radius: number, delay: number) => ({animationDelay: `${delay}ms`, "--quake-pop-from": `${2.1 * radius}px`}) as CSSProperties;

type QuakeMarkProps = {
    data: EarthquakeData;
    quake: Quake;
    frame: MapFrame;
    /** When it appears, while the map plays. */
    delay?: number;
};

const QuakeMark = ({data, quake, frame, delay}: QuakeMarkProps) => {
    const [x, y] = project(frame, quake);
    const radius = radiusOf(quake, frame);

    return (
        <circle
            className="quake-mark"
            cx={x}
            cy={y}
            r={radius}
            fill={ageOf(data, quake).color}
            style={delay === undefined ? undefined : popStyle(radius, delay)}
        >
            <title>{[`${magnitudeText(quake)} ${regionText(quake)}`, ...quakeDetails(data, quake)].join(" · ")}</title>
        </circle>
    );
};

const QuakeMarks = ({data, frame, stage}: {data: EarthquakeData; frame: MapFrame; stage: Stage}) => {
    const delays = useMemo(() => (stage === "playing" ? popDelays(data) : undefined), [data, stage]);

    return (
        <g className={`quake-marks ${stage}`} style={PLAY_TIMES}>
            {delays && <QuakeWaves data={data} frame={frame} delays={delays} />}
            {/* The strongest first, so that the smaller ones lie on them. */}
            {data.quakes.map((quake) => <QuakeMark key={quake.id} data={data} quake={quake} frame={frame} delay={delays?.get(quake)} />)}
        </g>
    );
};

const PlaceMark = ({place, frame}: {place: SearchedPlace; frame: MapFrame}) => {
    const [x, y] = project(frame, place);

    return (
        <g className="map-place">
            <circle cx={x} cy={y} r={4} />
            <text x={x + 9} y={y + 4}>{place.name}</text>
        </g>
    );
};

/**
 * The quakes on a map of the world, or of the circle searched around a place: larger for stronger ones, in the color of their age. Those
 * of a new result, and on a large map, appear one after another.
 */
export const EarthquakeMap = ({data, newResult, isLarge}: {data: EarthquakeData; newResult?: object; isLarge: boolean}) => {
    const stageRef = useRef<HTMLSpanElement>(null);
    const box = useBoxSize(stageRef);
    const width = box?.width ?? FIRST_WIDTH;
    // Only a place's large map has a height of its own to fill: the others are as high as they are drawn.
    const height = (isLarge && data.place && box?.height) || PLACE_HEIGHT;
    const frame = useMemo(() => frameOf(data, {width, height}), [data, width, height]);
    const stage = useQuakePlay(stageRef, {result: newResult, isLarge, hasQuakes: data.quakes.length > 0});

    return (
        <span ref={stageRef} className={`card-stage quake-stage${data.place ? " of-place" : ""}`}>
            <WorldMap frame={frame} label={`${titleText(data)}, on a map`}>
                {data.place && <path className="quake-area" d={linePath(frame, placeCircle(data.place))} />}
                <QuakeMarks data={data} frame={frame} stage={stage} />
                {data.place && <PlaceMark place={data.place} frame={frame} />}
            </WorldMap>
        </span>
    );
};
