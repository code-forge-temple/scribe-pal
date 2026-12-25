/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import React from "react";
import {ChartCard} from "../../cards/chart/ChartCard";
import type {ShownChart} from "../../cards/chart/openChart";
import {withShadowStyles} from "../../../../utils/withShadowStyles";
import styles from "./ChartModal.scss?inline";

type ChartModalProps = {
    /** Undefined while the dialog is closed. */
    shown?: ShownChart;
    onClose: () => void;
};

export const ChartModal = withShadowStyles(({shown, onClose}: ChartModalProps) => (
    shown ? (
        <div className="chart-modal">
            <ChartCard key={shown.opening} chart={shown.chart} hiddenAtFirst={shown.hidden} isLarge={true} />
            <div className="modal-buttons">
                <button onClick={onClose}>Close</button>
            </div>
        </div>
    ) : null
), styles);
