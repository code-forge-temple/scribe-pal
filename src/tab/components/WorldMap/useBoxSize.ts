/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {RefObject, useEffect, useState} from "react";
import type {Size} from "./mapFrame";

// A map takes a while to draw anew: while its chat box is being resized, the browser stretches the last one.
const SETTLE_MS = 150;

const isSame = (size: Size, last?: Size) => last?.width === size.width && last.height === size.height;

/** The element's size, in whole px; undefined until it's known. */
export const useBoxSize = (ref: RefObject<HTMLElement | null>) => {
    const [size, setSize] = useState<Size>();

    useEffect(() => {
        const element = ref.current;

        if (!element) return;

        let timer: ReturnType<typeof setTimeout> | undefined;
        let isFirst = true;
        const sizes = new ResizeObserver(([{contentRect}]) => {
            const next = {width: Math.round(contentRect.width), height: Math.round(contentRect.height)};
            const take = () => { if (next.width && next.height) setSize((last) => (isSame(next, last) ? last : next)); };

            clearTimeout(timer);

            if (isFirst) take();
            else timer = setTimeout(take, SETTLE_MS);

            isFirst = false;
        });

        sizes.observe(element);

        return () => {
            clearTimeout(timer);
            sizes.disconnect();
        };
    }, [ref]);

    return size;
};
