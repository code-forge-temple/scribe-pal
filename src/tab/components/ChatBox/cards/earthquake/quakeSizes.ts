/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {MapFrame} from "../../../WorldMap";
import {EarthquakeData, Quake} from "./earthquakeData";

const scaleOf = ({width}: MapFrame) => Math.min(1.6, Math.max(1, Math.sqrt(width / 600)));

// A step of magnitude is 32 times the energy: drawn to scale, a strong quake would cover the map or a weak one couldn't be seen.
export const radiusOf = ({magnitude}: Quake, frame: MapFrame) => Math.min(24, 2.5 + 1.25 * 1.5 ** (magnitude - 2)) * scaleOf(frame);

/** How far a quake's waves go: further on the map of a place, and always well past its circle. */
export const waveRadiusOf = (quake: Quake, {place}: EarthquakeData, frame: MapFrame) => {
    const reach = place ? 15 + (quake.magnitude - 3) * 17.5 : 8 + (quake.magnitude - 6) * 14;

    return Math.max(reach * scaleOf(frame), 2.5 * radiusOf(quake, frame));
};
