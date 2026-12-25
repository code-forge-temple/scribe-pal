/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import React, {ReactNode} from "react";
import EnlargeSvg from "../../../../assets/enlarge.svg";
import {withShadowStyles} from "../../../../utils/withShadowStyles";
import styles from "./CardFrame.scss?inline";

type CardFrameProps = {
    className: string;
    /** In the dialog, which it fills. */
    isLarge: boolean;
    /** None for a card that has nothing to show large. */
    onEnlarge?: () => void;
    children: ReactNode;
};

/** The frame of a card in a reply, with its button to open it large. */
export const CardFrame = withShadowStyles(({className, isLarge, onEnlarge, children}: CardFrameProps) => (
    <span className={`card-frame ${className}${isLarge ? " large" : ""}`}>
        {!isLarge && onEnlarge && (
            <button className="card-enlarge" title="Open large" aria-label="Open large" onClick={onEnlarge}>
                <EnlargeSvg />
            </button>
        )}
        {children}
    </span>
), styles);

/** A line in a card's place or in it: on its way, or why it can't be drawn. */
export const CardNote = withShadowStyles(({role = "note", children}: {role?: "note" | "status"; children: ReactNode}) => (
    <span className="card-note" role={role}>{children}</span>
), styles);
