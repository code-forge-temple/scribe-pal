/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {describe, expect, it} from "vitest";
import {ageOf, agesShown, EarthquakeData, readEarthquakes} from "./earthquakeData";
import {aboutText, countText, earthquakeSummary, noneText, quakeDetails, regionText, timeText, titleText} from "./earthquakeText";
import {CHECKED_AT, TOKYO, WORLD} from "./earthquakes.testData";

const read = (data: unknown) => readEarthquakes(data) as EarthquakeData;

describe("earthquakes in a command's result", () => {
    it("are read, the strongest first, without a link that is no web page", () => {
        const {quakes, place, isCapped} = read(WORLD);

        expect(quakes.map(({id}) => id)).toEqual(["b", "c", "a"]);
        expect(quakes[0]).toMatchObject({magnitude: 6.8, alert: "yellow", hasTsunamiInfo: true, url: undefined});
        expect(quakes[2].url).toBe("https://earthquake.usgs.gov/a");
        expect(place).toBeUndefined();
        expect(isCapped).toBe(false);
        expect(read(TOKYO).place).toMatchObject({name: "Tokyo", area: "Japan", radiusKm: 300});
    });

    it.each([
        ["another source", {...WORLD, source: "elsewhere"}],
        ["a quake without its place", {...WORLD, quakes: [{...WORLD.quakes[0], lat: undefined}]}],
        ["a time no calendar has", {...WORLD, quakes: [{...WORLD.quakes[0], time: 9e15}]}],
        ["a latitude past the pole", {...WORLD, quakes: [{...WORLD.quakes[0], lat: 91}]}],
        ["no quakes at all", {...WORLD, quakes: undefined}],
        ["a place that can't be read", {...TOKYO, place: {name: "Tokyo"}}],
        ["text", "earthquakes"],
        ["nothing", null],
    ])("aren't read from %s", (_what, data) => {
        expect(readEarthquakes(data)).toBeUndefined();
    });

    it("have the color of their age, of which only those there are shown", () => {
        const data = read(WORLD);

        expect(data.quakes.map((quake) => ageOf(data, quake).name)).toEqual(["past week", "past day", "past hour"]);
        expect(agesShown(read(TOKYO)).map(({name}) => name)).toEqual(["past week", "older"]);
    });
});

describe("what is said of earthquakes", () => {
    const checked = `checked ${timeText(CHECKED_AT)}`;

    it("has its times in the user's time zone, on a 24-hour clock", () => {
        expect(timeText(new Date(2026, 11, 5, 0, 7).getTime())).toBe("Sat 5 Dec, 00:07");
    });

    it("names the place, its limits and each quake's figures", () => {
        const tokyo = read({...TOKYO, place: {...TOKYO.place, partOf: "Honshu"}});

        expect(titleText(tokyo)).toBe("Earthquakes near Tokyo");
        expect(aboutText(tokyo)).toBe("Japan · M3+ · past 30 days · within 300 km, which may not cover all of Honshu");
        expect(regionText(tokyo.quakes[0])).toBe("Near East Coast of Honshu, Japan");
        expect(quakeDetails(tokyo, tokyo.quakes[0])).toEqual([timeText(TOKYO.quakes[0].time), "1 day ago", "42 km deep", "164 km away"]);
        expect(quakeDetails(read(WORLD), read(WORLD).quakes[0])).toEqual([timeText(WORLD.quakes[1].time), "2 days ago", "0 km deep"]);
        expect(countText(read({...WORLD, quakes: WORLD.quakes.slice(0, 1)}))).toBe("1 quake:");
        expect(countText(read({...WORLD, capped: true}))).toBe("The 3 strongest:");
    });

    it("sums them up for the model", () => {
        expect(earthquakeSummary(read(WORLD))).toBe([
            `3 earthquakes of M4.5+ worldwide in the past 7 days, from USGS, ${checked}. Times are the user's local time.`,
            `- The strongest: M6.8 54 km W of Atka, Alaska, ${timeText(WORLD.quakes[1].time)}, 2 days ago, 0 km deep.`,
            `- The latest: M4.9 135 km SW of Puerto Madero, Mexico, ${timeText(WORLD.quakes[0].time)}, 30 min ago, 10 km deep.`,
            "USGS marks M6.8 54 km W of Atka, Alaska for tsunami information. That isn't a warning, nor a sign there was a tsunami: official warnings are at tsunami.gov.",
            "USGS's PAGER alerts, its estimate of deaths and losses (green the least, then yellow, orange, red): yellow for M6.8 54 km W of Atka, Alaska.",
        ].join("\n"));

        const tokyo = earthquakeSummary(read({...TOKYO, capped: true, place: {...TOKYO.place, partOf: "Honshu"}}));

        expect(tokyo).toMatch(/^The 2 strongest earthquakes of M3\+ within 300 km of Tokyo, Japan in the past 30 days, from EMSC, [^\n]+; EMSC has more\./);
        expect(tokyo).toContain("- The strongest and latest of these 2: M5.1 Near East Coast of Honshu, Japan");
        expect(tokyo).toContain("- The nearest of these 2: M3.2 Near S. Coast of Honshu, Japan");
        expect(tokyo).toContain("Only this circle was searched, which may not cover all of Honshu");
    });

    it("names only the strongest of many with a mark or an alert", () => {
        const quakes = Array.from({length: 300}, (_, i) => ({...WORLD.quakes[1], id: String(i), mag: 5 + i / 100}));
        const summary = earthquakeSummary(read({...WORLD, quakes}));

        expect(summary).toContain("Alaska; and 295 more for tsunami information");
        expect(summary.length).toBeLessThan(1500);
    });

    it("says when there were none", () => {
        const none = read({...TOKYO, quakes: []});

        expect(noneText(none)).toBe("No earthquakes of M3+ within 300 km of Tokyo, Japan in the past 30 days.");
        expect(earthquakeSummary(none)).toBe(`${noneText(none).slice(0, -1)}, from EMSC, ${checked}. Times are the user's local time.`);
    });
});
