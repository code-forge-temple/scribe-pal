/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import React, {useContext, useEffect, useRef, useState} from "react";
import {CategoryScale, Chart, LinearScale, LineController, LineElement, Plugin, PointElement, ScriptableContext, Tooltip} from "chart.js";
import EnlargeSvg from "../../../../assets/enlarge.svg";
import {withShadowStyles} from "../../../../utils/withShadowStyles";
import styles from "./ChartCard.scss?inline";
import {LineChartData} from "./chartData";
import {OpenChartContext} from "./openChart";

Chart.register(CategoryScale, LinearScale, LineController, LineElement, PointElement, Tooltip);

// Greys that read in both themes: a canvas doesn't follow the chat's styles.
const AXIS = {ticks: {color: "#888"}, grid: {color: "rgba(136, 136, 136, 0.25)"}};

const DOT_RADIUS = 3;
const MIN_DOT_ROOM_PX = 8;

// No dots once they'd run into each other: a long series reads as its line.
const dotRadius = ({chart}: ScriptableContext<"line">) => (chart.width / (chart.data.labels?.length ?? 1) >= MIN_DOT_ROOM_PX ? DOT_RADIUS : 0);

// Chart.js reads the pointer's place a frame after the event, when the browser gives it from outside the closed shadow DOM, not from
// the canvas: no values showed on hovering.
const POINTER_PLACE: Plugin<"line"> = {
    id: "pointerPlace",
    beforeEvent: (chart, args) => {
        const {event} = args;

        if (!(event.native instanceof MouseEvent)) return;

        const {left, top} = chart.canvas.getBoundingClientRect();

        event.x = event.native.clientX - left;
        event.y = event.native.clientY - top;
        args.inChartArea = chart.isPointInArea({x: event.x, y: event.y});
    },
};

const draw = (canvas: HTMLCanvasElement, {labels, lines}: LineChartData) => new Chart(canvas, {
    type: "line",
    plugins: [POINTER_PLACE],
    data: {
        labels,
        datasets: lines.map(({name, values, color}) => ({label: name, data: values, borderColor: color, backgroundColor: color, borderWidth: 2})),
    },
    options: {
        animation: false,
        maintainAspectRatio: false,
        elements: {point: {radius: dotRadius}},
        // The values of all lines at the place nearest the pointer, which needn't hit a dot.
        interaction: {mode: "index", intersect: false},
        scales: {x: AXIS, y: AXIS},
    },
});

type ChartCardProps = {
    chart: LineChartData;
    hiddenAtFirst?: number[];
    /** In the dialog, which it fills. */
    isLarge?: boolean;
};

const NONE: number[] = [];

export const ChartCard = withShadowStyles(({chart, hiddenAtFirst = NONE, isLarge = false}: ChartCardProps) => {
    const {title, lines} = chart;
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const drawnRef = useRef<Chart<"line"> | null>(null);
    const [hidden, setHidden] = useState(hiddenAtFirst);
    const openChart = useContext(OpenChartContext);

    useEffect(() => {
        if (!canvasRef.current) return;

        const drawn = draw(canvasRef.current, chart);

        drawnRef.current = drawn;

        return () => drawn.destroy();
    }, [chart]);

    useEffect(() => {
        const drawn = drawnRef.current;

        drawn?.data.datasets.forEach((_, index) => drawn.setDatasetVisibility(index, !hidden.includes(index)));
        drawn?.update();
    }, [chart, hidden]);

    const toggle = (index: number) => setHidden(hidden.includes(index) ? hidden.filter((line) => line !== index) : [...hidden, index]);

    return (
        <span className="chart-card">
            {!isLarge && (
                <button className="chart-enlarge" title="Open large" aria-label="Open large" onClick={() => openChart({chart, hidden})}>
                    <EnlargeSvg />
                </button>
            )}
            {title && <span className="chart-title">{title}</span>}
            {(lines.length > 1 || lines[0].name !== title) && (
                <span className="chart-lines">
                    {lines.map(({name, color}, index) => (
                        <button
                            key={index}
                            aria-pressed={!hidden.includes(index)}
                            title={hidden.includes(index) ? "Show this line" : "Hide this line"}
                            onClick={() => toggle(index)}
                        >
                            <span className="chart-line-color" style={{background: color}} />
                            {name}
                        </button>
                    ))}
                </span>
            )}
            <span className="chart-area">
                <canvas ref={canvasRef} role="img" aria-label={`Line chart: ${title ?? lines.map(({name}) => name).join(", ")}`} />
            </span>
        </span>
    );
}, styles);
