/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/
// @vitest-environment jsdom

import React from "react";
import {beforeEach, describe, expect, it, vi} from "vitest";
import {fireEvent, render, screen} from "@testing-library/react";
import {ChartBlock} from "./ChartBlock";
import {ChartCard} from "./ChartCard";
import {readChartBlock} from "./chartData";
import {OpenChartContext, OpenedChart} from "./openChart";

// jsdom has no canvas.
const {drawn, FakeChart} = vi.hoisted(() => {
    const drawn: {data: {datasets: unknown[]}; setDatasetVisibility: ReturnType<typeof vi.fn>; destroy: ReturnType<typeof vi.fn>}[] = [];

    class FakeChart {
        static register = vi.fn();
        data;
        setDatasetVisibility = vi.fn();
        update = vi.fn();
        destroy = vi.fn();

        constructor (_canvas: unknown, {data}: {data: {datasets: unknown[]}}) {
            this.data = data;
            drawn.push(this);
        }
    }

    return {drawn, FakeChart};
});

vi.mock("chart.js", () => ({
    Chart: FakeChart,
    ...Object.fromEntries(["CategoryScale", "LinearScale", "LineController", "LineElement", "PointElement", "Tooltip"].map((name) => [name, {}])),
}));

const TWO_LINES = JSON.stringify({title: "Week", labels: ["Mon", "Tue"], datasets: [{label: "London", data: [1, 2]}, {label: "Tokyo", data: [3, 4]}]});

describe("a chart block in a reply", () => {
    beforeEach(() => { drawn.length = 0; });

    it("says it's being drawn until its data is there, then draws it once however the reply goes on", () => {
        const {rerender, unmount} = render(<ChartBlock code={TWO_LINES.slice(0, 40)} isWriting={true} />);

        expect(screen.getByRole("status")).toHaveTextContent("Drawing chart…");
        expect(drawn).toHaveLength(0);

        rerender(<ChartBlock code={TWO_LINES} isWriting={true} />);
        rerender(<ChartBlock code={TWO_LINES} isWriting={false} />);
        expect(screen.getByRole("img", {name: "Line chart: Week"})).toBeInTheDocument();
        expect(drawn).toHaveLength(1);

        unmount();
        expect(drawn[0].destroy).toHaveBeenCalledOnce();
    });

    it("hides a line with a click on its name, and shows it again", () => {
        render(<ChartBlock code={TWO_LINES} isWriting={false} />);

        const tokyo = screen.getByRole("button", {name: "Tokyo"});

        fireEvent.click(tokyo);
        expect(tokyo).toHaveAttribute("aria-pressed", "false");
        expect(drawn[0].setDatasetVisibility.mock.lastCall).toEqual([1, false]);

        fireEvent.click(tokyo);
        expect(tokyo).toHaveAttribute("aria-pressed", "true");
        expect(drawn[0].setDatasetVisibility.mock.lastCall).toEqual([1, true]);
    });

    it("starts another chart in its place with all its lines", () => {
        const {rerender} = render(<ChartBlock code={TWO_LINES} isWriting={false} />);

        fireEvent.click(screen.getByRole("button", {name: "Tokyo"}));
        rerender(<ChartBlock code={TWO_LINES.replace("Week", "Month")} isWriting={false} />);

        expect(screen.getByRole("button", {name: "Tokyo"})).toHaveAttribute("aria-pressed", "true");
        expect(drawn.at(-1)?.setDatasetVisibility.mock.lastCall).toEqual([1, true]);
    });

    it("opens large with the lines hidden in it, where it can't be opened again", () => {
        const openChart = vi.fn<(opened: OpenedChart) => void>();
        const {unmount} = render(<OpenChartContext.Provider value={openChart}><ChartBlock code={TWO_LINES} isWriting={false} /></OpenChartContext.Provider>);

        fireEvent.click(screen.getByRole("button", {name: "Tokyo"}));
        fireEvent.click(screen.getByRole("button", {name: "Open large"}));
        expect(openChart).toHaveBeenCalledExactlyOnceWith({chart: readChartBlock(TWO_LINES), hidden: [1]});
        unmount();

        const [{chart, hidden}] = openChart.mock.calls[0];

        render(<ChartCard chart={chart} hiddenAtFirst={hidden} isLarge={true} />);
        expect(screen.getByRole("button", {name: "Tokyo"})).toHaveAttribute("aria-pressed", "false");
        expect(screen.queryByRole("button", {name: "Open large"})).not.toBeInTheDocument();
    });

    it("shows a finished block it can't read as code, and says why", () => {
        const {container} = render(<ChartBlock code={"{\"labels\": []}"} isWriting={false} />);

        expect(screen.getByRole("note")).toHaveTextContent("This chart can't be drawn");
        expect(container.querySelector("pre")).toHaveTextContent("{\"labels\": []}");
    });
});
