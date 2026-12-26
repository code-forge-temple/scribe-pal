/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {EarthquakeData, LISTED, Quake} from "./earthquakeData";

const DAY_MS = 24 * 3_600_000;

const STEP_MS = 110;

const MOST_EVENLY_SPACED = 25;

/** From the first quake to the last, however many there are. */
const SWEEP_MS = (MOST_EVENLY_SPACED - 1) * STEP_MS;

export const POP_MS = 300;

export const WAVE_MS = 1500;

/** When each ring of a wave starts, from the first on. */
export const RING_DELAYS = [0, 220, 440];

/** To the end of a wave of the last quake. */
export const PLAY_MS = SWEEP_MS + Math.max(...RING_DELAYS) + WAVE_MS;

/**
 * When each quake appears, in ms from the start, in the order they happened: evenly spaced for a few; of many by when each was, so that
 * a busy day shows as a burst.
 */
export const popDelays = ({quakes, checkedAt, days}: EarthquakeData): Map<Quake, number> => {
    const byTime = [...quakes].sort((a, b) => a.time - b.time);
    // Not from a quake before the days asked for: the others would wait through the gap.
    const start = Math.max(byTime[0]?.time ?? 0, checkedAt - days * DAY_MS);
    const span = (byTime.at(-1)?.time ?? 0) - start;

    if (byTime.length > MOST_EVENLY_SPACED && span > 0) {
        return new Map(byTime.map((quake) => [quake, SWEEP_MS * Math.max(0, quake.time - start) / span]));
    }

    const step = Math.min(STEP_MS, SWEEP_MS / Math.max(1, byTime.length - 1));

    return new Map(byTime.map((quake, index) => [quake, index * step]));
};

// A year has about 140 quakes of M6 and up.
const WORLD_WAVES = {from: 6, most: 20};

const MOST_AROUND_PLACE = 12;

/** The quakes that send out waves: the strong ones of the world's, and all around a place, or only those listed when they're many. */
export const quakesWithWaves = ({quakes, place}: EarthquakeData): Quake[] => {
    if (!place) return quakes.filter(({magnitude}) => magnitude >= WORLD_WAVES.from).slice(0, WORLD_WAVES.most);

    return quakes.length <= MOST_AROUND_PLACE ? quakes : quakes.slice(0, LISTED);
};
