/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import React, {useId} from "react";
import {MapFrame, project} from "../../../WorldMap";
import {EarthquakeData, Quake} from "./earthquakeData";
import {waveRadiusOf} from "./quakeSizes";
import {quakesWithWaves, RING_DELAYS} from "./quakeTimes";

type QuakeWavesProps = {
    data: EarthquakeData;
    frame: MapFrame;
    /** When each quake appears, and its waves with it. */
    delays: Map<Quake, number>;
};

/** Soft waves going out from the stronger quakes: a glow, with rings growing over it, each fainter than the one before. */
export const QuakeWaves = ({data, frame, delays}: QuakeWavesProps) => {
    // A card's map and its large one are on the page together.
    const id = useId();

    return (
        <g className="quake-waves">
            <radialGradient id={`${id}glow`}>
                <stop offset="0" stopColor="#ff7a1f" stopOpacity="0.8" />
                <stop offset="1" stopColor="#ff5a1f" stopOpacity="0" />
            </radialGradient>
            <radialGradient id={`${id}ring`}>
                <stop offset="0.45" stopColor="#ff9d1e" stopOpacity="0" />
                <stop offset="0.72" stopColor="#ffb347" stopOpacity="0.75" />
                <stop offset="1" stopColor="#ff9d1e" stopOpacity="0" />
            </radialGradient>
            {quakesWithWaves(data).map((quake) => {
                const [cx, cy] = project(frame, quake);
                const radius = waveRadiusOf(quake, data, frame);
                const delay = delays.get(quake) ?? 0;

                return (
                    <g key={quake.id}>
                        <circle className="quake-glow" cx={cx} cy={cy} r={radius * 0.55} fill={`url(#${id}glow)`} style={{animationDelay: `${delay}ms`}} />
                        {RING_DELAYS.map((ringDelay, index) => (
                            <circle
                                key={ringDelay}
                                className="quake-ring"
                                cx={cx}
                                cy={cy}
                                r={radius}
                                fill={`url(#${id}ring)`}
                                fillOpacity={1 - index * 0.22}
                                style={{animationDelay: `${delay + ringDelay}ms`}}
                            />
                        ))}
                    </g>
                );
            })}
        </g>
    );
};
