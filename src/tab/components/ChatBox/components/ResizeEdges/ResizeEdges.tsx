/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import React, {RefObject} from "react";
import {withShadowStyles} from "../../../../utils/withShadowStyles";
import {Edge, Resized, useBoxResize} from "../../hooks/useBoxResize";
import styles from "./ResizeEdges.scss?inline";

// The corners last: they lie on the edges' ends.
const EDGES: Record<string, Edge> = {
    "left": {x: -1, y: 0},
    "right": {x: 1, y: 0},
    "top": {x: 0, y: -1},
    "bottom": {x: 0, y: 1},
    "top-left": {x: -1, y: -1},
    "top-right": {x: 1, y: -1},
    "bottom-left": {x: -1, y: 1},
    "bottom-right": {x: 1, y: 1},
};

type ResizeEdgesProps = {
    boxRef: RefObject<HTMLElement | null>;
    onResized: (resized: Resized) => void;
};

export const ResizeEdges = withShadowStyles(({boxRef, onResized}: ResizeEdgesProps) => {
    const handlersOf = useBoxResize(boxRef, onResized);

    return Object.entries(EDGES).map(([name, edge]) => (
        <div key={name} className={`resize-edge ${name}`} title="Drag to resize. Double-click for the usual size." {...handlersOf(edge)} />
    ));
}, styles);
