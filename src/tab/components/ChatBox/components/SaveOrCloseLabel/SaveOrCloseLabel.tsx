/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import React from "react";
import styles from "./SaveOrCloseLabel.scss?inline";
import {withShadowStyles} from "../../../../utils/withShadowStyles";

// Both labels share one cell, the hidden one keeping the button as wide as the wider: it doesn't resize as the label changes.
export const SaveOrCloseLabel = withShadowStyles(({isChanged}: {isChanged: boolean}) => (
    <span className="save-or-close">
        <span className={isChanged ? "" : "hidden"}>Save</span>
        <span className={isChanged ? "hidden" : ""}>Close</span>
    </span>
), styles);
