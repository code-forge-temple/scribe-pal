/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {createContext} from "react";
import {LineChartData} from "./chartData";

/** A chart opened large, with the lines hidden in it, by their places. */
export type OpenedChart = {chart: LineChartData; hidden: number[]};

/** With its number among those opened: the dialog starts anew for each, also while another chart is open. */
export type ShownChart = OpenedChart & {opening: number};

/** Opens a chart in the chat box's dialog. A context, or it would have to be handed down through every reply. */
export const OpenChartContext = createContext<(opened: OpenedChart) => void>(() => undefined);
