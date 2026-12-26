/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import React, {Component, ReactNode} from "react";
import {CardNote} from "./CardFrame";

/** A card that fails says so in its place. Without this, React would take the whole chat box down with it, and after each reload again. */
export class CardBoundary extends Component<{children: ReactNode}, {hasFailed: boolean}> {
    state = {hasFailed: false};

    static getDerivedStateFromError () {
        return {hasFailed: true};
    }

    render () {
        return this.state.hasFailed ? <CardNote>Something went wrong while drawing this card.</CardNote> : this.props.children;
    }
}
