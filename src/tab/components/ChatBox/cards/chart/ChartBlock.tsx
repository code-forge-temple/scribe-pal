/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import React, {useMemo} from "react";
import {withShadowStyles} from "../../../../utils/withShadowStyles";
import {HighlightedCode} from "../../../HighlightedCode";
import {ChartCard} from "./ChartCard";
import styles from "./ChartCard.scss?inline";
import {readChartBlock} from "./chartData";

type ChartBlockProps = {
    code: string;
    /** Whether its reply is still on the way, so that the block may not be complete. */
    isWriting: boolean;
};

/** A ```chart block of a reply. Kept while its code stays the same, or the chart would be drawn anew with every piece of the reply. */
export const ChartBlock = withShadowStyles(React.memo(({code, isWriting}: ChartBlockProps) => {
    const chart = useMemo(() => readChartBlock(code), [code]);

    // By its code: a reply sent again can bring another chart here, which mustn't start with this one's hidden lines.
    if (chart) return <ChartCard key={code} chart={chart} />;

    if (isWriting) return <span className="chart-note" role="status">Drawing chart…</span>;

    return (
        <>
            <span className="chart-note" role="note">This chart can&apos;t be drawn: its data isn&apos;t in a form ScribePal reads.</span>
            <HighlightedCode code={code} language="json" />
        </>
    );
}), styles);
