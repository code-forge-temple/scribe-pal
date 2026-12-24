/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

type Label = string | number;

/** null leaves a gap in the line. */
export type ChartLine = {name: string; values: (number | null)[]; color: string};

export type LineChartData = {title?: string; labels: Label[]; lines: ChartLine[]};

const FIRST_HUE = 210;

// Hues evenly apart, so no two lines look alike; mid-tones, which read in both themes.
const lineColor = (index: number, count: number) => `hsl(${Math.round(FIRST_HUE + index * 360 / count) % 360}, 75%, 50%)`;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

const isLabel = (value: unknown): value is Label => typeof value === "string" || typeof value === "number";

const labelsOf = (value: unknown): Label[] | undefined => (Array.isArray(value) && value.length > 0 && value.every(isLabel) ? value : undefined);

// Models quote numbers now and then: "12.5".
const readValue = (value: unknown): number | null | undefined => {
    if (value === null) return null;

    const number = typeof value === "string" && value.trim() !== "" ? Number(value) : value;

    return typeof number === "number" && Number.isFinite(number) ? number : undefined;
};

const readValues = (value: unknown): (number | null)[] | undefined => {
    if (!Array.isArray(value)) return undefined;

    const values = value.map(readValue);

    return values.every((read) => read !== undefined) && values.some((read) => read !== null) ? values : undefined;
};

const readLine = (dataset: unknown, index: number, {count, title}: {count: number; title?: string}): ChartLine | undefined => {
    if (!isRecord(dataset)) return undefined;

    const values = readValues(dataset.data);
    const color = [dataset.borderColor, dataset.backgroundColor].find((given) => typeof given === "string" && CSS.supports("color", given)) as string | undefined;

    const unnamed = count > 1 ? `Line ${index + 1}` : title ?? "Value";

    return values && {
        name: typeof dataset.label === "string" && dataset.label ? dataset.label : unnamed,
        values,
        color: color ?? lineColor(index, count),
    };
};

// {labels, datasets}, as Chart.js takes it, or {labels, data} for one line.
const readLabelled = ({labels: givenLabels, datasets, data, label, title: givenTitle}: Record<string, unknown>): LineChartData | undefined => {
    const labels = labelsOf(givenLabels);
    const title = typeof givenTitle === "string" && givenTitle ? givenTitle : undefined;
    const given: unknown[] = Array.isArray(datasets) ? datasets : [{label, data}];
    const lines = given.map((dataset, index) => readLine(dataset, index, {count: given.length, title}));

    if (!labels || !lines.length || !lines.every((line) => line !== undefined)) return undefined;

    return {title, labels, lines};
};

/** A chart in one of the forms Agentic Signal's Display Chart node takes; undefined for anything else, or without a value to draw. */
export const readChart = (data: unknown): LineChartData | undefined => {
    if (isRecord(data)) return readLabelled(data);

    if (!Array.isArray(data)) return undefined;

    const points: unknown[] = data;

    return points.every(isRecord)
        ? readLabelled({labels: points.map(({x}) => x), data: points.map(({y}) => y)})
        : readLabelled({labels: points.map((_, index) => index), data: points});
};

const parsed = (code: string): unknown => {
    try {
        return JSON.parse(code);
    } catch {
        return undefined;
    }
};

/** The chart in a block a model wrote, which may leave a comma after the last item. */
export const readChartBlock = (code: string): LineChartData | undefined => readChart(parsed(code) ?? parsed(code.replace(/,(?=\s*[\]}])/g, "")));
