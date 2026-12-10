/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {useRef} from "react";

/** A ref that always holds this render's value: a callback read through it needn't be stable for an effect to stay put. */
export const useLatest = <T, >(value: T) => {
    const ref = useRef(value);

    ref.current = value;

    return ref;
};
