/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import React from "react";
import {CardBoundary} from "../../cards/CardFrame";
import type {LargeCard} from "../../cards/openLarge";
import {withShadowStyles} from "../../../../utils/withShadowStyles";
import styles from "./LargeCardModal.scss?inline";

type LargeCardModalProps = {
    /** Undefined while the dialog is closed. */
    shown?: LargeCard;
    onClose: () => void;
};

export const LargeCardModal = withShadowStyles(({shown, onClose}: LargeCardModalProps) => (
    shown ? (
        <div className="large-card-modal">
            <CardBoundary key={shown.opening}>{shown.card}</CardBoundary>
            <div className="modal-buttons">
                <button onClick={onClose}>Close</button>
            </div>
        </div>
    ) : null
), styles);
