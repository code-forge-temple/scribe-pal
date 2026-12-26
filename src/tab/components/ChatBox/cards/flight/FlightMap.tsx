/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import React, {useMemo, useRef} from "react";
import {frameAround, greatCircle, LatLng, linePath, MapFrame, project, runOn, screenAngle, Size, useBoxSize, WorldMap} from "../../../WorldMap";
import type {Airport, FlightData, LivePosition} from "./flightData";

// Until its place is measured.
const FIRST_WIDTH = 480;

// Of the map in a reply.
const HEIGHT = 240;

const MARGIN = 0.15;

// From above, its nose up, in a box of 24 by 24.
const PLANE = "M12 1.5c.9 0 1.5 1 1.5 2.2v5.4l8 4.6v2.2l-8-2.5v4.9l2.4 1.8v1.6L12 20.6l-3.9 1.1v-1.6l2.4-1.8v-4.9l-8 2.5v-2.2l8-4.6V3.7c0-1.2.6-2.2 1.5-2.2z";

const flownPath = ({track, live}: FlightData): LatLng[] => (track ? runOn([...track.path, ...(live ? [live] : [])]) : []);

/** Around its places in the order it flies them, so that a flight over the Pacific is shown over the Pacific. */
const frameOf = ({from, to, live, track}: FlightData, size: Size) => {
    const flown = [from, ...(track?.path ?? []), ...(live ? [live] : [])];

    return frameAround(runOn([...flown, ...greatCircle(flown[flown.length - 1], to)]), size, MARGIN);
};

const AirportMark = ({airport, other, frame}: {airport: Airport; other: Airport; frame: MapFrame}) => {
    const [x, y] = project(frame, airport);
    const isWest = x <= project(frame, other)[0];

    return (
        <>
            <circle cx={x} cy={y} r={4} />
            {/* Away from the route. */}
            <text x={isWest ? x - 9 : x + 9} y={y + 4} textAnchor={isWest ? "end" : "start"}>{airport.code}</text>
        </>
    );
};

const PlaneMark = ({live, frame}: {live: LivePosition; frame: MapFrame}) => {
    const [x, y] = project(frame, live);

    return <path className="flight-plane" d={PLANE} transform={`translate(${x - 12} ${y - 12}) rotate(${screenAngle(frame, live, live.headingDeg ?? 0)} 12 12)`} />;
};

/** The flight on a map: the shortest route dashed, what it has flown, and the plane where it was last heard. */
export const FlightMap = ({data, isLarge}: {data: FlightData; isLarge: boolean}) => {
    const stageRef = useRef<HTMLSpanElement>(null);
    const box = useBoxSize(stageRef);
    const width = box?.width ?? FIRST_WIDTH;
    const height = (isLarge && box?.height) || HEIGHT;
    const {from, to, live} = data;
    const frame = useMemo(() => frameOf(data, {width, height}), [data, width, height]);

    return (
        <span ref={stageRef} className="card-stage flight-stage">
            <WorldMap frame={frame} label={`${data.flight}, ${from.city} to ${to.city}, on a map`}>
                <path className="flight-route" d={linePath(frame, greatCircle(from, to))} />
                <path className="flight-flown" d={linePath(frame, flownPath(data))} />
                <g className="map-place">
                    <AirportMark airport={from} other={to} frame={frame} />
                    <AirportMark airport={to} other={from} frame={frame} />
                </g>
                {live && <PlaneMark live={live} frame={frame} />}
            </WorldMap>
        </span>
    );
};
