/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import React, {ComponentType, useMemo} from "react";
import {readStructure, structureReference} from "../../../utils/structureData";
import {CommandResults} from "../../../utils/types";
import {CardBoundary, CardNote} from "./CardFrame";
import {ChartCard} from "./chart/ChartCard";
import {readChart} from "./chart/chartData";
import {EarthquakeCard} from "./earthquake/EarthquakeCard";
import {readEarthquakes} from "./earthquake/earthquakeData";
import {FlightCard} from "./flight/FlightCard";
import {readFlight} from "./flight/flightData";
import {StructureCard} from "./structure/StructureCard";

type ResultProps = {
    data: unknown;
    /** Whether it came on this page: a chat goes along to each page opened in its tab, where its results are no news. */
    isNew: boolean;
};

const Unreadable = ({what}: {what: string}) => <CardNote>The result&apos;s {what} can&apos;t be drawn: its data isn&apos;t in a form ScribePal reads.</CardNote>;

const ChartResult = ({data}: {data: unknown}) => {
    const chart = useMemo(() => readChart(data), [data]);

    return chart ? <ChartCard chart={chart} /> : <Unreadable what="chart" />;
};

const StructureResult = ({data}: {data: unknown}) => {
    const structure = useMemo(() => readStructure(data), [data]);

    return structure ? <StructureCard key={structureReference(structure)} structure={structure} /> : <Unreadable what="3D structure" />;
};

const EarthquakeResult = ({data, isNew}: ResultProps) => {
    const earthquakes = useMemo(() => readEarthquakes(data), [data]);

    return earthquakes ? <EarthquakeCard data={earthquakes} newResult={isNew ? data as object : undefined} /> : <Unreadable what="earthquake map" />;
};

const FlightResult = ({data}: {data: unknown}) => {
    const flight = useMemo(() => readFlight(data), [data]);

    return flight ? <FlightCard data={flight} /> : <Unreadable what="flight" />;
};

// By the names in cardsOf.ts.
const RESULTS: Record<string, ComponentType<ResultProps>> = {
    chart: ChartResult,
    structure: StructureResult,
    earthquake: EarthquakeResult,
    flight: FlightResult,
};

const isNew = ({receivedAt = 0}: CommandResults) => receivedAt >= performance.timeOrigin;

/** The cards of a command's result, under its reply. */
export const ResultCards = React.memo(({results}: {results?: CommandResults}) => (
    <>
        {results?.cards?.map(({card, data}, index) => {
            const Result = RESULTS[card.toLowerCase()];

            return <CardBoundary key={index}><Result data={data} isNew={isNew(results)} /></CardBoundary>;
        })}
    </>
));
