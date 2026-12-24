/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import React, {useMemo} from "react";
import {CommandResults, ResultCard} from "../../../utils/types";
import {withShadowStyles} from "../../../utils/withShadowStyles";
import {ChartCard} from "./chart/ChartCard";
import {readChart} from "./chart/chartData";
import styles from "./chart/ChartCard.scss?inline";

const ChartResult = withShadowStyles(({card}: {card: ResultCard}) => {
    const chart = useMemo(() => readChart(card.data), [card]);

    return chart
        ? <ChartCard chart={chart} />
        : <span className="chart-note" role="note">The result&apos;s chart can&apos;t be drawn: its data isn&apos;t in a form ScribePal reads.</span>;
}, styles);

/** The cards of a command's result, under its reply. */
export const ResultCards = React.memo(({results}: {results?: CommandResults}) => (
    <>{results?.cards?.map((card, index) => <ChartResult key={index} card={card} />)}</>
));
