/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {describe, expect, it} from "vitest";
import {cardsOf, readableResult, withDrawnNotes} from "./cardsOf";
import {WORLD} from "./earthquake/earthquakes.testData";
import {LONDON_NEW_YORK} from "./flight/flights.testData";

const CHART = {card: "chart", data: {labels: ["Mon", "Tue"], data: [1, 2]}};

describe("the cards of a command's result", () => {
    it("are the parts marked as one, alone or in a list, whatever the case of their name", () => {
        const upper = {...CHART, card: "Chart"};

        expect(cardsOf(CHART)).toEqual([CHART]);
        expect(cardsOf(["Text", upper, {price: 12}, CHART])).toEqual([upper, CHART]);
    });

    it.each([
        ["chart data that isn't marked", {labels: ["Mon"], data: [1]}],
        ["a card that isn't known", {card: "visa", data: {number: 4}}],
        ["a name every object has", {card: "toString", data: 1}],
        ["a card without data", {card: "chart"}],
        ["a card deeper inside", {parts: [CHART]}],
        ["a list in a list", [[CHART]]],
        ["text", "chart"],
        ["nothing", null],
    ])("aren't %s", (_what, result) => {
        expect(cardsOf(result)).toEqual([]);
    });

    it("come after the texts beside them; any other result stays as it is", () => {
        const others = [CHART, "text", ["a", "b"], ["Text", {price: 12}], ["Text", {price: 12}, CHART], {a: 1}];

        expect(readableResult([CHART, "It rose.", "Twice."])).toBe(`It rose.\n\nTwice.\n\n\`\`\`json\n${JSON.stringify(CHART)}\n\`\`\``);

        for (const other of others) expect(readableResult(other)).toBe(other);
    });

    it("read as words where their data says little: a structure, unless it can't be drawn", () => {
        const insulin = {card: "structure", data: {source: "alphafold", id: "P01308", name: "Insulin"}};
        const unknown = {card: "structure", data: {source: "alphafold", id: "insulin"}};
        const words = "3D structure: Insulin, AlphaFold DB P01308";

        expect(readableResult(insulin)).toBe(words);
        expect(readableResult(["A hormone.", insulin])).toBe(`A hormone.\n\n${words}`);
        expect(withDrawnNotes(`A hormone.\n\n${words}`, [insulin], "insulin"), "not told of").toBe("A hormone.");
        expect(withDrawnNotes(`A hormone.\n\n${words}`, [insulin], "insulin, show me its shape"))
            .toMatch(/^A hormone\.\n\nA 3D picture of it is shown to the user[^\n]+\n\n3D structure: Insulin/);
        expect(withDrawnNotes(`Results of /protein:\n\n${words}`, [insulin], "insulin"), "all there is").toBe(`Results of /protein:\n\n${words}`);
        expect(withDrawnNotes(`A hormone.\n\n${words}`, [insulin, CHART], "insulin")).toMatch(/^A hormone\.\n\nThe user already sees these numbers/);
        expect(readableResult(unknown)).toBe(unknown);
        expect(withDrawnNotes("A hormone.", [unknown])).toBeUndefined();
    });

    it("read as words, not as their data, when they're earthquakes", () => {
        const earthquakes = {card: "earthquake", data: WORLD};
        const summary = readableResult(earthquakes) as string;

        expect(summary).toMatch(/^3 earthquakes of M4\.5\+ worldwide/);
        expect(withDrawnNotes(summary, [earthquakes])).toMatch(/^The user already sees these earthquakes on a map[^\n]+\n\n3 earthquakes/);
    });

    it("read as words when they're a flight", () => {
        const flight = {card: "flight", data: LONDON_NEW_YORK};

        expect(readableResult(["On its way.", flight])).toMatch(/^On its way\.\n\nFlight BA117 \(British Airways/);
        expect(withDrawnNotes(readableResult(flight) as string, [flight])).toMatch(/^The user already sees this flight on a map[^\n]+\n\nFlight BA117/);
    });

    it("are named to the model right before the first one, once a kind, when they can be drawn", () => {
        const content = readableResult(["It rose.", CHART, CHART]) as string;
        const noted = withDrawnNotes(content, [CHART, CHART]);

        expect(noted).toMatch(/^It rose\.\n\nThe user already sees these numbers as a chart[^\n]+\n\n```json\n/);
        expect(noted?.match(/already sees/g)).toHaveLength(1);
        expect(withDrawnNotes("cut before the chart", [CHART])).toMatch(/^cut before the chart\n\nThe user already sees/);
        expect(withDrawnNotes(content, [{card: "chart", data: "none"}])).toBeUndefined();
        expect(withDrawnNotes("no cards")).toBeUndefined();
    });
});
