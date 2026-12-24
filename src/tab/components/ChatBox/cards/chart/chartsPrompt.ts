/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

const FENCE = "```";

/* eslint-disable max-len */
/**
 * Tells the model that it can draw. It goes last in the instructions, and names what goes where in a table: before that, small models
 * (gemma3:4b, llama3.2:3b) made the rows of a CSV the lines, and made up prices they were asked to chart.
 */
export const CHARTS_PROMPT = `---

## Charts

When the user asks for a chart, a graph or a plot, you can draw a line chart: write a ${FENCE}chart block with JSON in this form, and the user sees the chart in its place. Otherwise don't draw, and don't mention that you can.

${FENCE}chart
{"title": "Rain in mm", "labels": ["Mon", "Tue", "Wed"], "datasets": [{"label": "Paris", "data": [3, 0, 7.5]}, {"label": "Oslo", "data": [1, 4, null]}]}
${FENCE}

- labels: the steps along the bottom, such as the days, months or years, in order. datasets: one line for each thing measured, with a value for every label, or null for none. From a table with the columns Day,Paris,Oslo, the days are the labels, Paris is one dataset and Oslo another, as above: never one dataset per row.
- Plain numbers only: no units and no thousands separators.
- Every number must stand in the conversation, its files or a command's results. You have no live data and don't know current prices, rates or weather. If the numbers aren't there, draw nothing: say which ones you need.`;
/* eslint-enable max-len */
