/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {describe, expect, it} from "vitest";
import {worldFrame} from "../../../WorldMap/mapFrame";
import {EarthquakeData, Quake, readEarthquakes} from "./earthquakeData";
import {CHECKED_AT, TOKYO, WORLD} from "./earthquakes.testData";
import {radiusOf, waveRadiusOf} from "./quakeSizes";
import {PLAY_MS, POP_MS, popDelays, quakesWithWaves} from "./quakeTimes";

const MINUTE_MS = 60_000;

const DAY_MS = 24 * 60 * MINUTE_MS;

const read = (data: unknown) => readEarthquakes(data) as EarthquakeData;

const quake = (id: string, msAgo: number, magnitude = 3): Quake => (
    {id, magnitude, region: "Somewhere", time: CHECKED_AT - msAgo, lat: 35, lng: 139, hasTsunamiInfo: false}
);

const quakes = (count: number, gapMs: number) => Array.from({length: count}, (_, index) => quake(`q${index}`, index * gapMs));

const ofMagnitudes = (magnitudes: number[]) => magnitudes.map((magnitude, index) => quake(`q${index}`, index * DAY_MS, magnitude));

const delaysOf = (given: Quake[], data = read(TOKYO)) => {
    const delays = popDelays({...data, quakes: given});

    return given.map((one) => delays.get(one) ?? NaN);
};

const ascending = (numbers: number[]) => [...numbers].sort((a, b) => a - b);

describe("when each quake appears", () => {
    it("is in the order they happened, evenly spaced for up to 25", () => {
        const world = read(WORLD);

        expect(world.quakes.map(({id}) => [id, popDelays(world).get(world.quakes.find((one) => one.id === id)!)])).toEqual([["b", 0], ["c", 110], ["a", 220]]);
        expect(ascending(delaysOf([quake("old", 20 * DAY_MS), ...quakes(24, MINUTE_MS)]))).toEqual(Array.from({length: 25}, (_, index) => index * 110));
    });

    it("is by their time for more, so a busy day shows as a burst", () => {
        const busyDay = quakes(20, MINUTE_MS).map((one, index) => ({...one, id: `busy${index}`, time: one.time - 3 * DAY_MS}));
        const delays = delaysOf([...quakes(7, DAY_MS), ...busyDay]);

        expect([delays[0], delays[3], delays[6]]).toEqual([2640, 1320, 0]);
        expect(Math.max(...delays.slice(7)) - Math.min(...delays.slice(7))).toBeLessThan(10);
    });

    it.each([1, 2, 25, 26, 500])("ends within three seconds with %i quakes, the first at once", (count) => {
        const delays = delaysOf(quakes(count, 10 * MINUTE_MS));

        expect(Math.min(...delays)).toBe(0);
        expect(Math.max(...delays) + POP_MS).toBeLessThanOrEqual(3000);
        expect(Math.max(...delays)).toBeLessThan(PLAY_MS);
    });

    it("is one by one even when many have the same time", () => {
        expect(new Set(delaysOf(quakes(500, 0))).size).toBe(500);
    });

    it("doesn't wait through the gap after a quake from before the days asked for", () => {
        expect(delaysOf([quake("ancient", 400 * DAY_MS), quake("oldest", 30 * DAY_MS), quake("latest", 0), ...quakes(30, DAY_MS / 2)]).slice(0, 3)).toEqual([0, 0, 2640]);
    });

    it("is never for none", () => {
        expect(popDelays({...read(TOKYO), quakes: []}).size).toBe(0);
    });
});

describe("waves", () => {
    const ids = (given: Quake[]) => given.map(({id}) => id);

    it("go out from the world's quakes of M6 and up, the strongest 20 at most", () => {
        expect(ids(quakesWithWaves({...read(WORLD), quakes: ofMagnitudes([7.1, 6, 5.9])}))).toEqual(["q0", "q1"]);
        expect(quakesWithWaves({...read(WORLD), quakes: ofMagnitudes(Array.from({length: 140}, () => 6))})).toHaveLength(20);
    });

    it("go out from all quakes around a place up to 12, and from the five listed when there are more", () => {
        expect(quakesWithWaves({...read(TOKYO), quakes: quakes(12, DAY_MS)})).toHaveLength(12);
        expect(ids(quakesWithWaves({...read(TOKYO), quakes: quakes(13, DAY_MS)}))).toEqual(["q0", "q1", "q2", "q3", "q4"]);
    });

    it("go well past the circle of any quake", () => {
        const frame = worldFrame(150, 500);

        for (const [index, data] of [read(WORLD), read(TOKYO)].entries()) {
            for (const one of ofMagnitudes([-1, 1, 2.5, 6, 9.5])) {
                expect(waveRadiusOf(one, data, frame), `M${one.magnitude}, map ${index}`).toBeGreaterThanOrEqual(2.5 * radiusOf(one, frame));
            }
        }
    });
});
