/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {beforeAll, describe, expect, it, vi} from "vitest";
import {readChart, readChartBlock} from "./chartData";

describe("reading a chart's data", () => {
    beforeAll(() => {
        vi.stubGlobal("CSS", {supports: (_property: string, value: string) => value !== "no-color"});
    });

    it("reads labels with a line each per dataset, and gives a line without a name or a color its own", () => {
        const datasets = [{label: "Close", data: [1, 2], borderColor: "teal"}, {data: [3, null], borderColor: "no-color"}];

        expect(readChart({title: "Price", labels: ["Mon", "Tue"], datasets})).toEqual({
            title: "Price",
            labels: ["Mon", "Tue"],
            lines: [{name: "Close", values: [1, 2], color: "teal"}, {name: "Line 2", values: [3, null], color: "hsl(30, 75%, 50%)"}],
        });
    });

    it.each([
        ["one line's data", {labels: ["a", "b"], data: [1, 2], title: "T"}, ["a", "b"], "T"],
        ["points", [{x: 2020, y: 1}, {x: 2021, y: 2}], [2020, 2021], "Value"],
        ["bare numbers", [1, 2], [0, 1], "Value"],
    ])("reads %s", (_what, data, labels, name) => {
        expect(readChart(data)).toMatchObject({labels, lines: [{name, values: [1, 2]}]});
    });

    it("reads numbers a model wrote as text, and a block with a comma after the last item", () => {
        expect(readChartBlock("{\"labels\": [\"a\", \"b\",], \"data\": [\"12.5\", 3,],}")?.lines[0].values).toEqual([12.5, 3]);
    });

    it.each([
        ["no values", {labels: ["a"], data: []}],
        ["only gaps", {labels: ["a"], data: [null]}],
        ["no labels", {labels: [], data: [1]}],
        ["words for values", {labels: ["a"], data: ["high"]}],
        ["an empty text for a value", {labels: ["a"], data: [""]}],
        ["one unreadable line among others", {labels: ["a"], datasets: [{data: [1]}, {data: "none"}]}],
        ["no datasets", {labels: ["a"], datasets: []}],
        ["an empty list", []],
        ["other data", {temperature: 12}],
        ["nothing", null],
    ])("doesn't draw %s", (_what, data) => {
        expect(readChart(data)).toBeUndefined();
    });

    it("doesn't draw a block that is no JSON, or not all there yet", () => {
        expect(readChartBlock("a chart of the week")).toBeUndefined();
        expect(readChartBlock("{\"labels\": [\"a\", \"b\"], \"data\": [1,")).toBeUndefined();
    });
});
