/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import React, {useMemo} from "react";
import {HighlightedCode} from "../../../HighlightedCode";
import {CardBoundary, CardNote} from "../CardFrame";
import {ChartCard} from "./ChartCard";
import {readChartBlock} from "./chartData";

type ChartBlockProps = {
    code: string;
    /** Whether its reply is still on the way, so that the block may not be complete. */
    isWriting: boolean;
};

/** A ```chart block of a reply. Kept while its code stays the same, or the chart would be drawn anew with every piece of the reply. */
export const ChartBlock = React.memo(({code, isWriting}: ChartBlockProps) => {
    const chart = useMemo(() => readChartBlock(code), [code]);

    // By its code: a reply sent again can bring another chart here, which mustn't start with this one's hidden lines.
    if (chart) return <CardBoundary key={code}><ChartCard chart={chart} /></CardBoundary>;

    if (isWriting) return <CardNote role="status">Drawing chart…</CardNote>;

    return (
        <>
            <CardNote>This chart can&apos;t be drawn: its data isn&apos;t in a form ScribePal reads.</CardNote>
            <HighlightedCode code={code} language="json" />
        </>
    );
});
