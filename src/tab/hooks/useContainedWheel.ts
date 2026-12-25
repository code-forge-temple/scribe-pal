/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {RefObject, useEffect} from "react";
import {wheelTarget} from "../utils/wheelTarget";

export const useContainedWheel = (ref: RefObject<HTMLElement | null>) => {
    useEffect(() => {
        const root = ref.current;

        if (!root) return;

        const onWheel = (event: WheelEvent) => {
            // Ctrl + wheel is the browser's zoom.
            if (!event.ctrlKey && !wheelTarget(event, root)) event.preventDefault();
        };

        root.addEventListener("wheel", onWheel, {passive: false});

        return () => root.removeEventListener("wheel", onWheel);
    }, [ref]);
};
