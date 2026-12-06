/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {RefObject, useEffect} from "react";

const SCROLLS = /auto|scroll/;

// A textarea scrolls whatever its overflow says: the shadow DOM's `all: unset` leaves it `visible`.
const scrollsOnAxis = (element: HTMLElement, overflow: string) => element.tagName === "TEXTAREA" || SCROLLS.test(overflow);

const canScroll = (element: HTMLElement, deltaX: number, deltaY: number): boolean => {
    const style = getComputedStyle(element);
    const alongY = scrollsOnAxis(element, style.overflowY);
    const alongX = scrollsOnAxis(element, style.overflowX);

    return (alongY && deltaY > 0 && element.scrollTop + element.clientHeight < element.scrollHeight - 1)
        || (alongY && deltaY < 0 && element.scrollTop > 0)
        || (alongX && deltaX > 0 && element.scrollLeft + element.clientWidth < element.scrollWidth - 1)
        || (alongX && deltaX < 0 && element.scrollLeft > 0);
};

const scrollsInside = (event: WheelEvent, root: HTMLElement): boolean => {
    // Shift turns the wheel sideways.
    const [deltaX, deltaY] = event.shiftKey && event.deltaX === 0 ? [event.deltaY, 0] : [event.deltaX, event.deltaY];

    for (const node of event.composedPath()) {
        if (node === root) return false;

        if (node instanceof HTMLElement && canScroll(node, deltaX, deltaY)) return true;
    }

    return false;
};

export const useContainedWheel = (ref: RefObject<HTMLElement | null>) => {
    useEffect(() => {
        const root = ref.current;

        if (!root) return;

        const onWheel = (event: WheelEvent) => {
            // Ctrl + wheel is the browser's zoom.
            if (!event.ctrlKey && !scrollsInside(event, root)) event.preventDefault();
        };

        root.addEventListener("wheel", onWheel, {passive: false});

        return () => root.removeEventListener("wheel", onWheel);
    }, [ref]);
};
