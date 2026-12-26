/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {describe, expect, it} from "vitest";
import {FlightData, readFlight} from "./flightData";
import {CHECKED_AT, LONDON_NEW_YORK, minutesAgo, unseen} from "./flights.testData";
import {flightState} from "./flightState";
import {clockText, detailText, figuresOf, flightSummary, footText, routeTimes, statusText} from "./flightText";

const read = (data: unknown) => readFlight(data) as FlightData;

const {live} = LONDON_NEW_YORK;

const inAir = (extra: Record<string, unknown>) => read({...LONDON_NEW_YORK, live: {...live, ...extra}});

const stateOf = (data: unknown) => flightState(read(data));

describe("a flight in a command's result", () => {
    it("is read, its speed in km/h, its airports by their short codes", () => {
        const flight = read(LONDON_NEW_YORK);

        expect(flight).toMatchObject({flight: "BA117", aircraft: "Boeing 777-200", from: {code: "LHR", city: "London"}, usual: {departs: "17:20"}});
        expect(flight.live?.speedKmh).toBeCloseTo(889, 0);
        expect(flight.track?.path).toHaveLength(4);
        expect(read({...LONDON_NEW_YORK, from: {icao: "EGLL", name: "Heathrow", lat: 51, lng: 0}}).from)
            .toMatchObject({code: "EGLL", city: "Heathrow", utcOffsetMinutes: undefined});
    });

    it.each([
        ["an airport without its place", {...LONDON_NEW_YORK, to: {iata: "JFK", city: "New York"}}],
        ["a position that can't be read", {...LONDON_NEW_YORK, live: {lat: 50}}],
        ["a track of one point", {...LONDON_NEW_YORK, track: {takeoffAt: 0, path: [[51, 0]]}}],
        ["a time no calendar has", {...LONDON_NEW_YORK, checkedAt: 9e15}],
        ["text", "BA117"],
        ["nothing", null],
    ])("isn't read from %s", (_what, data) => {
        expect(readFlight(data)).toBeUndefined();
    });
});

describe("where a flight stands", () => {
    it("is in the air, with its distances and when it should land", () => {
        const state = stateOf(LONDON_NEW_YORK);

        expect(state).toMatchObject({name: "inAir", lastSeenAt: undefined});

        if (state.name !== "inAir") return;

        expect(state.flownKm + state.leftKm).toBeCloseTo(5540, -2);
        expect(state.landingAt).toBeCloseTo(live.seenAt + state.leftKm / 888.96 * 3_600_000, -3);
    });

    it("has no landing time while it climbs or its speed isn't known", () => {
        expect(flightState(inAir({groundSpeedKt: 90}))).toMatchObject({name: "inAir", landingAt: undefined});
        expect(flightState(inAir({groundSpeedKt: undefined}))).toMatchObject({name: "inAir", landingAt: undefined});
    });

    it("is out of range once it's no longer heard, and landed once it would have", () => {
        expect(flightState(inAir({seenAt: minutesAgo(40)}))).toMatchObject({name: "inAir", lastSeenAt: minutesAgo(40)});
        expect(flightState(inAir({lat: 41.5, lng: -70, seenAt: minutesAgo(90)}))).toMatchObject({name: "landed", lastSeenAt: minutesAgo(90)});
    });

    it("is on the ground at the nearer airport", () => {
        expect(flightState(inAir({lat: 40.65, lng: -73.8, onGround: true}))).toMatchObject({name: "onGround", at: {code: "JFK"}});
        expect(flightState(inAir({lat: 51.47, lng: -0.46, onGround: true}))).toMatchObject({name: "onGround", at: {code: "LHR"}});
    });

    // It usually takes off at 17:20 UTC and lands at 20:05 in New York, 01:05 UTC.
    it.each([
        ["usuallyNotYet", 17, 0],
        ["usuallyInAir", 17, 20],
        ["usuallyInAir", 25, 4],
        ["usuallyLanded", 25, 5],
        ["usuallyLanded", 33, 0],
        ["usuallyNotYet", 34, 0],
    ])("is %s at %i:%i UTC by its usual times, when no receiver hears it", (name, hours, minutes) => {
        expect(stateOf(unseen({checkedAt: Date.UTC(2026, 11, 25, hours, minutes)}))).toEqual({name});
    });

    it("isn't known without usual times, or the airports' time zones to read them in", () => {
        expect(stateOf(unseen({usual: undefined}))).toEqual({name: "unknown"});
        expect(stateOf(unseen({usual: {departs: "17:20", arrives: "evening"}}))).toEqual({name: "unknown"});
        expect(stateOf(unseen({to: {...LONDON_NEW_YORK.to, utcOffsetMinutes: undefined}}))).toEqual({name: "unknown"});
    });
});

describe("what is said of a flight", () => {
    it("has each airport's own time", () => {
        const flight = read(LONDON_NEW_YORK);
        const [departs, arrives] = routeTimes(flight, flightState(flight));

        expect(clockText(CHECKED_AT, flight.to)).toBe("15:00");
        expect(departs).toBe("17:30");
        expect(arrives).toMatch(/^≈ 18:5\d$/);
        expect(footText(flight)).toBe("Local times, checked 20:00");

        const unknown = {utcOffsetMinutes: undefined};
        const halfKnown = {...flight, to: {...flight.to, ...unknown}};

        expect(footText(halfKnown)).toBe("Local times, checked 20:00");
        expect(routeTimes(halfKnown, flightState(halfKnown))).toEqual(["17:30", expect.stringMatching(/^≈ \d\d:\d\d your time$/)]);
        expect(footText({...halfKnown, from: {...flight.from, ...unknown}})).toMatch(/^Checked \d\d:\d\d your time$/);
        expect(flightSummary(halfKnown)).toMatch(/Should land at about \d\d:\d\d, the user's time/);
        expect(routeTimes(read(unseen()), stateOf(unseen()))).toEqual(["usually 17:20", "usually 20:05"]);
        expect(routeTimes(read(unseen({usual: undefined})), {name: "unknown"})).toEqual(["", ""]);
    });

    it("has its figures, a dash for one that isn't known", () => {
        const state = flightState(inAir({altitudeFt: undefined}));

        expect(state.name === "inAir" && figuresOf(state)).toEqual([["Altitude", "–"], ["Speed", "889 km/h"], ["Left", expect.stringMatching(/^3,5\d\d km$/)]]);
    });

    it("sums it up for the model, without its path", () => {
        const summary = flightSummary(read(LONDON_NEW_YORK));

        const [flight, status, position] = summary.split("\n");

        expect(flight).toBe("Flight BA117 (British Airways; callsign BAW117; Boeing 777-200, G-VIIA) from London (LHR) to New York (JFK),"
            + " checked at 20:00, London time, from adsb.fi.");
        expect(status).toBe("Status: In the air.");
        expect(position).toMatch(/^Position: near 53\.1°N 30\.2°W, at 36,000 ft, at 889 km\/h; [\d,]+ km flown, [\d,]+ km left\./);
        expect(position).toMatch(/ Took off at 17:30, London time\. Should land at about 18:5\d, New York time, by its speed and the distance left\.$/);
    });

    it("says what is known of one no receiver hears", () => {
        const lost = inAir({seenAt: minutesAgo(40)});

        expect(statusText(flightState(lost))).toBe("Out of range");
        expect(detailText(lost, flightState(lost))).toBe("Last seen at 19:20, London time: it has been out of the receivers' range since.");
        expect(detailText(read(unseen()), stateOf(unseen()))).toBe(
            "It usually takes off at 17:20 and lands at 20:05 (local times, from a web search). No receiver hears it, though: it may be late, or out of their range."
        );
        expect(flightSummary(read(unseen({usual: undefined})))).toMatch(/\nStatus: Not in the air\.\nNo receiver hears it: it may not have taken off yet/);
        expect(statusText({name: "usuallyLanded"})).toBe("Probably landed");
    });
});
