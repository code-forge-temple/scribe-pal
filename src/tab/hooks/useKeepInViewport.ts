/************************************************************************
 *    Copyright (C) 2025 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {RefObject, useEffect} from "react";

/** Gives the box's styles its size, by which they keep it inside the window (ChatBox.scss). */
export const useKeepInViewport = (ref: RefObject<HTMLDivElement | null>) => {
    useEffect(() => {
        const box = ref.current;

        if (!box) return;

        const sizes = new ResizeObserver(([{borderBoxSize: [size]}]) => {
            box.style.setProperty("--chat-box-width", `${size.inlineSize}px`);
            box.style.setProperty("--chat-box-height", `${size.blockSize}px`);
        });

        sizes.observe(box);

        return () => sizes.disconnect();
    }, [ref]);
};
