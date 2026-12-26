/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {describe, expect, it} from "vitest";
import {circleAround, distanceKm, greatCircle, pathKm, runOn} from "./geo";
import {frameAround, linePath, project, screenAngle, shapesPath, worldFrame} from "./mapFrame";

const TOKYO = {lat: 35.69, lng: 139.69};
const SUVA = {lat: -18.14, lng: 178.44};
const SIZE = {width: 500, height: 260};

describe("distances", () => {
    it("are along the Earth's surface, across the 180° line too", () => {
        expect(distanceKm({lat: 51.47, lng: -0.45}, {lat: 40.64, lng: -73.78})).toBeCloseTo(5540, -2);
        expect(distanceKm({lat: 0, lng: 179}, {lat: 0, lng: -179})).toBeCloseTo(222.4, 0);
    });

    it("make a circle of points that far away", () => {
        for (const point of circleAround(SUVA, 800)) expect(distanceKm(SUVA, point)).toBeCloseTo(800, 5);
    });
});

describe("routes", () => {
    const ANCHORAGE = {lat: 61.17, lng: -149.99};

    it("are the shortest, their longitudes running on over the 180° line", () => {
        const route = greatCircle(TOKYO, ANCHORAGE);

        expect(pathKm(route)).toBeCloseTo(distanceKm(TOKYO, ANCHORAGE), 0);
        expect(route[route.length - 1].lng).toBeCloseTo(360 - 149.99, 5);
        expect(Math.max(...route.map(({lat}) => lat)), "north of both").toBeGreaterThan(61.17);
    });

    it("between the same place, or two opposite ones, are a line", () => {
        expect(greatCircle(TOKYO, TOKYO)).toHaveLength(2);
        expect(greatCircle({lat: 0, lng: 0}, {lat: 0, lng: 180})).toHaveLength(2);
    });

    it("run on whichever way they cross the line", () => {
        expect(runOn([{lat: 0, lng: 170}, {lat: 0, lng: -170}, {lat: 0, lng: 175}]).map(({lng}) => lng)).toEqual([170, 190, 175]);
        expect(runOn([{lat: 0, lng: -170}, {lat: 0, lng: 170}]).map(({lng}) => lng)).toEqual([-170, -190]);
        expect(runOn([])).toEqual([]);
    });
});

describe("a map", () => {
    it("around a place fills its box, the circle in the middle", () => {
        const frame = frameAround(circleAround(TOKYO, 300), SIZE, 0.1);
        const [x, y] = project(frame, TOKYO);

        expect(frame).toMatchObject(SIZE);
        expect(x).toBeCloseTo(250, 0);
        expect(Math.abs(y - 130)).toBeLessThan(4);
    });

    it("keeps a circle across the 180° line in one piece, its points on their side of it", () => {
        const frame = frameAround(circleAround(SUVA, 800), SIZE, 0.1);
        const xs = [...linePath(frame, circleAround(SUVA, 800)).matchAll(/[ML](-?[\d.]+) /g)].map(([, x]) => Number(x));

        expect(Math.min(...xs)).toBeGreaterThan(0);
        expect(Math.max(...xs)).toBeLessThan(SIZE.width);

        const [suva] = project(frame, SUVA);
        const [samoa] = project(frame, {lat: -14, lng: -172});

        expect(samoa, "to the east, though its longitude is less").toBeGreaterThan(suva);
    });

    it("of the world has every place on it, and marks one too far south at its edge", () => {
        const world = worldFrame(150, 720);

        for (const lng of [-180, -30, 0, 150, 180, 329]) {
            const [x] = project(world, {lat: 0, lng});

            expect(x).toBeGreaterThanOrEqual(0);
            expect(x).toBeLessThanOrEqual(720);
        }

        expect(project(world, {lat: -80, lng: 150})).toEqual([360, world.height - 8]);
    });

    it("near a pole stops where its land would be stretched too far", () => {
        const frame = frameAround(circleAround({lat: 78, lng: 16}, 1000), SIZE, 0.1);

        expect(frame.north).toBeLessThanOrEqual(82);
        expect(frame.east - frame.west).toBeLessThanOrEqual(360.001);
        expect(frame.width).toBeLessThanOrEqual(SIZE.width);
        expect(frame.height).toBeLessThanOrEqual(SIZE.height);
    });

    it("draws a line on the turn of the globe it shows, and a heading as the map stretches it", () => {
        const pacific = worldFrame(180, 360);

        expect(linePath(pacific, [{lat: 0, lng: -170}, {lat: 0, lng: -160}])).toBe("M190.0 82.0L200.0 82.0");
        expect(linePath(pacific, [])).toBe("");
        expect(screenAngle(pacific, {lat: 0}, 90)).toBe(90);
        expect(screenAngle(pacific, {lat: 0}, 180)).toBe(180);
        expect(screenAngle(pacific, {lat: 60}, 45), "flatter in the north, whose degrees of longitude are short").toBe(63);
    });

    it("draws the land on it, on each turn of the globe it shows, without what is too small to be seen", () => {
        const world = worldFrame(150, 360);
        const greenland = [-60, 60, -20, 60, -20, 80, -60, 80];
        const islet = [140, 0, 140.1, 0, 140.1, 0.1];
        const antarctica = [0, -80, 10, -80, 10, -70];

        expect(shapesPath([greenland], world, true).match(/M/g), "at both edges").toHaveLength(2);
        expect(shapesPath([islet, antarctica], world, true)).toBe("");
        expect(shapesPath([[100, 0, 110, 0]], world, false)).toBe("M130.0 82.0L140.0 82.0");
    });
});
