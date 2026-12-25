/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import React, {ReactNode, useMemo} from "react";
import {withShadowStyles} from "../../utils/withShadowStyles";
import {MapFrame, shapesPath} from "./mapFrame";
import {useLandOutline} from "./useLandOutline";
import styles from "./WorldMap.scss?inline";

type WorldMapProps = {
    frame: MapFrame;
    label: string;
    /** SVG drawn over the land, in the frame's px. */
    children: ReactNode;
};

export const WorldMap = withShadowStyles(({frame, label, children}: WorldMapProps) => {
    const outline = useLandOutline();
    const land = useMemo(() => shapesPath(outline?.rings ?? [], frame, true), [outline, frame]);
    const borders = useMemo(() => shapesPath(outline?.borders ?? [], frame, false), [outline, frame]);

    return (
        <svg className="world-map" viewBox={`0 0 ${frame.width} ${frame.height}`} role="img" aria-label={label}>
            <path className="world-map-land" d={land} fillRule="evenodd" />
            <path className="world-map-borders" d={borders} />
            {children}
        </svg>
    );
}, styles);
